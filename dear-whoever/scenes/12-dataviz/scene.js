// DEAR WHOEVER, scene 12: data storytelling. The drift of one bottle, 1966 to 2026, drawn as a chart.
import { clamp, lerp, seg, ss, eio, eo, back, mulberry, hash, vnoise, TAU } from '/core/lib.js';
import { LAND } from './land.js';

const W = 1920, H = 1080;
const DUR = 226 / 24;
window.DUR = DUR;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');

const PAPER = '#F3ECDD', INK = '#2B2723', GREY = '#8E867A', PALE = '#CFC6B5', RED = '#D2362B', BLUE = '#2E5DA6';
const SERIF = '"News", serif', MONO = '"Plex", monospace', HANDF = '"Cav", cursive';
const RAD = Math.PI / 180;

// ---------- numbers (all derived from these)
const Y0 = 1966, YEARS = 60;
const DAYS = YEARS * 365 + 15;            // 15 leap days fall between mid-1966 and mid-2026
const KM_PER_DAY = 7;                     // a slow surface drift, about 8 cm/s
const KM = DAYS * KM_PER_DAY;
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ---------- map (world units = screen pixels of the wide shot)
const MAP = { x: 140, y: 236, k: 1240 / 360 };
const proj = (lon, lat) => [MAP.x + (lon - LAND.lon0) * MAP.k, MAP.y + (LAND.lat0 - lat) * MAP.k];
const MAPW = 360 * MAP.k, MAPH = LAND.rows * LAND.step * MAP.k;

// the drift: out of the north-east Atlantic, round the Cape, through the Indies, up the Pacific,
// through the Bering Strait, across the Arctic with the ice, and home from the north
const WAY = [[-11, 51], [-15, 45], [-19, 36], [-19, 26], [-24, 15], [-36, 11], [-49, 15], [-58, 23], [-61, 31], [-52, 37], [-40, 36], [-33, 28],
  [-30, 16], [-27, 4], [-29, -10], [-24, -24], [-9, -34], [8, -39], [20, -40], [33, -38], [46, -33], [57, -24], [62, -11], [70, -3], [82, -5],
  [93, -10], [103, -13], [113, -12.5], [124, -11.5], [134, -9.5], [142, -10], [150, -13], [158, -10], [160, 2], [152, 11], [138, 17], [129, 25],
  [138, 32], [152, 37], [170, 40], [184, 44], [190, 37], [181, 29], [167, 27], [159, 33], [165, 42], [177, 50], [185, 56], [190, 62],
  [191.5, 66], [189, 71], [172, 77], [140, 81], [100, 83.5], [60, 83.5], [28, 82.5], [6, 79], [2, 72], [-3, 66], [-8, 61], [-11, 56], [-11, 51]];
const N_PATH = 2400;
const PATH = (() => {
  const P = WAY.map(w => proj(w[0], w[1])), raw = [];
  const cr = (a, b, c, d, u) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let j = 0; j < 24; j++) { const u = j / 24; raw.push([cr(a[0], b[0], c[0], d[0], u), cr(a[1], b[1], c[1], d[1], u)]); }
  }
  raw.push(P[P.length - 1]);
  // a little wander, pinned to zero at both ends
  const n = raw.length;
  for (let i = 1; i < n - 1; i++) {
    const tx = raw[i + 1][0] - raw[i - 1][0], ty = raw[i + 1][1] - raw[i - 1][1], l = Math.hypot(tx, ty) || 1;
    const env = Math.min(1, i / 30, (n - 1 - i) / 30), w = (vnoise(i * 0.11 + 5) - 0.5) * 5.2 + (vnoise(i * 0.37 + 90) - 0.5) * 2.2;
    raw[i] = [raw[i][0] - ty / l * w * env, raw[i][1] + tx / l * w * env, 0];
  }
  const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const out = []; let k = 0;
  for (let i = 0; i <= N_PATH; i++) {
    const s = cum[n - 1] * i / N_PATH; while (k < n - 2 && cum[k + 1] < s) k++;
    const u = (s - cum[k]) / ((cum[k + 1] - cum[k]) || 1);
    out.push([lerp(raw[k][0], raw[k + 1][0], u), lerp(raw[k][1], raw[k + 1][1], u)]);
  }
  return out;
})();
const START = PATH[0];
const pathAt = p => { const f = clamp(p) * N_PATH, i = Math.min(N_PATH - 1, Math.floor(f)), u = f - i; return [lerp(PATH[i][0], PATH[i + 1][0], u), lerp(PATH[i][1], PATH[i + 1][1], u)]; };

