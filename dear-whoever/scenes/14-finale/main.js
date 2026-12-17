// DEAR WHOEVER · scene 14 · finale: the unrolled note, twelve pictures, "Like this."
import { makeComp } from './gl.js';
import * as C from './crayon.js';
import { buildNote } from './hand.js';
import { clamp, lerp, hash } from '/core/lib.js';

const { CAM, BOIL } = C;
const DUR = 168 / 24;
const INK = '#2d3263', RED = '#d8372c', BLUE = '#2b4f9e';
const FRAME_COLS = ['#e08a2c', '#2f9aa8', '#d8372c', '#3f7a3a', '#2b4f9e', '#d6639a'];

// ——— timing ———
const N = 12, T_FIRST = 0.84, T_STEP = 0.24, DROP = 0.14;
const landT = i => T_FIRST + i * T_STEP;
const T_W0 = 3.9, T_W1 = 5.3, T_FADE0 = 6.3, T_FADE1 = 6.9, T_X0 = 0, T_X1 = 0.6;
const EV = [{ t: 0.1, type: 'paper' }, ...Array.from({ length: N }, (_, i) => ({ t: +landT(i).toFixed(3), type: 'pop' })), { t: 3.9, type: 'whoosh' }];

// ——— the child's handwriting, already written: 4 note lines re-set as two long rows across the top ———
const U = 44, NOTE = buildNote({ unit: U, pitch: 2.45, seed: 3 });
const lineB = [0, 1, 2, 3].map(li => { let a = 1e9, b = -1e9; for (const s of NOTE.strokes) if (s.line === li) for (const p of s.pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); } return [a, b]; });
const ROWS = [[0, 1], [2, 3]], GAPW = U * 0.95, BASE0 = 222, ROWP = 104;
const lineOff = [];
ROWS.forEach((r, ri) => {
  const w = r.reduce((s, li) => s + lineB[li][1] - lineB[li][0], 0) + GAPW; let x = 960 - w / 2 + (ri ? 26 : -18);
  for (const li of r) { lineOff[li] = [x - lineB[li][0], BASE0 + ri * ROWP - (1.9 + li * 2.45) * U]; x += lineB[li][1] - lineB[li][0] + GAPW; }
});

// ——— "Like this." — a grown-up, joined, slanted hand (single strokes; x-height 1, baseline 0) ———
const cr = (pts, n = 10) => { const m = pts.length, out = []; for (let i = 0; i < m - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(m - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } } out.push(pts[m - 1]); return out; };
const CUR = [
  { p: [[1.0, -1.72], [0.82, -2.18], [0.5, -2.2], [0.4, -1.5], [0.38, -0.55], [0.22, -0.06], [-0.06, -0.16], [0.14, -0.4], [0.6, -0.1], [1.0, 0.0], [1.3, -0.14],          // L
        [1.56, -0.98], [1.57, -0.3], [1.7, -0.02], [1.94, -0.12],                                                                                                         // i
        [2.2, -1.15], [2.38, -2.08], [2.22, -2.22], [2.14, -1.4], [2.14, -0.02], [2.17, -0.52], [2.42, -0.98], [2.66, -0.88], [2.56, -0.6], [2.27, -0.5], [2.6, -0.1], [2.84, 0.0], [3.04, -0.16],   // k
        [3.32, -0.56], [3.5, -0.94], [3.3, -1.0], [3.16, -0.5], [3.32, -0.05], [3.62, 0.0], [4.0, -0.34]] },                                                              // e
  { p: [[1.57, -1.46]], dot: 1 },
  { p: [[4.62, -0.5], [4.98, -1.72], [4.97, -0.4], [5.1, -0.02], [5.34, -0.14],                                                                                          // t
        [5.6, -1.25], [5.72, -2.12], [5.56, -2.22], [5.52, -1.2], [5.52, -0.02], [5.56, -0.52], [5.8, -0.98], [6.0, -0.86], [6.02, -0.3], [6.15, -0.02], [6.38, -0.14],   // h
        [6.62, -0.98], [6.63, -0.3], [6.76, -0.02], [7.0, -0.14],                                                                                                         // i
        [7.32, -1.0], [7.54, -0.46], [7.34, -0.03], [7.04, -0.14]] },                                                                                                     // s
  { p: [[4.6, -1.12], [5.4, -1.18]], poly: 1 },
  { p: [[6.63, -1.46]], dot: 1 },
  { p: [[7.98, -0.04]], dot: 1 },
];
const CU = 84, CX0 = 960 - 4.25 * CU, CBASE = 934, SLANT = 0.3, CROT = -0.035;
const curW = ([x, y]) => { const X = (x - y * SLANT) * CU, Y = y * CU; const c = Math.cos(CROT), s = Math.sin(CROT); return [CX0 + X * c - Y * s, CBASE + X * s + Y * c + 14]; };
{ let clock = 0; for (const s of CUR) { s.pts = (s.dot || s.poly ? s.p : cr(s.p)).map(curW); let len = 0; for (let i = 1; i < s.pts.length; i++) len += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); const d = s.dot ? 70 : len; clock += 60; s.a = clock; s.b = clock + d; clock += d; } for (const s of CUR) { s.u0 = s.a / clockEnd(); s.u1 = s.b / clockEnd(); } function clockEnd() { return clock; } }

