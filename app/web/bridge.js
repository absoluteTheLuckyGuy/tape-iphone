/* Сторінка застосунку: рушій працює окремо, щоб не засинати разом з екраном. Тут передача команд і робота з файлами. */
(function () {
  'use strict';
  let n = 0, stopped = false;
  const wait = {};
  const post = (to, body) => new Promise((ok, no) => { wait[++n] = [ok, no]; window.webkit.messageHandlers[to].postMessage(Object.assign({ id: n }, body)); });
  window.appCall = (cmd, args) => post('engine', { cmd, args: JSON.stringify(args || {}) });
  window.appKey = () => '';
  window.appReply = r => { const w = wait[r.id]; delete wait[r.id]; if (w) r.error ? w[1](new Error(r.error)) : w[0](r.result); };
  const files = (cmd, args) => post('files', { cmd, args: JSON.stringify(args) });
  const samples = text => { const s = atob(text), b = new Uint8Array(s.length & ~1); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return new Int16Array(b.buffer); };
  function encode(buffer) { const b = new Uint8Array(buffer); let s = ''; for (let i = 0; i < b.length; i += 8190) s += String.fromCharCode.apply(null, b.subarray(i, i + 8190)); return btoa(s); }
  window.appFind = async (file, hint, say) => {
    stopped = false;
    const ext = (/\.(\w{2,4})$/.exec(file.name || '') || [0, 'mp4'])[1].toLowerCase(), step = 3 << 18;
    for (let at = 0; at < file.size; at += step) {
      if (stopped) throw new Error('Скасовано');
      await files('chunk', { ext, first: at === 0, data: encode(await file.slice(at, at + step).arrayBuffer()) });
      say('Читаю відео: ' + Math.min(100, Math.round(100 * (at + step) / file.size)) + '%');
    }
    const clip = samples(await files('clip', { ext, rate: 16000, seconds: 600 }));
    return TapeFind.identify(clip, hint, say, () => stopped, {
      ask: s => window.appCall('shazam', s),
      search: async (query, mode) => (await window.appCall('search', { query, mode })).tracks,
      pcm: async track => samples(await files('grab', Object.assign({ rate: 8000, seconds: 480 }, await window.appCall('sample', { track })))),
    });
  };
  window.appFindCancel = () => { stopped = true; };
})();
