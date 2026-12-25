/* Слух програми. Дві різні задачі:
   signature() — відбиток у форматі Shazam: дізнатися назву пісні;
   print() + compare() — чи це той самий запис: відрізнити ремікс від оригіналу. */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- швидке перетворення Фур'є */
  function makeFft(n) {
    const bits = Math.log2(n), rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    const re = new Float64Array(n), im = new Float64Array(n);
    /** Потужність спектра дійсного сигналу у 0..n/2. */
    return function (input, out, scale) {
      for (let i = 0; i < n; i++) { re[rev[i]] = input[i]; im[i] = 0; }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1, step = n / size;
        for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j, b = a + half, tr = re[b] * cos[k] - im[b] * sin[k], ti = re[b] * sin[k] + im[b] * cos[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
      for (let i = 0; i <= n / 2; i++) out[i] = (re[i] * re[i] + im[i] * im[i]) * scale;
    };
  }
  /** np.hanning(n + 2)[1:-1] */
  const hann = n => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 1) / (n + 1)));

  /* ---------------------------------------------------------------- відбиток Shazam, 16 кГц */
  const FFT16 = makeFft(2048), HANN16 = hann(2048), BINS = 1025;
  const NEAR = [-10, -7, -4, -3, 1, 2, 5, 8], FAR = [-53, -45, 165, 172, 179, 186, 193, 200, 214, 221, 228, 235, 242, 249].map(o => o > 0 ? o - 256 : o);
  function shazamPeaks(pcm) {
    const rows = Math.floor(pcm.length / 128), fft = [], spread = [], bands = [[], [], [], []];
    const ring = new Float64Array(2048), zero = new Float64Array(BINS);
    const mag = x => Math.log(Math.max(1 / 64, x)) * 1477.3 + 6144;
    for (let n = 0; n < rows; n++) {
      const end = (n + 1) * 128;
      for (let i = 0; i < 2048; i++) { const at = end - 2048 + i; ring[i] = (at < 0 ? 0 : pcm[at]) * HANN16[i]; }
      const row = new Float64Array(BINS);
      FFT16(ring, row, 1 / 131072);
      for (let i = 0; i < BINS; i++) if (row[i] < 1e-10) row[i] = 1e-10;
      fft.push(row);
      const s = Float64Array.from(row);
      for (let i = 0; i < BINS - 2; i++) s[i] = Math.max(row[i], row[i + 1], row[i + 2]);
      const olds = [1, 3, 6].map(b => spread[n - b]).filter(Boolean);
      for (let i = 0; i < BINS; i++) { let m = s[i]; for (const o of olds) { if (o[i] > m) m = o[i]; else o[i] = m; } }
      spread.push(s);
      if (n > 260) { fft[n - 60] = undefined; spread[n - 120] = undefined; }
      const w = n + 1;
      if (w < 46) continue;
      const cand = fft[w - 46], base = spread[w - 49] || zero;
      for (let b = 10; b < 1015; b++) {
        const v = cand[b];
        if (v < 1 / 64 || v < base[b - 1]) continue;
        let top = 0;
        for (const o of NEAR) if (base[b + o] > top) top = base[b + o];
        if (v <= top) continue;
        for (const o of FAR) { const r = spread[w + o]; if (r && r[b - 1] > top) top = r[b - 1]; }
        if (v <= top) continue;
        const p = mag(v), lo = mag(cand[b - 1]), hi = mag(cand[b + 1]), bend = p * 2 - lo - hi;
        if (bend <= 0) continue;
        const bin = b * 64 + (hi - lo) * 32 / bend, hz = bin * (16000 / 2 / 1024 / 64);
        const band = hz < 250 ? -1 : hz < 520 ? 0 : hz < 1450 ? 1 : hz < 3500 ? 2 : hz <= 5500 ? 3 : -1;
        if (band >= 0) bands[band].push([w - 46, Math.floor(p), Math.floor(bin)]);
      }
    }
    return bands;
  }
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function base64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }
  function signature(pcm) {
    const body = [], u32 = v => body.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
    shazamPeaks(pcm).forEach((peaks, band) => {
      if (!peaks.length) return;
      const out = [];
      let at = 0;
      for (const [pass, m, f] of peaks) {
        if (pass - at >= 255) { out.push(255, pass & 255, (pass >>> 8) & 255, (pass >>> 16) & 255, (pass >>> 24) & 255); at = pass; }
        out.push(pass - at, m & 255, (m >>> 8) & 255, f & 255, (f >>> 8) & 255);
        at = pass;
      }
      u32(0x60030040 + band); u32(out.length);
      for (const b of out) body.push(b);
      while (body.length % 4) body.push(0);
    });
    const buf = new Uint8Array(56 + body.length), v = new DataView(buf.buffer);
    v.setUint32(0, 0xCAFE2580, true); v.setUint32(8, body.length + 8, true); v.setUint32(12, 0x94119C00, true);
    v.setUint32(28, 3 << 27, true); v.setUint32(40, Math.floor(pcm.length + 16000 * 0.24), true); v.setUint32(44, (15 << 19) + 0x40000, true);
    v.setUint32(48, 0x40000000, true); v.setUint32(52, body.length + 8, true);
    buf.set(body, 56);
    v.setUint32(4, crc32(buf.subarray(8)), true);
    return { uri: 'data:audio/vnd.shazam.sig;base64,' + base64(buf), samplems: Math.floor(pcm.length / 16) };
  }

  /* ---------------------------------------------------------------- порівняння записів, 8 кГц */
  const FFT8 = makeFft(1024), HANN8 = hann(1024), HOP = 256, LOW = 10, HIGH = 470, RF = 11, RT = 7, FAN = 7;
  function slide(src, len, r, stride, offset, out) {   // максимум у вікні ±r
    const q = new Int32Array(len + 1);
    let head = 0, tail = 0;
    for (let i = 0; i < len + r; i++) {
      if (i < len) { const v = src[offset + i * stride]; while (tail > head && src[offset + q[tail - 1] * stride] <= v) tail--; q[tail++] = i; }
      const c = i - r;
      if (c < 0) continue;
      while (q[head] < c - r) head++;
      out[offset + c * stride] = src[offset + q[head] * stride];
    }
  }
  /** Найпомітніші точки спектра, поєднані парами. Гучність, стиснення й тихий голос поверх майже не заважають. */
  function print(pcm) {
    const rows = Math.max(0, Math.floor((pcm.length - 1024) / HOP) + 1), W = HIGH - LOW, map = new Float32Array(rows * W);
    const frame = new Float64Array(1024), pow = new Float64Array(513);
    for (let t = 0; t < rows; t++) {
      for (let i = 0; i < 1024; i++) frame[i] = pcm[t * HOP + i] * HANN8[i];
      FFT8(frame, pow, 1);
      for (let f = 0; f < W; f++) map[t * W + f] = Math.log(pow[f + LOW] + 1);
    }
    const a = new Float32Array(map.length), b = new Float32Array(map.length);
    for (let t = 0; t < rows; t++) slide(map, W, RF, 1, t * W, a);
    for (let f = 0; f < W; f++) slide(a, rows, RT, W, f, b);
    const T = [], F = [];
    for (let t = 0; t < rows; t++) {
      let mean = 0;
      for (let f = 0; f < W; f++) mean += map[t * W + f];
      mean /= W;
      for (let f = 1; f < W - 1; f++) { const v = map[t * W + f]; if (v > 6 && v === b[t * W + f] && v > mean + 1.5) { T.push(t); F.push(f); } }
    }
    const keys = [], times = [];
    for (let i = 0; i < T.length; i++) {
      for (let j = i + 1, n = 0; j < T.length && n < FAN; j++) {
        const dt = T[j] - T[i], df = F[j] - F[i];
        if (dt > 60) break;
        if (dt < 2 || Math.abs(df) > 120) continue;
        keys.push(F[i] * 256 * 64 + (df + 128) * 64 + dt); times.push(T[i]); n++;
      }
    }
    return { keys, times, points: T.length, rows };
  }
  function index(p) {
    if (p.index) return p.index;
    const m = new Map();
    p.keys.forEach((k, i) => { const l = m.get(k); l ? l.push(p.times[i]) : m.set(k, [p.times[i]]); });
    return (p.index = m);
  }
  /** Частка пар з уривка, які знайшлися в треку в тому самому порядку. */
  function compare(clip, track) {
    const m = index(track), votes = new Map();
    if (clip.keys.length < 40) return { score: 0, at: 0, clear: 0 };
    for (let i = 0; i < clip.keys.length; i++) {
      const k = clip.keys[i], seen = new Set();
      for (const near of [k, k - 1, k + 1]) {
        const l = m.get(near);
        if (l) for (const t of l) seen.add(t - clip.times[i]);
      }
      seen.forEach(d => votes.set(d, (votes.get(d) || 0) + 1));
    }
    let best = 0, at = 0;
    votes.forEach((n, d) => { const v = n + (votes.get(d + 1) || 0); if (v > best) { best = v; at = d; } });
    // Посекундно: той самий запис хоч у чистих місцях збігається майже повністю, а спільний вокал у реміксі — ніколи.
    const hit = {}, all = {};
    for (let i = 0; i < clip.keys.length; i++) {
      const k = clip.keys[i], s = Math.floor(clip.times[i] * HOP / 8000);
      all[s] = (all[s] || 0) + 1;
      if ([k, k - 1, k + 1].some(q => (m.get(q) || []).some(t => { const d = t - clip.times[i]; return d === at || d === at + 1; }))) hit[s] = (hit[s] || 0) + 1;
    }
    const rate = Object.keys(all).filter(s => all[s] >= 15).map(s => (hit[s] || 0) / all[s]).sort((x, y) => x - y);
    return { score: best / clip.keys.length, at: at * HOP / 8000, clear: rate.length ? rate[Math.floor(rate.length * 0.8)] : 0 };
  }
  /** exact — той самий запис; likely — ймовірно він, але щось заважає; near — є спільний звук. */
  const level = h => h.score >= 0.42 && h.clear >= 0.5 ? 'exact' : h.score >= 0.1 && h.clear >= 0.48 ? 'likely' : h.score >= 0.035 ? 'near' : '';
  /** factor > 1 — швидше й вище. */
  function scale(pcm, factor) {
    if (factor === 1) return pcm;
    let src = pcm;
    if (factor > 1) { src = new Float32Array(pcm.length); let y = 0; const k = Math.min(1, 1.6 / factor); for (let i = 0; i < pcm.length; i++) { y += k * (pcm[i] - y); src[i] = y; } }
    const n = Math.floor((src.length - 3) / factor), out = new Int16Array(Math.max(0, n));
    for (let i = 0; i < n; i++) {
      const x = i * factor, j = Math.floor(x), f = x - j, p0 = src[j > 0 ? j - 1 : 0], p1 = src[j], p2 = src[j + 1], p3 = src[j + 2];
      const v = p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
      out[i] = Math.max(-32768, Math.min(32767, Math.round(v)));
    }
    return out;
  }
  /** 16 кГц → 8 кГц */
  function halve(pcm) {
    const out = new Int16Array(pcm.length >> 1);
    for (let i = 0; i < out.length; i++) { const j = i * 2; out[i] = ((pcm[j - 1] || 0) + 2 * pcm[j] + (pcm[j + 1] || 0)) / 4; }
    return out;
  }
  /** Уривки для Shazam: до 12 с, найгучніші першими, розкидані по всьому відео. */
  function windows(pcm, count) {
    const len = 12 * 16000;
    if (pcm.length <= len * 1.15) return [pcm.subarray(0, len)];
    const step = Math.max(16000 * 3, Math.floor((pcm.length - len) / 11)), all = [];
    for (let at = 0; at + len <= pcm.length; at += step) { let e = 0; for (let i = at; i < at + len; i += 16) e += pcm[i] * pcm[i]; all.push([at, e]); }
    all.sort((a, b) => b[1] - a[1]);
    const out = [];
    for (const w of all) if (out.length < count && out.every(o => Math.abs(o[0] - w[0]) >= len * 0.5)) out.push(w);
    return out.map(w => pcm.subarray(w[0], w[0] + len));
  }
  const loud = pcm => { let e = 0; for (let i = 0; i < pcm.length; i += 8) e += pcm[i] * pcm[i]; return Math.sqrt(e * 8 / Math.max(1, pcm.length)); };

  root.Listen = { level, signature, shazamPeaks, print, compare, scale, halve, windows, loud };
})(typeof globalThis !== 'undefined' ? globalThis : this);
