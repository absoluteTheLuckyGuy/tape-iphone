/* Пісня з відео просто на телефоні: назву дає Shazam, а потрібну версію — порівняння звуку. Та сама логіка, що й на ПК. */
(function (root) {
  'use strict';
  const L = root.Listen, K = root.TapeCore;
  const SPEEDS = [1 / .85, 1 / 1.2, 1 / .8, 1 / .9, 1 / 1.25, 1 / 1.3, 1 / .75, 1 / 1.1, 1 / .95, 1 / 1.15, 1 / .7, 1 / 1.05, 1 / 1.35, 1 / 1.4, 1 / .65];
  const rest = ms => new Promise(r => setTimeout(r, ms));
  function plan(names, hint) {
    const first = [], second = [];
    if (hint) first.push([hint, 'any'], [hint, 'remix']);
    names.slice(0, 2).forEach(n => {
      const title = n.title.replace(/\s*[([](?:feat|ft|with)\b[^)\]]*[)\]]/ig, '').trim(), artist = n.artist.split(/\s*(?:,|&| feat| ft)\s*/)[0];
      const bare = K.baseTitle({ title, artist }), full = artist + ' ' + bare;
      first.push([n.artist + ' ' + title, 'any'], [full, 'remix'], [bare, 'remix'], [full, 'slowed_reverb'], [full, 'sped'], [full, 'slowed'], [full, 'cover']);
      ['mashup', 'edit', 'phonk', 'jersey club', 'hardstyle', 'techno', 'drill', 'lofi', 'bass boosted'].forEach(w => second.push([full + ' ' + w, 'any']));
    });
    return [first, second];
  }
  function weave(lists, seen, limit) {
    const out = [], longest = Math.max(0, ...lists.map(l => l.length));
    for (let i = 0; i < longest; i++) for (const l of lists) {
      const t = l[i];
      if (!t || seen.has(K.key(t)) || out.length >= limit || (t.duration || 180) < 45 || (t.duration || 180) > 900) continue;
      seen.add(K.key(t)); out.push(t);
    }
    return out;
  }
  function sortOut(scored) {
    const value = h => h.score * (h.speed === 1 ? 1 : .85);
    scored = scored.slice().sort((a, b) => value(b[1]) - value(a[1]));
    if (!scored.length) return [[], 1];
    const top = value(scored[0][1]);
    scored = scored.map(([t, h]) => [Object.assign({}, t, { match: value(h) >= .65 * top ? h.level : h.level ? 'near' : '' }), h]);
    if (scored.some(([t, h]) => t.match === 'exact' && h.speed === 1)) scored.forEach(([t, h]) => { if (t.match && h.speed !== 1) t.match = 'near'; });
    const order = { exact: 0, likely: 1, near: 2, '': 3 };
    scored.sort((a, b) => order[a[0].match] - order[b[0].match]);
    const [t, h] = scored[0];
    return [scored.map(s => s[0]), t.match === 'exact' || t.match === 'likely' ? Math.round(1000 / h.speed) / 1000 : 1];
  }
  /** io: ask(відбиток), search(запит, версія), pcm(трек) → Int16Array 8 кГц */
  async function identify(clip, hint, say, stopped, io) {
    const stop = () => { if (stopped()) throw new Error('Скасовано'); };
    const votes = {};
    let errors = 0, factor = 1, trouble = '';
    const listen = async (f, count) => {
      let got = 0;
      for (const w of L.windows(L.scale(clip, f), count)) {
        stop(); await rest(io.pause === undefined ? 350 : io.pause);
        let hit = null;
        try { hit = await io.ask(L.signature(w)); errors = 0; } catch (e) { if (++errors >= 3) throw new Error('Сервіс розпізнавання не відповідає: ' + e.message); }
        if (hit) { got++; (votes[hit.key] = votes[hit.key] || Object.assign({ votes: 0 }, hit)).votes++; }
      }
      return got;
    };
    say('Слухаю відео');
    try {
      if (!await listen(1, 4)) for (const f of SPEEDS) { say('Пробую інші швидкості: ' + (1 / f).toFixed(2) + '×'); if (await listen(f, 1)) { factor = f; await listen(f, 3); break; } }
    } catch (e) { if (stopped()) throw e; trouble = e.message; }
    const names = Object.values(votes).sort((a, b) => b.votes - a.votes);
    if (!names.length && !hint) throw new Error(trouble || 'Не впізнав пісню. Напиши в пошуку виконавця, назву чи кілька слів з неї та спробуй ще раз: тоді порівняю звук відео з тим, що знайдеться.');
    const speeds = [1];
    if (factor !== 1) { const s = names.length ? names[0].skew : 0; [1, 1 + s, 1 - s].forEach(k => { const v = +(factor * k).toFixed(4); if (!speeds.includes(v)) speeds.push(v); }); }
    const keep = 40 * 16000, mid = Math.max(0, (clip.length - keep) >> 1), prints = speeds.map(s => [s, L.print(L.halve(L.scale(clip.subarray(mid, mid + keep), s)))]);
    const seen = new Set(), scored = [];
    const steps = plan(names, hint);
    for (let step = 0; step < 2; step++) {
      stop();
      if (!steps[step].length) continue;
      say(step ? 'Шукаю рідкісні ремікси' : 'Шукаю версії цієї пісні');
      const lists = [];
      for (let i = 0; i < steps[step].length; i += 3) { lists.push(...await Promise.all(steps[step].slice(i, i + 3).map(q => io.search(q[0], q[1]).catch(() => [])))); stop(); }
      const batch = weave(lists, seen, step ? 8 : 14);
      let n = 0;
      const one = async t => {
        let best = { score: 0, speed: 1, level: '' };
        try { const p = L.print(await io.pcm(t)); for (const [speed, c] of prints) { const h = L.compare(c, p); if (h.score > best.score) best = Object.assign({ speed, level: L.level(h) }, h); } } catch (e) { /* цей трек пропускаємо */ }
        scored.push([t, best]); say('Порівнюю звук: ' + ++n + ' з ' + batch.length);
      };
      for (let i = 0; i < batch.length; i += 2) { stop(); await Promise.all(batch.slice(i, i + 2).map(one)); }
      if (scored.some(([, h]) => h.level === 'exact' && h.speed === 1)) break;
    }
    stop();
    const [tracks, speed] = sortOut(scored), top = names[0] || { title: '', artist: '' };
    return { title: top.title, artist: top.artist, speed, tracks: tracks.slice(0, 30), match: tracks.length ? tracks[0].match : '' };
  }
  root.TapeFind = { identify, plan };
})(typeof globalThis !== 'undefined' ? globalThis : this);
