import AVFoundation
import JavaScriptCore
import MediaPlayer
import SwiftUI
import UIKit
import WebKit

@main
struct TapeApp: App {
    var body: some Scene {
        WindowGroup {
            Screen()
                .ignoresSafeArea()
        }
    }
}

struct Screen: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView { Core.shared.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

/// Усе працює в головному потоці. Рушій (engine.js) живе в JSContext, тому черга
/// рухається далі й тоді, коли екран заблоковано й сторінка спить.
@MainActor
final class Core: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let shared = Core()

    let web: WKWebView
    private let js: JSContext
    private let player = AVPlayer()
    private var itemWatch: NSKeyValueObservation?
    private var playWatch: NSKeyValueObservation?
    private var timeWatch: Any?
    private var tokens: [NSObjectProtocol] = []
    private var speed: Double = 1
    private var keepPitch = false
    private var ready = false
    private var info: [String: Any] = [:]
    private var artFor = ""
    private var awake: UIBackgroundTaskIdentifier = .invalid

    override init() {
        web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        js = JSContext()
        super.init()

        let ink = UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(white: 0.13, alpha: 1) : UIColor(white: 0.965, alpha: 1)
        }
        web.isOpaque = false
        web.backgroundColor = ink
        web.scrollView.backgroundColor = ink
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        web.configuration.userContentController.add(self, name: "engine")
        web.configuration.userContentController.add(self, name: "files")

        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        startEngine()
        watchPlayer()
        lockScreen()
        openPage()
    }

    private func openPage() {
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") else { return }
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    // MARK: - Рушій

    private func startEngine() {
        js.exceptionHandler = { _, error in
            print("engine:", error?.toString() ?? "?")
        }
        let fetch: @convention(block) (Int, String, String, String, String) -> Void = { id, url, method, headers, body in
            Core.shared.fetch(id: id, url: url, method: method, headers: headers, body: body)
        }
        let read: @convention(block) (String) -> String = { Core.readFile($0) }
        let write: @convention(block) (String, String) -> Void = { Core.writeFile($0, $1) }
        let emit: @convention(block) (String) -> Void = { Core.shared.toPage("app && window.app.receive", $0) }
        let reply: @convention(block) (String) -> Void = { Core.shared.toPage("appReply && window.appReply", $0) }
        let timer: @convention(block) (Int, Double) -> Void = { id, ms in
            DispatchQueue.main.asyncAfter(deadline: .now() + ms / 1000) {
                DispatchQueue.main.async { Core.shared.engine("fire", [id]) }
            }
        }
        let load: @convention(block) (String) -> Void = { Core.shared.open($0) }
        let control: @convention(block) (String, Double) -> Void = { Core.shared.control($0, $1) }
        let rate: @convention(block) (Double, Bool) -> Void = { Core.shared.setRate($0, $1) }
        // unsafeBitCast передає рушієві саме блок Objective-C, а не обгортку Swift
        let table: [(String, AnyObject)] = [
            ("nativeFetch", unsafeBitCast(fetch, to: AnyObject.self)),
            ("nativeRead", unsafeBitCast(read, to: AnyObject.self)),
            ("nativeWrite", unsafeBitCast(write, to: AnyObject.self)),
            ("nativeEmit", unsafeBitCast(emit, to: AnyObject.self)),
            ("nativeReply", unsafeBitCast(reply, to: AnyObject.self)),
            ("nativeTimer", unsafeBitCast(timer, to: AnyObject.self)),
            ("nativeLoad", unsafeBitCast(load, to: AnyObject.self)),
            ("nativeControl", unsafeBitCast(control, to: AnyObject.self)),
            ("nativeRate", unsafeBitCast(rate, to: AnyObject.self)),
        ]
        for (name, block) in table {
            js.setObject(block, forKeyedSubscript: name as NSString)
        }
        for name in ["engine", "host-ios"] {
            guard let file = Bundle.main.url(forResource: name, withExtension: "js", subdirectory: "web"),
                  let code = try? String(contentsOf: file, encoding: .utf8) else { continue }
            _ = js.evaluateScript(code, withSourceURL: file)
        }
    }

    func engine(_ name: String, _ args: [Any]) {
        guard let object = js.objectForKeyedSubscript("core"), !object.isUndefined else { return }
        _ = object.invokeMethod(name, withArguments: args)
    }

    /// Команда з екрана блокування чи навушників.
    func command(_ cmd: String, _ args: String = "{}") {
        engine("call", [0, cmd, args])
    }

    func toPage(_ function: String, _ json: String) {
        web.evaluateJavaScript("window." + function + "(" + json + ")", completionHandler: nil)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let id = body["id"] as? Int,
              let cmd = body["cmd"] as? String, let args = body["args"] as? String else { return }
        if message.name == "files" {
            files(id, cmd, args)
        } else {
            engine("call", [id, cmd, args])
        }
    }

    // MARK: - Звук із відео та треків для порівняння

    private func files(_ id: Int, _ cmd: String, _ args: String) {
        guard let x = (try? JSONSerialization.jsonObject(with: Data(args.utf8))) as? [String: Any] else { return }
        let ext = String((x["ext"] as? String ?? "mp4").prefix(4))
        let rate = (x["rate"] as? NSNumber)?.intValue ?? 16000
        let seconds = (x["seconds"] as? NSNumber)?.doubleValue ?? 60
        let clip = FileManager.default.temporaryDirectory.appendingPathComponent("clip." + ext)
        let urls = (x["urls"] as? [String] ?? []).compactMap { URL(string: $0) }
        let headers = x["headers"] as? [String: String] ?? [:]
        let chunk = Data(base64Encoded: x["data"] as? String ?? "") ?? Data()
        let first = (x["first"] as? NSNumber)?.boolValue ?? false
        Task {
            var answer: [String: Any] = ["id": id]
            do {
                switch cmd {
                case "chunk":
                    try Sound.append(chunk, to: clip, fresh: first)
                    answer["result"] = true
                case "clip":
                    let sound = try await Sound.pcm(clip, rate: rate, seconds: seconds)
                    answer["result"] = sound.base64EncodedString()
                    try? FileManager.default.removeItem(at: clip)
                default:
                    let sound = try await Sound.grab(urls, headers, ext, rate: rate, seconds: seconds)
                    answer["result"] = sound.base64EncodedString()
                }
            } catch {
                answer["error"] = (error as? Sound.Trouble)?.text ?? error.localizedDescription
            }
            if let data = try? JSONSerialization.data(withJSONObject: answer) {
                self.toPage("appReply && window.appReply", String(decoding: data, as: UTF8.self))
            }
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        openPage()
    }

    // MARK: - Мережа й файли

    func fetch(id: Int, url: String, method: String, headers: String, body: String) {
        guard let address = URL(string: url) else {
            DispatchQueue.main.async { Core.shared.engine("fetched", [id, 0, ""]) }
            return
        }
        var request = URLRequest(url: address, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.httpMethod = method
        let fields = (try? JSONSerialization.jsonObject(with: Data(headers.utf8))) as? [String: String] ?? [:]
        for (name, value) in fields {
            request.setValue(value, forHTTPHeaderField: name)
        }
        if fields["Cookie"] != nil { request.httpShouldHandleCookies = false }
        if !body.isEmpty { request.httpBody = Data(body.utf8) }
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let text = String(decoding: data ?? Data(), as: UTF8.self)
            DispatchQueue.main.async { Core.shared.engine("fetched", [id, status, text]) }
        }.resume()
    }

    nonisolated static func file(_ name: String) -> URL {
        let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return folder.appendingPathComponent(name + ".json")
    }

    nonisolated static func readFile(_ name: String) -> String {
        (try? String(contentsOf: file(name), encoding: .utf8)) ?? ""
    }

    nonisolated static func writeFile(_ name: String, _ text: String) {
        try? Data(text.utf8).write(to: file(name), options: .atomic)
    }

    // MARK: - Звук

    func open(_ json: String) {
        guard let x = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
              let text = x["url"] as? String, let url = URL(string: text) else {
            DispatchQueue.main.async { Core.shared.engine("failed", ["погане посилання"]) }
            return
        }
        stay()
        try? AVAudioSession.sharedInstance().setActive(true)
        speed = (x["speed"] as? NSNumber)?.doubleValue ?? 1
        keepPitch = (x["keepPitch"] as? NSNumber)?.boolValue ?? false
        let headers = x["headers"] as? [String: String] ?? [:]
        let options: [String: Any] = headers.isEmpty ? [:] : ["AVURLAssetHTTPHeaderFieldsKey": headers]
        let item = AVPlayerItem(asset: AVURLAsset(url: url, options: options))
        item.audioTimePitchAlgorithm = keepPitch ? .timeDomain : .varispeed
        // файли YouTube інколи повідомляють подвійну тривалість, тому кінець задаємо самі
        if let end = (x["end"] as? NSNumber)?.doubleValue, end > 0 {
            item.forwardPlaybackEndTime = CMTime(seconds: end, preferredTimescale: 600)
        }
        ready = false
        itemWatch = item.observe(\.status, options: [.new]) { _, _ in
            DispatchQueue.main.async { Core.shared.statusChanged() }
        }
        player.replaceCurrentItem(with: item)
        player.rate = Float(speed)

        info = [
            MPMediaItemPropertyTitle: x["title"] as? String ?? "",
            MPMediaItemPropertyArtist: x["artist"] as? String ?? "",
            MPMediaItemPropertyPlaybackDuration: (x["duration"] as? NSNumber)?.doubleValue ?? 0,
        ]
        showInfo()
        artwork(x["thumb"] as? String ?? "")
    }

    func statusChanged() {
        guard let item = player.currentItem else { return }
        if item.status == .readyToPlay, !ready {
            ready = true
            engine("loaded", [])
            engine("playing", [player.timeControlStatus != .paused])
            letSleep()
        } else if item.status == .failed {
            engine("failed", [item.error?.localizedDescription ?? "потік не відкрився"])
        }
    }

    func control(_ what: String, _ value: Double) {
        switch what {
        case "play":
            try? AVAudioSession.sharedInstance().setActive(true)
            player.rate = Float(speed)
        case "pause":
            player.pause()
        case "hold":   // вантажиться інший трек: замовкаємо, але не даємо iOS нас приспати
            stay()
            ready = false
            player.pause()
        case "seek":
            let time = CMTime(seconds: value, preferredTimescale: 600)
            player.seek(to: time, toleranceBefore: .zero, toleranceAfter: .zero) { _ in
                DispatchQueue.main.async { Core.shared.showInfo() }
            }
        default:
            itemWatch = nil
            player.replaceCurrentItem(with: nil)
        }
        showInfo()
    }

    func setRate(_ value: Double, _ keep: Bool) {
        speed = value
        keepPitch = keep
        player.currentItem?.audioTimePitchAlgorithm = keep ? .timeDomain : .varispeed
        if player.rate != 0 { player.rate = Float(value) }
        showInfo()
    }

    private func watchPlayer() {
        playWatch = player.observe(\.timeControlStatus, options: [.new]) { _, _ in
            DispatchQueue.main.async { Core.shared.playChanged() }
        }
        timeWatch = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 1), queue: .main) { time in
            let seconds = time.seconds
            DispatchQueue.main.async { Core.shared.tick(seconds) }
        }
        let center = NotificationCenter.default
        tokens.append(center.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main) { _ in
            DispatchQueue.main.async { Core.shared.ended() }
        })
        tokens.append(center.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: nil, queue: .main) { _ in
            DispatchQueue.main.async { Core.shared.engine("failed", ["з'єднання обірвалося"]) }
        })
        tokens.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { note in
            let kind = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt ?? 1
            let options = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
            let resume = kind == AVAudioSession.InterruptionType.ended.rawValue
                && AVAudioSession.InterruptionOptions(rawValue: options).contains(.shouldResume)
            if resume {
                DispatchQueue.main.async { Core.shared.control("play", 0) }
            }
        })
    }

    func playChanged() {
        guard ready else { return }
        engine("playing", [player.timeControlStatus != .paused])
        showInfo()
    }

    func tick(_ seconds: Double) {
        guard ready, seconds.isFinite else { return }
        engine("pos", [seconds])
    }

    func ended() {
        guard ready else { return }
        ready = false
        stay()
        engine("ended", [])
    }

    /// Просимо iOS не присипляти застосунок, доки вантажиться наступний трек.
    private func stay() {
        guard awake == .invalid else { return }
        awake = UIApplication.shared.beginBackgroundTask(withName: "next") {
            DispatchQueue.main.async { Core.shared.letSleep() }
        }
    }

    func letSleep() {
        guard awake != .invalid else { return }
        UIApplication.shared.endBackgroundTask(awake)
        awake = .invalid
    }

    // MARK: - Екран блокування

    private func lockScreen() {
        let center = MPRemoteCommandCenter.shared()
        let simple: [(MPRemoteCommand, String)] = [
            (center.playCommand, "resume"), (center.pauseCommand, "pause"), (center.togglePlayPauseCommand, "toggle"),
            (center.nextTrackCommand, "next"), (center.previousTrackCommand, "prev"),
        ]
        for (command, name) in simple {
            _ = command.addTarget { _ in
                DispatchQueue.main.async { Core.shared.command(name) }
                return .success
            }
        }
        _ = center.changePlaybackPositionCommand.addTarget { event in
            guard let event = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            let to = event.positionTime
            DispatchQueue.main.async { Core.shared.command("seek", "{\"to\":\(to)}") }
            return .success
        }
    }

    func showInfo() {
        guard player.currentItem != nil else {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            return
        }
        let now = player.currentTime().seconds
        info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = now.isFinite ? now : 0
        info[MPNowPlayingInfoPropertyPlaybackRate] = player.timeControlStatus == .paused ? 0 : speed
        info[MPNowPlayingInfoPropertyDefaultPlaybackRate] = speed
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    private func artwork(_ address: String) {
        artFor = address
        guard let url = URL(string: address) else { return }
        URLSession.shared.dataTask(with: url) { data, _, _ in
            guard let data = data, let image = UIImage(data: data) else { return }
            let art = Core.wrap(image)
            DispatchQueue.main.async { Core.shared.setArt(art, address) }
        }.resume()
    }

    func setArt(_ art: MPMediaItemArtwork, _ address: String) {
        guard address == artFor else { return }
        info[MPMediaItemPropertyArtwork] = art
        showInfo()
    }

    nonisolated static func wrap(_ image: UIImage) -> MPMediaItemArtwork {
        MPMediaItemArtwork(boundsSize: image.size) { _ in image }
    }
}

