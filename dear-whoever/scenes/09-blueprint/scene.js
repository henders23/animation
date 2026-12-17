// DEAR WHOEVER, scene 09: blueprint. One sheet of cyanotype; the bottle is drafted, then launched.
import { clamp, lerp, seg, ss, eio, eo, ei, back, mulberry, hash, monotone, TAU } from '/core/lib.js';

const W = 1920, H = 1080;
const DUR = 233 / 24;
window.DUR = DUR;

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const inkC = document.createElement('canvas'); inkC.width = W; inkC.height = H;
const g = inkC.getContext('2d');

const INK = '#E9F2FB', RED = '#FF5340';
const HAND = '"Arch", sans-serif', MONO = '"B612M", monospace';
const RAD = Math.PI / 180;
const TILT = 25 * RAD;
const L = 300;

// ---------- geometry of the launcher (world = sheet units; the bottle rests at the origin)
const U = [Math.cos(TILT), -Math.sin(TILT)];       // along the rail, up to the right
const N = [Math.sin(TILT), Math.cos(TILT)];        // perpendicular, below the rail
const A = (ax, pp) => [ax * U[0] + pp * N[0], ax * U[1] + pp * N[1]];
const DECK = 350, SEA = 430, QUAY = 380;
const BX0 = -950, BX1 = 2660, BY0 = -850, BY1 = 1090;   // drawing border
const WIDE = { x: 855, y: 160, z: 0.52 };

// ---------- timing
const T_PULL = 4.9, T_REL = 5.75;
const PULL = -300, STOP = 55;
const VX = 1200, VY = VX * Math.tan(TILT), VV = Math.hypot(VX, VY), TF = 1.25;
const P0 = A(STOP, 0);
const GRAV = (SEA - P0[1] + VY * TF) / (TF * TF / 2);
const DREL = (STOP - PULL) * (Math.PI / 2) / VV;
const T_FLY = T_REL + DREL, T_SPL = T_FLY + TF;
const LAND = [P0[0] + VX * TF, SEA];
const ANG_LAND = Math.atan2(GRAV * TF - VY, VX) / RAD;   // degrees below horizontal at the splash

window.EV = [
  { t: 0.2, type: 'paper' },
  { t: 2.5, type: 'whoosh' },
  { t: 4.9, type: 'click' },
  { t: 5.4, type: 'click' },
  { t: 5.75, type: 'thump' },
  { t: +T_FLY.toFixed(3), type: 'whoosh' },
  { t: +T_SPL.toFixed(3), type: 'splash' },
  { t: 9.3, type: 'chime' },
];

// carriage displacement along the rail (0 = rest)
function carriage(t) {
  if (t < T_PULL) return 0;
  if (t < T_REL) {
    const n = 6, dt = 0.095; let d = 0;
    for (let i = 0; i < n; i++) d += eo(seg(t, T_PULL + i * dt, T_PULL + i * dt + 0.075));
    const squeeze = -8 * ss(seg(t, 5.52, 5.72));     // last anticipation
    return PULL * d / n + squeeze;
  }
  if (t < T_FLY) { const u = (t - T_REL) / DREL; return (PULL - 8) + (STOP - PULL + 8) * (1 - Math.cos(Math.PI / 2 * u)); }
  const q = t - T_FLY;
  return STOP - 26 * Math.exp(-7 * q) * Math.sin(30 * q);
}
const END_X = LAND[0] + 115, END_Y = SEA + 20;
function bottle(t) {
  if (t < T_FLY) { const p = A(carriage(t), 0); return { x: p[0], y: p[1], a: 25, air: 0 }; }
  if (t < T_SPL) {
    const q = t - T_FLY;
    return { x: P0[0] + VX * q, y: P0[1] - VY * q + GRAV * q * q / 2, a: Math.atan2(VY - GRAV * q, VX) / RAD, air: 1 };
  }
  const q = t - T_SPL, k = 1 - ss(seg(t, 8.5, 9.4));
  return {
    x: END_X - 115 * Math.exp(-2.2 * q) * k,
    y: END_Y + Math.exp(-3 * q) * (-20 * Math.cos(6.5 * q) + 105 * Math.sin(6.5 * q)) * k,
    a: 25 - (25 + ANG_LAND) * Math.exp(-2.3 * q) * Math.cos(5.0 * q) * k, air: 0,
  };
}

// ---------- camera: world point F sits at screen (960,560)
const zT = monotone([[0, 1], [0.125, 1], [2.3, 0.9], [4.45, 0.52], [5.75, 0.52], [7.42, 0.64], [9.25, 1], [DUR, 1]]);
const C = { z: 1, x: 0, y: 0 };
function setCam(t) {
  const a = t < 5 ? clamp((1 - zT(t)) / (1 - WIDE.z)) : 1;
  const b = eio(seg(t, 5.85, 8.75));
  const B = bottle(t);
  let x = lerp(0, WIDE.x, a), y = lerp(0, WIDE.y, a);
  x = lerp(x, B.x, b); y = lerp(y, B.y, b);
  C.z = zT(t);
  C.x = Math.min(x, BX1 + 56 - 960 / C.z); C.y = Math.min(y, BY1 + 56 - 520 / C.z);
}
const camOn = c => c.setTransform(C.z, 0, 0, C.z, 960 - C.x * C.z, 560 - C.y * C.z);
const LW = w => w * Math.pow(C.z, 0.65) / C.z;
const TS = s => s * Math.pow(C.z, 0.55) / C.z;
const WT = { out: 3.6, det: 2.3, thin: 1.5, hair: 1.1 };
const DASH = { centre: [34, 7, 6, 7], hidden: [10, 7], phantom: [30, 6, 6, 6, 6, 6] };