// ——— pictures ———
const TW = 236, TH = 133, BORDER = 9, PITCH = 264, ROWY = [446, 618];
const tiles = Array.from({ length: N }, (_, i) => {
  const col = i % 6, row = (i / 6) | 0;
  return { i, name: String(i + 2).padStart(2, '0'), x: 960 + (col - 2.5) * PITCH + (hash(i * 3.1 + 1) - .5) * 16, y: ROWY[row] + (hash(i * 5.7 + 2) - .5) * 20,
    rot: (hash(i * 7.3 + 4) - .5) * 0.17 + (i % 2 ? .02 : -.02), sgn: hash(i * 9.1) > .5 ? 1 : -1, img: null };
});
function loadImg(src) { return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

const comp = makeComp(document.getElementById('gl'));
const ov = document.getElementById('ov').getContext('2d');
const LA = C.layer(), LP = C.layer(), LB = C.layer();
let prev = null;

function tilePose(tl, t) {
  const tau = t - (landT(tl.i) - DROP);
  if (tau < 0) return null;
  if (tau < DROP) { const p = tau / DROP, q = p * p; return { s: lerp(1.75, 0.94, q), a: clamp(p * 3), dy: -70 * (1 - q), rot: tl.rot + tl.sgn * 0.22 * (1 - p), lift: 1 - q, land: 0 }; }
  const u = tau - DROP, e = Math.exp(-u * 13);
  return { s: 1 - 0.06 * e * Math.cos(u * 34), a: 1, dy: 0, rot: tl.rot + tl.sgn * 0.055 * e * Math.sin(u * 30), lift: 0, land: u };
}

function frame(t) {
  t = clamp(t, 0, DUR);
  BOIL.step = Math.floor(t * 12 + 1e-6); BOIL.amp = 1;
  const z = 1 + 0.018 * (t / DUR);                       // the page breathes toward us very slightly
  CAM.x = 960; CAM.y = 548; CAM.s = z;
  C.clear(LA); C.clear(LP); C.clear(LB);

  // faint curl creases of a note that lived rolled up
  for (let i = 0; i < 4; i++) { const x = 250 + i * 470 + hash(i * 2.3) * 60; C.line(LA, [[x, -20], [x + 8, 380], [x - 6, 760], [x + 4, 1100]], { col: '#b9a37a', w: 5, p: .16, seed: 40 + i, boil: 0, wob: 2.5 }); }
  // the child's writing
  NOTE.strokes.forEach((s, i) => {
    const o = lineOff[s.line], P = s.pts.map(p => [p[0] + o[0], p[1] + o[1]]);
    if (s.dot) C.line(LA, [[P[0][0] - 2, P[0][1] - 2], [P[0][0] + 3, P[0][1] + 2.5]], { col: BLUE, w: 9.5, p: 1, seed: 500 + i, boil: .5, taper: 0, streak: 1 });
    else C.line(LA, P, { col: BLUE, w: 7.6, p: .98, seed: 500 + i, boil: .5, taper: .12, wob: .6, streak: 2 });
  });

  // pictures (plain canvas, then crayon frames on top)
  const g = LP.g;
  for (const tl of tiles) {
    const po = tilePose(tl, t); if (!po) continue;
    const s = po.s * z, w = TW + BORDER * 2, h = TH + BORDER * 2;
    g.save(); g.translate(C.sx(tl.x), C.sy(tl.y + po.dy)); g.rotate(po.rot); g.scale(s, s); g.globalAlpha = po.a;
    g.shadowColor = 'rgba(70,48,22,' + (0.42 - 0.2 * po.lift) + ')'; g.shadowBlur = 7 + 30 * po.lift; g.shadowOffsetX = 2 + 16 * po.lift; g.shadowOffsetY = 4 + 34 * po.lift;
    g.fillStyle = '#fbf8f0'; g.fillRect(-w / 2, -h / 2, w, h);
    g.shadowColor = 'transparent';
    if (tl.img) g.drawImage(tl.img, -TW / 2, -TH / 2, TW, TH); else { g.fillStyle = FRAME_COLS[tl.i % 6]; g.globalAlpha = po.a * .5; g.fillRect(-TW / 2, -TH / 2, TW, TH); g.globalAlpha = po.a; }
    // a strip of tape
    g.rotate((hash(tl.i * 4.4) - .5) * .5); g.fillStyle = 'rgba(236,222,170,.78)'; const tx = (hash(tl.i * 6.6) - .5) * 80; g.fillRect(tx - 30, -h / 2 - 13, 60, 22);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(tx - 30, -h / 2 - 13, 60, 5);
    g.restore();
    if (po.land > 0) {   // crayon frame scribbled round the picture once it has landed
      const c = Math.cos(po.rot), sn = Math.sin(po.rot), k = po.s, hw = TW / 2 + 3, hh = TH / 2 + 3;
      const cor = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh], [-hw, -hh], [hw * .3, -hh - 1]].map(([x, y]) => [tl.x + (x * c - y * sn) * k, tl.y + (x * sn + y * c) * k]);
      C.line(LB, cor, { col: FRAME_COLS[tl.i % 6], w: 5.5, p: .95, seed: 900 + tl.i, boil: .7, wob: 1.6, draw: clamp(po.land / 0.3), taper: .06 });
    }
  }

  // "Like this."
  const u = clamp((t - T_W0) / (T_W1 - T_W0));
  if (u > 0) CUR.forEach((s, i) => {
    if (u < s.u0) return; const d = clamp((u - s.u0) / (s.u1 - s.u0));
    if (s.dot) C.line(LB, [[s.pts[0][0] - 3, s.pts[0][1] - 2], [s.pts[0][0] + 4, s.pts[0][1] + 3]], { col: RED, w: 15, p: 1, seed: 700 + i, boil: .5, taper: 0, streak: 1 });
    else C.line(LB, s.pts, { col: RED, w: 11.5, p: 1, seed: 700 + i, boil: .45, draw: d, taper: .1, wob: .5, streak: 3 });
  });

  comp.paperCam(CAM.x, CAM.y, CAM.s);
  comp.begin();
  comp.crayon(LA.c); comp.image(LP.c); comp.crayon(LB.c);
  comp.finish({ vig: .3, emb: .55 });

  // overlay: cross-dissolve from scene 13's last frame, and the fade to black
  ov.setTransform(1, 0, 0, 1, 0, 0); ov.clearRect(0, 0, 1920, 1080);
  if (prev && t < T_X1) { const k = clamp((t - T_X0) / (T_X1 - T_X0)); ov.globalAlpha = 1 - k * k * (3 - 2 * k); ov.drawImage(prev, 0, 0, 1920, 1080); ov.globalAlpha = 1; }
  if (t > T_FADE0) { const k = clamp((t - T_FADE0) / (T_FADE1 - T_FADE0)); ov.globalAlpha = k * k * (3 - 2 * k); ov.fillStyle = '#000'; ov.fillRect(0, 0, 1920, 1080); ov.globalAlpha = 1; }
}

window.DUR = DUR; window.EV = EV; window.render = frame;
(async () => {
  const [p, ...ims] = await Promise.all([loadImg('prev.jpg'), ...tiles.map(tl => loadImg('tiles/' + tl.name + '.jpg'))]);
  prev = p; const any = ims.find(Boolean) || null;
  tiles.forEach((tl, i) => { tl.img = ims[i] || ims.slice(0, i).reverse().find(Boolean) || any; });   // stand-in if a tile is missing
  frame(0); window.READY = true;
})();