// land dots, with a channel carved along the route so the line never runs over a dot
const DOTS = (() => {
  const out = [], step = LAND.step * MAP.k;
  const near = (x, y) => { for (let i = 0; i <= N_PATH; i += 3) { const dx = PATH[i][0] - x, dy = PATH[i][1] - y; if (dx * dx + dy * dy < 38) return true; } return false; };
  for (let r = 0; r < LAND.rows; r++) for (let c = 0; c < LAND.cols; c++) {
    const v = +LAND.cov[r][c], x = MAP.x + (c + 0.5) * step, y = MAP.y + (r + 0.5) * step;
    out.push({ x, y, land: v >= 4 && !near(x, y), r: 1.75 + 1.35 * Math.min(1, v / 8) });
  }
  return out;
})();

// ---------- timing
const T0 = 0.9, T1 = 7.15;
const prog = t => { const u = seg(t, T0, T1); return lerp(u, ss(u), 0.55); };
const tOfP = p => { let a = T0, b = T1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (prog(m) < p) a = m; else b = m; } return (a + b) / 2; };
const DECADES = [1, 2, 3, 4, 5].map(k => ({ p: k / 6, year: Y0 + k * 10, t: tOfP(k / 6) }));
window.EV = [
  { t: 0.2, type: 'whoosh' },
  ...DECADES.map(d => ({ t: +d.t.toFixed(3), type: 'blip' })),
  { t: T1, type: 'chime' },
  { t: 7.8, type: 'whoosh' },
];

// ---------- camera: world point F sits at screen (960,560)
const ZC = 4, GL = 300 / ZC, PIN = 0.38 * GL;        // glyph length in world units; the glyph rides above its point
const C = { z: 1, x: 960, y: 560 };
function setCam(t) {
  const e = t < 5 ? 1 - eio(seg(t, 0.125, 2.35)) : eio(seg(t, 7.75, 9.25));
  const drift = 1 + 0.035 * ss(seg(t, 2.0, 7.8)) * (t < 5 ? 1 : 1 - eio(seg(t, 7.75, 9.25)));
  const h = pathAt(prog(t));
  C.z = Math.exp(Math.log(ZC) * e) * drift;
  C.x = lerp(940, h[0], e); C.y = lerp(552, h[1] - PIN, e);
}
const camOn = () => ctx.setTransform(C.z, 0, 0, C.z, 960 - C.x * C.z, 560 - C.y * C.z);

