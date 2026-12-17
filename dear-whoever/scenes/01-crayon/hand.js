// A child's print hand as single-stroke glyphs. Baseline y=0, x-height y=-1, ascender y=-1.9.
// Each glyph: { w, s:[stroke,...] }, stroke = { p:[[x,y],...], poly?:true (straight segments), dot?:true }
const G = {
  D: { w: 1.25, s: [{ p: [[0.08, -1.9], [0.1, 0]], poly: 1 }, { p: [[0.06, -1.88], [0.7, -1.78], [1.08, -1.05], [0.8, -0.18], [0.08, 0.02]] }] },
  e: { w: 0.98, s: [{ p: [[0.12, -0.5], [0.5, -0.52], [0.84, -0.54], [0.74, -0.9], [0.45, -1.0], [0.16, -0.8], [0.08, -0.42], [0.26, -0.07], [0.56, 0], [0.86, -0.17]] }] },
  a: { w: 1.02, s: [{ p: [[0.78, -0.8], [0.5, -1.0], [0.16, -0.8], [0.08, -0.4], [0.3, -0.03], [0.6, -0.12], [0.8, -0.5]] }, { p: [[0.8, -1.0], [0.8, -0.5], [0.82, -0.1], [0.95, 0]] }] },
  r: { w: 0.82, s: [{ p: [[0.1, -1], [0.12, 0]], poly: 1 }, { p: [[0.12, -0.6], [0.3, -0.9], [0.55, -1.0], [0.76, -0.86]] }] },
  w: { w: 1.22, s: [{ p: [[0, -1], [0.27, 0], [0.52, -0.78], [0.77, 0], [1.04, -1]], poly: 1 }] },
  h: { w: 0.98, s: [{ p: [[0.1, -1.9], [0.12, 0]], poly: 1 }, { p: [[0.12, -0.55], [0.36, -0.95], [0.64, -0.95], [0.78, -0.6], [0.8, 0]] }] },
  o: { w: 1.0, s: [{ p: [[0.5, -1], [0.16, -0.82], [0.08, -0.45], [0.3, -0.03], [0.6, -0.03], [0.85, -0.4], [0.8, -0.8], [0.52, -1.0], [0.38, -0.95]] }] },
  v: { w: 0.92, s: [{ p: [[0, -1], [0.4, 0], [0.8, -1]], poly: 1 }] },
  f: { w: 0.78, s: [{ p: [[0.76, -1.72], [0.56, -1.92], [0.36, -1.8], [0.3, -1.4], [0.3, -0.7], [0.32, 0]] }, { p: [[0.02, -1.0], [0.66, -1.02]], poly: 1 }] },
  i: { w: 0.42, s: [{ p: [[0.15, -1], [0.17, 0]], poly: 1 }, { p: [[0.16, -1.46]], dot: 1 }] },
  n: { w: 0.98, s: [{ p: [[0.1, -1], [0.12, 0]], poly: 1 }, { p: [[0.12, -0.6], [0.36, -0.95], [0.62, -0.95], [0.76, -0.6], [0.78, 0]] }] },
  d: { w: 1.02, s: [{ p: [[0.78, -0.8], [0.5, -1.0], [0.16, -0.8], [0.08, -0.4], [0.3, -0.03], [0.6, -0.12], [0.8, -0.5]] }, { p: [[0.8, -1.9], [0.82, 0]], poly: 1 }] },
  s: { w: 0.86, s: [{ p: [[0.72, -0.82], [0.5, -1.0], [0.22, -0.9], [0.18, -0.66], [0.45, -0.5], [0.7, -0.32], [0.65, -0.08], [0.4, 0], [0.12, -0.15]] }] },
  t: { w: 0.82, s: [{ p: [[0.35, -1.62], [0.35, -0.9], [0.36, -0.22], [0.48, 0], [0.68, -0.06]] }, { p: [[0.04, -1.0], [0.72, -1.03]], poly: 1 }] },
  l: { w: 0.42, s: [{ p: [[0.15, -1.9], [0.17, 0]], poly: 1 }] },
  k: { w: 0.92, s: [{ p: [[0.1, -1.9], [0.12, 0]], poly: 1 }, { p: [[0.72, -1.0], [0.14, -0.45], [0.76, 0]], poly: 1 }] },
  ',': { w: 0.46, s: [{ p: [[0.16, -0.12], [0.2, 0.1], [0.06, 0.32]] }] },
  '?': { w: 0.92, s: [{ p: [[0.1, -1.5], [0.26, -1.86], [0.6, -1.86], [0.76, -1.5], [0.6, -1.15], [0.42, -0.9], [0.4, -0.52]] }, { p: [[0.4, -0.04]], dot: 1 }] },
};
export const LINES = ['Dear whoever', 'finds this,', 'what is the', 'world like?'];
const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
function cr(pts, n = 7) {   // open Catmull-Rom
  const m = pts.length, out = [];
  for (let i = 0; i < m - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(m - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); }
  }
  out.push(pts[m - 1]); return out;
}
// Lay the note out. unit = x-height in px; returns strokes in px (origin = left end of first baseline's x-height top-left box)
// Each stroke: { pts, len, u0, u1 (write-on window, 0..1 over the whole note), dot, line, word }
export function buildNote({ unit = 11, pitch = 2.45, seed = 3 } = {}) {
  const strokes = []; let clock = 0, wordI = 0, maxW = 0;
  LINES.forEach((str, li) => {
    let x = (li === 1 ? 0.25 : li === 3 ? 0.1 : 0) ; const by = 1.9 + li * pitch; const slope = (hash(seed + li * 7.7) - 0.5) * 0.05 - 0.012;
    [...str].forEach((ch, ci) => {
      if (ch === ' ') { x += 0.72; clock += 1.6; wordI++; return; }
      const g = G[ch]; const k = ci + li * 31;
      const sc = 0.94 + hash(seed + k * 3.3) * 0.16, rot = (hash(seed + k * 5.1) - 0.5) * 0.13, dy = (hash(seed + k * 9.7) - 0.5) * 0.14;
      const c = Math.cos(rot), s = Math.sin(rot);
      for (const st of g.s) {
        let p = st.p.map(([px, py]) => { const X = px * sc, Y = py * sc; return [(x + X * c - Y * s) * unit, (by + dy + x * slope + X * s + Y * c) * unit]; });
        if (!st.poly && !st.dot) p = cr(p);
        let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        const dur = st.dot ? 0.35 : len / unit;             // time in "x-heights of travel"
        clock += 0.45;                                       // pen lift
        strokes.push({ pts: p, len, a: clock, b: clock + dur, dot: !!st.dot, line: li, word: wordI });
        clock += dur;
      }
      x += g.w * sc + 0.2;
    });
    maxW = Math.max(maxW, x); clock += 3.2; wordI++;
  });
  for (const s of strokes) { s.u0 = s.a / clock; s.u1 = s.b / clock; }
  return { strokes, width: maxW * unit, height: (1.9 + (LINES.length - 1) * pitch + 0.4) * unit, unit };
}
// pen position at progress u (0..1): on the paper while inside a stroke, gliding (lifted) between strokes
export function penAt(note, u) {
  const S = note.strokes; let prev = null;
  for (const s of S) {
    if (u < s.u0) { const a = prev ? prev.pts[prev.pts.length - 1] : [s.pts[0][0] - note.unit * 0.3, s.pts[0][1] - note.unit * 0.9]; const b = s.pts[0]; const u0 = prev ? prev.u1 : Math.min(0, s.u0 - 0.02); let k = (u - u0) / Math.max(1e-6, s.u0 - u0); k = Math.max(0, Math.min(1, k)); k = k * k * (3 - 2 * k); return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, down: false, lift: Math.sin(Math.PI * k) }; }
    if (u <= s.u1) { const k = s.dot ? 0 : (u - s.u0) / (s.u1 - s.u0); let d = k * s.len; for (let i = 1; i < s.pts.length; i++) { const l = Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); if (d <= l) { const q = d / (l || 1); return { x: s.pts[i - 1][0] + (s.pts[i][0] - s.pts[i - 1][0]) * q, y: s.pts[i - 1][1] + (s.pts[i][1] - s.pts[i - 1][1]) * q, down: true, lift: 0 }; } d -= l; } const e = s.pts[s.pts.length - 1]; return { x: e[0], y: e[1], down: true, lift: 0 }; }
    prev = s;
  }
  const e = prev.pts[prev.pts.length - 1]; return { x: e[0], y: e[1], down: false, lift: 1 };
}