// ---------- paper
function periodicNoise(size, cells, seed) {
  const lat = new Float32Array(cells * cells);
  const r = mulberry(seed); for (let i = 0; i < lat.length; i++) lat[i] = r();
  return (x, y) => {
    const fx = x / size * cells, fy = y / size * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let ux = fx - ix, uy = fy - iy; ux = ux * ux * (3 - 2 * ux); uy = uy * uy * (3 - 2 * uy);
    const x0 = ix % cells, x1 = (ix + 1) % cells, y0 = iy % cells, y1 = (iy + 1) % cells;
    return lerp(lerp(lat[y0 * cells + x0], lat[y0 * cells + x1], ux), lerp(lat[y1 * cells + x0], lat[y1 * cells + x1], ux), uy);
  };
}
let paperPat, blotchPat, grainPat;
function buildPaper() {
  const S = 768;
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const im = x.createImageData(S, S), d = im.data;
  const n1 = periodicNoise(S, 6, 11), n2 = periodicNoise(S, 24, 12), n3 = periodicNoise(S, 96, 13), n4 = periodicNoise(S, 384, 14);
  const st = periodicNoise(S, 192, 15);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    let n = 0.42 * n1(i, j) + 0.26 * n2(i, j) + 0.16 * n3(i, j) + 0.16 * n4(i, j);
    n += 0.10 * (st(i * 0.04, j) - 0.5);                 // coating streaks
    n = clamp((n - 0.5) * 1.5 + 0.5);
    const k = (j * S + i) * 4;
    d[k] = lerp(20, 37, n); d[k + 1] = lerp(43, 76, n); d[k + 2] = lerp(96, 148, n); d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const r = mulberry(77);
  x.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {      // fibres
    const px = r() * S, py = r() * S, a = r() * TAU, l = 6 + r() * 22, lt = r() < 0.6;
    x.strokeStyle = lt ? `rgba(150,185,230,${0.05 + r() * 0.08})` : `rgba(8,20,60,${0.06 + r() * 0.1})`;
    x.lineWidth = 0.6 + r() * 0.6;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      x.beginPath(); x.moveTo(px + ox, py + oy);
      x.quadraticCurveTo(px + ox + Math.cos(a) * l * 0.5 + (r() - .5) * 4, py + oy + Math.sin(a) * l * 0.5, px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l);
      x.stroke();
    }
  }
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(215,232,250,${0.08 + r() * 0.2})`; x.fillRect(r() * S, r() * S, 1 + r(), 1 + r()); }
  paperPat = ctx.createPattern(c, 'repeat');

  const S2 = 256, c2 = document.createElement('canvas'); c2.width = c2.height = S2; const x2 = c2.getContext('2d');
  const im2 = x2.createImageData(S2, S2), d2 = im2.data;
  const b1 = periodicNoise(S2, 3, 31), b2 = periodicNoise(S2, 7, 32), b3 = periodicNoise(S2, 16, 33);
  for (let j = 0; j < S2; j++) for (let i = 0; i < S2; i++) {
    const n = (0.55 * b1(i, j) + 0.3 * b2(i, j) + 0.15 * b3(i, j) - 0.5) * 2.4;
    const k = (j * S2 + i) * 4;
    if (n > 0) { d2[k] = 70; d2[k + 1] = 125; d2[k + 2] = 205; d2[k + 3] = clamp(n) * 80; }
    else { d2[k] = 6; d2[k + 1] = 16; d2[k + 2] = 52; d2[k + 3] = clamp(-n) * 120; }
  }
  x2.putImageData(im2, 0, 0);
  blotchPat = ctx.createPattern(c2, 'repeat');

  const S3 = 512, c3 = document.createElement('canvas'); c3.width = c3.height = S3; const x3 = c3.getContext('2d');
  const im3 = x3.createImageData(S3, S3), d3 = im3.data;
  const q1 = periodicNoise(S3, 128, 41), q2 = periodicNoise(S3, 256, 42), q3 = periodicNoise(S3, 20, 43);
  for (let j = 0; j < S3; j++) for (let i = 0; i < S3; i++) {
    let n = 0.5 * q1(i, j) + 0.5 * q2(i, j); n = clamp((n - 0.52) * 4) * (0.5 + 0.7 * q3(i, j));
    d3[(j * S3 + i) * 4 + 3] = n * 150;
  }
  x3.putImageData(im3, 0, 0);
  grainPat = g.createPattern(c3, 'repeat');
}
function drawPaper(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d1116'; ctx.fillRect(0, 0, W, H);
  camOn(ctx);
  const x0 = C.x - 960 / C.z - 4, y0 = C.y - 560 / C.z - 4, w = W / C.z + 8, h = H / C.z + 8;
  // sheet
  const SX0 = BX0 - 70, SY0 = BY0 - 70, SW = BX1 - BX0 + 140, SH = BY1 - BY0 + 140;
  ctx.save(); ctx.beginPath(); ctx.rect(SX0, SY0, SW, SH); ctx.clip();
  ctx.fillStyle = paperPat; ctx.fillRect(x0, y0, w, h);
  ctx.save(); ctx.scale(18, 18); ctx.fillStyle = blotchPat; ctx.fillRect(x0 / 18, y0 / 18, w / 18, h / 18); ctx.restore();
  // fold creases
  for (const fx of [855]) {
    ctx.fillStyle = 'rgba(190,215,245,0.10)'; ctx.fillRect(fx - 2, y0, 3, h);
    ctx.fillStyle = 'rgba(4,14,48,0.13)'; ctx.fillRect(fx + 1.5, y0, 4, h);
    const gr = ctx.createLinearGradient(fx - 160, 0, fx + 160, 0);
    gr.addColorStop(0, 'rgba(120,165,225,0)'); gr.addColorStop(0.49, 'rgba(120,165,225,0.07)'); gr.addColorStop(0.51, 'rgba(4,14,48,0.10)'); gr.addColorStop(1, 'rgba(4,14,48,0)');
    ctx.fillStyle = gr; ctx.fillRect(fx - 160, y0, 320, h);
  }
  for (const fy of [120]) {
    ctx.fillStyle = 'rgba(190,215,245,0.09)'; ctx.fillRect(x0, fy - 2, w, 3);
    ctx.fillStyle = 'rgba(4,14,48,0.20)'; ctx.fillRect(x0, fy + 1.5, w, 5);
  }
  // bleached sheet edges
  const eg = (ax, ay, bx, by) => { const q = ctx.createLinearGradient(ax, ay, bx, by); q.addColorStop(0, 'rgba(150,190,235,0.30)'); q.addColorStop(1, 'rgba(150,190,235,0)'); return q; };
  ctx.fillStyle = eg(SX0, 0, SX0 + 90, 0); ctx.fillRect(SX0, SY0, 90, SH);
  ctx.fillStyle = eg(SX0 + SW, 0, SX0 + SW - 90, 0); ctx.fillRect(SX0 + SW - 90, SY0, 90, SH);
  ctx.fillStyle = eg(0, SY0, 0, SY0 + 90); ctx.fillRect(SX0, SY0, SW, 90);
  ctx.fillStyle = eg(0, SY0 + SH, 0, SY0 + SH - 90); ctx.fillRect(SX0, SY0 + SH - 90, SW, 90);
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------- drafting primitives (drawn into the ink buffer, camera transform on)
let nibs = [];
function plen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
function trace(pts, p) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  if (p >= 1) { for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); return null; }
  let left = plen(pts) * p, head = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= left) { g.lineTo(pts[i][0], pts[i][1]); left -= d; head = pts[i]; }
    else { const k = d ? left / d : 0; head = [lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]; g.lineTo(head[0], head[1]); break; }
  }
  return head;
}
function pl(pts, o = {}) {
  const p = o.p === undefined ? 1 : o.p;
  if (p <= 0) return;
  g.save();
  g.globalAlpha *= o.a === undefined ? 1 : o.a;
  g.strokeStyle = o.col || INK; g.lineWidth = LW(o.w || WT.det);
  g.lineCap = o.dash ? 'butt' : 'round'; g.lineJoin = 'round';
  if (o.dash) g.setLineDash(o.dash);
  const head = trace(pts, p);
  if (o.close && p >= 1) g.closePath();
  g.stroke();
  g.restore();
  if (head && p < 1 && o.nib !== false) {
    const m = g.getTransform();
    nibs.push([m.a * head[0] + m.c * head[1] + m.e, m.b * head[0] + m.d * head[1] + m.f, o.col === RED ? 1 : 0]);
  }
}
function solid(pts, o = {}) {       // paper fill, then outline
  const p = o.p === undefined ? 1 : o.p;
  if (p <= 0) return;
  g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1;
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fill();
  g.restore();
  if (!o.noStroke) pl(pts.concat([pts[0]]), o);
}
const arcPts = (cx, cy, r, a0, a1, n = 40) => { const q = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); q.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return q; };
const circ = (cx, cy, r, n = 40) => arcPts(cx, cy, r, 0, TAU, n);
const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function hatch(clipPts, o = {}) {       // 45° fine-line hatching inside a polygon (or list of polygons, even-odd)
  const p = o.p === undefined ? 1 : o.p; if (p <= 0) return;
  const polys = Array.isArray(clipPts[0][0]) ? clipPts : [clipPts];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const q of polys) for (const v of q) { x0 = Math.min(x0, v[0]); y0 = Math.min(y0, v[1]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); }
  g.save();
  g.beginPath();
  for (const q of polys) { g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) g.lineTo(q[i][0], q[i][1]); g.closePath(); }
  g.clip('evenodd');
  const sp = o.sp || 9, dir = o.dir || 1, hh = y1 - y0;
  const n = Math.ceil((x1 - x0 + hh) / sp), m = Math.floor(n * p);
  g.strokeStyle = o.col || INK; g.lineWidth = LW(o.w || WT.hair); g.globalAlpha *= o.a === undefined ? 0.9 : o.a;
  g.beginPath();
  for (let i = 0; i <= m; i++) {
    const x = x0 - hh + i * sp;
    if (dir > 0) { g.moveTo(x, y1); g.lineTo(x + hh, y0); } else { g.moveTo(x + hh, y1); g.lineTo(x, y0); }
  }
  g.stroke();
  g.restore();
}
function txt(s, x, y, size, o = {}) {
  const p = o.p === undefined ? 1 : o.p; if (p <= 0) return 0;
  g.save();
  g.translate(x, y); if (o.rot) g.rotate(o.rot);
  const fs = o.fixed ? size : TS(size);
  g.font = `${o.weight || 400} ${fs}px ${o.font || HAND}`;
  g.textBaseline = o.base || 'middle';
  const full = g.measureText(s).width;
  let ox = 0; if (o.align === 'center') ox = -full / 2; else if (o.align === 'right') ox = -full;
  const n = Math.ceil(s.length * clamp(p)), sub = s.slice(0, n);
  if (o.erase !== false) {      // paper under lettering so lines do not run through it
    const wv = g.measureText(sub).width;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillRect(ox - fs * 0.15, -fs * 0.62, wv + fs * 0.3, fs * 1.2); g.restore();
  }
  g.fillStyle = o.col || INK; g.globalAlpha *= o.a === undefined ? 1 : o.a;
  g.textAlign = 'left';
  g.fillText(sub, ox, 0);
  if (p < 1 && n > 0) {
    const wv = g.measureText(sub).width, m = g.getTransform();
    nibs.push([m.a * (ox + wv) + m.e, m.b * (ox + wv) + m.d * 0 + m.f, 0]);
  }
  g.restore();
  return full;
}
function arrow(x, y, ang, o = {}) {      // filled arrowhead with its tip at (x,y) pointing along ang
  const s = TS(o.s || 20);
  g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = o.col || INK; g.globalAlpha *= o.a === undefined ? 1 : o.a;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(-s, -s * 0.2); g.lineTo(-s, s * 0.2); g.closePath(); g.fill(); g.restore();
}
// linear dimension between a and b, offset perpendicular by `off` (sign picks the side)
function dim(a, b, off, label, p, o = {}) {
  if (p <= 0) return;
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
  const nx = -uy * Math.sign(off), ny = ux * Math.sign(off), ao = Math.abs(off);
  const gap = o.gap === undefined ? 10 : o.gap, over = 14;
  const a2 = [a[0] + nx * ao, a[1] + ny * ao], b2 = [b[0] + nx * ao, b[1] + ny * ao];
  const pe = seg(p, 0, 0.35), pd = seg(p, 0.25, 0.7), pt = seg(p, 0.6, 1);
  const g0 = o.gapA === undefined ? gap : o.gapA, g1 = o.gapB === undefined ? gap : o.gapB;
  pl([[a[0] + nx * g0, a[1] + ny * g0], [a2[0] + nx * over, a2[1] + ny * over]], { w: WT.hair, p: pe, a: o.a });
  pl([[b[0] + nx * g1, b[1] + ny * g1], [b2[0] + nx * over, b2[1] + ny * over]], { w: WT.hair, p: pe, a: o.a });
  const mid = [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
  pl([mid, a2], { w: WT.thin, p: pd, a: o.a }); pl([mid, b2], { w: WT.thin, p: pd, a: o.a });
  if (pd >= 1) { arrow(a2[0], a2[1], Math.atan2(-uy, -ux), o); arrow(b2[0], b2[1], Math.atan2(uy, ux), o); }
  let rot = Math.atan2(uy, ux); if (rot > Math.PI / 2 + 0.01 || rot < -Math.PI / 2 - 0.01) rot += Math.PI;
  const lift = o.lift === undefined ? 0 : o.lift;
  txt(label, mid[0] + Math.sin(rot) * lift, mid[1] - Math.cos(rot) * lift, o.size || 30, { align: 'center', rot, p: pt, a: o.a });
}
function balloon(n, bx, by, tx, ty, p) {
  if (p <= 0) return;
  const r = TS(25), d = Math.hypot(tx - bx, ty - by), ux = (tx - bx) / d, uy = (ty - by) / d;
  pl([[tx, ty], [bx + ux * r, by + uy * r]], { w: WT.thin, p: seg(p, 0, 0.5) });
  if (p > 0.02) { g.save(); g.fillStyle = INK; g.beginPath(); g.arc(tx, ty, LW(4.2), 0, TAU); g.fill(); g.restore(); }
  solid(circ(bx, by, r, 32), { w: WT.det, p: seg(p, 0.4, 0.85) });
  txt(String(n), bx, by + TS(2), 30, { align: 'center', p: seg(p, 0.8, 0.9), erase: false });
}

// ---------- the bottle, local coordinates (x along the axis, unit = sheet unit)
const prof = (() => {       // upper edge of the glass from base to lip, as [x, halfWidth]
  const q = [], r = 0.03;
  for (let i = 0; i <= 6; i++) { const a = Math.PI + (Math.PI / 2) * i / 6; q.push([-0.5 + r + r * Math.cos(a), 0.15 - r - r * Math.sin(a)]); }
  q.push([0.08, 0.15]);
  for (let i = 1; i <= 14; i++) {
    const u = i / 14, v = 1 - u;
    q.push([v * v * v * 0.08 + 3 * v * v * u * 0.15 + 3 * v * u * u * 0.15 + u * u * u * 0.22, v * v * v * 0.15 + 3 * v * v * u * 0.15 + 3 * v * u * u * 0.055 + u * u * u * 0.055]);
  }
  q.push([0.41, 0.055], [0.41, 0.068], [0.44, 0.068]);
  return q;
})();
// fix the base arc: it should run from the base face to the body line
(() => { const r = 0.03; for (let i = 0; i <= 6; i++) { const a = (Math.PI / 2) * i / 6; prof[i] = [-0.5 + r - r * Math.cos(a), 0.15 - r + r * Math.sin(a)]; } })();
const glassPts = (() => { const up = prof.map(v => [v[0] * L, -v[1] * L]), dn = prof.map(v => [v[0] * L, v[1] * L]).reverse(); return up.concat(dn); })();
const innerPts = (() => {
  const tw = 0.021, q = [];
  q.push([-0.5 + 0.04, 0.15 - tw - 0.012], [-0.5 + 0.052, 0.15 - tw], [0.08, 0.15 - tw]);
  for (let i = 1; i <= 14; i++) {
    const u = i / 14, v = 1 - u, a = 0.15 - tw, b = 0.055 - tw;
    q.push([v * v * v * 0.08 + 3 * v * v * u * 0.15 + 3 * v * u * u * 0.15 + u * u * u * 0.22, v * v * v * a + 3 * v * v * u * a + 3 * v * u * u * b + u * u * u * b]);
  }
  q.push([0.44, 0.055 - tw]);
  const up = q.map(v => [v[0] * L, -v[1] * L]), dn = q.map(v => [v[0] * L, v[1] * L]).reverse();
  return up.concat(dn);
})();
const corkPts = [[0.44 * L, -0.045 * L], [0.5 * L, -0.045 * L], [0.5 * L, 0.045 * L], [0.44 * L, 0.045 * L]];
const noteTop = -0.075 * L, noteBot = 0.075 * L, noteX0 = -0.38 * L, noteX1 = 0.02 * L;

// d: draw-on progress per layer { out, wall, hat, note, thread, cl }; ghost = phantom outline only
function drawBottle(x, y, aDeg, d = {}, ghost = false, alpha = 1) {
  g.save(); g.translate(x, y); g.rotate(-aDeg * RAD); g.globalAlpha *= alpha;
  if (ghost) {
    pl(glassPts.concat([glassPts[0]]), { w: WT.thin, dash: DASH.phantom, nib: false });
    pl(corkPts.concat([corkPts[0]]), { w: WT.thin, dash: DASH.hidden, nib: false });
    pl([[-0.56 * L, 0], [0.56 * L, 0]], { w: WT.hair, dash: DASH.centre, nib: false });
    g.restore(); return;
  }
  const out = d.out === undefined ? 1 : d.out, wall = d.wall === undefined ? 1 : d.wall, hat = d.hat === undefined ? 1 : d.hat;
  const note = d.note === undefined ? 1 : d.note, th = d.thread === undefined ? 1 : d.thread, cl = d.cl === undefined ? 1 : d.cl;
  solid(glassPts, { noStroke: true });
  solid(corkPts, { noStroke: true });
  hatch([glassPts, innerPts], { sp: 8, p: hat, w: WT.hair, a: 0.85 });
  pl(innerPts.concat([innerPts[0]]), { w: WT.thin, p: wall });
  // rolled note
  const nt = rectPts(noteX0, noteTop, noteX1, noteBot);
  if (note > 0) {
    solid(nt, { w: WT.det, p: seg(note, 0, 0.6) });
    const q = seg(note, 0.5, 1);
    pl([[noteX0 + 4, noteTop + 13], [noteX1 - 4, noteTop + 13]], { w: WT.hair, p: q, a: 0.8 });
    pl([[noteX0 + 4, noteBot - 9], [noteX1 - 26, noteBot - 9]], { w: WT.hair, p: q, a: 0.6 });
    // the roll seen at its free end: a small spiral
    const sp = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 1.75, r = 17 * (1 - i / 52); sp.push([noteX1 - 13 + r * Math.cos(a) * 0.5, r * Math.sin(a) * 1.05]); }
    pl(sp, { w: WT.hair, p: q, a: 0.9 });
  }
  // red thread: the only ink that is not white
  if (th > 0) {
    const tx = -0.18 * L;
    pl([[tx - 3.2, noteTop - 2.5], [tx - 3.2, noteBot + 2.5]], { w: 3.0, col: RED, p: seg(th, 0, 0.45) });
    pl([[tx + 3.2, noteTop - 2.5], [tx + 3.2, noteBot + 2.5]], { w: 3.0, col: RED, p: seg(th, 0.15, 0.6) });
    const bow = [];
    for (let i = 0; i <= 44; i++) { const a = i / 44 * TAU, r = 12.5 * Math.sin(2 * a); bow.push([tx + r * Math.cos(a + 0.5) * 1.15, noteTop - 2 + r * Math.sin(a + 0.5) * 0.62]); }
    pl(bow, { w: 2.2, col: RED, p: seg(th, 0.5, 1) });
  }
  // cork: stippled, with the plug hidden in the neck
  if (out > 0.9) {
    g.save(); g.fillStyle = INK; g.globalAlpha *= 0.85;
    for (let i = 0; i < 26; i++) { const cx = (0.445 + 0.05 * hash(i * 3.1)) * L, cy = (hash(i * 7.7 + 2) - 0.5) * 0.08 * L; g.beginPath(); g.arc(cx, cy, LW(1.25), 0, TAU); g.fill(); }
    g.restore();
    pl([[0.405 * L, -0.034 * L], [0.44 * L, -0.034 * L]], { w: WT.hair, dash: [5, 4], a: 0.8 });
    pl([[0.405 * L, 0.034 * L], [0.44 * L, 0.034 * L]], { w: WT.hair, dash: [5, 4], a: 0.8 });
    pl([[0.405 * L, -0.034 * L], [0.405 * L, 0.034 * L]], { w: WT.hair, dash: [5, 4], a: 0.8 });
  }
  pl(corkPts.concat([corkPts[0]]), { w: WT.det, p: out });
  pl(glassPts.concat([glassPts[0]]), { w: WT.out, p: out });
  // long highlight on the upper side: a chain line just inside the wall
  pl([[-0.36 * L, -0.106 * L], [0.04 * L, -0.106 * L]], { w: WT.hair, dash: [26, 8], p: wall, a: 0.75 });
  if (cl > 0) pl([[-0.5 * L - 62 * cl, 0], [0.5 * L + 62 * cl, 0]], { w: WT.hair, dash: DASH.centre, a: 0.95, nib: false });
  g.restore();
}

// ---------- sheet furniture
function drawBorder() {
  pl(rectPts(BX0, BY0, BX1, BY1), { w: WT.out, close: true });
  pl(rectPts(BX0 - 26, BY0 - 26, BX1 + 26, BY1 + 26), { w: WT.hair, close: true });
  const cols = 8, rows = 5, cw = (BX1 - BX0) / cols, rh = (BY1 - BY0) / rows;
  for (let i = 1; i < cols; i++) { pl([[BX0 + i * cw, BY0 - 26], [BX0 + i * cw, BY0]], { w: WT.hair }); pl([[BX0 + i * cw, BY1], [BX0 + i * cw, BY1 + 26]], { w: WT.hair }); }
  for (let j = 1; j < rows; j++) { pl([[BX0 - 26, BY0 + j * rh], [BX0, BY0 + j * rh]], { w: WT.hair }); pl([[BX1, BY0 + j * rh], [BX1 + 26, BY0 + j * rh]], { w: WT.hair }); }
  for (let i = 0; i < cols; i++) { txt(String(i + 1), BX0 + (i + 0.5) * cw, BY0 - 13, 17, { align: 'center', font: MONO, erase: false }); txt(String(i + 1), BX0 + (i + 0.5) * cw, BY1 + 13, 17, { align: 'center', font: MONO, erase: false }); }
  for (let j = 0; j < rows; j++) { txt('ABCDE'[j], BX0 - 13, BY0 + (j + 0.5) * rh, 17, { align: 'center', font: MONO, erase: false }); txt('ABCDE'[j], BX1 + 13, BY0 + (j + 0.5) * rh, 17, { align: 'center', font: MONO, erase: false }); }
}
const TB = { x0: 1700, y0: 800, x1: BX1, y1: BY1 };
function drawTitleBlock(t) {
  const { x0, y0, x1, y1 } = TB;
  solid(rectPts(x0, y0, x1, y1), { w: WT.out });
  const r1 = y0 + 104, r2 = r1 + 64, r3 = r2 + 60;
  for (const y of [r1, r2, r3]) pl([[x0, y], [x1, y]], { w: WT.thin });
  for (const x of [x0 + 260, x0 + 560]) pl([[x, r2], [x, r3]], { w: WT.thin });
  pl([[x0 + 440, r3], [x0 + 440, y1]], { w: WT.thin });
  const F = { font: MONO, erase: false, fixed: true };
  const lab = (s, x, y) => txt(s, x, y, 16, { ...F, a: 0.8 });
  lab('TITLE', x0 + 16, y0 + 20);
  txt('FIG. 9 \u2014 VESSEL, MESSAGE-BEARING', x0 + 26, y0 + 64, 42, { ...F, weight: 700 });
  lab('ARRANGEMENT', x0 + 16, r1 + 16);
  txt('LAUNCHING APPARATUS, SPRING, INCLINED 25\u00B0', x0 + 26, r1 + 42, 27, F);
  lab('SCALE', x0 + 16, r2 + 15); txt('1 : 4', x0 + 26, r2 + 40, 27, F);
  lab('SHEET', x0 + 276, r2 + 15); txt('9 OF 13', x0 + 286, r2 + 40, 27, F);
  lab('DRAWN BY', x0 + 576, r2 + 15); txt('AN ENGINEER', x0 + 586, r2 + 40, 27, F);
  lab('CONTENTS', x0 + 16, r3 + 15); txt('ONE NOTE, ROLLED', x0 + 26, r3 + 40, 27, F);
  lab('STATUS', x0 + 456, r3 + 15);
  txt('HELD ASHORE', x0 + 466, r3 + 40, 27, { ...F, a: 1 - 0.55 * seg(t, T_SPL, T_SPL + 0.2) });
  if (t > T_SPL) pl([[x0 + 460, r3 + 40], [x0 + 660, r3 + 40]], { w: WT.thin, p: seg(t, T_SPL, T_SPL + 0.25) });
  txt('SET BACK TO SEA', x0 + 680, r3 + 40, 30, { font: HAND, erase: false, fixed: true, p: seg(t, T_SPL + 0.25, T_SPL + 0.9) });
}
function drawNotes(t) {
  const x = -890, y = 610;
  txt('GENERAL NOTES', x, y, 42, { erase: false });
  pl([[x, y + 30], [x + 420, y + 30]], { w: WT.thin });
  const rows = [
    ['1.  AN ENGINEER DREW ALL MY ANGLES.', seg(t, 0.5, 2.6)],
    ['2.  AND SET ME BACK TO SEA.', seg(t, 5.0, 6.6)],
    ['3.  GLASS CLEAR, CORK SOUND.', 1],
    ['4.  RAIL AT 25\u00B0 TO HORIZONTAL.', 1],
    ['5.  DO NOT OPEN UNTIL FOUND.', 1],
  ];
  rows.forEach((r, i) => txt(r[0], x, y + 84 + i * 60, 33, { erase: false, p: r[1] }));
  const px = 20;
  txt('PARTS', px, y, 42, { erase: false });
  pl([[px, y + 30], [px + 250, y + 30]], { w: WT.thin });
  ['1  CARRIAGE', '2  SPRING', '3  WINCH', '4  TRIGGER'].forEach((s, i) => txt(s, px, y + 84 + i * 60, 33, { erase: false, p: seg(t, 3.9 + i * 0.12, 4.3 + i * 0.12) }));
  // scale bar
  const sx = 560, sy = 1030;
  for (let i = 0; i < 4; i++) {
    const q = rectPts(sx + i * 75, sy, sx + (i + 1) * 75, sy + 14);
    if (i % 2 === 0) { g.save(); g.fillStyle = INK; g.fillRect(sx + i * 75, sy, 75, 14); g.restore(); }
    pl(q, { w: WT.hair, close: true });
  }
  txt('0', sx, sy - 22, 22, { align: 'center', font: MONO, erase: false }); txt('300', sx + 300, sy - 22, 22, { align: 'center', font: MONO, erase: false });
}
function drawHeader(t) {
  const x = 1420, y = -690;
  txt('FIG. 9', x, y, 128, { p: seg(t, 3.2, 3.7), erase: false });
  txt('VESSEL, MESSAGE-BEARING', x + 6, y + 112, 50, { p: seg(t, 3.5, 4.2), erase: false });
  txt('AND THE MEANS OF RETURNING IT', x + 6, y + 176, 36, { p: seg(t, 4.0, 4.7), erase: false, a: 0.9 });
  pl([[x, y + 76], [x + 880, y + 76]], { w: WT.thin, p: seg(t, 3.45, 3.9) });
}

// ---------- sea, quay
function wavY(x, ph) { return SEA + 7 * Math.sin(x / 38 + ph) + 3.2 * Math.sin(x / 17 - 1.7 * ph + 1); }
function drawSea(t, p) {
  if (p <= 0) return;
  const ph = Math.floor(t * 12) / 12 * 1.7;
  const vx0 = Math.max(QUAY, C.x - 960 / C.z - 40), vx1 = Math.min(BX1, C.x + 960 / C.z + 40);
  const xe = lerp(QUAY, BX1, p);
  if (vx1 > vx0) {
    const pts = []; for (let x = Math.floor(vx0 / 8) * 8; x <= Math.min(vx1, xe); x += 8) if (x >= QUAY) pts.push([x, wavY(x, ph)]);
    if (pts.length > 1) pl(pts, { w: WT.det });
    // hatched wave backs: 45° hair strokes hanging from the surface
    g.save(); g.strokeStyle = INK; g.lineWidth = LW(WT.hair); g.globalAlpha = 0.8; g.beginPath();
    for (let x = Math.ceil(vx0 / 13) * 13; x <= Math.min(vx1, xe); x += 13) {
      if (x < QUAY + 6) continue;
      const y = wavY(x, ph), k = 0.5 + 0.5 * Math.sin(x / 38 + ph + 1.9), len = 6 + 30 * k * k;
      g.moveTo(x, y + 4); g.lineTo(x - len * 0.7, y + 4 + len * 0.7);
    }
    g.stroke();
    // water convention: broken horizontal lines, sparser with depth
    g.beginPath(); g.globalAlpha = 0.75;
    for (let k = 1; k <= 7; k++) {
      const y = SEA + 44 + k * 30 + k * k * 3.2, cell = 150 + k * 26, sh = ((k * 77) % cell) + (k % 2 ? 1 : -1) * ph * 9;
      for (let i = Math.floor((vx0 - sh) / cell) - 1; i * cell + sh < Math.min(vx1, xe); i++) {
        const h = hash(i * 12.9 + k * 78.2); if (h < 0.18 + k * 0.05) continue;
        const xa = i * cell + sh + h * 30, xb = xa + cell * (0.3 + 0.45 * hash(i * 3.3 + k));
        if (xa < QUAY + 8) continue;
        g.moveTo(xa, y); g.lineTo(Math.min(xb, xe), y);
      }
    }
    g.stroke(); g.restore();
  }
  // seabed with soil tufts
  const bed = []; for (let x = QUAY; x <= xe; x += 40) bed.push([x, 790 + 26 * Math.sin(x / 310) + 10 * Math.sin(x / 97 + 1) + (x - QUAY) * 0.02]);
  if (bed.length > 1) {
    pl(bed, { w: WT.det });
    g.save(); g.strokeStyle = INK; g.lineWidth = LW(WT.hair); g.globalAlpha = 0.8; g.beginPath();
    for (let i = 0; i < bed.length - 1; i += 2) for (let k = 0; k < 3; k++) { const x = bed[i][0] + k * 9, y = bed[i][1] + 5; g.moveTo(x, y); g.lineTo(x - 16, y + 16); }
    g.stroke(); g.restore();
  }
}
function drawQuay(p) {
  if (p <= 0) return;
  const p1 = seg(p, 0, 0.6), p2 = seg(p, 0.4, 1);
  pl([[QUAY, DECK], [BX0, DECK]], { w: WT.out, p: p1 });
  pl([[QUAY, DECK], [QUAY, 802]], { w: WT.out, p: p1 });
  pl([[QUAY - 64, DECK + 34], [QUAY - 64, 802]], { w: WT.thin, p: p1 });
  hatch(rectPts(QUAY - 64, DECK, QUAY, 802), { sp: 13, p: p2, a: 0.8 });
  // ground convention under the deck
  if (p2 > 0) {
    g.save(); g.strokeStyle = INK; g.lineWidth = LW(WT.hair); g.globalAlpha = 0.85; g.beginPath();
    const n = Math.floor(((QUAY - 64) - BX0) / 64 * p2);
    for (let i = 0; i < n; i++) { const x = QUAY - 80 - i * 64; for (let k = 0; k < 3; k++) { g.moveTo(x - k * 9, DECK + 5); g.lineTo(x - k * 9 - 20, DECK + 25); } }
    g.stroke(); g.restore();
  }
  // bollard on the quay edge
  solid([[QUAY - 44, DECK], [QUAY - 44, DECK - 30], [QUAY - 50, DECK - 36], [QUAY - 50, DECK - 44], [QUAY - 20, DECK - 44], [QUAY - 20, DECK - 36], [QUAY - 26, DECK - 30], [QUAY - 26, DECK]], { w: WT.det, p: p2 });
}

// ---------- the launcher
const RAIL0 = -610, RAIL1 = 112, RT = 62, RB = 78;
function springPts(a0, a1) {
  const n = 11, amp = 19, pp = 38, q = [A(a0, pp)];
  const s0 = a0 + 10, s1 = a1 - 10; q.push(A(s0, pp));
  for (let i = 0; i < n * 2; i++) q.push(A(lerp(s0, s1, (i + 0.5) / (n * 2)), pp + (i % 2 ? amp : -amp)));
  q.push(A(s1, pp), A(a1, pp));
  return q;
}
function carriagePts(d) {
  const sled = [A(d - 157, 50), A(d + 40, 50), A(d + 40, RT), A(d - 157, RT)];
  const push = [A(d - 163, -52), A(d - 152, -52), A(d - 152, RT), A(d - 163, RT)];
  const s1 = [A(d - 118, 50), A(d - 110, 44.5), A(d - 86, 44.5), A(d - 78, 50)];
  const s2 = [A(d - 22, 50), A(d - 14, 44.5), A(d + 10, 44.5), A(d + 18, 50)];
  return { sled, push, s1, s2 };
}
function drawLauncher(t, d) {
  const b = (a, c) => seg(t, a, c);
  // rail centre line first
  pl([A(RAIL0 - 50, (RT + RB) / 2), A(RAIL1 + 50, (RT + RB) / 2)], { w: WT.hair, dash: DASH.centre, p: b(2.0, 2.45) });
  // trestles (behind the rail)
  const tres = (ax, spread, p) => {
    if (p <= 0) return;
    const top = A(ax, RB), w2 = 11;
    for (const s of [-1, 1]) {
      const foot = [top[0] + s * spread, DECK];
      solid([[top[0] - w2 + s * 6, top[1]], [top[0] + w2 + s * 6, top[1]], [foot[0] + w2, foot[1]], [foot[0] - w2, foot[1]]], { w: WT.det, p });
      solid(rectPts(foot[0] - 26, DECK - 10, foot[0] + 26, DECK), { w: WT.det, p });
    }
    const h = DECK - top[1];
    if (h > 110) {
      const k = 0.62, y = top[1] + h * k;
      solid([[top[0] - spread * k - 6, y - 7], [top[0] + spread * k + 6, y - 7], [top[0] + spread * k + 6, y + 7], [top[0] - spread * k - 6, y + 7]], { w: WT.thin, p });
      pl([[top[0] - spread * 0.3, top[1] + h * 0.3], [top[0] + spread * k, y]], { w: WT.hair, p }); pl([[top[0] + spread * 0.3, top[1] + h * 0.3], [top[0] - spread * k, y]], { w: WT.hair, p });
    }
  };
  tres(34, 78, b(2.7, 3.2)); tres(-335, 56, b(2.8, 3.3));
  // winch at the foot of the rail
  const wp = b(3.1, 3.6), wc = [-650, DECK - 52];
  if (wp > 0) {
    solid([[wc[0] - 44, DECK], [wc[0] - 14, wc[1] - 6], [wc[0] + 14, wc[1] - 6], [wc[0] + 44, DECK]], { w: WT.det, p: wp });
    solid(circ(wc[0], wc[1], 34), { w: WT.det, p: wp });
    pl(circ(wc[0], wc[1], 22), { w: WT.hair, p: wp, dash: [6, 5] });
    const turns = (d < 0 ? d / 22 : 0) + 0.6, ca = turns;
    const hx = wc[0] + 58 * Math.cos(ca), hy = wc[1] + 58 * Math.sin(ca);
    if (wp >= 1) {
      pl([wc, [hx, hy]], { w: WT.out });
      solid(circ(hx, hy, 9, 20), { w: WT.det });
      solid(circ(wc[0], wc[1], 7, 16), { w: WT.det });
      // rope from the drum up to the carriage lug
      const lug = A(Math.min(d, STOP) - 150, RB + 12);
      pl([[wc[0] + 8, wc[1] - 33], A(RAIL0 + 6, RB + 12), lug], { w: WT.thin });
    }
  }
  // spring and anchor block
  const sp = b(2.55, 3.0);
  solid([A(RAIL0, 8), A(RAIL0 + 22, 8), A(RAIL0 + 22, RT), A(RAIL0, RT)], { w: WT.det, p: sp });
  hatch([A(RAIL0, 8), A(RAIL0 + 22, 8), A(RAIL0 + 22, RT), A(RAIL0, RT)], { sp: 7, p: sp });
  const dS = t < T_FLY ? d : Math.min(d, STOP);
  pl(springPts(RAIL0 + 22, dS - 163), { w: WT.det, p: sp });
  // rail
  const rp = b(2.1, 2.6);
  solid([A(RAIL0 - 14, RT), A(RAIL1, RT), A(RAIL1, RB), A(RAIL0 - 14, RB)], { w: WT.out, p: rp });
  solid([A(RAIL1 - 16, 34), A(RAIL1, 34), A(RAIL1, RT), A(RAIL1 - 16, RT)], { w: WT.det, p: rp });   // end stop
  hatch([A(RAIL1 - 16, 34), A(RAIL1, 34), A(RAIL1, RT), A(RAIL1 - 16, RT)], { sp: 6, p: rp });
  if (rp >= 1) { g.save(); g.fillStyle = INK; for (let a = RAIL0 + 40; a < RAIL1 - 20; a += 58) { const q = A(a, (RT + RB) / 2); g.beginPath(); g.arc(q[0], q[1], LW(2.2), 0, TAU); g.fill(); } g.restore(); }
  // trigger lever under the rail, with its motion arc
  const tp = b(3.3, 3.8), piv = A(PULL + 52, RB + 4);
  if (tp > 0) {
    const sw = 34 * RAD * ss(seg(t, T_REL - 0.02, T_REL + 0.12)) - 5 * RAD * ss(seg(t, 5.5, 5.72));
    const a0 = Math.PI / 2 + 0.32, lever = a => [[piv[0] + 8 * Math.cos(a + 1.57), piv[1] + 8 * Math.sin(a + 1.57)], [piv[0] + 66 * Math.cos(a) + 5 * Math.cos(a + 1.57), piv[1] + 66 * Math.sin(a) + 5 * Math.sin(a + 1.57)], [piv[0] + 66 * Math.cos(a) - 5 * Math.cos(a + 1.57), piv[1] + 66 * Math.sin(a) - 5 * Math.sin(a + 1.57)], [piv[0] - 8 * Math.cos(a + 1.57), piv[1] - 8 * Math.sin(a + 1.57)]];
    const ap = seg(t, 5.3, 5.7);
    if (ap > 0) {
      pl(arcPts(piv[0], piv[1], 80, a0, a0 + 34 * RAD, 16), { w: WT.hair, dash: [8, 6], p: ap, nib: false });
      if (ap >= 1) arrow(piv[0] + 80 * Math.cos(a0 + 34 * RAD), piv[1] + 80 * Math.sin(a0 + 34 * RAD), a0 + 34 * RAD + Math.PI / 2, { s: 15 });
      pl(lever(a0 + 34 * RAD).concat([lever(a0 + 34 * RAD)[0]]), { w: WT.hair, dash: DASH.phantom, p: ap, nib: false, a: 0.8 });
    }
    const lv = lever(a0 + sw);
    solid(lv, { w: WT.det, p: tp });
    solid(circ(piv[0] + 73 * Math.cos(a0 + sw), piv[1] + 73 * Math.sin(a0 + sw), 9, 20), { w: WT.det, p: tp });
    solid(circ(piv[0], piv[1], 7, 16), { w: WT.det, p: tp });
  }
  // ghost of the rest position while the carriage is drawn back, and of the cocked position after release
  const gh = ss(seg(t, T_PULL + 0.05, T_PULL + 0.3)) * (1 - ss(seg(t, T_FLY + 0.5, T_FLY + 1.3)));
  if (gh > 0) {
    g.save(); g.globalAlpha = 0.7 * gh;
    const c0 = carriagePts(0);
    pl(c0.push.concat([c0.push[0]]), { w: WT.hair, dash: DASH.phantom, nib: false });
    drawBottle(0, 0, 25, {}, true);
    g.restore();
  }
  const gh2 = ss(seg(t, T_REL, T_REL + 0.1));
  if (gh2 > 0) {
    g.save(); g.globalAlpha = 0.6 * gh2;
    const c1 = carriagePts(PULL);
    pl(c1.push.concat([c1.push[0]]), { w: WT.hair, dash: DASH.phantom, nib: false });
    const bp = A(PULL, 0); drawBottle(bp[0], bp[1], 25, {}, true);
    // travel dimension along the rail, above
    g.restore();
  }
  // carriage
  const cp = b(2.3, 2.8), cc = carriagePts(Math.min(d, STOP + 30));
  solid(cc.sled, { w: WT.det, p: cp }); solid(cc.s1, { w: WT.thin, p: cp }); solid(cc.s2, { w: WT.thin, p: cp });
  solid(cc.push, { w: WT.det, p: cp }); hatch(cc.push, { sp: 6, p: cp });
  // speed strokes behind the carriage while it runs
  if (t > T_REL && t < T_FLY + 0.12) {
    g.save(); g.globalAlpha = 0.8 * (1 - seg(t, T_FLY, T_FLY + 0.12));
    for (let i = 0; i < 4; i++) pl([A(d - 180 - i * 6, -40 + i * 26), A(d - 180 - 50 - 90 * seg(t, T_REL, T_FLY) - i * 14, -40 + i * 26)], { w: WT.hair, nib: false });
    g.restore();
  }
}

// ---------- trajectory
const trajPt = q => [P0[0] + VX * q, P0[1] - VY * q + GRAV * q * q / 2];
const TRAJ = (() => { const q = []; for (let i = 0; i <= 60; i++) q.push(trajPt(TF * i / 60)); return q; })();
function drawTrajectory(t) {
  const p = seg(t, 3.75, 4.6);
  if (p <= 0) return;
  pl(TRAJ, { w: WT.thin, dash: [22, 10], p });
  // station ticks every 0.25 s of flight
  for (let i = 1; i <= 4; i++) {
    const q = TF * i / 5; if (p < i / 5) break;
    const c = trajPt(q), a = Math.atan2(-VY + GRAV * q, VX) + Math.PI / 2;
    pl([[c[0] - 13 * Math.cos(a), c[1] - 13 * Math.sin(a)], [c[0] + 13 * Math.cos(a), c[1] + 13 * Math.sin(a)]], { w: WT.thin });
  }
  const ap = trajPt(VY / GRAV);
  txt('TRAJECTORY, PLOTTED', ap[0] + 40, ap[1] - 78, 30, { align: 'center', p: seg(t, 4.2, 4.75) });
  // landing mark
  const lp = seg(t, 4.45, 4.75);
  pl([[LAND[0] - 22, LAND[1] - 22], [LAND[0] + 22, LAND[1] + 22]], { w: WT.thin, p: lp }); pl([[LAND[0] - 22, LAND[1] + 22], [LAND[0] + 22, LAND[1] - 22]], { w: WT.thin, p: lp });
  // range
  dim([P0[0], P0[1]], [LAND[0], P0[1]], -300, 'RANGE 1500', seg(t, 4.3, 4.9), { gapA: 70, gapB: 30, lift: 24, size: 32 });
  if (t > 4.3) pl([[LAND[0], P0[1] + 30], [LAND[0], LAND[1] - 30]], { w: WT.hair, dash: [10, 8], p: seg(t, 4.3, 4.7), nib: false, a: 0.8 });
}
function drawGhosts(t) {
  for (let i = 1; i <= 4; i++) {
    const q = TF * i / 5, tt = T_FLY + q;
    if (t < tt) break;
    const c = trajPt(q), a = Math.atan2(VY - GRAV * q, VX) / RAD;
    drawBottle(c[0], c[1], a, {}, true, 0.75 * ss(seg(t, tt, tt + 0.12)));
  }
}
function drawSplash(t) {
  const q = t - T_SPL; if (q < 0 || q > 1.5) return;
  const qs = Math.floor(q * 12) / 12, fade = 1 - seg(q, 0.7, 1.4);
  g.save(); g.globalAlpha = fade;
  const cx = LAND[0] + 16, cy = SEA;
  for (let i = 0; i < 9; i++) {        // spray strokes
    const a = -Math.PI * (0.12 + 0.76 * i / 8), r0 = 30 + 170 * eo(qs / 0.55), r1 = r0 + 26 + 50 * hash(i * 5.1) * (1 - seg(qs, 0.3, 0.8));
    const drop = 190 * qs * qs;
    pl([[cx + r0 * Math.cos(a), cy + r0 * Math.sin(a) * 0.9 + drop], [cx + r1 * Math.cos(a), cy + r1 * Math.sin(a) * 0.9 + drop]], { w: WT.det, nib: false });
  }
  for (let k = 0; k < 3; k++) {        // ripple arcs on the surface
    const r = 40 + 190 * eo(seg(q, k * 0.14, k * 0.14 + 0.9));
    if (q > k * 0.14) { pl(arcPts(cx, cy + 6, r, Math.PI * 1.08, Math.PI * 1.3, 8).map(v => [v[0], cy + 6 + (v[1] - cy - 6) * 0.22]), { w: WT.thin, nib: false }); pl(arcPts(cx, cy + 6, r, -Math.PI * 0.3, -Math.PI * 0.08, 8).map(v => [v[0], cy + 6 + (v[1] - cy - 6) * 0.22]), { w: WT.thin, nib: false }); }
  }
  g.restore();
}

// ---------- annotations on the bottle at rest (drafting order)
function drawBottleNotes(t) {
  const fade = 1 - ss(seg(t, T_PULL - 0.25, T_PULL + 0.05));
  if (fade <= 0) return;
  g.save(); g.globalAlpha = fade;
  // construction lines: light verticals to the axis across the stations
  const cp = seg(t, 0.35, 0.9);
  for (const ax of [-0.5, 0.08, 0.22, 0.44, 0.5]) pl([A(ax * L, -92), A(ax * L, 92)], { w: WT.hair, p: cp * (t < 2.0 ? 1 : 1), a: 0.55 * (1 - ss(seg(t, 1.9, 2.4))), nib: false });
  // overall length, parallel to the axis
  const dp = seg(t, 0.75, 1.45), off = 122;
  if (dp > 0) {
    const a = A(-0.5 * L, -off), b2 = A(0.5 * L, -off);
    pl([A(-0.5 * L, -0.15 * L - 10), A(-0.5 * L, -off - 14)], { w: WT.hair, p: seg(dp, 0, 0.35) });
    pl([A(0.5 * L, -0.045 * L - 10), A(0.5 * L, -off - 14)], { w: WT.hair, p: seg(dp, 0, 0.35) });
    const mid = A(0, -off);
    pl([mid, a], { w: WT.thin, p: seg(dp, 0.25, 0.7) }); pl([mid, b2], { w: WT.thin, p: seg(dp, 0.25, 0.7) });
    if (dp >= 0.7) { arrow(a[0], a[1], Math.PI - TILT); arrow(b2[0], b2[1], -TILT); }
    const tp = A(0, -off - 24); txt('300', tp[0], tp[1], 34, { align: 'center', rot: -TILT, p: seg(dp, 0.6, 1) });
  }
  // body diameter, beyond the base
  const bp = seg(t, 1.0, 1.65);
  if (bp > 0) {
    const ax = -0.5 * L - 58, a = A(ax, -0.15 * L), b2 = A(ax, 0.15 * L);
    pl([A(-0.5 * L - 10, -0.15 * L), A(ax - 14, -0.15 * L)], { w: WT.hair, p: seg(bp, 0, 0.35) });
    pl([A(-0.5 * L - 10, 0.15 * L), A(ax - 14, 0.15 * L)], { w: WT.hair, p: seg(bp, 0, 0.35) });
    const mid = A(ax, 0);
    pl([mid, a], { w: WT.thin, p: seg(bp, 0.25, 0.7) }); pl([mid, b2], { w: WT.thin, p: seg(bp, 0.25, 0.7) });
    if (bp >= 0.7) { arrow(a[0], a[1], -Math.PI / 2 - TILT); arrow(b2[0], b2[1], Math.PI / 2 - TILT); }
    const tp = A(ax - 30, 0); txt('\u00D8 90', tp[0], tp[1], 30, { align: 'center', rot: Math.PI / 2 - TILT, p: seg(bp, 0.6, 1) });
  }
  // the angle: datum, arc, 25°
  const gp = seg(t, 1.25, 2.0), piv = A(0.5 * L + 70, 0), R = 190;
  if (gp > 0) {
    pl([piv, [piv[0] + R + 70, piv[1]]], { w: WT.hair, dash: DASH.centre, p: seg(gp, 0, 0.4) });
    pl([piv, A(0.5 * L + 70 + R + 60, 0)], { w: WT.hair, dash: DASH.centre, p: seg(gp, 0, 0.4) });
    pl(arcPts(piv[0], piv[1], R, 0, -TILT, 24), { w: WT.thin, p: seg(gp, 0.3, 0.75) });
    if (gp >= 0.75) { arrow(piv[0] + R, piv[1], Math.PI / 2, { s: 17 }); arrow(piv[0] + R * Math.cos(TILT), piv[1] - R * Math.sin(TILT), -TILT - Math.PI / 2, { s: 17 }); }
    txt('25\u00B0', piv[0] + (R + 50) * Math.cos(TILT / 2), piv[1] - (R + 50) * Math.sin(TILT / 2), 40, { align: 'center', p: seg(gp, 0.7, 1) });
  }
  // callouts
  const call = (label, from, elbow, p, col) => {
    if (p <= 0) return;
    pl([from, elbow, [elbow[0] - 36, elbow[1]]], { w: WT.thin, p: seg(p, 0, 0.5) });
    g.save(); g.fillStyle = col || INK; g.beginPath(); g.arc(from[0], from[1], LW(4.5), 0, TAU); g.fill(); g.restore();
    txt(label, elbow[0] - 46, elbow[1], 34, { align: 'right', p: seg(p, 0.45, 1) });
  };
  call('NOTE, ROLLED', A(-0.30 * L, -0.03 * L), [-330, -250], seg(t, 1.7, 2.5));
  call('THREAD, RED', A(-0.18 * L, 0.035 * L), [-390, -170], seg(t, 2.0, 2.8), RED);
  g.restore();
}

function drawBalloons(t) {
  const fade = 1;
  const b = (n, bx, by, tx, ty, t0) => balloon(n, bx, by, tx, ty, seg(t, t0, t0 + 0.5) * fade);
  const d = carriage(t);
  if (t < T_PULL + 0.1 || t > T_FLY) {
    const k = t > T_FLY ? ss(seg(t, T_FLY + 0.1, T_FLY + 0.5)) : 1 - ss(seg(t, T_PULL - 0.2, T_PULL + 0.05));
    g.save(); g.globalAlpha = k;
    const c1 = A((t > T_FLY ? STOP : 0) - 60, 56); b(1, -66, 236, c1[0], c1[1] + 6, 3.8);
    const s2 = A(-400, 30); b(2, -500, 40, s2[0], s2[1], 3.9);
    g.restore();
  }
  b(3, -810, 190, -676, DECK - 74, 4.0);
  const piv = A(PULL + 52, RB + 4); b(4, -120, 318, piv[0] - 14, piv[1] + 62, 4.1);
}

// ---------- caption: a drawing note
const CAPS = [
  { t0: 0.3, t1: 4.9, w: 1.5, n: 1, s: 'An engineer drew all my angles' },
  { t0: 4.9, t1: DUR - 0.3, w: 1.2, n: 2, s: 'And set me back to sea' },
];
function drawCaption(t) {
  const c = ctx;
  for (const cap of CAPS) {
    if (t < cap.t0 || t >= cap.t1) continue;
    const fs = 56;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.font = `${fs}px ${HAND}`;
    const tw = c.measureText(cap.s).width, cell = 104, x = 172, y = 130, h = 100, w = cell + tw + 64;
    const open = eo(seg(t, cap.t0, cap.t0 + 0.2));
    c.globalAlpha = open;
    c.fillStyle = 'rgba(18,42,98,0.86)'; c.fillRect(x, y, w, h);
    c.strokeStyle = INK; c.lineWidth = 2.6; c.strokeRect(x, y, w, h);
    c.lineWidth = 1.2; c.strokeRect(x + 6, y + 6, w - 12, h - 12);
    c.beginPath(); c.moveTo(x + cell, y + 6); c.lineTo(x + cell, y + h - 6); c.stroke();
    c.fillStyle = INK; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = `700 15px ${MONO}`; c.fillText('NOTE', x + cell / 2 + 3, y + 30);
    c.font = `40px ${HAND}`; c.fillText(String(cap.n), x + cell / 2 + 3, y + 64);
    // leader tick
    c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 30, y + h); c.lineTo(x + 30, y + h + 22); c.lineTo(x + 52, y + h + 22); c.stroke();
    c.textAlign = 'left'; c.font = `${fs}px ${HAND}`;
    const p = seg(t, cap.t0 + 0.12, cap.t0 + 0.12 + cap.w), n = Math.ceil(cap.s.length * p), sub = cap.s.slice(0, n);
    c.fillText(sub, x + cell + 30, y + h / 2 + 3);
    if (p > 0 && p < 1) {
      const hx = x + cell + 30 + c.measureText(sub).width, hy = y + h / 2 + 8;
      const gr = c.createRadialGradient(hx, hy, 0, hx, hy, 22); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.25, 'rgba(210,235,255,0.5)'); gr.addColorStop(1, 'rgba(210,235,255,0)');
      c.fillStyle = gr; c.fillRect(hx - 22, hy - 22, 44, 44);
    }
    c.restore();
  }
}

// ---------- frame
function render(t) {
  t = clamp(t, 0, DUR);
  setCam(t);
  nibs = [];
  drawPaper(t);

  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, H);
  camOn(g);
  const d = carriage(t), B = bottle(t);

  drawBorder();
  drawSea(t, seg(t, 3.15, 3.9));
  drawQuay(seg(t, 2.9, 3.6));
  drawNotes(t);
  drawHeader(t);
  drawTrajectory(t);
  drawGhosts(t);
  drawLauncher(t, d);
  drawBalloons(t);
  drawTitleBlock(t);
  drawSplash(t);
  drawBottle(B.x, B.y, B.a, { cl: (t < T_REL ? seg(t, 0.14, 0.6) : 1 - seg(t, T_REL, T_FLY)) + ss(seg(t, 8.3, 9.2)), wall: 1, hat: seg(t, 1.45, 2.3), note: 1, thread: 1 });
  drawBottleNotes(t);
  // floating: waterline datum and the angle again as the bottle settles
  const ep = seg(t, 8.35, 9.3);
  if (ep > 0) {
    const R = 205, px = B.x + (0.5 * L + 52) * Math.cos(B.a * RAD), py = B.y - (0.5 * L + 52) * Math.sin(B.a * RAD);
    pl([[px, py], [px + R + 60, py]], { w: WT.hair, dash: DASH.centre, p: seg(ep, 0, 0.4) });
    pl(arcPts(px, py, R, 0, -B.a * RAD, 24), { w: WT.thin, p: seg(ep, 0.3, 0.75) });
    if (ep >= 0.75) { arrow(px + R, py, Math.PI / 2, { s: 17 }); arrow(px + R * Math.cos(B.a * RAD), py - R * Math.sin(B.a * RAD), -B.a * RAD - Math.PI / 2, { s: 17 }); }
    txt('25\u00B0', px + (R + 52) * Math.cos(TILT / 2), py - (R + 52) * Math.sin(TILT / 2), 40, { align: 'center', p: seg(ep, 0.7, 1) });
  }

  // ink breakup by paper grain
  g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = grainPat;
  g.fillRect(C.x - 960 / C.z - 4, C.y - 560 / C.z - 4, W / C.z + 8, H / C.z + 8); g.restore();

  // composite: soft bleed + sharp line
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.save(); ctx.filter = 'blur(3px)'; ctx.globalAlpha = 0.5; ctx.drawImage(inkC, 0, 0); ctx.restore();
  ctx.globalAlpha = 0.96; ctx.drawImage(inkC, 0, 0); ctx.globalAlpha = 1;
  // glowing nibs
  for (const n of nibs) {
    const gr = ctx.createRadialGradient(n[0], n[1], 0, n[0], n[1], 20);
    gr.addColorStop(0, n[2] ? 'rgba(255,225,215,0.95)' : 'rgba(255,255,255,0.95)'); gr.addColorStop(0.22, n[2] ? 'rgba(255,120,100,0.5)' : 'rgba(200,228,255,0.5)'); gr.addColorStop(1, 'rgba(200,228,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(n[0] - 20, n[1] - 20, 40, 40);
  }
  // vignette (the lamp over the drafting table)
  const vg = ctx.createRadialGradient(960, 520, 420, 960, 540, 1180);
  vg.addColorStop(0, 'rgba(4,10,34,0)'); vg.addColorStop(1, 'rgba(4,10,34,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  drawCaption(t);
  if (location.search.includes('guide')) {
    ctx.save(); ctx.translate(960, 560); ctx.rotate(-TILT); ctx.strokeStyle = '#ff00ff'; ctx.lineWidth = 1.5;
    for (const q of [glassPts, corkPts]) { ctx.beginPath(); q.forEach((v, i) => i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])); ctx.closePath(); ctx.stroke(); }
    ctx.restore();
  }
}
window.render = render;

Promise.all([document.fonts.load(`56px "Arch"`), document.fonts.load(`400 20px "B612M"`), document.fonts.load(`700 20px "B612M"`)])
  .then(() => document.fonts.ready).then(() => { buildPaper(); render(0); window.READY = true; });
