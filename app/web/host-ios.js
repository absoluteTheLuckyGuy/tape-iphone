/* Виконується в JavaScriptCore поруч зі Swift: з'єднує рушій із програвачем iOS. */
var core = (function () {
  'use strict';
  let n = 0;
  const net = {}, timers = {};
  const host = {
    fetch: (url, o) => new Promise(ok => { const id = ++n; net[id] = ok; nativeFetch(id, url, (o && o.method) || 'GET', JSON.stringify((o && o.headers) || {}), (o && o.body) || ''); }),
    read: k => nativeRead(k) || null,
    write: (k, v) => nativeWrite(k, v),
    emit: (type, data) => nativeEmit(JSON.stringify({ type, data })),
    timer: (ms, fn) => { const id = ++n; timers[id] = fn; nativeTimer(id, ms); },
    load: x => nativeLoad(JSON.stringify(x)),
    play: () => nativeControl('play', 0), pause: () => nativeControl('pause', 0),
    seek: s => nativeControl('seek', s), stop: () => nativeControl('stop', 0), hold: () => nativeControl('hold', 0),
    rate: (v, keep) => nativeRate(v, !!keep),
  };
  const engine = new TapeEngine(host, 'direct');
  return {
    call(id, cmd, args) {
      let job;
      try { job = Promise.resolve(engine.handle(cmd, JSON.parse(args))); } catch (e) { job = Promise.reject(e); }
      job.then(result => nativeReply(JSON.stringify({ id, result: result === undefined ? null : result })),
        e => nativeReply(JSON.stringify({ id, error: String((e && e.message) || e) })));
    },
    fetched(id, status, text) { const f = net[id]; delete net[id]; if (f) f({ status, text }); },
    fire(id) { const f = timers[id]; delete timers[id]; if (f) f(); },
    loaded: () => engine.onLoaded(), playing: on => engine.onPlaying(on), pos: s => engine.onPos(s),
    ended: () => engine.onEnded(), failed: why => engine.onError(why),
  };
})();
