/* Рушій плеєра для телефона: черга, пошук, радіо, бібліотека. Екрана не торкається.
   mode 'pc'     — музику й пошук дає плеєр на ПК;
   mode 'direct' — застосунок на iPhone сам ходить до YouTube, SoundCloud та Audius. */
(function (root) {
  'use strict';
  const LIKES = 'Улюблене';
  const PATTERNS = {
    slowed: /\bslow(?:ed)?\b|\bdaycore\b|сповільн|уповільн|замедл/i,
    reverb: /\breverb|ревер[бв]/i,
    remix: /\bremix|\brmx\b|\bbootleg\b|\bflip\b|\bmash-?up\b|\bedit\b|рем[іи]кс|мешап/i,
    sped: /\bspe?e?d[\s-]*up\b|\bnightcore\b|прискорен|ускорен/i,
    bass: /\bbass[\s-]*boost|басс?[\s-]*буст/i,
    '8d': /\b8\s*d\b/i,
    live: /[([]live|\blive\s+(?:at|from|in|on|version|session|performance)\b|наживо|концерт/i,
    instrumental: /\binstrumental|\bkaraoke|інструментал|минусовка|мінусовка|караоке/i,
    cover: /\bcover\b|кавер/i,
    phonk: /\bphonk|фонк/i,
  };
  const MODES = {
    any: ['', []], original: ['', []], remix: ['remix', ['remix']], slowed: ['slowed', ['slowed']],
    slowed_reverb: ['slowed reverb', ['slowed', 'reverb']], sped: ['sped up', ['sped']],
    bass: ['bass boosted', ['bass']], phonk: ['phonk', ['phonk']], live: ['live', ['live']],
    cover: ['cover', ['cover']], instrumental: ['instrumental', ['instrumental']],
  };
  const key = t => t.source + ':' + t.id;
  const words = s => String(s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const variants = s => {
    const text = String(s || '').replace(/radio edit/gi, 'radio');
    return new Set(Object.keys(PATTERNS).filter(k => PATTERNS[k].test(text)));
  };
  const NOISE = /\s*[([][^)\]]*(?:official|lyric|video|audio|visuali|slowed|reverb|sped|speed|nightcore|remix|bass|8d|live|cover|instrumental|karaoke|phonk|текст|кліп|клип)[^)\]]*[)\]]/gi;
  const TAIL = /\s*(?:[-–|~+]\s*)?\b(?:ultra\s+|super\s+)?(?:slowed(?:\s+down)?|sped\s*up|speed\s*up|nightcore|bass\s*boosted)\b.*$/i;
  function baseTitle(t) {
    let title = t.title.replace(NOISE, '').replace(TAIL, '').replace(/^[ \-–|~+]+|[ \-–|~+]+$/g, '') || t.title;
    const artist = (t.artist || '').replace(/\s*-\s*Topic$/i, '');
    const inTitle = new Set(words(title));
    if (t.official && artist && !words(artist).some(w => inTitle.has(w))) title = artist.split(',')[0] + ' ' + title;
    return title;
  }
  function buildQuery(q, mode) {
    const [suffix, need] = MODES[mode] || MODES.any, have = variants(q);
    return (need.some(v => !have.has(v)) ? q + ' ' + suffix : q).trim();
  }
  function score(t, q, mode, rank) {
    const hay = new Set(words(t.title + ' ' + t.artist)), want = words(q);
    const have = variants(t.title), need = new Set([...MODES[mode][1], ...variants(q)]);
    let v = want.length ? 60 * want.filter(w => hay.has(w)).length / want.length : 0;
    v -= 1.3 * rank;
    need.forEach(n => { v += have.has(n) ? 30 : -40; });
    have.forEach(h => { if (!need.has(h)) v -= mode === 'original' ? 35 : 6; });
    if (t.official) v += mode === 'original' ? 22 : 8;
    if (t.duration && (t.duration < 45 || t.duration > 900) && !want.some(w => ['mix', 'hour', 'album'].includes(w))) v -= 18;
    return v;
  }
  function fits(t, q, mode) {
    const have = variants(t.title), asked = variants(q);
    if (mode === 'original') return [...have].every(v => asked.has(v));
    return MODES[mode][1].every(v => have.has(v));
  }
  function merge(lists, q, mode, limit = 40) {
    const rows = [];
    lists.forEach(l => l.forEach((t, i) => rows.push([score(t, q, mode, i), t])));
    rows.sort((a, b) => b[0] - a[0]);
    const seen = new Set(), sigs = [], out = [];
    for (const [, t] of rows) {
      const sig = [...new Set(words(t.title))].sort().join(' ');
      if (seen.has(key(t)) || sigs.some(s => s[0] === sig && Math.abs(s[1] - t.duration) <= 1)) continue;
      seen.add(key(t)); sigs.push([sig, t.duration]); out.push(t);
    }
    const want = [...new Set(words(q))];
    const good = out.filter(t => {
      const hay = new Set(words(t.title + ' ' + t.artist));
      return fits(t, q, mode) && want.filter(w => hay.has(w)).length * 2 >= want.length;
    });
    if (mode !== 'any' && good.length >= 5) return good.slice(0, limit);
    return good.concat(out.filter(t => !good.includes(t))).slice(0, limit);
  }
  function similarity(a, b) {
    const x = new Set(words(a.artist + ' ' + a.title)), y = new Set(words(b.artist + ' ' + b.title));
    if (!x.size || !y.size) return 0;
    let v = [...x].filter(w => y.has(w)).length / Math.min(x.size, y.size);
    if ([...variants(a.title)].sort().join() !== [...variants(b.title)].sort().join()) v -= 0.5;
    if (a.duration && b.duration && Math.abs(a.duration - b.duration) > 8) v -= 0.3;
    return v;
  }
  function rankVibe(pools, seeds, niche, avoid, noise = Math.random) {
    const sig = t => [...new Set(words(baseTitle(t)))].sort().join(' ');
    const own = new Set(seeds.map(sig)), found = new Map(), skip = new Set(avoid || []);
    for (const [power, list] of pools) list.forEach((t, i) => {
      const s = sig(t), d = t.duration || 180;
      if (skip.has(key(t)) || own.has(s) || d < 60 || d > 900) return;
      if (!found.has(s)) found.set(s, [t, 0]);
      found.get(s)[1] += power * (1 - 0.5 * i / Math.max(1, list.length));
    });
    const push = (niche - 50) / 50;
    const fame = t => t.plays ? Math.log10(t.plays + 1) : t.source === 'yt' ? 6.3 : 4.5;
    let rows = [...found.values()].map(([t, w]) => [3 * w - 1.6 * push * (fame(t) - 5) + 0.4 * noise(), t]);
    rows.sort((a, b) => b[0] - a[0]);
    if (niche > 70) { const rare = rows.filter(r => fame(r[1]) < 6); if (rare.length >= 12) rows = rare; }
    const cap = niche > 60 ? 1 : 2, count = {}, out = [];
    for (const [, t] of rows) {
      const a = ((t.artist || '').split(',')[0] || key(t)).toLowerCase();
      if ((count[a] || 0) < cap) { count[a] = (count[a] || 0) + 1; out.push(t); }
    }
    return out.slice(0, 40);
  }
  function parseLrc(text) {
    const rows = [];
    String(text || '').split(/\r?\n/).forEach(line => {
      const body = line.replace(/\[[^\]]*\]/g, '').trim();
      const re = /\[(\d+):(\d+(?:\.\d+)?)\]/g;
      let m;
      while ((m = re.exec(line))) rows.push([+m[1] * 60 + +m[2], body]);
    });
    return rows.sort((a, b) => a[0] - b[0]);
  }
  function pickLyrics(t, records) {
    const v = variants(t.title), changed = v.has('slowed') || v.has('sped');
    const title = new Set([...words(baseTitle(t)), ...words(t.artist)]);
    let best = null, cost = 99;
    for (const r of records || []) {
      if (!r.syncedLyrics || !r.duration || !words(r.trackName || r.name).every(w => title.has(w))) continue;
      const ratio = t.duration ? t.duration / r.duration : 1;
      const c = changed ? Math.abs(ratio - 1) * 3 : t.duration ? Math.abs(t.duration - r.duration) : 0;
      if (c < cost && (changed ? ratio > 0.6 && ratio < 1.7 : c <= 5)) { best = [r, changed ? ratio : 1]; cost = c; }
    }
    return best ? parseLrc(best[0].syncedLyrics).map(([s, l]) => [s * best[1], l]) : [];
  }
  function count(s) {
    const m = /([\d.,]+)\s*([KMB]?)/i.exec(String(s || ''));
    if (!m) return 0;
    const unit = { K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()];
    return unit ? Math.round(parseFloat(m[1].replace(/,/g, '')) * unit) : parseInt(m[1].replace(/\D/g, ''), 10) || 0;
  }
  const seconds = s => String(s || '').split(':').reduce((a, p) => a * 60 + (parseInt(p, 10) || 0), 0);
  function deep(node, name, out = []) {
    if (Array.isArray(node)) node.forEach(n => deep(n, name, out));
    else if (node && typeof node === 'object') for (const k in node) k === name ? out.push(node[k]) : deep(node[k], name, out);
    return out;
  }
  const runs = x => ((x && x.runs) || []).map(r => r.text).join('');
  const bigThumb = x => {
    const l = deep(x, 'thumbnails')[0] || [];
    return l.length ? l[l.length - 1].url.replace(/=w\d+-h\d+/, '=w544-h544') : '';
  };

  /* ------------------------------------------------ прямий доступ до джерел */
  class Direct {
    constructor(host) { this.host = host; this.visitor = ''; this.sc = host.read('sc_client') || ''; this.streams = {}; }
    async json(url, opt = {}) {
      const r = await this.host.fetch(url, opt);
      if (r.status < 200 || r.status > 299) { const e = new Error('сервер відповів ' + (r.status || 'помилкою мережі')); e.status = r.status; throw e; }
      return JSON.parse(r.text);
    }
    async music(path, body) {
      const now = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const client = { clientName: 'WEB_REMIX', clientVersion: '1.' + now + '.01.00', hl: 'en' };
      if (this.visitor) client.visitorData = this.visitor;
      const d = await this.json('https://music.youtube.com/youtubei/v1/' + path + '?prettyPrint=false', {
        method: 'POST', body: JSON.stringify(Object.assign({ context: { client, user: {} } }, body)),
        headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com', Cookie: 'SOCS=CAI',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0' } });
      this.visitor = this.visitor || (d.responseContext && d.responseContext.visitorData) || '';
      return d;
    }
    row(r, official) {
      const id = (r.playlistItemData && r.playlistItemData.videoId) || deep(r.overlay, 'videoId')[0];
      if (!id) return null;
      const cols = (r.flexColumns || []).map(c => runs((c.musicResponsiveListItemFlexColumnRenderer || {}).text));
      const fixed = (r.fixedColumns || []).map(c => runs((c.musicResponsiveListItemFixedColumnRenderer || {}).text));
      const bits = cols.slice(1).join(' • ').split(' • ').concat(fixed).map(s => s.trim()).filter(Boolean);
      const time = bits.find(b => /^\d+(:\d\d)+$/.test(b));
      const kinds = ['Song', 'Video'];
      return { source: 'yt', id, title: cols[0] || id, artist: bits.find(b => !kinds.includes(b)) || '', duration: seconds(time),
        url: 'https://www.youtube.com/watch?v=' + id, thumb: bigThumb(r.thumbnail), official: !!official,
        plays: count(bits.find(b => /\b(views|plays)\b/.test(b))) };
    }
    async searchYt(q, songs, n = 20) {
      const d = await this.music('search', { query: q, params: 'EgWKAQ' + (songs ? 'II' : 'IQ') + 'AWoMEA4QChADEAQQCRAF' });
      return deep(d, 'musicResponsiveListItemRenderer').map(r => this.row(r, songs)).filter(Boolean).slice(0, n);
    }
    async radioYt(id) {
      const d = await this.music('next', { videoId: id, playlistId: 'RDAMVM' + id, isAudioOnly: true, enablePersistentPlaylistPanel: true,
        tunerSettingValue: 'AUTOMIX_SETTING_NORMAL', params: 'wAEB' });
      return deep(d, 'playlistPanelVideoRenderer').map(r => {
        const bits = runs(r.longBylineText).split(' • ');
        return { source: 'yt', id: r.videoId, title: runs(r.title), artist: bits[0] || '', duration: seconds(runs(r.lengthText)),
          url: 'https://www.youtube.com/watch?v=' + r.videoId, thumb: bigThumb(r.thumbnail), official: !bits.some(b => /views/.test(b)),
          plays: count(bits.find(b => /views/.test(b))) };
      }).filter(t => t.id && t.id !== id);
    }
    async streamYt(t, low) {
      const clients = [
        ['101', { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471' },
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'],
        ['28', { clientName: 'ANDROID_VR', clientVersion: '1.65.10', deviceMake: 'Oculus', deviceModel: 'Quest 3', androidSdkVersion: 32, osName: 'Android', osVersion: '12L' },
          'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip'],
      ];
      if (!this.visitor) { try { await this.searchYt(t.title, true, 1); } catch (e) { /* спробуємо й без нього */ } }
      let why = 'YouTube не віддав аудіо';
      for (const [num, base, agent] of clients) {
        try {
          const client = Object.assign({ hl: 'en', userAgent: agent }, base);
          const headers = { 'Content-Type': 'application/json', 'User-Agent': agent, 'X-YouTube-Client-Name': num,
            'X-YouTube-Client-Version': base.clientVersion, Origin: 'https://www.youtube.com' };
          if (this.visitor) { client.visitorData = this.visitor; headers['X-Goog-Visitor-Id'] = this.visitor; }
          const d = await this.json('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', { method: 'POST', headers,
            body: JSON.stringify({ context: { client }, videoId: t.id, contentCheckOk: true, racyCheckOk: true,
              playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS' } } }) });
          const sd = d.streamingData || {};
          const list = (sd.adaptiveFormats || []).filter(f => f.url && /^audio\/mp4/.test(f.mimeType) && !f.isDrc
            && !(f.audioTrack && f.audioTrack.audioIsDefault === false));
          list.sort((a, b) => ((b.bitrate || 0) - (a.bitrate || 0)) * (low ? -1 : 1));
          if (list.length) return { url: list[0].url, headers: { 'User-Agent': agent }, end: (+list[0].approxDurationMs || 0) / 1000,
            quality: 'AAC ' + Math.round((list[0].averageBitrate || list[0].bitrate) / 1000) + ' кбіт/с' };
          if (sd.hlsManifestUrl) return { url: sd.hlsManifestUrl, headers: { 'User-Agent': agent }, end: 0, quality: 'HLS' };
          why = (d.playabilityStatus && d.playabilityStatus.reason) || why;
        } catch (e) { why = e.message; }
      }
      throw new Error(why);
    }
    async scClient() {
      const page = (await this.host.fetch('https://soundcloud.com/', {})).text;
      const scripts = (page.match(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"']+\.js/g) || []).reverse();
      for (const s of scripts) {
        const m = /client_id\s*[:=]\s*"([0-9a-zA-Z]{32})"/.exec((await this.host.fetch(s, {})).text);
        if (m) { this.sc = m[1]; this.host.write('sc_client', m[1]); return; }
      }
      throw new Error('SoundCloud змінив сайт, доступ не знайдено');
    }
    async scGet(url, query = {}) {
      for (let first = true; ; first = false) {
        if (!this.sc) await this.scClient();
        const q = Object.assign({}, query, { client_id: this.sc });
        const full = url + (url.includes('?') ? '&' : '?') + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
        try { return await this.json(full); }
        catch (e) { if (!first || ![401, 403].includes(e.status)) throw e; this.sc = ''; }
      }
    }
    scTrack(x) {
      if (!x || !x.id || !x.title || x.policy === 'SNIP' || x.policy === 'BLOCK' || x.streamable === false) return null;
      return { source: 'sc', id: String(x.id), title: x.title, artist: (x.user && x.user.username) || '',
        duration: Math.floor((x.full_duration || x.duration || 0) / 1000), url: x.permalink_url || '',
        thumb: (x.artwork_url || (x.user && x.user.avatar_url) || '').replace('-large.', '-t500x500.'), official: false, plays: x.playback_count || 0 };
    }
    async searchSc(q, n = 25) {
      const d = await this.scGet('https://api-v2.soundcloud.com/search/tracks', { q, limit: n });
      return (d.collection || []).map(x => this.scTrack(x)).filter(Boolean);
    }
    async nearSc(id) {
      const d = await this.scGet('https://api-v2.soundcloud.com/tracks/' + id + '/related', { limit: 40 });
      return (d.collection || []).map(x => this.scTrack(x)).filter(Boolean);
    }
    async streamSc(t, low) {
      const x = await this.scGet('https://api-v2.soundcloud.com/tracks/' + t.id);
      const all = ((x.media && x.media.transcodings) || []).filter(f => !f.snipped && /^(hls|progressive)$/.test(f.format.protocol) && !/opus/.test(f.format.mime_type));
      const rate = f => +((/(\d+)k/.exec(f.preset) || [])[1] || (/mp3/.test(f.preset) ? 110 : 128));
      all.sort((a, b) => (rate(b) - rate(a)) * (low ? -1 : 1));
      if (!all.length) throw new Error('SoundCloud не віддає цей трек');
      const got = await this.scGet(all[0].url, x.track_authorization ? { track_authorization: x.track_authorization } : {});
      const aac = /mp4|aac/.test(all[0].format.mime_type + all[0].preset);
      return { url: got.url, headers: {}, end: 0, hls: all[0].format.protocol === 'hls', aac, quality: (aac ? 'AAC ' + rate(all[0]) : 'MP3 128') + ' кбіт/с' };
    }
    async searchAu(q, n = 15) {
      const pic = a => (a && (a['480x480'] || a['150x150'])) || '';
      const d = await this.json('https://api.audius.co/v1/tracks/search?app_name=Tape&limit=' + n + '&query=' + encodeURIComponent(q));
      return (d.data || []).filter(x => x.id && x.is_streamable !== false && !x.is_stream_gated).slice(0, n).map(x => ({
        source: 'au', id: String(x.id), title: x.title, artist: (x.user && x.user.name) || '', duration: x.duration || 0,
        url: 'https://audius.co' + (x.permalink || ''), thumb: pic(x.artwork) || pic(x.user && x.user.profile_picture),
        official: false, plays: x.play_count || 0 }));
    }
    async search(query, mode, sources) {
      if (/^https?:\/\//.test(query)) return { tracks: await this.open(query), failed: [] };
      const q = buildQuery(query, mode), jobs = [];
      if (sources.includes('yt')) jobs.push(['YouTube Music', this.searchYt(q, true)], ['YouTube Music', this.searchYt(q, false)]);
      if (sources.includes('sc')) jobs.push(['SoundCloud', this.searchSc(q)]);
      if (sources.includes('au')) jobs.push(['Audius', this.searchAu(q)]);
      const lists = [], failed = new Set();
      for (const [name, job] of jobs.map(([n, j]) => [n, j.then(v => ({ v }), e => ({ e }))])) {
        const r = await job;
        r.e ? failed.add(name) : lists.push(r.v);
      }
      return { tracks: merge(lists, query, mode), failed: [...failed] };
    }
    async open(url) {
      const list = /[?&]list=([\w-]+)/.exec(url), video = /(?:[?&]v=|youtu\.be\/|\/shorts\/)([\w-]{11})/.exec(url);
      if (video) {
        const d = (await this.radioRaw(video[1]))[0];
        if (d) return [d];
        return [{ source: 'yt', id: video[1], title: 'Трек YouTube', artist: '', duration: 0, url, thumb: '', official: false, plays: 0 }];
      }
      if (list) {
        const d = await this.music('browse', { browseId: 'VL' + list[1] });
        const got = deep(d, 'musicResponsiveListItemRenderer').map(r => this.row(r, false)).filter(Boolean);
        if (!got.length) throw new Error('Плейлист порожній або закритий');
        return got;
      }
      if (/soundcloud\.com/.test(url)) {
        const x = await this.scGet('https://api-v2.soundcloud.com/resolve', { url: url.split('?')[0] });
        if (x.kind === 'track') { const t = this.scTrack(x); if (!t) throw new Error('Цей трек недоступний'); return [t]; }
        const out = [], missing = [];
        (x.tracks || []).forEach(t => t.title ? out.push(t) : missing.push(t.id));
        for (let i = 0; i < missing.length; i += 50) {
          out.push(...await this.scGet('https://api-v2.soundcloud.com/tracks', { ids: missing.slice(i, i + 50).join(',') }));
        }
        return out.map(t => this.scTrack(t)).filter(Boolean);
      }
      throw new Error('Поки розумію лише посилання YouTube і SoundCloud');
    }
    async radioRaw(id) {
      const d = await this.music('next', { videoId: id, isAudioOnly: true, enablePersistentPlaylistPanel: true });
      return deep(d, 'playlistPanelVideoRenderer').filter(r => r.videoId === id).map(r => ({ source: 'yt', id, title: runs(r.title),
        artist: runs(r.longBylineText).split(' • ')[0], duration: seconds(runs(r.lengthText)), url: 'https://www.youtube.com/watch?v=' + id,
        thumb: bigThumb(r.thumbnail), official: true, plays: 0 }));
    }
    async related(t) {
      if (t.source === 'sc') { try { const l = await this.nearSc(t.id); if (l.length) return l; } catch (e) { /* далі YouTube */ } }
      return this.nearYt(t);
    }
    async nearYt(t) {
      let id = t.source === 'yt' && t.id;
      if (!id) { const hit = (await this.searchYt(baseTitle(t), true, 1))[0]; if (!hit) return []; id = hit.id; }
      return this.radioYt(id);
    }
    async nearScAny(t) {
      if (t.source === 'sc') return this.nearSc(t.id);
      const hits = (await this.searchSc((t.artist + ' ' + t.title).trim(), 6)).map(x => [similarity(t, x), x]).sort((a, b) => b[0] - a[0]);
      return hits.length && hits[0][0] >= 0.6 ? this.nearSc(hits[0][1].id) : [];
    }
    async vibe(seeds, niche, avoid) {
      const pick = seeds.slice().sort(() => Math.random() - 0.5).slice(0, 4), pools = [];
      const all = async (jobs, power) => {
        let err = null;
        for (const r of await Promise.all(jobs.map(j => j.then(v => ({ v }), e => ({ e }))))) r.e ? err = r.e : pools.push([power, r.v]);
        return err;
      };
      const err = await all(pick.reduce((l, s) => l.concat(this.nearYt(s), this.nearScAny(s)), []), 1);
      if (niche > 60) {
        const rare = pools.reduce((l, p) => l.concat(p[1]), []).filter(t => t.source === 'sc' && t.plays).sort((a, b) => a.plays - b.plays).slice(0, 3);
        await all(rare.map(t => this.nearSc(t.id)), 0.6);
      }
      if (err && !pools.some(p => p[1].length)) throw err;
      return rankVibe(pools, seeds, niche, avoid);
    }
    /** Адреси шматків легкого потоку: застосунок завантажить їх і порівняє звук. */
    async sample(t) {
      if (t.source === 'au') return { urls: ['https://api.audius.co/v1/tracks/' + t.id + '/stream?app_name=Tape'], headers: {}, ext: 'mp3' };
      if (t.source === 'yt') { const s = await this.streamYt(t, true); return { urls: [s.url], headers: s.headers, ext: 'm4a' }; }
      const s = await this.streamSc(t, true);
      if (!s.hls) return { urls: [s.url], headers: {}, ext: s.aac ? 'm4a' : 'mp3' };
      const r = await this.host.fetch(s.url, {}), base = s.url.split('?')[0].replace(/[^/]*$/, ''), urls = [];
      const full = u => /^https?:/.test(u) ? u : u[0] === '/' ? base.split('/').slice(0, 3).join('/') + u : base + u;
      const head = /#EXT-X-MAP:URI="([^"]+)"/.exec(r.text);
      if (head) urls.push(full(head[1]));
      r.text.split(/\r?\n/).forEach(l => { if (l && l[0] !== '#') urls.push(full(l)); });
      if (!urls.length) throw new Error('порожній потік');
      return { urls, headers: {}, ext: s.aac ? 'mp4' : 'mp3' };
    }
    async shazam(uri, samplems) {
      const id = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]);
      const d = await this.json('https://amp.shazam.com/discovery/v5/en-US/GB/iphone/-/tag/' + id() + '/' + id()
        + '?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&hubv5minorversion=v5.1&hidelb=true&video=v3', { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Shazam-Platform': 'IPHONE', 'X-Shazam-AppVersion': '14.1.0', 'Accept-Language': 'en-US', 'User-Agent': 'Shazam/3685 CFNetwork/1485 Darwin/23.1.0' },
        body: JSON.stringify({ timezone: 'Europe/Berlin', signature: { uri, samplems }, timestamp: Date.now(), context: {}, geolocation: {} }) });
      if (!d.track || !(d.matches || []).length) return null;
      return { key: String(d.track.key), title: d.track.title || '', artist: d.track.subtitle || '', skew: +d.matches[0].frequencyskew || 0 };
    }
    async cover(t, kind) {
      if (kind === 'artist') {
        const name = (t.artist || '').split(',')[0].replace(/\s*-\s*Topic$/i, '').trim(), want = words(name);
        if (name) {
          const d = await this.music('search', { query: name, params: 'EgWKAQIgAWoMEA4QChADEAQQCRAF' });
          for (const r of deep(d, 'musicResponsiveListItemRenderer').slice(0, 5)) {
            const col = runs(((r.flexColumns || [])[0] || {}).musicResponsiveListItemFlexColumnRenderer && r.flexColumns[0].musicResponsiveListItemFlexColumnRenderer.text);
            if (words(col).some(w => want.includes(w)) && bigThumb(r.thumbnail)) return bigThumb(r.thumbnail);
          }
        }
        throw new Error('Фото цього виконавця не знайшлося.');
      }
      const bare = baseTitle(t), want = [...new Set(words(bare))];
      const d = await this.json('https://itunes.apple.com/search?entity=song&limit=15&term=' + encodeURIComponent((t.artist + ' ' + bare).trim()));
      for (const x of d.results || []) {
        const have = new Set(words(x.trackName + ' ' + x.artistName));
        if (x.artworkUrl100 && want.filter(w => have.has(w)).length * 3 >= want.length * 2) return x.artworkUrl100.replace('100x100', '600x600');
      }
      const hit = (await this.searchYt(bare, true, 5)).find(x => x.thumb && similarity(t, x) >= 0.5);
      if (hit) return hit.thumb;
      throw new Error('Обкладинка не знайшлася. Можеш додати своє фото.');
    }
    async alternative(t, tried) {
      const { tracks } = await this.search((t.artist + ' ' + t.title).trim(), 'any', ['yt', 'sc', 'au']);
      const best = tracks.filter(x => !tried.includes(key(x))).map(x => [similarity(t, x), x]).sort((a, b) => b[0] - a[0])[0];
      return best && best[0] >= 0.75 ? best[1] : null;
    }
    async lyrics(t) {
      const d = await this.json('https://lrclib.net/api/search?q=' + encodeURIComponent(baseTitle(t)), { headers: { 'User-Agent': 'Tape/2.0 (personal player)' } });
      return pickLyrics(t, d);
    }
    async resolve(t, fresh) {
      const old = this.streams[key(t)];
      if (old && !fresh && Date.now() - old.born < 2 * 3600e3) return old;
      let s;
      if (t.source === 'yt') s = await this.streamYt(t);
      else if (t.source === 'sc') s = await this.streamSc(t);
      else if (t.source === 'au') s = { url: 'https://api.audius.co/v1/tracks/' + t.id + '/stream?app_name=Tape', headers: {}, end: 0, quality: 'MP3 320 кбіт/с' };
      else throw new Error('Це джерело грає лише на ПК');
      s.born = Date.now();
      return (this.streams[key(t)] = s);
    }
  }

  /* ------------------------------------------------ усе робить ПК */
  class Pc {
    constructor(host) { this.host = host; }
    async call(cmd, args) {
      const r = await this.host.fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Key': this.host.pcKey }, body: JSON.stringify({ cmd, args }) });
      let d = {};
      try { d = JSON.parse(r.text); } catch (e) { /* нижче покажемо зрозумілу помилку */ }
      if (r.status !== 200) throw new Error(d.error || 'ПК не відповідає. Перевір, що плеєр на ньому запущено й телефон у тій самій Wi-Fi мережі.');
      return d.result;
    }
    search(query, mode, sources) { return this.call('search', { query, mode, sources }); }
    async related(track) { return (await this.call('related', { track })).tracks; }
    async vibe(seeds, niche, avoid) { return (await this.call('vibe', { seeds, niche, avoid })).tracks; }
    async alternative(track, tried) { return (await this.call('alternative', { track, tried })).tracks[0] || null; }
    async lyrics(track) { return (await this.call('lyrics', { track })).lines; }
    async cover(track, kind) { return (await this.call('cover', { track, kind })).url; }
    async resolve(t, fresh) {
      const slim = { source: t.source, id: t.id, title: t.title, artist: t.artist, duration: t.duration, url: t.url };
      return { url: '/stream?k=' + encodeURIComponent(this.host.pcKey) + '&t=' + encodeURIComponent(JSON.stringify(slim)) + (fresh ? '&fresh=' + Date.now() : ''),
        headers: {}, end: t.source === 'yt' ? t.duration + 0.9 : 0, quality: '' };
    }
  }

  /* ------------------------------------------------ плеєр */
  class Engine {
    constructor(host, mode) {
      this.host = host;
      this.mode = mode;
      this.src = mode === 'pc' ? new Pc(host) : new Direct(host);
      const saved = this.read('state', {});
      this.queue = saved.queue || [];
      this.index = Math.min(saved.index === undefined ? -1 : saved.index, this.queue.length - 1);
      this.set = Object.assign({ radio: true, repeat: 'off', speed: 1, keepPitch: false, sources: ['yt', 'sc', 'au'], recent: [] }, saved.set);
      this.lib = Object.assign({ likes: [], playlists: [], art: {} }, this.read('library', {}));
      this.loading = this.loaded = this.playing = false;
      this.quality = ''; this.pos = 0; this.token = 0; this.errors = 0; this.tried = []; this.rev = 0;
    }
    read(name, other) { try { return JSON.parse(this.host.read(name)) || other; } catch (e) { return other; } }
    get track() { return this.queue[this.index] || null; }
    state() {
      const t = this.track;
      return { track: t, index: this.index, count: this.queue.length, rev: this.rev, loading: this.loading, playing: this.playing, loaded: this.loaded,
        quality: this.quality, pos: this.pos, duration: t ? t.duration : 0, set: this.set, liked: !!t && this.liked(t), mode: this.mode };
    }
    push() { this.host.emit('state', this.state()); }
    note(text) { this.host.emit('note', text); }
    save() { this.host.write('state', JSON.stringify({ queue: this.queue.slice(-300), index: this.index - Math.max(0, this.queue.length - 300), set: this.set })); }
    changed() { this.rev++; this.save(); this.push(); }
    art(t) { const r = this.lib.art[key(t)] || t.thumb || ''; return r.startsWith('file:') ? '/art?f=' + encodeURIComponent(r.slice(5)) + '&k=' + encodeURIComponent(this.host.pcKey || '') : r; }
    liked(t) { return this.lib.likes.some(x => key(x) === key(t)); }

    /* бібліотека */
    apply(op) {
      const L = this.lib, find = n => L.playlists.find(p => p.name === n);
      const free = n => { n = (n || '').trim().slice(0, 80) || 'Плейлист'; let out = n, i = 2; while (out === LIKES || find(out)) out = n + ' ' + i++; return out; };
      if (op.op === 'like') {
        const t = op.tracks[0];
        if (this.liked(t)) L.likes = L.likes.filter(x => key(x) !== key(t)); else L.likes.unshift(t);
        return LIKES;
      }
      if (op.op === 'art') { delete L.art[op.key]; if (op.data || op.ref) L.art[op.key] = op.data || op.ref; return ''; }
      if (op.op === 'new') { const name = free(op.name); L.playlists.push({ name, tracks: op.tracks || [] }); return name; }
      const p = find(op.name);
      if (!p) return '';
      if (op.op === 'add') { const have = new Set(p.tracks.map(key)); op.tracks.forEach(t => { if (!have.has(key(t))) { have.add(key(t)); p.tracks.push(t); } }); }
      if (op.op === 'remove') p.tracks = p.tracks.filter(t => key(t) !== op.key);
      if (op.op === 'rename') {
        const old = p.name; p.name = op.to === old ? old : free(op.to);
        if (L.art['list:' + old]) { const ref = L.art['list:' + old]; delete L.art['list:' + old]; L.art['list:' + p.name] = ref; }
        return p.name;
      }
      if (op.op === 'delete') delete L.art['list:' + p.name];
      if (op.op === 'delete') L.playlists = L.playlists.filter(x => x !== p);
      return op.name;
    }
    async change(op) {
      let name;
      if (this.mode === 'pc') { const r = await this.src.call('op', { op }); name = r.name; this.lib = { likes: r.likes, playlists: r.playlists, art: r.art || {} }; }
      else { name = this.apply(op); this.host.write('library', JSON.stringify(this.lib)); }
      this.push();
      return name;
    }

    /* команди інтерфейсу */
    async handle(cmd, a) {
      switch (cmd) {
        case 'state': return this.state();
        case 'queue': return { tracks: this.queue, index: this.index };
        case 'cover': return this.src.cover(a.track, a.kind);
        case 'shazam': return this.src.shazam(a.uri, a.samplems);
        case 'sample': return this.src.sample(a.track);
        case 'search': return this.src.search(a.query.trim(), a.mode || 'any', this.set.sources);
        case 'vibe': return { tracks: await this.src.vibe(a.seeds, a.niche, this.lib.likes.map(key)) };
        case 'lyrics': return this.track ? { lines: await this.src.lyrics(this.track) } : { lines: [] };
        case 'library':
          if (this.mode === 'pc') this.lib = await this.src.call('library', {});
          return this.lib;
        case 'op': return this.change(a);
        case 'like': return this.change({ op: 'like', tracks: [a.track || this.track] });
        case 'base': return baseTitle(a.track);
        case 'play': this.queue.splice(this.index + 1, 0, a.track); return this.go(this.index + 1);
        case 'playlist': this.queue = a.tracks.slice(); return this.go(a.start || 0);
        case 'add': {
          const idle = !this.track, at = a.next ? this.index + 1 : this.queue.length;
          this.queue.splice(at, 0, ...a.tracks);
          return idle && a.tracks.length ? this.go(at) : this.changed();
        }
        case 'jump': return this.go(a.index);
        case 'remove': return this.remove(a.index);
        case 'clear': this.queue.splice(this.index + 1); return this.changed();
        case 'shuffle': {
          const tail = this.queue.splice(this.index + 1);
          for (let i = tail.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [tail[i], tail[j]] = [tail[j], tail[i]]; }
          this.queue.push(...tail);
          return this.changed();
        }
        case 'toggle': return this.toggle();
        case 'resume': return this.playing ? null : this.toggle();
        case 'pause': return this.playing ? this.toggle() : null;
        case 'next': return this.next(false);
        case 'prev': return this.pos > 4 || this.index <= 0 ? this.seek(0) : this.go(this.index - 1);
        case 'seek': return this.seek(a.to);
        case 'set':
          Object.assign(this.set, a);
          if ('speed' in a || 'keepPitch' in a) this.host.rate(this.set.speed, this.set.keepPitch);
          this.save(); this.push();
          return null;
      }
      throw new Error('невідома команда ' + cmd);
    }
    toggle() {
      if (this.loading) return;
      if (!this.loaded) { if (this.track) this.go(this.index); return; }
      this.playing ? this.host.pause() : this.host.play();
    }
    seek(to) { if (this.loaded) { this.pos = to; this.host.seek(to); this.push(); } }
    remove(i) {
      if (i < 0 || i >= this.queue.length) return;
      const now = i === this.index;
      this.queue.splice(i, 1);
      if (i < this.index) this.index--;
      if (now) { if (i < this.queue.length) return this.go(i); this.index = this.queue.length - 1; this.stop(); }
      this.changed();
    }
    stop() { this.token++; this.loading = this.loaded = this.playing = false; this.pos = 0; this.host.stop(); this.push(); }
    go(i) {
      if (i < 0 || i >= this.queue.length) return;
      this.index = i;
      this.tried = [key(this.track)];
      this.rev++;
      this.save();
      this.start(this.track, false);
    }
    start(t, fresh) {
      const token = ++this.token;
      this.loading = true; this.loaded = false; this.pos = 0; this.quality = '';
      if (this.host.hold) this.host.hold();
      this.push();
      this.src.resolve(t, fresh).then(s => {
        if (token !== this.token) return;
        this.quality = s.quality;
        this.host.load({ url: s.url, headers: s.headers, end: s.end, title: t.title, artist: t.artist, thumb: this.art(t), duration: t.duration,
          speed: this.set.speed, keepPitch: this.set.keepPitch });
      }).catch(e => { if (token === this.token) this.failed(t, e.message, false); });
    }
    failed(t, why, fromPlayer) {
      const mark = key(t) + '#';
      if (fromPlayer && !this.tried.includes(mark)) { this.tried.push(mark); this.start(t, true); return; }
      const token = ++this.token;
      this.loading = true; this.loaded = this.playing = false;
      this.note('Тут не грає, шукаю в іншому місці');
      const give = () => {
        if (token !== this.token) return;
        this.loading = false; this.errors++;
        this.note('Не вдалося відтворити «' + t.title + '»: ' + why);
        if (this.errors < 3 && this.index + 1 < this.queue.length) this.host.timer(1500, () => { if (token === this.token) this.next(true); });
        else this.stop();
      };
      if (this.tried.length > 5) return give();
      this.src.alternative(t, this.tried).then(alt => {
        if (token !== this.token) return;
        if (!alt) return give();
        this.tried.push(key(alt)); this.queue[this.index] = alt; this.rev++; this.start(alt, false);
      }).catch(give);
    }
    next(auto) {
      const r = this.set.repeat, i = this.index;
      if (auto && r === 'one' && this.track) return this.go(i);
      if (i + 1 < this.queue.length) return this.go(i + 1);
      if (r === 'all' && this.queue.length) return this.go(0);
      if (this.set.radio && this.track) return this.radio(true);
      if (auto) this.stop();
    }
    radio(play) {
      if (play) { this.token++; this.loading = true; this.note('Підбираю схожі треки'); this.push(); }
      const token = this.token, seed = this.track;
      const none = text => { if (play && token === this.token) { this.loading = false; this.loaded ? this.push() : this.stop(); this.note(text); } };
      this.src.related(seed).then(list => {
        if (token !== this.token) return;
        const known = new Set(this.queue.map(key));
        const fresh = list.filter(t => !known.has(key(t)) && t.duration < 900).slice(0, 20), at = this.queue.length;
        if (!fresh.length) return none('Схожих треків не знайшлося');
        this.queue.push(...fresh);
        this.changed();
        play ? this.go(at) : this.prepare();
      }).catch(e => none('Радіо недоступне: ' + e.message));
    }
    prepare() {
      const t = this.queue[this.index + 1];
      if (t) this.src.resolve(t, false).catch(() => {});
      else if (this.set.radio && this.set.repeat === 'off') this.radio(false);
    }

    /* події відтворення */
    onLoaded() {
      if (!this.loading) return;
      this.loading = false; this.loaded = true; this.errors = 0;
      const token = this.token;
      this.host.timer(6000, () => { if (token === this.token) this.prepare(); });
      this.push();
    }
    onPlaying(on) { if (this.playing !== on) { this.playing = on; this.push(); } }
    onPos(s) { if (!this.loaded) return; this.pos = s; this.host.emit('pos', s); }
    onEnded() { if (this.loaded) { this.loaded = false; this.next(true); } }
    onError(why) { if ((this.loading || this.loaded) && this.track) this.failed(this.track, why, true); }
  }
  root.TapeEngine = Engine;
  root.TapeCore = { Direct, variants, baseTitle, buildQuery, merge, rankVibe, parseLrc, pickLyrics, count, similarity, key };
})(typeof globalThis !== 'undefined' ? globalThis : this);
