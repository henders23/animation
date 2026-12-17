// The beach at golden hour, 2026: a flat, value-planned reference that plate.js turns into knife strokes.
// Same place as scene 01: horizon 400, lighthouse at x=300 on the low headland (left), sun over the water (right).
import { Ref, paintRef, seedRng } from './engine/plate.js';
import { BRUSH, DAB } from './engine/impasto.js';

export const HOR = 400, SUN = [1480, 338], LH = [300, 344];
export const SHORE = [[455, 402], [600, 440], [800, 515], [980, 610], [1120, 720], [1260, 850], [1360, 970], [1440, 1090]];

function cr(pts, n = 10) {
  const m = pts.length, out = [];
  for (let i = 0; i < m - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(m - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3), .5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); } }
  out.push(pts[m - 1]); return out;
}
export const shore = cr(SHORE, 10);
// shoreline x at a given y
export function shoreAt(y) { for (let i = 1; i < shore.length; i++) if (shore[i][1] >= y) { const a = shore[i - 1], b = shore[i], k = (y - a[1]) / (b[1] - a[1] || 1); return a[0] + (b[0] - a[0]) * k; } return shore[shore.length - 1][0]; }
const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };

export function buildWorld() {
  const W = 1920, H = 1080, ref = new Ref(W, H, 1);
  const poly = pts => c => { pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
  const lg = (x0, y0, x1, y1, stops) => c => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const rg = (x, y, r0, r1, stops) => c => { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  // colour-only overpaint clipped to a path (keeps the shape ids underneath)
  const over = (clip, fn) => { const c = ref.ctx; c.save(); c.beginPath(); clip(c); c.clip(); fn(c); c.restore(); };
  const ell = (c, x, y, w, h, a, col) => { c.beginPath(); c.ellipse(x, y, w, h, a, 0, 7); c.fillStyle = col; c.fill(); };

  // ——— sky: dusty blue -> rose -> apricot -> gold at the horizon
  const skyPath = c => c.rect(0, 0, W, HOR + 2);
  ref.fill(skyPath, lg(0, 0, 0, HOR, [[0, '#4d6494'], [.3, '#7b7fa8'], [.55, '#c58d8f'], [.78, '#f0aa6c'], [1, '#f9d184']]), { dir: 0, maxR: 40, aj: .22, jit: .05, group: 'sky', len: 1.5 });
  over(skyPath, c => { c.fillStyle = rg(SUN[0], SUN[1], 30, 620, [[0, 'rgba(255,232,170,.85)'], [.35, 'rgba(255,190,110,.4)'], [1, 'rgba(255,170,100,0)']])(c); c.fillRect(0, 0, W, HOR + 2); });
  const cloud = (x, y, w, h, top, under) => over(skyPath, c => { ell(c, x, y, w, h, -.03, top); ell(c, x + w * .08, y + h * .45, w * .92, h * .5, -.03, under); });
  cloud(520, 120, 330, 30, '#6e6f9c', '#e4a07f'); cloud(1090, 205, 300, 24, '#8a7aa3', '#f6b878'); cloud(1650, 150, 260, 26, '#77749f', '#f2ad7c');
  cloud(820, 285, 240, 15, '#b98c98', '#ffd28c'); cloud(1730, 270, 210, 13, '#c49592', '#ffd896'); cloud(200, 235, 200, 16, '#8f7fa6', '#eeab84');
  // sun
  ref.fill(c => c.arc(SUN[0], SUN[1], 46, 0, 7), rg(SUN[0], SUN[1], 0, 46, [[0, '#fffbe6'], [.7, '#ffeeb0'], [1, '#ffd77a']]), { type: DAB, dir: { radial: SUN, off: 90 }, maxR: 14, jit: .02, group: 'sun', hgt: 1.4 });

  // ——— sea
  const seaPath = c => { c.moveTo(440, HOR); c.lineTo(W, HOR); c.lineTo(W, H); c.lineTo(1440, H + 20); for (let i = shore.length - 1; i >= 0; i--) c.lineTo(shore[i][0], shore[i][1]); c.closePath(); };
  ref.fill(seaPath, lg(0, HOR, 0, H, [[0, '#e3b27c'], [.05, '#b99a90'], [.16, '#6f89a3'], [.45, '#3f6c8a'], [1, '#2b5673']]), { dir: 0, maxR: 26, aj: .12, jit: .07, group: 'sea', len: 1.7, wid: .75 });
  over(seaPath, c => { const g = c.createLinearGradient(SUN[0] - 330, 0, SUN[0] + 330, 0); g.addColorStop(0, 'rgba(255,196,110,0)'); g.addColorStop(.38, 'rgba(255,196,110,.38)'); g.addColorStop(.5, 'rgba(255,226,150,.78)'); g.addColorStop(.62, 'rgba(255,196,110,.38)'); g.addColorStop(1, 'rgba(255,196,110,0)'); c.fillStyle = g; c.fillRect(0, HOR, W, H); });
  over(seaPath, c => { for (let i = 0; i < 34; i++) { const y = HOR + 14 + Math.pow(hash(i * 3.1), 1.4) * 660, sx = shoreAt(y), x = sx + 60 + hash(i * 7.3) * (W - sx - 60), w = 90 + hash(i * 1.7) * 240, h = 3 + (y - HOR) * .02; ell(c, x, y, w, h, 0, i % 3 ? 'rgba(24,52,78,.55)' : 'rgba(150,190,200,.5)'); } });

  // ——— sand
  const sandPath = c => { c.moveTo(-10, 425); c.lineTo(455, 402); shore.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(1440, H + 20); c.lineTo(-10, H + 20); c.closePath(); };
  ref.fill(sandPath, lg(200, 420, 1200, 1080, [[0, '#d9a468'], [.5, '#cf9459'], [1, '#b97d4e']]), { dir: -16, maxR: 34, aj: .5, jit: .07, group: 'sand', fallback: -16 });
  over(sandPath, c => { for (let i = 0; i < 46; i++) { const x = hash(i * 2.3) * 1300, y = 450 + hash(i * 5.9) * 640, w = 60 + hash(i * 1.1) * 170, h = 5 + hash(i * 4.4) * 11, a = -.28 - hash(i) * .1; if (x > shoreAt(y) - 120) continue; ell(c, x, y, w, h, a, i % 2 ? 'rgba(120,86,104,.6)' : 'rgba(246,200,134,.75)'); } });
  // wet sand along the tide line: mirrors the sky
  const wetPath = c => { shore.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); for (let i = shore.length - 1; i >= 0; i--) { const [x, y] = shore[i]; const w = 46 + 44 * Math.min(1, Math.max(0, (y - 420) / 300)) + 14 * Math.sin(i * .35); c.lineTo(x - w, y + w * .12); } c.closePath(); };
  ref.fill(wetPath, lg(500, 400, 1400, 1080, [[0, '#c9a08a'], [.45, '#a8827e'], [1, '#86696f']]), { dir: 0, maxR: 15, aj: .3, jit: .06, group: 'wet', len: 1.5, wid: .8 });
  over(wetPath, c => { for (let i = 0; i < 26; i++) { const y = 440 + hash(i * 3.7) * 620, x = shoreAt(y) - 10 - hash(i * 9.1) * 75, w = 16 + hash(i * 2.2) * 44; ell(c, x, y, w, 3.2 + hash(i) * 4, 0, i % 3 === 0 ? 'rgba(255,214,150,.85)' : i % 3 === 1 ? 'rgba(96,74,92,.6)' : 'rgba(226,170,140,.7)'); } });
  // old foam line left by the last wave
  ref.line(c => shore.forEach(([x, y], i) => { const xx = x - 7 + 5 * Math.sin(i * .8), yy = y + 1; i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }), '#e6cdb8', 4, { dir: 'edge', maxR: 4, jit: .06, group: 'wet', hgt: 1.1 });

  // ——— headland and lighthouse
  const headPts = cr([[-20, 338], [90, 316], [210, 322], [330, 344], [430, 380], [505, 404], [470, 426], [300, 440], [120, 452], [-20, 468]], 8);
  ref.fill(poly(headPts), lg(0, 0, 520, 0, [[0, '#3e4654'], [.6, '#4c4a4e'], [1, '#7a5f4b']]), { dir: -12, maxR: 16, aj: .5, jit: .08, group: 'head' });
  over(poly(headPts), c => { c.fillStyle = lg(0, 310, 0, 362, [[0, 'rgba(170,146,84,.75)'], [1, 'rgba(170,146,84,0)']])(c); c.fillRect(0, 300, 600, 80); });
  const [lx, ly] = LH, hT = 226, wb = 33, wt = 21, tw = y => wb + (wt - wb) * (ly - y) / hT;
  const tower = c => { c.moveTo(lx - wb, ly + 2); c.lineTo(lx - wt, ly - hT); c.lineTo(lx + wt, ly - hT); c.lineTo(lx + wb, ly + 2); c.closePath(); };
  ref.fill(tower, lg(lx - wb, 0, lx + wb, 0, [[0, '#a79fc0'], [.45, '#d9c8cc'], [.75, '#ffe6bd'], [1, '#fff3d4']]), { dir: 90, maxR: 7, aj: .12, jit: .04, group: 'lh', detail: .7 });
  for (let i = 0; i < 5; i += 2) { const ya = ly - hT * i / 5, yb = ly - hT * (i + 1) / 5;
    ref.fill(c => { c.moveTo(lx - tw(ya), ya); c.lineTo(lx + tw(ya), ya); c.lineTo(lx + tw(yb), yb); c.lineTo(lx - tw(yb), yb); c.closePath(); }, lg(lx - wb, 0, lx + wb, 0, [[0, '#7c2634'], [.5, '#b5302a'], [1, '#e2553a']]), { dir: 0, maxR: 6, aj: .15, jit: .05, group: 'lhr' + i, detail: .7 }); }
  const ty = ly - hT;
  ref.fill(c => c.rect(lx - 31, ty - 9, 62, 9), '#2f2b38', { dir: 0, maxR: 5, group: 'lhg' });
  ref.fill(c => c.rect(lx - 17, ty - 42, 34, 33), lg(lx - 17, 0, lx + 17, 0, [[0, '#d99a4e'], [1, '#fff0b0']]), { dir: 90, maxR: 6, group: 'lhl' });
  ref.fill(c => { c.moveTo(lx - 24, ty - 42); c.lineTo(lx, ty - 68); c.lineTo(lx + 24, ty - 42); c.closePath(); }, lg(lx - 24, 0, lx + 24, 0, [[0, '#3a2f3d'], [1, '#8a4a3c']]), { dir: 'edge', maxR: 6, group: 'lhc' });
  ref.fill(c => c.rect(lx - 6, ly - 30, 12, 30), '#3a2f3d', { dir: 90, maxR: 4, group: 'lhd' });

  // ——— dune grass in the near corner, a few stones and shells
  for (let i = 0; i < 60; i++) {
    const bx = -10 + hash(i * 1.9) * 420 * (1 - hash(i * 3.3) * .5), by = 1090 - hash(i * 4.1) * 150 * (1 - bx / 520), hgt = 80 + hash(i * 6.7) * 120, lean = (hash(i * 2.9) - .3) * 70;
    ref.line(c => { c.moveTo(bx, by); c.quadraticCurveTo(bx + lean * .3, by - hgt * .6, bx + lean, by - hgt); }, i % 4 === 0 ? '#c9b26a' : i % 4 === 1 ? '#5c6a44' : '#39453a', 5 + hash(i) * 4, { dir: 'edge', maxR: 5, jit: .1, group: 'grass' + (i % 5), type: BRUSH });
  }
  for (const [x, y, r, col] of [[700, 900, 13, '#6a5c66'], [742, 915, 8, '#8d7b78'], [1012, 700, 6, '#5d5360'], [1168, 905, 10, '#6f6168'], [905, 668, 5, '#e9d2b8'], [1210, 838, 7, '#efd9bf'], [560, 700, 11, '#75646a'], [1000, 990, 12, '#665a66'], [860, 1010, 7, '#ecd6bd'], [1118, 806, 5, '#5d5360']]) {
    over(sandPath, c => ell(c, x - r * 1.6, y + r * .5, r * 1.8, r * .4, -.15, 'rgba(96,70,92,.55)'));
    ref.fill(c => { c.moveTo(x - r * 1.3, y + r * .5); c.lineTo(x - r * .7, y - r * .6); c.lineTo(x + r * .6, y - r * .75); c.lineTo(x + r * 1.3, y + r * .1); c.lineTo(x + r * .5, y + r * .7); c.closePath(); }, col, { dir: -10, maxR: 6, group: 'st' + x });
  }
  seedRng(5);
  const strokes = paintRef(ref, { R: [38, 19, 9.5, 5, 2.8], T: 15, seed: 5 });
  return { ref, strokes };
}