// ---------- paper
let grainPat, blotch;
function buildPaper() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const r = mulberry(5); x.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const px = r() * S, py = r() * S, a = r() * TAU, l = 4 + r() * 16;
    x.strokeStyle = r() < 0.5 ? `rgba(120,100,70,${0.03 + r() * 0.05})` : `rgba(255,252,240,${0.08 + r() * 0.12})`;
    x.lineWidth = 0.5 + r() * 0.7;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); }
  }
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(90,75,50,${r() * 0.05})`; x.fillRect(r() * S, r() * S, 1, 1); }
  grainPat = ctx.createPattern(c, 'repeat');
  // large soft tonal drift, world space
  blotch = document.createElement('canvas'); blotch.width = 384; blotch.height = 216; const b = blotch.getContext('2d');
  const im = b.createImageData(384, 216), lat = []; const r2 = mulberry(9); for (let i = 0; i < 400; i++) lat.push(r2());
  const nz = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let ux = x - ix, uy = y - iy; ux = ux * ux * (3 - 2 * ux); uy = uy * uy * (3 - 2 * uy); const L = (a, b) => lat[(a % 20) + (b % 20) * 20]; return lerp(lerp(L(ix, iy), L(ix + 1, iy), ux), lerp(L(ix, iy + 1), L(ix + 1, iy + 1), ux), uy); };
  for (let j = 0; j < 216; j++) for (let i = 0; i < 384; i++) {
    const n = 0.6 * nz(i / 56, j / 56) + 0.4 * nz(i / 20 + 7, j / 20 + 3) - 0.5, k = (j * 384 + i) * 4;
    if (n > 0) { im.data[k] = 255; im.data[k + 1] = 250; im.data[k + 2] = 236; im.data[k + 3] = n * 150; } else { im.data[k] = 150; im.data[k + 1] = 125; im.data[k + 2] = 85; im.data[k + 3] = -n * 70; }
  }
  b.putImageData(im, 0, 0);
}

// ---------- the bottle glyph (local units: L = 300, drawn at any size)
const prof = (() => {
  const q = [], r = 0.03;
  for (let i = 0; i <= 6; i++) { const a = (Math.PI / 2) * i / 6; q.push([-0.5 + r - r * Math.cos(a), 0.15 - r + r * Math.sin(a)]); }
  q.push([0.08, 0.15]);
  for (let i = 1; i <= 14; i++) { const u = i / 14, v = 1 - u; q.push([v * v * v * 0.08 + 3 * v * v * u * 0.15 + 3 * v * u * u * 0.15 + u * u * u * 0.22, v * v * v * 0.15 + 3 * v * v * u * 0.15 + 3 * v * u * u * 0.055 + u * u * u * 0.055]); }
  q.push([0.41, 0.055], [0.41, 0.068], [0.44, 0.068]);
  return q;
})();
const GLASS = prof.map(v => [v[0] * 300, -v[1] * 300]).concat(prof.map(v => [v[0] * 300, v[1] * 300]).reverse());
const tracePts = q => { ctx.beginPath(); q.forEach((v, i) => i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])); ctx.closePath(); };
function drawGlyph(x, y, len, aDeg) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-aDeg * RAD); ctx.scale(len / 300, len / 300);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // glass
  tracePts(GLASS); ctx.fillStyle = 'rgba(243,236,221,0.90)'; ctx.fill();
  const gg = ctx.createLinearGradient(0, -45, 0, 45); gg.addColorStop(0, 'rgba(150,198,180,0.50)'); gg.addColorStop(1, 'rgba(120,176,160,0.34)');
  ctx.fillStyle = gg; ctx.fill();
  // note
  ctx.fillStyle = '#FBF6E6'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.rect(-114, -22.5, 120, 45); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1.6; ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.moveTo(-108, -11); ctx.lineTo(0, -11); ctx.moveTo(-8, -22); ctx.bezierCurveTo(-20, -8, -20, 8, -8, 22); ctx.stroke();
  ctx.globalAlpha = 1;
  // red thread
  ctx.strokeStyle = RED; ctx.lineWidth = 7.5; ctx.beginPath(); ctx.moveTo(-54, -24.5); ctx.lineTo(-54, 24.5); ctx.stroke();
  ctx.lineWidth = 3.4; ctx.beginPath();
  ctx.moveTo(-54, -25); ctx.bezierCurveTo(-74, -46, -80, -22, -54, -25); ctx.bezierCurveTo(-30, -46, -26, -22, -54, -25); ctx.stroke();
  // highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-118, -33.5); ctx.lineTo(10, -33.5); ctx.stroke();
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(74, -8.5); ctx.lineTo(112, -8.5); ctx.stroke();
  // cork
  ctx.fillStyle = '#CDA873'; ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.rect(132, -13.5, 18, 27); ctx.fill(); ctx.stroke();
  // outline
  tracePts(GLASS); ctx.lineWidth = 4.4; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
}

// ---------- text helpers
function label(s, x, y, font, col, o = {}) {
  ctx.save(); ctx.font = font; ctx.fillStyle = col; ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'alphabetic';
  if (o.a !== undefined) ctx.globalAlpha *= o.a;
  if (o.sp) ctx.letterSpacing = o.sp;
  if (o.halo) { ctx.strokeStyle = PAPER; ctx.lineWidth = o.halo; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillText(s, x, y); ctx.restore();
}
// handwriting: written on left to right, each glyph a little off the line
function hand(s, x, y, size, col, p, o = {}) {
  if (p <= 0) return;
  ctx.save(); ctx.font = `600 ${size}px ${HANDF}`; ctx.fillStyle = col; ctx.textBaseline = 'alphabetic';
  const full = ctx.measureText(s).width; let cx = o.align === 'right' ? x - full : x;
  const n = Math.ceil(s.length * clamp(p));
  for (let i = 0; i < n; i++) {
    const ch = s[i], w = ctx.measureText(ch).width, j = hash(i * 3.7 + s.length);
    ctx.save(); ctx.translate(cx, y + (j - 0.5) * size * 0.05); ctx.rotate((hash(i * 9.1 + 2) - 0.5) * 0.05);
    if (o.halo) { ctx.strokeStyle = PAPER; ctx.lineWidth = size * 0.28; ctx.lineJoin = 'round'; ctx.strokeText(ch, 0, 0); }
    ctx.globalAlpha = 0.86 + 0.14 * j; ctx.fillText(ch, 0, 0); ctx.restore();
    cx += w;
  }
  ctx.restore();
}
function wobbly(pts, col, w, p) {       // a pencil leader
  if (p <= 0) return;
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.globalAlpha = 0.85;
  const n = Math.max(2, Math.ceil(pts.length * clamp(p)));
  ctx.beginPath(); for (let i = 0; i < n; i++) i ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1]);
  ctx.stroke(); ctx.restore();
}
const curve = (a, c, b, n = 20) => { const q = []; for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u; q.push([v * v * a[0] + 2 * v * u * c[0] + u * u * b[0] + (hash(i * 4.3) - 0.5) * 0.5, v * v * a[1] + 2 * v * u * c[1] + u * u * b[1] + (hash(i * 7.9) - 0.5) * 0.5]); } return q; };
const ring = (cx, cy, r, a0, a1, n = 24) => { const q = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); q.push([cx + r * Math.cos(a), cy + r * Math.sin(a) * 0.92]); } return q; };

// ---------- layers
function drawPaper() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  camOn(); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(blotch, -1500, -1200, 5000, 3200);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = grainPat; ctx.fillRect(0, 0, W, H);
}
function drawMap() {
  camOn();
  const x0 = C.x - 960 / C.z - 6, x1 = C.x + 960 / C.z + 6, y0 = C.y - 560 / C.z - 6, y1 = C.y + 520 / C.z + 6;
  // the paper's own dot grid: sea
  ctx.fillStyle = 'rgba(150,140,120,0.30)'; ctx.beginPath();
  for (const d of DOTS) if (!d.land && d.x > x0 && d.x < x1 && d.y > y0 && d.y < y1) { ctx.moveTo(d.x + 0.62, d.y); ctx.arc(d.x, d.y, 0.62, 0, TAU); }
  ctx.fill();
  ctx.fillStyle = '#C9C0AC'; ctx.beginPath();
  for (const d of DOTS) if (d.land && d.x > x0 && d.x < x1 && d.y > y0 && d.y < y1) { ctx.moveTo(d.x + d.r, d.y); ctx.arc(d.x, d.y, d.r, 0, TAU); }
  ctx.fill();
  // frame ticks: a few meridians and the equator, named in mono
  ctx.strokeStyle = 'rgba(43,39,35,0.28)'; ctx.lineWidth = 0.8; ctx.setLineDash([2, 5]);
  const eq = proj(0, 0)[1]; ctx.beginPath(); ctx.moveTo(MAP.x, eq); ctx.lineTo(MAP.x + MAPW, eq); ctx.stroke(); ctx.setLineDash([]);
  label('EQUATOR', MAP.x + MAPW - 4, eq - 6, `400 12px ${MONO}`, GREY, { align: 'right', sp: '1px' });
  ctx.strokeStyle = 'rgba(43,39,35,0.5)'; ctx.lineWidth = 1;
  for (const lon of [-120, -60, 0, 60, 120, 180]) {
    const x = proj(lon, 0)[0]; ctx.beginPath(); ctx.moveTo(x, MAP.y + MAPH + 4); ctx.lineTo(x, MAP.y + MAPH + 10); ctx.stroke();
    label(lon === 0 ? '0\u00B0' : (Math.abs(lon) + '\u00B0' + (lon < 0 || lon === 180 ? (lon === 180 ? '' : 'W') : 'E')), x, MAP.y + MAPH + 26, `400 12.5px ${MONO}`, GREY, { align: 'center' });
  }
}
function drawTrack(t, p) {
  camOn();
  const n = Math.floor(p * N_PATH), head = pathAt(p);
  if (p > 0) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const run = (w, col, off) => {
      ctx.beginPath(); ctx.moveTo(PATH[0][0], PATH[0][1]);
      for (let i = 1; i <= n; i++) ctx.lineTo(PATH[i][0] + (off ? (hash(i * 1.3) - 0.5) * off : 0), PATH[i][1] + (off ? (hash(i * 2.9) - 0.5) * off : 0));
      ctx.lineTo(head[0], head[1]); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
    };
    run(6.4, 'rgba(243,236,221,0.9)', 0);       // paper halo keeps the line clear of the dots
    run(3.2, RED, 0);
    run(0.9, 'rgba(150,20,14,0.5)', 1.1);      // pencil grain
  }
  // decade marks pinned to the line
  const OFF = [[-10, 16, 'right'], [0, 22, 'center'], [-12, -12, 'right'], [14, 18, 'left'], [0, 26, 'center']];
  DECADES.forEach((d, i) => {
    if (p < d.p) return;
    const q = pathAt(d.p), k = seg(t, d.t, d.t + 0.22), s = back(k, 2.2);
    const rip = seg(t, d.t, d.t + 0.55);
    if (rip < 1) { ctx.strokeStyle = `rgba(43,39,35,${0.5 * (1 - rip)})`; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(q[0], q[1], 4 + 13 * eo(rip), 0, TAU); ctx.stroke(); }
    ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(q[0], q[1], 4.2 * s, 0, TAU); ctx.fill(); ctx.stroke();
    label(String(d.year), q[0] + OFF[i][0], q[1] + OFF[i][1], `500 15px ${MONO}`, INK, { align: OFF[i][2], a: k, halo: 4 });
  });
  // start dot
  const close = seg(t, T1, T1 + 0.3);
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(START[0], START[1], 4.6 + 1.6 * Math.sin(Math.PI * close), 0, TAU); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(START[0], START[1], 4.6 + 1.6 * Math.sin(Math.PI * close), 0, TAU); ctx.stroke();
  if (t >= T1) for (let k = 0; k < 2; k++) {       // the loop closes: a ripple from the first dot
    const r = seg(t, T1 + k * 0.16, T1 + k * 0.16 + 0.8);
    if (r > 0 && r < 1) { ctx.strokeStyle = `rgba(210,54,43,${0.8 * (1 - r)})`; ctx.lineWidth = 1.6 * (1 - r) + 0.4; ctx.beginPath(); ctx.arc(START[0], START[1], 6 + 34 * eo(r), 0, TAU); ctx.stroke(); }
  }
}
function drawNotes(t) {
  camOn();
  const sx = START[0], sy = START[1];
  // blue pencil: memory. red pencil: the record
  const p1 = seg(t, 1.0, 1.9);
  hand('thrown here, 1966', sx - 48, sy - 24, 24, BLUE, p1, { align: 'right', halo: true });
  wobbly(curve([sx - 40, sy - 27], [sx - 24, sy - 30], [sx - 10, sy - 6]), BLUE, 1.1, seg(t, 1.7, 2.1));
  wobbly(ring(sx, sy, 9.5, -2.5, 3.2), BLUE, 1.1, seg(t, 2.0, 2.4));
  const p2 = seg(t, T1 + 0.15, T1 + 0.95);
  hand('found here, 2026', sx - 48, sy + 5, 24, RED, p2, { align: 'right', halo: true });
  wobbly(curve([sx - 40, sy - 1], [sx - 28, sy + 4], [sx - 14, sy + 4]), RED, 1.1, seg(t, T1 + 0.8, T1 + 1.1));
  wobbly(ring(sx, sy, 12.5, 2.9, 8.4), RED, 1.2, seg(t, T1 + 1.0, T1 + 1.4));
  // the ice
  const ice = proj(118, 83), tI = tOfP(0.9);
  hand('years in the ice', ice[0] - 6, ice[1] + 27, 25, BLUE, seg(t, tI, tI + 0.7), { halo: true });
  // the passage
  const cape = proj(22, -40), tC = tOfP(0.3);
  hand('round the Cape', cape[0] - 30, cape[1] + 30, 25, BLUE, seg(t, tC, tC + 0.6), { halo: true });
}
function drawFurniture(t, p) {
  camOn();
  const year = Y0 + Math.floor(YEARS * p + 1e-6), days = Math.round(DAYS * p), km = days * KM_PER_DAY, yrs = Math.floor(YEARS * p + 1e-6);
  // headline
  label('THE DRIFT OF ONE MESSAGE BOTTLE \u00B7 1966\u20132026', MAP.x, 112, `500 17px ${MONO}`, GREY, { sp: '1.6px' });
  label('What is the world like?', MAP.x - 3, 182, `500 62px ${SERIF}`, INK);
  // time axis
  const ax = MAP.x, aw = MAPW, ay = 800;
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + aw, ay); ctx.stroke();
  for (let k = 0; k <= 60; k++) {
    const x = ax + aw * k / 60, big = k % 10 === 0;
    ctx.strokeStyle = big ? INK : 'rgba(43,39,35,0.4)'; ctx.lineWidth = big ? 1.2 : 0.8; ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x, ay + (big ? 9 : 4)); ctx.stroke();
    if (big) label(String(Y0 + k), x, ay + 31, `${Y0 + k <= year ? 500 : 400} 16px ${MONO}`, Y0 + k <= year ? INK : GREY, { align: 'center' });
  }
  ctx.strokeStyle = RED; ctx.lineWidth = 4; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(ax, ay - 3.5); ctx.lineTo(ax + aw * p, ay - 3.5); ctx.stroke();
  ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(ax + aw * p, ay - 7); ctx.lineTo(ax + aw * p - 6, ay - 18); ctx.lineTo(ax + aw * p + 6, ay - 18); ctx.closePath(); ctx.fill();
  // the column
  const cx = 1452, cw = 328;
  const rule = y => { ctx.strokeStyle = 'rgba(43,39,35,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + cw, y); ctx.stroke(); };
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, MAP.y); ctx.lineTo(cx + cw, MAP.y); ctx.stroke();
  label('YEAR', cx, MAP.y + 28, `500 16px ${MONO}`, GREY, { sp: '1.4px' });
  label(String(year), cx - 4, MAP.y + 118, `500 100px ${MONO}`, INK, { sp: '-3px' });
  rule(MAP.y + 146);
  label('DAYS AT SEA', cx, MAP.y + 174, `500 16px ${MONO}`, GREY, { sp: '1.4px' });
  label(fmt(days), cx + cw, MAP.y + 226, `500 46px ${MONO}`, INK, { align: 'right', sp: '-1px' });
  rule(MAP.y + 248);
  label('DISTANCE DRIFTED, KM', cx, MAP.y + 276, `500 16px ${MONO}`, GREY, { sp: '1.4px' });
  label(fmt(km), cx + cw, MAP.y + 328, `500 46px ${MONO}`, INK, { align: 'right', sp: '-1px' });
  hand('about 7 km a day', cx + cw - 4, MAP.y + 366, 28, BLUE, seg(t, 3.0, 3.8), { align: 'right' });
  rule(MAP.y + 388);
  // the answer took: a quiet running figure that resolves when the loop closes
  label('TIME TO ANSWER', cx, MAP.y + 418, `500 16px ${MONO}`, GREY, { sp: '1.4px' });
  const land = seg(t, T1, T1 + 0.28), pop = 1 + 0.16 * Math.sin(Math.PI * land) * (1 - land * 0.4);
  const done = t >= T1, bx = cx + 172, by = MAP.y + 556;
  ctx.save(); ctx.translate(bx, by); ctx.scale(pop, pop);
  label(String(done ? YEARS : yrs), 0, 0, `600 168px ${SERIF}`, done ? RED : '#B9B0A0', { align: 'right', sp: '-4px' });
  label('years', 16, 0, `${done ? 500 : 400} italic 62px ${SERIF}`, done ? INK : '#B9B0A0');
  ctx.restore();
  // red pencil underline, struck once
  const ul = seg(t, T1 + 0.2, T1 + 0.6);
  if (ul > 0) { ctx.strokeStyle = RED; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.beginPath(); const xa = cx + 6, xb = cx + 6 + (cw - 14) * eo(ul); ctx.moveTo(xa, by + 26); ctx.quadraticCurveTo((xa + xb) / 2, by + 20, xb, by + 24); ctx.stroke(); }
  return { year };
}
function drawMarker(t, p) {
  camOn();
  const h = pathAt(p), live = ss(seg(t, 0.125, 1.1)) * (1 - ss(seg(t, 8.3, 9.2)));
  const bob = Math.sin(t * 3.1) * 1.1 * live, tilt = 25 + (Math.sin(t * 2.3 + 0.6) * 4.5 + Math.sin(t * 5.1) * 1.2) * live;
  const bx = h[0], by = h[1] - PIN + bob;
  // pin stem and soft shadow: the glyph floats over its point
  ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(h[0], h[1] - 4.5); ctx.lineTo(h[0], by + 6); ctx.stroke();
  ctx.save(); ctx.translate(bx + 1.2, by + 4.2); ctx.rotate(-tilt * RAD); ctx.scale(GL / 300, GL / 300); ctx.filter = `blur(${1.2 * C.z}px)`; tracePts(GLASS); ctx.fillStyle = 'rgba(60,45,25,0.22)'; ctx.fill(); ctx.restore();
  if (p > 0 && p < 1) { ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(h[0], h[1], 3.4, 0, TAU); ctx.fill(); }
  drawGlyph(bx, by, GL, tilt);
}

// ---------- caption: the figure caption, on a paper band
const CAPS = [
  { t0: 0.3, t1: 5.8, words: [['Oh,', 0.3], ['dear', 0.75], ['whoever,', 1.15], ['you', 2.15], ['asked', 2.45], ['me', 2.85], ['what', 3.15], ['the', 3.45], ['world', 3.7], ['is', 4.1], ['like', 4.35]] },
  { t0: 5.8, t1: DUR - 0.3, words: [['It', 5.8], ['took', 6.0], ['me', 6.15], ['sixty', 6.3], ['years', 6.85], ['to', 7.6], ['say', 7.9]] },
];
function drawCaption(t, year) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, 852, 0, 884); g.addColorStop(0, 'rgba(243,236,221,0)'); g.addColorStop(1, 'rgba(243,236,221,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 852, W, 32); ctx.fillStyle = PAPER; ctx.fillRect(0, 884, W, H - 884);
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = grainPat; ctx.fillRect(0, 884, W, H - 884); ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(160, 896.5); ctx.lineTo(1760, 896.5); ctx.stroke();
  label(year > Y0 ? `DRAWN SO FAR \u00B7 ${Y0}\u2013${year}` : `DRAWN SO FAR \u00B7 ${Y0}`, 160, 924, `500 17px ${MONO}`, GREY, { sp: '1.6px' });
  for (const c of CAPS) {
    if (t < c.t0 || t >= c.t1) continue;
    ctx.save(); ctx.font = `500 56px ${SERIF}`; ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic';
    let x = 158; const sp = ctx.measureText(' ').width;
    for (const [w, tw] of c.words) {
      const a = seg(t, tw, tw + 0.14);
      if (a > 0) { ctx.globalAlpha = a; ctx.fillStyle = (w === 'sixty' || w === 'years') ? RED : INK; ctx.fillText(w, x, 988 + 5 * (1 - eo(a))); }
      x += ctx.measureText(w).width + sp;
    }
    ctx.restore();
  }
}

function render(t) {
  t = clamp(t, 0, DUR);
  const p = prog(t);
  setCam(t);
  drawPaper();
  drawMap();
  const st = drawFurniture(t, p);
  drawTrack(t, p);
  drawNotes(t);
  drawMarker(t, p);
  drawCaption(t, st.year);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (location.search.includes('guide')) {
    ctx.save(); ctx.translate(960, 560); ctx.rotate(-25 * RAD); ctx.strokeStyle = '#00c8ff'; ctx.lineWidth = 1.5; tracePts(GLASS); ctx.stroke(); ctx.strokeRect(132, -13.5, 18, 27); ctx.restore();
  }
}
window.render = render;

Promise.all(['500 56px "News"', '600 56px "News"', '400 56px "News"', 'italic 500 56px "News"', 'italic 400 56px "News"', '400 14px "Plex"', '500 14px "Plex"', '600 20px "Cav"'].map(f => document.fonts.load(f)))
  .then(() => document.fonts.ready).then(() => { buildPaper(); render(0); window.READY = true; });
