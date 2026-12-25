// Жива перевірка джерел тим самим кодом, що й у застосунку. Запускається вручну: Actions → Перевірка.
const fs = require('fs'), cp = require('child_process'), path = require('path');
const web = path.join(__dirname, '..', 'app', 'web');
for (const f of ['engine.js', 'listen.js', 'find.js']) (0, eval)(fs.readFileSync(path.join(web, f), 'utf8'));
const mem = {}, out = [];
const host = { read: k => mem[k] || null, write: (k, v) => { mem[k] = v; }, emit() {}, timer: (ms, f) => setTimeout(f, ms),
  fetch: async (url, o = {}) => { try { const r = await fetch(url, { method: o.method || 'GET', headers: o.headers, body: o.body || undefined, signal: AbortSignal.timeout(20000) }); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: String(e) }; } } };
const src = new TapeCore.Direct(host), show = t => t ? `${t.artist} | ${t.title} | ${t.duration}с | ${t.plays}` : 'нічого';
async function step(name, fn) { try { out.push('OK   ' + name + ': ' + await fn()); } catch (e) { out.push('FAIL ' + name + ': ' + String(e && e.message || e).slice(0, 200)); } console.log(out[out.length - 1]); }
async function pcm(track, rate, extra = []) {
  const s = await src.sample(track), file = `/tmp/${track.source}_${track.id}.${s.ext}`;
  if (!fs.existsSync(file)) { const parts = []; for (const u of s.urls) { const r = await fetch(u, { headers: s.headers }); if (!r.ok) throw new Error('потік ' + r.status); parts.push(Buffer.from(await r.arrayBuffer())); } fs.writeFileSync(file, Buffer.concat(parts)); }
  const b = cp.execFileSync('ffmpeg', ['-v', 'error', '-i', file, ...extra, '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1)));
}
(async () => {
  const Q = 'Mr.Kitty After Dark', got = {};
  await step('пошук YouTube, пісні', async () => { got.yt = await src.searchYt(Q, true); return got.yt.length + '; ' + show(got.yt[0]); });
  await step('пошук YouTube, відео slowed', async () => { const l = await src.searchYt(Q + ' slowed reverb', false); return l.length + '; ' + show(l[0]); });
  await step('пошук SoundCloud', async () => { got.sc = await src.searchSc(Q); return got.sc.length + '; ' + show(got.sc[0]); });
  await step('пошук Audius', async () => { got.au = await src.searchAu('after dark'); return got.au.length + '; ' + show(got.au[0]); });
  for (const k of ['yt', 'sc', 'au']) await step('потік ' + k, async () => {
    const s = await src.resolve(got[k][0], true), r = await fetch(s.url, { headers: Object.assign({ Range: 'bytes=0-999' }, s.headers) });
    if (!r.ok) throw new Error('код ' + r.status); return s.quality + ', ' + r.status + ' ' + r.headers.get('content-type'); });
  await step('радіо', async () => { const l = await src.radioYt(got.yt[0].id); return l.length + '; ' + show(l[0]); });
  await step('вайб, нішеве', async () => { const l = await src.vibe([got.yt[0]], 90, []); return l.length + '; ' + l.slice(0, 3).map(show).join(' // '); });
  await step('текст', async () => { const l = await src.lyrics(got.yt[0]); return l.length + ' рядків'; });
  await step('обкладинка альбому', async () => src.cover(got.yt[0], 'album'));
  await step('фото виконавця', async () => src.cover(got.yt[0], 'artist'));
  const modes = q => src.search(q[0], q[1], ['yt', 'sc', 'au']).then(r => r.tracks);
  const identify = clip => TapeFind.identify(clip, '', () => {}, () => false, { ask: s => src.shazam(s.uri, s.samplems), search: (q, m) => modes([q, m]), pcm: t => pcm(t, 8000) });
  const tell = r => `Shazam: ${r.artist} | ${r.title}; ${r.match || 'без збігу'} ${r.speed}×; ` + r.tracks.slice(0, 4).map(t => `[${t.match || '-'}] ${t.source} ${t.artist} | ${t.title}`).join(' // ');
  const aac = ['-ss', '61.3', '-t', '18'];
  const cases = [['оригінал з уривка', async () => (got.sc[0].duration ? [got.yt[0], got.sc[0], got.au[0]] : [])],
    ['ремікс з уривка', async () => (await src.search('Juice WRLD Wasted', 'remix', ['sc', 'yt'])).tracks.slice(0, 3)],
    ['slowed з уривка', async () => (await src.search('Juice WRLD Wasted', 'slowed', ['sc', 'yt'])).tracks.slice(0, 3)]];
  for (const [name, list] of cases) await step(name, async () => {
    let clip, from;
    for (const t of await list()) { try { clip = await pcm(t, 16000, aac); from = t; if (clip.length > 16000 * 10) break; } catch (e) { clip = null; } }
    if (!clip) throw new Error('не вдалося дістати уривок');
    const t0 = Date.now(), r = await identify(clip); return `взяв ${from.source} ${show(from)} → ${tell(r)} (${Math.round((Date.now() - t0) / 1000)} с)`; });
  console.log('::notice title=Джерела::' + out.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A'));
})();
