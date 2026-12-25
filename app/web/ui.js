/* Інтерфейс для телефона. Сам нічого не грає: шле команди рушієві й малює його стан. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const LIKES = 'Улюблене', SRC = { yt: 'YouTube Music', sc: 'SoundCloud', au: 'Audius', url: 'Посилання' };
  const MODES = [['any', 'Усе'], ['original', 'Оригінал'], ['remix', 'Ремікси'], ['slowed', 'Slowed'], ['slowed_reverb', 'Slowed + reverb'], ['sped', 'Sped up'],
    ['bass', 'Bass boosted'], ['phonk', 'Phonk'], ['live', 'Наживо'], ['cover', 'Кавери'], ['instrumental', 'Без слів']];
  const SPEEDS = [['Дуже повільно', .75], ['Slowed', .85], ['Звичайна', 1], ['Sped up', 1.18], ['Nightcore', 1.28]];
  const MATCH = { exact: 'точна версія', likely: 'ймовірно ця', near: 'схожий звук' };
  const I = { play: '!M8 5v14l11.500-7z', pause: '!M7 5h3.600v14H7zM13.400 5H17v14h-3.600z', next: '!M5 5.500 14 12l-9 6.500zM15.800 5.500h2.700v13h-2.700z', prev: '!M19 5.500 10 12l9 6.500zM5.500 5.500h2.700v13H5.500z',
    find: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', close: 'M6 6l12 12M18 6L6 18', down: 'M6 9l6 6 6-6', back: 'M15 6l-6 6 6 6', more: '!M5 10.200a1.800 1.800 0 100 3.600 1.800 1.800 0 000-3.600zM12 10.200a1.800 1.800 0 100 3.600 1.800 1.800 0 000-3.600zM19 10.200a1.800 1.800 0 100 3.600 1.800 1.800 0 000-3.600z',
    film: 'M4 6.500A2.500 2.500 0 016.500 4h11A2.500 2.500 0 0120 6.500v11a2.500 2.500 0 01-2.500 2.500h-11A2.500 2.500 0 014 17.500zM10 16.300V9l5.500-1.200v7M10 16.300a1.600 1.600 0 11-3.200 0 1.600 1.600 0 013.200 0zM15.500 14.800a1.600 1.600 0 11-3.200 0 1.600 1.600 0 013.200 0z',
    heart: 'M12 19.500S4 14.800 4 9.300A4.300 4.300 0 0112 7.200 4.300 4.300 0 0120 9.300c0 5.500-8 10.200-8 10.200z', full: '!M12 20S3.500 15 3.500 9.200A4.700 4.700 0 0112 6.500a4.700 4.700 0 018.500 2.700C20.500 15 12 20 12 20z',
    shuffle: 'M4 7h2.500c4.500 0 6 10 10.500 10h3M4 17h2.500c1.500 0 2.600-1.100 3.500-2.600M13 9.600C14 8 15.200 7 17 7h3M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500', repeat: 'M17 3.500L20 6.500l-3 3M4 11.500v-1a4 4 0 014-4h12M7 20.500l-3-3 3-3M20 12.500v1a4 4 0 01-4 4H4',
    words: 'M5 6h14M5 11h9M5 16h12', list: 'M4 6.500h16M4 12h16M4 17.500h9', queue: 'M4 6h16M4 11h16M4 16h8M15.500 13.500v6l5-3z', library: 'M5 4v16M9.500 4v16M14 4.500l5.500 15', plus: 'M12 5v14M5 12h14', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400zM9 14.800a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400z',
    bin: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12', wave: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3', photo: 'M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 16l4.500-4.500 4 4L15 13l5 4.500M15 9.500h.01', clock: 'M12 20a8 8 0 100-16 8 8 0 000 16zM12 8v4.500l3 1.500', edit: 'M5 19l1-4L16 5l3 3L9 18z', user: 'M12 12a3.800 3.800 0 100-7.600 3.800 3.800 0 000 7.600zM5 20c.6-3.600 3.400-5.500 7-5.500s6.400 1.900 7 5.500', link: 'M10 14a4 4 0 005.700 0l3-3A4 4 0 0013 5.300l-1 1M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1' };
  const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), d = I[n];
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (d[0] === '!') s.setAttribute('class', 'f'); p.setAttribute('d', d.replace(/^!/, '')); s.append(p); return s; };
  const put = (el, n, label) => { el.replaceChildren(icon(n)); if (label) el.setAttribute('aria-label', label); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (cls, text, act, pic) => { const b = el('button', cls); b.type = 'button'; if (pic) b.append(icon(pic)); if (text !== undefined) b.append(pic ? el('span', '', text) : text); b.onclick = act; return b; };
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); return (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
  const key = t => t.source + ':' + t.id;
  const times = v => String(Math.round(v * 100) / 100).replace('.', ',') + '×';

  let st = { set: {}, track: null }, mode = 'any', found = [], vibeOn = false, heard = null, lib = { likes: [], playlists: [], art: {} }, openList = null, posAt = 0, rev = -1, lines = [], linesFor = '', timer = 0;
  const call = (cmd, args) => window.appCall(cmd, args).catch(e => { note(e.message || String(e)); throw e; });
  const go = (cmd, args) => call(cmd, args).catch(() => {});
  function note(text) { $('note').textContent = text; $('note').classList.add('open'); clearTimeout(timer); timer = setTimeout(() => $('note').classList.remove('open'), 2800); }

  /* обкладинки */
  const link = ref => !ref ? '' : ref.startsWith('file:') ? '/art?f=' + encodeURIComponent(ref.slice(5)) + '&k=' + encodeURIComponent(window.appKey()) : ref;
  const cover = t => link((lib.art || {})[key(t)] || t.thumb);
  const listCover = p => link((lib.art || {})['list:' + p.name]) || (p.tracks[0] ? cover(p.tracks[0]) : '');
  function paint(e, url, stub) { e.style.backgroundImage = url ? 'url("' + url.replace(/["\\\n]/g, '') + '")' : ''; e.replaceChildren(...(url ? [] : [icon(stub || 'wave')])); }
  let photoFor = null;
  function setArt(k, change) { return call('op', Object.assign({ op: 'art', key: k }, change)).then(async () => { shown = ''; await loadLib(); state(st); if (found.length) drawFound(''); }).catch(() => {}); }
  function artMenu(k, title, track) {
    const items = [['Вибрати своє фото', () => { photoFor = k; $('pick-photo').value = ''; $('pick-photo').click(); }, 'photo']];
    const seek = kind => async () => { note('Шукаю…'); try { const r = await call('cover', { track, kind }); await setArt(k, { ref: r.url || r }); note('Обкладинку змінено'); } catch (e) { /* уже показано */ } };
    if (track) items.push(['Знайти обкладинку альбому', seek('album'), 'find'], ['Взяти фото виконавця', seek('artist'), 'user']);
    if ((lib.art || {})[k]) items.push(['Повернути звичайну', () => setArt(k, {}), 'close']);
    sheet(title, items);
  }
  $('pick-photo').onchange = () => {
    const f = $('pick-photo').files[0], im = new Image();
    if (!f) return;
    const url = URL.createObjectURL(f);
    im.onerror = () => { URL.revokeObjectURL(url); note('Не вдалося відкрити це фото.'); };
    im.onload = () => {   // квадрат по центру, 600 на 600
      const c = document.createElement('canvas'), side = Math.min(im.naturalWidth, im.naturalHeight);
      c.width = c.height = 600;
      c.getContext('2d').drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, 600, 600);
      URL.revokeObjectURL(url);
      setArt(photoFor, { data: c.toDataURL('image/jpeg', .86) }).then(() => note('Обкладинку змінено'));
    };
    im.src = url;
  };

  /* рядки й меню */
  function row(t, now, play, menu) {
    const r = el('div', 'row' + (now ? ' now' : '')), b = button('', undefined, play), art = el('span', 'art'), n = el('span', 'names'), sub = el('span');
    paint(art, cover(t));
    n.append(el('b', '', t.title));
    if (t.match) sub.append(el('i', '', MATCH[t.match]), ', ');
    sub.append([t.artist, SRC[t.source], t.duration ? clock(t.duration) : ''].filter(Boolean).join(', '));
    n.append(sub); b.append(art, n);
    const m = button('more', undefined, menu); put(m, 'more', 'Дії з треком ' + t.title);
    r.append(b, m);
    r.oncontextmenu = e => { e.preventDefault(); menu(); };
    return r;
  }
  function sheet(title, items) {
    const box = $('sheet').firstElementChild;
    box.replaceChildren(el('h2', '', title), ...items.map(([text, act, pic]) => button('item', text, () => { closeSheet(); act(); }, pic)));
    $('sheet').hidden = false; box.scrollTop = 0;
  }
  function ask(title, value, ok, action) {
    const box = $('sheet').firstElementChild, f = el('form'), i = el('input');
    i.value = value; i.setAttribute('aria-label', title);
    f.append(i, el('button', 'btn main', action || 'Зберегти'));
    f.onsubmit = e => { e.preventDefault(); const v = i.value.trim(); closeSheet(); if (v) ok(v); };
    box.replaceChildren(el('h2', '', title), f);
    $('sheet').hidden = false; i.focus(); i.select();
  }
  const closeSheet = () => { $('sheet').hidden = true; };
  $('sheet').onclick = e => { if (e.target === $('sheet')) closeSheet(); };
  function check(text, on, act) { const b = button('check', undefined, () => { const v = b.getAttribute('aria-checked') !== 'true'; if (act(v) !== false) b.setAttribute('aria-checked', v); }); b.append(el('span', '', text)); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', !!on); return b; }
  function settings() {
    const box = $('sheet').firstElementChild;
    box.replaceChildren(el('h2', '', 'Де шукати'), ...['yt', 'sc', 'au'].map(s => check(SRC[s], st.set.sources.includes(s), on => {
      const next = on ? st.set.sources.concat(s) : st.set.sources.filter(x => x !== s);
      if (!next.length) { note('Залиш хоча б одне джерело.'); return false; }
      go('set', { sources: next }); return true; })), el('h2', '', 'Відтворення'),
    check('Радіо: схожі треки в кінці черги', st.set.radio, on => { go('set', { radio: on }); }), check('Не змінювати голос разом зі швидкістю', st.set.keepPitch, on => { go('set', { keepPitch: on }); }));
    box.children[4].style.paddingTop = '18px';
    $('sheet').hidden = false;
  }
  function toPlaylist(tracks) {
    sheet(tracks.length === 1 ? tracks[0].title : 'Додати: ' + plural(tracks.length), [['Новий плейлист', () => ask('Назва плейлиста', '', async name => { const n = await call('op', { op: 'new', name, tracks }); note('Створено «' + n + '»'); loadLib(); }), 'plus'],
      ...lib.playlists.map(p => [p.name, async () => { await call('op', { op: 'add', name: p.name, tracks }); note('Додано в «' + p.name + '»'); loadLib(); }, 'list'])]);
  }
  function menu(t, extra) {
    const liked = lib.likes.some(x => key(x) === key(t));
    sheet(t.title, [['Грати далі', () => { go('add', { tracks: [t], next: true }); note('Заграє наступним'); }, 'play'], ['Додати в чергу', () => { go('add', { tracks: [t] }); note('Додано в чергу'); }, 'queue'],
      [liked ? 'Прибрати з улюбленого' : 'В улюблене', async () => { await call('like', { track: t }); loadLib(); }, liked ? 'full' : 'heart'], ['Додати в плейлист', () => toPlaylist([t]), 'plus'],
      ['Схоже за вайбом', () => vibe([t], t.title), 'wave'], ['Інші версії', () => sheet('Яку версію шукати', MODES.slice(1).map(([m, name]) => [name, async () => {
        mode = m; drawModes(); $('q').value = await call('base', { track: t }); closePlayer(); tab('search'); search(); }])), 'find'], ['Змінити обкладинку', () => artMenu(key(t), 'Обкладинка', t), 'photo'], ...(extra || [])]);
  }

  /* пошук */
  function drawModes() { $('modes').replaceChildren(...MODES.map(([m, name]) => { const b = button('chip', name, () => { mode = m; drawModes(); if ($('q').value.trim()) search(); }); b.setAttribute('aria-pressed', m === mode); return b; })); const on = $('modes').querySelector('[aria-pressed=true]'); if (on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  let searchId = 0;
  function say(text) { $('results').replaceChildren(el('p', 'empty', text)); }
  function chrome(modes, tools) { $('modes').hidden = !modes; $('found').hidden = !tools; $('wipe').hidden = !$('q').value && !found.length && modes; }
  async function search() {
    const query = $('q').value.trim(), id = ++searchId;
    if (!query) return;
    $('q').blur(); vibeOn = false; heard = null; found = []; chrome(true, false); $('wipe').hidden = false; say('Шукаю…');
    try {
      const r = await call('search', { query, mode });
      if (id !== searchId) return;
      found = r.tracks;
      if (r.failed.length) note('Не відповіли: ' + r.failed.join(', '));
      const isLink = /^https?:/.test(query);
      if (!isLink) { const recent = [query].concat((st.set.recent || []).filter(x => x.toLowerCase() !== query.toLowerCase())).slice(0, 8); go('set', { recent }); }
      if (isLink && found.length > 1) tools('', 'За посиланням ' + plural(found.length));
      drawFound('Нічого не знайшлося. Спробуй іншу версію або коротший запит.');
    } catch (e) { if (id === searchId) say(e.message); }
  }
  function drawFound(empty) {
    if (!found.length) return say(empty);
    $('results').replaceChildren(...found.map(t => row(t, st.track && key(st.track) === key(t), () => go('play', { track: t }), () => menu(t))));
  }
  function tools(title, text, slider, actions) {
    const f = $('found'), p = el('p', '');
    if (title) p.append(el('b', '', title));
    p.append(text || '');
    f.replaceChildren(p, ...(slider ? [slider] : []), ...(actions || [button('btn main', 'Грати все', () => go('playlist', { tracks: found })), button('btn', 'У чергу', () => { go('add', { tracks: found }); note('Додано в чергу: ' + found.length); }), button('btn', 'У плейлист', () => toPlaylist(found))]));
    f.hidden = false;
  }
  let niche = 50;
  async function vibe(seeds, name) {
    if (!seeds.length) return note('Спершу додай сюди хоча б один трек.');
    closePlayer(); tab('search');
    const id = ++searchId;
    vibeOn = true; heard = null; $('q').value = ''; chrome(false, false); $('wipe').hidden = false; say('Підбираю схоже…');
    const box = el('label', 'range'), r = el('input');
    r.type = 'range'; r.min = 0; r.max = 100; r.step = 10; r.value = niche; r.setAttribute('aria-label', 'Від популярного до нішевого');
    r.onchange = () => { niche = +r.value; vibe(seeds, name); };
    box.append(el('span', '', 'Популярне'), r, el('span', '', 'Нішеве'));
    try {
      found = (await call('vibe', { seeds, niche })).tracks;
      if (id !== searchId) return;
      tools('Схоже за вайбом', name, box);
      drawFound('Схожого не знайшлося. Посунь повзунок або спробуй інший трек.');
    } catch (e) { if (id === searchId) say(e.message); }
  }
  function reset() { searchId++; found = []; vibeOn = false; heard = null; $('q').value = ''; chrome(true, false); $('wipe').hidden = true; welcome(); }
  function welcome() {
    const box = el('div'), f = button('film', undefined, () => pickFilm()), a = el('span'), b = el('span');
    a.append(icon('film')); b.append(el('b', '', 'Знайти пісню з відео'), el('small', '', 'Обери MP4 чи інше відео. Знайду саме ту версію, що в ньому звучить: ремікс, slowed чи кавер.'));
    f.append(a, b); box.append(f);
    const recent = st.set.recent || [];
    if (recent.length) {
      const l = el('div', 'label', 'Нещодавно шукав'); l.append(button('', 'Очистити', () => { st.set.recent = []; go('set', { recent: [] }); welcome(); })); box.append(l);
      recent.forEach(q => box.append(button('line', q, () => { $('q').value = q; search(); }, 'clock')));
    }
    $('results').replaceChildren(box);
  }
  $('form').onsubmit = e => { e.preventDefault(); search(); };
  $('q').oninput = () => { $('wipe').hidden = !$('q').value; if (!$('q').value && !vibeOn) reset(); };
  $('wipe').onclick = reset;

  /* пісня з відео */
  function pickFilm() { $('pick-film').value = ''; $('pick-film').click(); }
  $('film').onclick = pickFilm;
  $('pick-film').onchange = async () => {
    const f = $('pick-film').files[0], hint = /^https?:/.test($('q').value) ? '' : $('q').value.trim(), id = ++searchId;
    if (!f) return;
    tab('search'); found = []; chrome(false, false); $('wipe').hidden = true;
    const box = el('div', 'work'), p = el('div', 'pulse'), status = el('p', '', 'Готую файл');
    for (let i = 0; i < 5; i++) p.append(el('i'));
    box.append(p, el('b', '', 'Шукаю пісню з відео'), status, button('btn', 'Скасувати', () => { window.appFindCancel(); searchId++; reset(); }));
    $('results').replaceChildren(box);
    try {
      const r = await window.appFind(f, hint, text => { status.textContent = text; });
      if (id !== searchId) return;
      found = r.tracks; heard = r; $('wipe').hidden = false;
      const best = found[0], name = r.title ? [r.artist, r.title].filter(Boolean).join(', ') : '';
      if (!best || !r.match) { tools(name || 'Точної версії не знайшов', name ? 'Пісню впізнав, але жоден запис не збігається з відео за звуком. Ось що є за назвою.' : 'Жоден результат не збігається з відео за звуком.', null, []); drawFound('Спробуй довший уривок або додай підказку в пошук.'); return; }
      const slow = Math.abs(r.speed - 1) > .015, act = [button('btn main', slow ? 'Грати як у відео, ' + times(r.speed) : 'Грати', async () => { await call('set', { speed: slow ? r.speed : 1 }); go('play', { track: best }); })];
      if (r.match !== 'near') act.push(button('btn', 'Схоже за вайбом', () => vibe([best], best.title)));
      const text = { exact: slow ? 'Той самий запис, у відео його змінили до ' + times(r.speed) + '.' : 'Звук збігається: це саме та версія, що у відео.', likely: 'Схоже, що це вона, але у відео щось заважає звуку.', near: 'Пісня та сама, але саме цієї версії не знайшов. Найближче за звуком нижче.' }[r.match];
      tools(r.match === 'near' ? name || best.title : best.title, text, null, act);
      drawFound('');
    } catch (e) { if (id === searchId) { say(e.message); $('modes').hidden = false; $('wipe').hidden = false; } }
  };

  /* медіатека */
  async function loadLib() { try { lib = Object.assign({ art: {} }, await call('library', {})); } catch (e) { return; } drawLib(); }
  const listOf = name => name === LIKES ? lib.likes : (lib.playlists.find(p => p.name === name) || { tracks: [] }).tracks;
  const plural = n => n % 10 === 1 && n % 100 !== 11 ? n + ' трек' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? n + ' треки' : n + ' треків';
  function headIcon(pic, label, act) { const b = button('icon', undefined, act); put(b, pic, label); return b; }
  function drawLib() {
    const head = $('lib-head'), bar = $('lib-tools'), list = $('lib-list');
    if (openList === null) {
      head.replaceChildren(el('h1', '', 'Медіатека'), headIcon('plus', 'Додати плейлист', () => sheet('Новий плейлист', [['Порожній', () => ask('Назва плейлиста', '', async name => { await call('op', { op: 'new', name }); loadLib(); }), 'plus'], ['За посиланням YouTube або SoundCloud', () => ask('Посилання на плейлист', '', bring, 'Додати'), 'link']])), headIcon('gear', 'Налаштування', settings));
      bar.hidden = true;
      list.replaceChildren(...[{ name: LIKES, tracks: lib.likes }, ...lib.playlists].map(p => {
        const r = el('div', 'row'), b = button('', undefined, () => { openList = p.name; drawLib(); list.scrollTop = 0; }), art = el('span', 'art'), n = el('span', 'names');
        paint(art, listCover(p), p.name === LIKES ? 'heart' : 'list');
        n.append(el('b', '', p.name), el('span', '', plural(p.tracks.length))); b.append(art, n); r.append(b); return r; }));
      return;
    }
    const tracks = listOf(openList), back = headIcon('back', 'Назад', () => { openList = null; drawLib(); }), k = 'list:' + openList;
    back.style.marginLeft = '-12px'; bar.hidden = false;
    const items = [['Змінити обкладинку', () => artMenu(k, 'Обкладинка плейлиста'), 'photo']];
    if (openList !== LIKES) items.push(['Перейменувати', () => ask('Нова назва', openList, async to => { openList = await call('op', { op: 'rename', name: openList, to }); loadLib(); }), 'edit'],
      ['Видалити плейлист', () => sheet('Видалити «' + openList + '»?', [['Так, видалити', async () => { await call('op', { op: 'delete', name: openList }); openList = null; loadLib(); }, 'bin'], ['Ні, залишити', () => {}, 'back']]), 'bin']);
    head.replaceChildren(back, el('h1', '', openList), headIcon('more', 'Дії з плейлистом', () => sheet(openList, items)));
    bar.replaceChildren(button('btn main', 'Грати', () => tracks.length && go('playlist', { tracks })), button('btn', 'Схоже за вайбом', () => vibe(tracks, openList)));
    list.replaceChildren(...(tracks.length ? tracks.map((t, i) => row(t, st.track && key(st.track) === key(t), () => go('playlist', { tracks, start: i }), () => menu(t, openList === LIKES ? [] : [['Прибрати з плейлиста', async () => { await call('op', { op: 'remove', name: openList, key: key(t) }); loadLib(); }, 'close']])))
      : [el('p', 'empty', openList === LIKES ? 'Тут будуть треки, які ти позначиш серцем.' : 'Плейлист порожній. Додай треки через меню біля кожного треку.')]));
  }
  async function bring(url) {
    if (!/^https?:/.test(url)) return note('Це не схоже на посилання.');
    note('Забираю плейлист…');
    try { const { tracks } = await call('search', { query: url, mode: 'any' }); if (!tracks.length) return note('За посиланням немає треків.');
      ask('Знайдено: ' + plural(tracks.length) + '. Як назвати?', '', async name => { openList = await call('op', { op: 'new', name, tracks }); loadLib(); }); } catch (e) { /* помилку вже показано */ }
  }

  /* черга */
  async function drawQueue() {
    const { tracks, index } = await call('queue', {});
    $('queue').replaceChildren(...(tracks.length ? tracks.map((t, i) => row(t, i === index, () => go('jump', { index: i }), () => menu(t, [['Прибрати з черги', () => go('remove', { index: i }), 'close']]))) : [el('p', 'empty', 'Черга порожня. Знайди трек і додай його через меню.')]));
    const now = $('queue').children[index]; if (now && now.scrollIntoView && index > 3) now.scrollIntoView({ block: 'center' });
  }
  $('shuffle').onclick = $('p-shuffle').onclick = () => { go('shuffle'); note('Чергу перемішано'); };
  $('clear').onclick = () => { go('clear'); note('Далі в черзі порожньо'); };

  /* плеєр */
  const closePlayer = () => { $('player').classList.remove('open'); $('player').style.transform = ''; };
  const openPlayer = () => { $('player').classList.add('open'); draw(); };
  $('open').onclick = openPlayer; $('close').onclick = closePlayer;
  function swipe(node, done, follow) {
    let y = 0, x = 0, on = false;
    node.addEventListener('pointerdown', e => { on = !e.target.closest('#seek,#words'); y = e.clientY; x = e.clientX; });
    node.addEventListener('pointermove', e => { if (on && follow && e.clientY - y > 12) node.style.cssText = 'transition:none;transform:translateY(' + (e.clientY - y) + 'px)'; });
    const up = e => { if (!on) return; on = false; node.style.cssText = ''; done(e.clientX - x, e.clientY - y); };
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', () => { on = false; node.style.cssText = ''; });
  }
  swipe($('player'), (dx, dy) => { if (dy > 110 && Math.abs(dx) < dy) closePlayer(); else if (Math.abs(dx) > 90 && Math.abs(dy) < 60) go(dx < 0 ? 'next' : 'prev'); }, true);
  $('bar').style.touchAction = 'none';
  swipe($('bar'), (dx, dy) => { if (dy < -30) openPlayer(); else if (dx < -60) go('next'); else if (dx > 60) go('prev'); });
  document.querySelectorAll('.toggle').forEach(b => { b.onclick = () => go('toggle'); });
  document.querySelectorAll('.skip').forEach(b => { put(b, 'next'); b.onclick = () => go('next'); });
  [['close', 'down'], ['p-words', 'words'], ['p-more', 'more'], ['p-prev', 'prev'], ['p-shuffle', 'shuffle'], ['p-queue', 'queue'], ['film', 'film'], ['wipe', 'close'], ['shuffle', 'shuffle'], ['clear', 'bin'], ['i-find', 'find']].forEach(([a, b]) => put($(a), b));
  document.querySelectorAll('nav button').forEach(b => b.prepend(icon({ search: 'find', library: 'library', queue: 'queue' }[b.dataset.tab])));
  $('p-prev').onclick = () => go('prev');
  $('p-queue').onclick = () => { closePlayer(); tab('queue'); };
  $('p-like').onclick = async () => { await call('like', {}); loadLib(); };
  $('p-more').onclick = () => st.track && menu(st.track);
  $('p-repeat').onclick = () => { const o = ['off', 'all', 'one'], n = o[(o.indexOf(st.set.repeat) + 1) % 3]; go('set', { repeat: n }); note({ off: 'Повтор вимкнено', all: 'Повторюю чергу', one: 'Повторюю трек' }[n]); };
  $('p-speed').onclick = () => {
    const box = $('sheet').firstElementChild, r = el('input'), v = el('span', '', times(st.set.speed)), l = el('label', 'range'), chips = el('div', 'chips');
    r.type = 'range'; r.min = 60; r.max = 140; r.step = 1; r.value = Math.round(st.set.speed * 100); r.setAttribute('aria-label', 'Швидкість');
    const set = s => { v.textContent = times(s); r.value = Math.round(s * 100); mark(s); go('set', { speed: s }); };
    const mark = s => [...chips.children].forEach((c, i) => c.setAttribute('aria-pressed', SPEEDS[i][1] === s));
    r.oninput = () => { v.textContent = times(r.value / 100); mark(r.value / 100); }; r.onchange = () => set(r.value / 100);
    chips.append(...SPEEDS.map(([n, s]) => button('chip', n, () => set(s)))); mark(st.set.speed);
    l.style.padding = '4px 20px 0'; l.append(el('span', '', 'Повільніше'), r, el('span', '', 'Швидше'));
    const h = el('h2', '', 'Швидкість '); h.append(v); box.replaceChildren(h, chips, l); $('sheet').hidden = false;
  };
  $('p-words').onclick = () => { const w = $('words'), on = w.hidden; w.hidden = !on; $('cover').style.visibility = on ? 'hidden' : ''; $('p-words').classList.toggle('on', on); $('p-words').setAttribute('aria-pressed', on); if (on) loadWords(); };
  async function loadWords() {
    if (!st.track || linesFor === key(st.track)) return;
    const mine = linesFor = key(st.track); lines = [];
    $('words').replaceChildren(el('p', '', 'Шукаю текст…'));
    let got = [];
    try { got = (await window.appCall('lyrics', {})).lines; } catch (e) { /* покажемо, що тексту немає */ }
    if (mine !== linesFor) return;
    lines = got;
    $('words').replaceChildren(...(lines.length ? lines.map(l => { const p = el('p', '', l[1] || '♪'); p.onclick = () => go('seek', { to: l[0] }); return p; }) : [el('p', '', 'Синхронного тексту для цього треку немає.')]));
    $('words').scrollTop = 0; lineNow = -1;
  }
  let lineNow = -1, drag = null;
  function pos() { return st.playing ? Math.min(st.pos + (Date.now() - posAt) / 1000 * (st.set.speed || 1), st.duration || 1e9) : st.pos || 0; }
  const seek = $('seek');
  function draw() {
    const p = drag === null ? pos() : drag, d = st.duration || 0, part = d ? Math.min(100, 100 * p / d) + '%' : '0%';
    $('bar').querySelector('.run').style.width = part;
    if (!$('player').classList.contains('open')) return;
    seek.children[0].style.width = seek.children[1].style.left = part;
    $('t-now').textContent = clock(p); $('t-all').textContent = clock(d);
    seek.setAttribute('aria-valuemax', Math.round(d)); seek.setAttribute('aria-valuenow', Math.round(p)); seek.setAttribute('aria-valuetext', clock(p));
    if (!$('words').hidden && lines.length) {
      let i = lines.length - 1; while (i >= 0 && lines[i][0] > p + .2) i--;
      if (i !== lineNow) { const k = $('words').children; if (k[lineNow]) k[lineNow].classList.remove('on'); lineNow = i; if (k[i]) { k[i].classList.add('on'); $('words').scrollTo({ top: k[i].offsetTop - $('words').clientHeight / 2.4, behavior: 'smooth' }); } }
    }
  }
  const at = e => { const b = seek.getBoundingClientRect(); return st.duration * Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); };
  seek.onpointerdown = e => { if (st.duration) { seek.setPointerCapture(e.pointerId); seek.classList.add('drag'); drag = at(e); draw(); } };
  seek.onpointermove = e => { if (drag !== null) { drag = at(e); draw(); } };
  const drop = () => { drag = null; seek.classList.remove('drag'); };
  seek.onpointerup = () => { if (drag !== null) { st.pos = drag; posAt = Date.now(); go('seek', { to: drag }); drop(); draw(); } };
  seek.onpointercancel = drop;
  seek.onkeydown = e => { const by = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (by) go('seek', { to: Math.max(0, pos() + by) }); };
  setInterval(() => { if (st.playing && !document.hidden) draw(); }, 250);

  function tint(url) {   // від обкладинки беремо лише відтінок, приглушений
    const set = (h, s) => { document.documentElement.style.setProperty('--h', h); document.documentElement.style.setProperty('--s', s + '%'); };
    if (!url) return set(215, 38);
    const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer';
    im.onerror = () => set(215, 38);
    im.onload = () => { try {
      const c = document.createElement('canvas'); c.width = c.height = 20; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 20, 20);
      const d = x.getImageData(0, 0, 20, 20).data, b = {};
      for (let i = 0; i < d.length; i += 4) { const R = d[i], G = d[i + 1], B = d[i + 2], M = Math.max(R, G, B), m = Math.min(R, G, B), D = M - m; if (!M || D / 255 < .12) continue;
        let h = M === R ? (G - B) / D : M === G ? 2 + (B - R) / D : 4 + (R - G) / D; h = (h * 60 + 360) % 360; const k = b[Math.floor(h / 24)] = b[Math.floor(h / 24)] || [0, 0, 0], w = D / 255; k[0] += w; k[1] += w * h; k[2] += w * D / M; }
      const top = Object.values(b).sort((p, q) => q[0] - p[0])[0];
      top ? set(Math.round(top[1] / top[0]), Math.round(100 * Math.min(.48, Math.max(.28, top[2] / top[0])))) : set(215, 8);
    } catch (e) { set(215, 38); } };
    im.src = url;
  }
  let shown = '';
  function state(s) {
    st = s; posAt = Date.now();
    const t = s.track, k = t ? key(t) : '';
    $('bar').hidden = !t;
    if (t && k !== shown) {
      shown = k; const c = cover(t); paint($('open').querySelector('.art'), c); paint($('cover'), c); tint(c);
      $('open').querySelector('b').textContent = $('p-title').textContent = t.title; $('p-artist').textContent = t.artist || '';
      if (!$('words').hidden) loadWords();
      if (found.length && $('results').querySelector('.row')) drawFound('');
      drawLib();
    }
    if (!t) { shown = ''; closePlayer(); }
    const info = !t ? '' : s.loading ? 'Завантажую…' : [SRC[t.source], s.quality].filter(Boolean).join(', ');
    $('p-info').textContent = info; $('open').querySelector('.names span').textContent = t ? (s.loading ? info : t.artist || info) : '';
    const on = s.playing || s.loading;
    document.querySelectorAll('.toggle').forEach(b => put(b, on ? 'pause' : 'play', on ? 'Пауза' : 'Грати'));
    put($('p-like'), s.liked ? 'full' : 'heart', s.liked ? 'Прибрати з улюбленого' : 'В улюблене'); $('p-like').classList.toggle('on', s.liked);
    put($('p-repeat'), 'repeat', { off: 'Повтор вимкнено', all: 'Повторюю чергу', one: 'Повторюю трек' }[s.set.repeat]); $('p-repeat').classList.toggle('on', s.set.repeat !== 'off');
    if (s.set.repeat === 'one') $('p-repeat').append(Object.assign(el('small', '', '1'), { style: 'position:absolute;font-weight:700;font-size:10px' }));
    $('p-speed').textContent = times(s.set.speed || 1); $('p-speed').classList.toggle('on', s.set.speed !== 1);
    if (rev !== s.rev && !$('s-queue').hidden) { rev = s.rev; drawQueue().catch(() => {}); }
    draw();
  }
  function tab(name) {
    document.querySelectorAll('nav button').forEach(b => { b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    ['search', 'library', 'queue'].forEach(n => { $('s-' + n).hidden = n !== name; });
    if (name === 'library') loadLib();
    if (name === 'queue') { rev = st.rev; drawQueue().catch(() => {}); }
  }
  document.querySelectorAll('nav button').forEach(b => { b.onclick = () => { const n = b.dataset.tab; if (n === 'library' && !$('s-library').hidden) openList = null; if (n === 'search' && !$('s-search').hidden) $('results').scrollTop = 0; tab(n); }; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { go('state').then(s => s && state(s)); draw(); } });
  window.app = { receive(m) {
    if (m.type === 'state') state(m.data);
    if (m.type === 'pos') { st.pos = m.data; posAt = Date.now(); }
    if (m.type === 'note') note(m.data);
  } };
  drawModes();
  call('state').then(s => { state(s); welcome(); loadLib(); }).catch(() => {});
})();