/// Читає звук із файлів: моно, 16 біт, потрібна частота.
enum Sound {
    struct Trouble: Error {
        let text: String
    }

    static func append(_ data: Data, to file: URL, fresh: Bool) throws {
        if fresh || !FileManager.default.fileExists(atPath: file.path) {
            try data.write(to: file)
            return
        }
        let handle = try FileHandle(forWritingTo: file)
        defer { try? handle.close() }
        _ = try handle.seekToEnd()
        try handle.write(contentsOf: data)
    }

    static func pcm(_ file: URL, rate: Int, seconds: Double) async throws -> Data {
        let asset = AVURLAsset(url: file)
        guard let track = try await asset.loadTracks(withMediaType: .audio).first else {
            throw Trouble(text: "У цьому відео немає звуку.")
        }
        let reader = try AVAssetReader(asset: asset)
        reader.timeRange = CMTimeRange(start: .zero, duration: CMTime(seconds: seconds, preferredTimescale: 600))
        let settings: [String: Any] = [
            AVFormatIDKey: Int(kAudioFormatLinearPCM), AVSampleRateKey: rate, AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsNonInterleaved: false,
        ]
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: settings)
        reader.add(output)
        guard reader.startReading() else {
            throw Trouble(text: "Не вдалося прочитати звук із файлу.")
        }
        var all = Data()
        while let buffer = output.copyNextSampleBuffer() {
            guard let block = CMSampleBufferGetDataBuffer(buffer) else { continue }
            let count = CMBlockBufferGetDataLength(block)
            guard count > 0 else { continue }
            var part = [UInt8](repeating: 0, count: count)
            CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: count, destination: &part)
            all.append(contentsOf: part)
        }
        guard all.count > rate else {
            throw Trouble(text: "Не вдалося прочитати звук із файлу.")
        }
        return all
    }

    static func grab(
        _ urls: [URL], _ headers: [String: String], _ ext: String, rate: Int, seconds: Double
    ) async throws -> Data {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "." + ext)
        defer { try? FileManager.default.removeItem(at: file) }
        for (index, url) in urls.enumerated() {
            var request = URLRequest(url: url, timeoutInterval: 25)
            for (name, value) in headers {
                request.setValue(value, forHTTPHeaderField: name)
            }
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard (200 ..< 300).contains(status) else {
                throw Trouble(text: "звук не завантажився")
            }
            try append(data, to: file, fresh: index == 0)
        }
        return try await pcm(file, rate: rate, seconds: seconds)
    }
}
