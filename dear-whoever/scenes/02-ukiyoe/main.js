// DEAR WHOEVER — scene 02, woodblock print. One shot: pull out from the bottle to find it on the
// crest of a mountain-tall wave; the wave rears, curls and throws it; push back in.
// Everything is a function of t. Water and bottle step at 12 fps, the camera moves on ones.
import { clamp, lerp, seg, ss, eio, eo, mulberry, hash, vnoise, TAU, track } from '/core/lib.js';

const W = 1920, H = 1080, DUR = 235 / 24;
const QS = new URLSearchParams(location.search);
const cv = document.getElementById('c'), X = cv.getContext('2d');
const mk = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

const PAL = {
  paper: '#eee2c6', prusD: '#14294b', prus: '#1e3d6b', prusM: '#35588a', prusL: '#5f82a8', sky: '#93b4c6', skyL: '#bfd2d4',
  mount: '#7f99ad', sumi: '#231f1c', grey: '#77766e', beni: '#c0392a', ochre: '#d9b064', glass: '#a9c6a8', glassD: '#86ab91',
  cream: '#f4e8c4', cork: '#c59b62',
};
const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
// registration offset of each pigment block (world px)
const REG = { blueD: [1.6, -1.1], blueL: [-1.5, 1.2], pale: [1.2, 1.5], green: [-1.3, -1.0], red: [1.5, 0.9], ochre: [-1.0, 1.4] };
const FR = { x0: 44, y0: 38, x1: 1876, y1: 1042 };      // ink border of the sheet
const HZ = 660;                                           // horizon
const LB = 110, Z0 = 300 / LB;                            // bottle length in the sheet, close-up zoom

// ------------------------------------------------------------------ noise & textures (built once)
function field(w, h, cell, seed) {
  const R = mulberry(seed), gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = R();
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cell, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), o = iy * gw + ix;
      const a = g[o] + (g[o + 1] - g[o]) * sx, b = g[o + gw] + (g[o + gw + 1] - g[o + gw]) * sx;
      f[y * w + x] = a + (b - a) * sy;
    }
  }
  return f;
}
function fbm(w, h, cells, seed, wts) {
  const out = new Float32Array(w * h); let tot = 0;
  cells.forEach((c, i) => { const wt = wts ? wts[i] : 1 / (i + 1); tot += wt; const f = field(w, h, c, seed + i * 101); for (let k = 0; k < out.length; k++) out[k] += f[k] * wt; });
  for (let k = 0; k < out.length; k++) out[k] /= tot; return out;
}
function fibers(x, w, h, n, col, a, lw, seed, len = 60) {
  const R = mulberry(seed); x.strokeStyle = col; x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let px = R() * w, py = R() * h, ang = R() * TAU; const L = len * (.3 + R());
    x.globalAlpha = a * (.4 + R() * .6); x.lineWidth = lw * (.5 + R()); x.beginPath(); x.moveTo(px, py);
    for (let s = 0; s < 5; s++) { ang += (R() - .5) * .9; px += Math.cos(ang) * L / 5; py += Math.sin(ang) * L / 5; x.lineTo(px, py); }
    x.stroke();
  }
  x.globalAlpha = 1;
}
const TX = {};
const TS = 1.5, TW = W * TS, TH = H * TS;      // texture resolution relative to the sheet
function buildTextures() {
  { // washi
    const c = mk(TW, TH), x = c.getContext('2d'), w = 480, h = 270, m = fbm(w, h, [90, 30, 9, 3], 11), sm = mk(w, h), sx = sm.getContext('2d'), id = sx.createImageData(w, h);
    const [r, g, b] = hex(PAL.paper);
    for (let i = 0; i < w * h; i++) { const v = (m[i] - .5) * 22; id.data[i * 4] = r + v; id.data[i * 4 + 1] = g + v * .95; id.data[i * 4 + 2] = b + v * .8; id.data[i * 4 + 3] = 255; }
    sx.putImageData(id, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(sm, 0, 0, TW, TH);
    fibers(x, TW, TH, 9000, '#fbf6e9', .30, 1.1, 7, 70); fibers(x, TW, TH, 2600, '#c7b893', .16, .9, 8, 70); fibers(x, TW, TH, 300, '#f9f3e3', .35, 1.8, 9, 170);
    const R = mulberry(5); for (let i = 0; i < 150; i++) { x.fillStyle = `rgba(150,110,60,${.03 + R() * .06})`; x.beginPath(); x.arc(R() * TW, R() * TH, .8 + R() * 2.6, 0, TAU); x.fill(); }
    const gr = x.createRadialGradient(TW / 2, TH / 2, 560, TW / 2, TH / 2, 1700); gr.addColorStop(0, 'rgba(160,120,60,0)'); gr.addColorStop(1, 'rgba(150,108,55,.15)');
    x.fillStyle = gr; x.fillRect(0, 0, TW, TH); TX.paper = c;
  }
  { const c = mk(TW, TH), x = c.getContext('2d'); fibers(x, TW, TH, 5200, '#f4ead4', .10, 1, 21, 70); fibers(x, TW, TH, 160, '#f4ead4', .14, 1.6, 22, 180); TX.fiber = c; }
  { // goma-zuri specks
    const w = TW, h = TH, m = fbm(w / 2, h / 2, [70, 18], 31), R = mulberry(32), c = mk(w, h), x = c.getContext('2d'), id = x.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let X2 = 0; X2 < w; X2++) { const i = y * w + X2, p = .015 + .26 * Math.pow(m[(y >> 1) * (w / 2) + (X2 >> 1)], 3.5); id.data[i * 4 + 3] = R() < p ? 90 + R() * 140 : 0; }
    x.putImageData(id, 0, 0); TX.speck = c;
  }
  { // woodgrain: iso-lines of a warped field + broad density bands
    const w = TW, h = TH, m = fbm(w / 4, h / 4, [50, 15, 5], 41, [1, .45, .2]), c = mk(w, h), x = c.getContext('2d'), id = x.createImageData(w, h), q = w / 4;
    const knots = [[640, 430], [1950, 1150], [2480, 280], [1140, 1380]];
    for (let y = 0; y < h; y++) for (let X2 = 0; X2 < w; X2++) {
      const i = y * w + X2, fx = X2 / 4, fy = y / 4, ix = Math.min(q - 2, fx | 0), iy = Math.min(h / 4 - 2, fy | 0), tx = fx - ix, ty = fy - iy, o = iy * q + ix;
      const mv = (m[o] * (1 - tx) + m[o + 1] * tx) * (1 - ty) + (m[o + q] * (1 - tx) + m[o + q + 1] * tx) * ty;
      let u = y * .026 + mv * 9 + Math.sin(X2 * .0014) * 1.4;
      for (const [kx, ky] of knots) { const dx = (X2 - kx) * .5, dy = y - ky, d2 = dx * dx + dy * dy; if (d2 < 60000) u += 2.2 * Math.exp(-d2 / 11000); }
      const f = u - Math.floor(u), d = Math.abs(f - .5) * 2, line = d > .8 ? Math.pow((d - .8) / .2, 1.6) : 0, band = .5 + .5 * Math.sin(u * .9);
      id.data[i * 4] = 20; id.data[i * 4 + 1] = 18; id.data[i * 4 + 2] = 30; id.data[i * 4 + 3] = (line * .85 + band * .3) * 255;
    }
    x.putImageData(id, 0, 0); TX.grain = c;
  }
  { // baren rubbing
    const c = mk(), x = c.getContext('2d'), R = mulberry(61);
    x.filter = 'blur(7px)'; x.lineCap = 'round';
    for (let i = 0; i < 260; i++) { const cx = R() * W, cy = R() * H, r = 40 + R() * 170, a0 = R() * TAU; x.strokeStyle = `rgba(0,0,0,${.05 + R() * .12})`; x.lineWidth = 14 + R() * 40; x.beginPath(); x.arc(cx, cy, r, a0, a0 + 1 + R() * 3.5); x.stroke(); }
    for (let i = 0; i < 70; i++) { let px = R() * W, py = R() * H; x.strokeStyle = `rgba(0,0,0,${.04 + R() * .08})`; x.lineWidth = 20 + R() * 30; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += 60 + R() * 80; py += (k % 2 ? 1 : -1) * (30 + R() * 50); x.lineTo(px, py); } x.stroke(); }
    x.filter = 'none'; TX.baren = c;
  }
  { // bokashi, per pixel, with a wandering edge: sky (top prussian + horizon glow) and sea (dark at the horizon)
    const sky = mk(W, HZ + 4), xs = sky.getContext('2d'), id = xs.createImageData(W, HZ + 4), n1 = [], n2 = [];
    for (let x = 0; x < W; x++) { n1.push(vnoise(x / 260 + 3) * .65 + vnoise(x / 70 + 9) * .35); n2.push(vnoise(x / 320 + 40) * .7 + vnoise(x / 90 + 50) * .3); }
    const A = hex(PAL.prus), B = hex(PAL.ochre);
    for (let y = 0; y < HZ + 4; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, e1 = 430 + 80 * (n1[x] - .5), a1 = Math.pow(clamp(1 - (y - 30) / (e1 - 30)), 1.7) * .97;
      const e2 = 150 + 50 * (n2[x] - .5), a2 = Math.pow(clamp(1 - (HZ - y) / e2), 1.5) * .62;
      const a = a1 + a2 * (1 - a1), k = a > 0 ? a1 / (a1 + a2 * (1 - a1) + 1e-6) : 1;
      id.data[i] = lerp(B[0], A[0], k); id.data[i + 1] = lerp(B[1], A[1], k); id.data[i + 2] = lerp(B[2], A[2], k); id.data[i + 3] = a * 255;
    }
    xs.putImageData(id, 0, 0); TX.sky = sky;
    const sh = H - HZ, sea = mk(W, sh), xe = sea.getContext('2d'), ie = xe.createImageData(W, sh), C0 = hex(PAL.prusM), C1 = hex(PAL.sky);
    for (let y = 0; y < sh; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, e = 105 + 46 * (n2[(x + 500) % W] - .5), k = Math.pow(clamp(1 - y / e), 1.3);
      ie.data[i] = lerp(C1[0], C0[0], k); ie.data[i + 1] = lerp(C1[1], C0[1], k); ie.data[i + 2] = lerp(C1[2], C0[2], k); ie.data[i + 3] = 255;
    }
    xe.putImageData(ie, 0, 0); TX.sea = sea;
  }
}

// ------------------------------------------------------------------ camera & block canvases
const CC = mk(), C = CC.getContext('2d'), KC = mk(), K = KC.getContext('2d');
let CAM = { x: 960, y: 540, z: 1 }, MODEL = null;
function setT(ctx, off) {
  const z = CAM.z; ctx.setTransform(z, 0, 0, z, 960 - CAM.x * z + (off ? off[0] * z : 0), 540 - CAM.y * z + (off ? off[1] * z : 0));
  if (MODEL) ctx.transform(MODEL[0], MODEL[1], MODEL[2], MODEL[3], MODEL[4], MODEL[5]);
}
function erase(ctx, path) { setT(ctx); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fill(path); ctx.globalCompositeOperation = 'source-over'; }
// an opaque printed block: knocks out what is behind, prints slightly out of register, hides key lines behind it
function block(path, col, off) { erase(C, path); setT(C, off); C.fillStyle = col; C.fill(path); erase(K, path); }
function tint(path, col, off, a = 1) { setT(C, off); C.globalAlpha = a; C.fillStyle = col; C.fill(path); C.globalAlpha = 1; }
function paperShape(path) { erase(C, path); erase(K, path); }
function ink(path, col = PAL.sumi) { setT(K); K.fillStyle = col; K.fill(path); }
function inkStroke(path, lw, col = PAL.sumi) { setT(K); K.strokeStyle = col; K.lineWidth = lw; K.lineJoin = 'round'; K.lineCap = 'round'; K.stroke(path); }

// ------------------------------------------------------------------ paths
function dense(p, per = 6) {
  const n = p.length, out = [], P = i => p[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t;
      out.push([.5 * (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t3),
        .5 * (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t3)]);
    }
  }
  out.push(p[n - 1]); return out;
}
function polyPath(pts) { const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p; }
// a carved line: variable-width filled ribbon, tapered ends, low-frequency width jitter (stable: depends on arc length only)
function ribbon(pts, w, { a = 1, b = 1, seed = 0, jit = .3 } = {}) {
  const n = pts.length, acc = [0];
  for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = acc[n - 1] || 1, up = [], dn = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(n - 1, i + 1)], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1, s = acc[i] / L;
    let tp = 1; if (a) tp = Math.min(tp, .12 + s / .14 * .88); if (b) tp = Math.min(tp, .12 + (1 - s) / .14 * .88);
    const hw = w / 2 * tp * (1 + jit * (vnoise(seed * 7.31 + acc[i] / 34) * 2 - 1));
    up.push([pts[i][0] - dy / l * hw, pts[i][1] + dx / l * hw]); dn.push([pts[i][0] + dy / l * hw, pts[i][1] - dx / l * hw]);
  }
  return polyPath(up.concat(dn.reverse()));
}
function circlesPath(cs) { const p = new Path2D(); for (const [x, y, r] of cs) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); } return p; }
// foam = unprinted paper: a union of rounded lobes with a key line round the union only
function foam(cs, lw = 1.5) { const p = circlesPath(cs); erase(C, p); inkStroke(p, lw * 2); erase(K, p); }

// ------------------------------------------------------------------ the wave: a tall peak whose top is bent over by a bend deformer
const N = 200;
const wl = (u, G) => G.WL * Math.pow(1 - u, 2.6) + G.TL * Math.pow(1 - u, .5);
const wr = (u, G) => G.WR * Math.pow(1 - u, 2.6) + G.TR * Math.pow(1 - u, .5);
function geom(G) {   // G: {xb,yb,H,theta,lean,u0,pw,WL,WR,TL,TR}
  const A = [], Nn = [], Lp = [], Rp = [], ds = G.H / N; let x = G.xb, y = G.yb;
  for (let i = 0; i <= N; i++) {
    const u = i / N, g = u <= G.u0 ? 0 : Math.pow((u - G.u0) / (1 - G.u0), G.pw), phi = -Math.PI / 2 - G.lean * u - G.theta * g;
    const cx = Math.cos(phi), sy = Math.sin(phi), nx = -sy, ny = cx;
    A.push([x, y]); Nn.push([nx, ny]);
    const a = wl(u, G), b = wr(u, G);
    Lp.push([x - nx * a, y - ny * a]); Rp.push([x + nx * b, y + ny * b]);
    x += cx * ds; y += sy * ds;
  }
  const pt = (f, i) => { const u = i / N, w = f < 0 ? wl(u, G) : wr(u, G); return [A[i][0] + Nn[i][0] * f * w, A[i][1] + Nn[i][1] * f * w]; };
  return { A, Nn, Lp, Rp, pt, G };
}
// keyframes of the big wave
const WK = track([
  // t      xb    H    theta  uf(foam start)
  [0.00, [1370, 640, 0.42, 0.60]],
  [2.30, [1360, 665, 0.50, 0.58]],
  [3.10, [1400, 575, 0.30, 0.62]],   // anticipation: it sinks and draws back
  [4.30, [1330, 905, 0.90, 0.52]],   // rears
  [4.95, [1275, 930, 2.55, 0.44]],   // curls over, throws the bottle
  [5.55, [1235, 850, 3.70, 0.36]],
  [6.15, [1205, 600, 4.40, 0.22]],   // breaks
  [6.90, [1185, 300, 4.60, 0.20]],   // and sinks away behind the swell
  [7.60, [1175, 150, 4.60, 0.20]],
  [9.80, [1170, 120, 4.60, 0.20]],
]);
function waveG(t) { const [xb, Hh, theta, uf] = WK(t); return { xb, yb: 1010, H: Hh, theta, lean: .16, u0: .42, pw: 1.55, WL: 400, WR: 700, TL: 104, TR: 126, uf }; }
function seatOf(g) {   // where the bottle rides: the highest stretch of the back of the crest
  const lim = Math.round(N * .86); let bi = lim, by = 1e9;
  for (let i = 30; i <= lim; i++) { const p = g.pt(.55, i); if (p[1] < by) { by = p[1]; bi = i; } }
  let fi = bi;
  if (bi > 30 && bi < lim) { const y0 = g.pt(.55, bi - 1)[1], y1 = g.pt(.55, bi)[1], y2 = g.pt(.55, bi + 1)[1], d = y0 - 2 * y1 + y2; if (Math.abs(d) > 1e-6) fi = bi + clamp(.5 * (y0 - y2) / d, -.5, .5); }
  const i0 = Math.floor(fi), f = fi - i0, a = g.pt(.55, i0), b = g.pt(.55, Math.min(N, i0 + 1));
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
}
const scal = (u, n) => Math.abs(Math.sin(Math.PI * u * n));
function drawBigWave(g, tq) {
  const G = g.G, body = g.Lp.concat(g.Rp.slice().reverse(), [[g.Rp[0][0] + 80, 1130], [g.Lp[0][0] - 80, 1130]]);
  block(polyPath(body), PAL.prusD, REG.blueD);
  // bands of lighter water running up the form
  setT(C); C.save(); C.clip(polyPath(body));
  const band = (f0, f1, ua, ub, col, reg) => {
    const i0 = Math.round(ua * N), i1 = Math.round(ub * N), a = [], b = [];
    for (let i = i0; i <= i1; i++) { const s = (i - i0) / (i1 - i0), sh = Math.pow(Math.sin(Math.PI * s), .55), fm = (f0 + f1) / 2, hw = (f1 - f0) / 2 * sh; a.push(g.pt(fm - hw, i)); b.push(g.pt(fm + hw, i)); }
    tint(polyPath(a.concat(b.reverse())), col, reg); return a;
  };
  const edges = [];
  edges.push(band(-.80, -.52, .03, .80, PAL.prusM, REG.blueL));
  edges.push(band(-.30, -.12, .10, .86, PAL.prusL, REG.blueL));
  edges.push(band(.14, .36, .02, .84, PAL.prusM, REG.blueL));
  edges.push(band(.54, .70, .08, .78, PAL.prusL, REG.blueL));
  edges.push(band(.84, .93, .05, .66, PAL.prusM, REG.blueL));
  C.restore();
  // foam cap: both edges, scalloped inwards, merging at the tip
  const iF = Math.max(1, Math.round(G.uf * N)), e = [], fl = [], fr = [];
  for (let i = iF; i <= N; i++) {
    const u = i / N, q = (u - G.uf) / (1 - G.uf), base = .10 + 1.75 * Math.pow(q, 1.6);
    const eL = clamp(base * (1 + .55 * scal(u * G.H / 800 + .13, 12)) + .05 * q, 0, 1), eR = clamp(base * .85 * (1 + .6 * scal(u * G.H / 800 + .4, 11)), 0, 1);
    e.push([eL, eR]); fl.push(g.pt(-1 + eL, i)); fr.push(g.pt(1 - eR, i));
  }
  const capL = g.Lp.slice(iF).concat(fl.slice().reverse()), capR = g.Rp.slice(iF).concat(fr.slice().reverse());
  setT(C); C.save(); C.clip(polyPath(body)); setT(K); K.save(); K.clip(polyPath(body));
  const pL = polyPath(capL), pR = polyPath(capR);
  erase(C, pL); erase(C, pR); erase(K, pL); erase(K, pR);
  K.restore(); C.restore();
  // key block: stripe edges (thin), scallop lines, contour (carved, heavy)
  edges.forEach((a, k) => ink(ribbon(a, 1.5, { seed: 20 + k })));
  // split scallop lines where the foam closes over the whole width
  const runs = (pts, side) => { let cur = []; const out = []; pts.forEach((p, k) => { if (e[k][side] < .995) cur.push(p); else { if (cur.length > 2) out.push(cur); cur = []; } }); if (cur.length > 2) out.push(cur); return out; };
  runs(fl, 0).forEach((r, k) => ink(ribbon(r, 2.1, { seed: 40 + k, a: 1, b: 0 })));
  runs(fr, 1).forEach((r, k) => ink(ribbon(r, 2.1, { seed: 50 + k, a: 1, b: 0 })));
  ink(ribbon(g.Lp, 2.9, { seed: 1, a: 0, b: 0 })); ink(ribbon(g.Rp, 2.9, { seed: 2, a: 0, b: 0 }));
  // little curl marks inside the foam of the crest
  const R = mulberry(77);
  for (let k = 0; k < 14; k++) {
    const u = lerp(Math.max(G.uf + .12, .5), .97, R()), i = Math.round(u * N), f = (R() - .5) * 1.1, p = g.pt(f, i), q = (u - G.uf) / (1 - G.uf);
    if (.10 + 1.75 * Math.pow(q, 1.6) < 1.25) continue;
    const r = 5 + R() * 6, a0 = R() * TAU, arc = []; for (let s = 0; s <= 8; s++) { const a = a0 + s / 8 * 3.6, rr = r * (1 - s / 8 * .55); arc.push([p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr]); }
    ink(ribbon(arc, 1.5, { seed: 90 + k }));
  }
}

// ------------------------------------------------------------------ swells (cusped crests travelling left)
const SW = {
  back: { y0: 742, A: 34, lam: 330, sp: 46, ph: .31, seed: 3 },
  mid: { y0: 838, A: 46, lam: 470, sp: 96, ph: .62, seed: 7 },
  front: { y0: 968, A: 58, lam: 610, sp: 150, ph: .15, seed: 11 },
};
function swellY(x, t, S) {
  const xi = (x + S.sp * t) / S.lam + S.ph, k = Math.round(xi), d = 1 - Math.abs(xi - k) * 2;
  return S.y0 - S.A * (.72 + .56 * hash(k * 3.1 + S.seed)) * Math.pow(d, 1.9) + 5 * Math.sin(x / 97 + S.seed);
}
function drawSwell(S, tq, col, reg, colB, lw, capN) {
  const pts = []; for (let x = -40; x <= 1960; x += 8) pts.push([x, swellY(x, tq, S)]);
  // add exact crest points so the cusps stay sharp
  const k0 = Math.ceil((-40 + S.sp * tq) / S.lam + S.ph), k1 = Math.floor((1960 + S.sp * tq) / S.lam + S.ph), crests = [];
  for (let k = k0; k <= k1; k++) { const x = (k - S.ph) * S.lam - S.sp * tq; crests.push(x); pts.push([x, swellY(x, tq, S)]); }
  pts.sort((a, b) => a[0] - b[0]);
  block(polyPath(pts.concat([[1960, 1140], [-40, 1140]])), col, reg);
  // one lighter band following the surface
  const a = pts.map(([x, y]) => [x, y + S.A * .34]), b = pts.map(([x, y]) => [x + 14, y + S.A * .62]).reverse();
  setT(C); C.save(); C.clip(polyPath(pts.concat([[1960, 1140], [-40, 1140]]))); tint(polyPath(a.concat(b)), colB, REG.blueL); C.restore();
  ink(ribbon(pts, lw, { seed: S.seed, a: 0, b: 0 }));
  ink(ribbon(a, 1.3, { seed: S.seed + 5, a: 0, b: 0 }));
  // foam caps on the crests
  for (const cx of crests) {
    const cy = swellY(cx, tq, S), kk = Math.round((cx + S.sp * tq) / S.lam + S.ph), R = mulberry(kk * 13 + S.seed), cs = [], s = S.A / 46;
    for (let j = 0; j < capN; j++) { const o = (j - (capN - 1) / 2), r = (11 - Math.abs(o) * 1.7 + R() * 3) * s; cs.push([cx + o * 15 * s - 3 * s, cy + 6 * s + Math.abs(o) * 7.5 * s + R() * 2, r]); }
    foam(cs, 1.5);
  }
}

// ------------------------------------------------------------------ static parts of the print (vector, redrawn through the camera)
const mountG = { xb: 432, yb: HZ + 6, H: 372, theta: 0, lean: -.10, u0: .42, pw: 1.55, WL: 290, WR: 205, TL: 34, TR: 30, uf: .56 };
const MG = geom(mountG);
const farLines = (() => {   // rows of small wavelets on the far sea
  const R = mulberry(19), out = [];
  for (let r = 0; r < 5; r++) { const y = HZ + 16 + r * 17 + r * r * 1.5; for (let x = 30 + R() * 80; x < 1900; x += 70 + R() * 110) { const w = 26 + R() * 30 + r * 4; out.push([[x, y + 2], [x + w * .3, y - 2.5], [x + w * .5, y - 3.5], [x + w, y + 1.5]]); } }
  return out.map((p, i) => ribbon(dense(p, 4), 1.6 + (i % 3) * .3, { seed: i }));
})();
const mists = [   // suyari-gasumi: long rounded bands of bare paper
  [150, 606, 760, 30], [560, 566, 520, 20], [1180, 438, 640, 24], [1420, 392, 380, 16], [60, 250, 430, 20], [250, 214, 300, 14],
];
function mistPath(x, y, w, h) { const p = new Path2D(), r = h / 2; p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); p.lineTo(x + r, y + h); p.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); p.closePath(); return p; }
const MIST = mists.map(m => mistPath(...m));
function drawStatic() {
  // sky and sea bokashi (raster, smooth) — the horizon edge itself is a vector clip
  setT(C, REG.blueL); C.drawImage(TX.sky, 0, 0);
  setT(C, REG.pale); C.save(); C.beginPath(); C.rect(-50, HZ, 2020, 500); C.clip(); C.drawImage(TX.sea, 0, HZ); C.restore();
  // far wavelets, printed in blue
  setT(C, REG.blueD); C.fillStyle = PAL.prusM; for (const p of farLines) C.fill(p);
  // the mountain: the wave's own profile, standing still
  const g = MG, G = g.G, body = g.Lp.concat(g.Rp.slice().reverse());
  block(polyPath(body), PAL.mount, REG.pale);
  const iF = Math.round(G.uf * N), fl = [], fr = [];
  for (let i = iF; i <= N; i++) {
    const u = i / N, q = (u - G.uf) / (1 - G.uf), base = .16 + 1.0 * Math.pow(q, 1.5);
    fl.push(g.pt(-1 + clamp(base * (1 + .7 * scal(u + .1, 13)), 0, 1), i)); fr.push(g.pt(1 - clamp(base * (1 + .7 * scal(u + .37, 11)), 0, 1), i));
  }
  setT(C); C.save(); C.clip(polyPath(body));
  erase(C, polyPath(g.Lp.slice(iF).concat(fl.slice().reverse()))); erase(C, polyPath(g.Rp.slice(iF).concat(fr.slice().reverse())));
  // a few slope bands
  for (const [f0, f1, ua, ub] of [[-.7, -.5, .04, .5], [-.3, -.16, .05, .56], [.2, .38, .04, .5], [.62, .76, .05, .46]]) {
    const i0 = Math.round(ua * N), i1 = Math.round(ub * N), a = [], b = [];
    for (let i = i0; i <= i1; i++) { const s = (i - i0) / (i1 - i0), sh = Math.pow(Math.sin(Math.PI * s), .6), fm = (f0 + f1) / 2, hw = (f1 - f0) / 2 * sh; a.push(g.pt(fm - hw, i)); b.push(g.pt(fm + hw, i)); }
    tint(polyPath(a.concat(b.reverse())), PAL.prusL, REG.blueL, .7);
  }
  C.restore();
  ink(ribbon(fl.filter((p, k) => k < fl.length * .62), 1.5, { seed: 61, b: 0 }), PAL.grey); ink(ribbon(fr.filter((p, k) => k < fr.length * .62), 1.5, { seed: 62, b: 0 }), PAL.grey);
  ink(ribbon(g.Lp, 2.3, { seed: 63, b: 0 }), PAL.grey); ink(ribbon(g.Rp, 2.3, { seed: 64, b: 0 }), PAL.grey);
  // mist bands cut everything so far back to paper
  for (const p of MIST) paperShape(p);
  // horizon line
  ink(ribbon([[-20, HZ], [500, HZ + .6], [1100, HZ - .5], [1940, HZ]], 2, { seed: 70, a: 0, b: 0 }), PAL.grey);
  setT(K); K.save(); // (mist over the horizon stays paper)
  K.restore();
}

// ------------------------------------------------------------------ the bottle (brief proportions), local units = L
function bottleShapes(L) {
  const top = [[-.5, 0], [-.5, .12], [-.492, .14], [-.47, .15], [.08, .15]];
  for (let s = 1; s <= 10; s++) { const u = s / 10; top.push([.08 + .14 * u, .15 - .095 * (u * u * (3 - 2 * u))]); }
  top.push([.41, .055], [.41, .068], [.44, .068], [.44, 0]);
  const up = top.map(([x, y]) => [x * L, -y * L]), dn = top.map(([x, y]) => [x * L, y * L]).reverse();
  const glass = polyPath(up.concat(dn));
  const rr = (x0, x1, hw, r) => { const p = new Path2D(); p.roundRect(x0 * L, -hw * L, (x1 - x0) * L, 2 * hw * L, r * L); return p; };
  const lower = new Path2D(); dn.slice().reverse().forEach(([x, y], i) => i ? lower.lineTo(x, y) : lower.moveTo(x, y));
  const upper = new Path2D(); up.forEach(([x, y], i) => i ? upper.lineTo(x, y) : upper.moveTo(x, y));
  const noteEnd = new Path2D(); noteEnd.ellipse(.02 * L, 0, .022 * L, .075 * L, 0, 0, TAU);
  const spiral = new Path2D(); for (let s = 0; s <= 20; s++) { const a = s / 20 * TAU * 1.6, r = 1 - s / 20 * .8, x = .02 * L + Math.cos(a) * .014 * L * r, y = Math.sin(a) * .055 * L * r; s ? spiral.lineTo(x, y) : spiral.moveTo(x, y); }
  const lipA = new Path2D(); lipA.moveTo(.41 * L, -.068 * L); lipA.lineTo(.41 * L, .068 * L);
  const bow = new Path2D(); bow.moveTo(-.18 * L, -.07 * L); bow.quadraticCurveTo(-.225 * L, -.10 * L, -.232 * L, -.135 * L); bow.moveTo(-.18 * L, -.07 * L); bow.quadraticCurveTo(-.15 * L, -.11 * L, -.128 * L, -.128 * L);
  return {
    glass, upper, lower, lipA, noteEnd, spiral, bow,
    note: rr(-.38, .02, .075, .02), thread: rr(-.205, -.155, .081, .006), cork: rr(.44, .5, .045, .012),
    hi: rr(-.40, .0, .0, 0), hiBody: (() => { const p = new Path2D(); p.roundRect(-.41 * L, -.128 * L, .44 * L, .026 * L, .013 * L); return p; })(),
    hiNeck: (() => { const p = new Path2D(); p.roundRect(.25 * L, -.042 * L, .13 * L, .016 * L, .008 * L); return p; })(),
    shade: (() => { const p = new Path2D(); p.roundRect(-.47 * L, .092 * L, .56 * L, .04 * L, .015 * L); return p; })(),
  };
}
const BS = bottleShapes(LB);
function drawBottle(b) {
  const a = b.ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  MODEL = [c, s, -s, c, b.x, b.y];
  block(BS.cork, PAL.cork, REG.ochre);
  block(BS.glass, PAL.glass, REG.green);
  tint(BS.shade, PAL.glassD, REG.green);
  block(BS.note, PAL.cream, REG.pale);
  tint(BS.noteEnd, '#e3d3a4', REG.pale);
  block(BS.thread, PAL.beni, REG.red);
  setT(C, REG.red); C.strokeStyle = PAL.beni; C.lineWidth = LB * .016; C.lineCap = 'round'; C.stroke(BS.bow);
  erase(C, BS.hiBody); erase(C, BS.hiNeck);
  inkStroke(BS.note, 1.0); inkStroke(BS.spiral, .8); inkStroke(BS.cork, 1.4);
  inkStroke(BS.glass, 1.7); inkStroke(BS.lower, 2.5); inkStroke(BS.lipA, 1.3);
  MODEL = null;
}

// ------------------------------------------------------------------ choreography
const T_L = 4.95, T_E = 6.25, LAND_X = 770;
const midY = (x, t) => swellY(x, t, SW.mid);
function rideAt(t) { const p = seatOf(geom(waveG(t))); return [p[0] - 6, p[1] - 6 + 3 * Math.sin(t * 2.3)]; }
const P_L = rideAt(T_L);
function bottleAt(t) {   // free motion (world), before the match-pose lock
  if (t < T_L) {
    const p = rideAt(t), lean = -22 * ss(seg(t, 2.6, 3.3)) * (1 - ss(seg(t, 4.4, T_L))) - 30 * ss(seg(t, 3.9, T_L));
    return { x: p[0], y: p[1], ang: -25 + 5 * Math.sin(t * 1.9 + .4) * ss(seg(t, .2, 1.2)) + lean };
  }
  const yE = midY(LAND_X, T_E) - 18;
  if (t < T_E) {
    const s = (t - T_L) / (T_E - T_L), x = lerp(P_L[0], LAND_X, s), y = lerp(P_L[1], yE, s) - 1150 * s * (1 - s);
    return { x, y, ang: lerp(-55, -385 + 22, Math.pow(s, .9)) };
  }
  const tau = t - T_E, x = LAND_X - 10 * ss(seg(tau, 0, 3)), sl = (midY(x + 12, t) - midY(x - 12, t)) / 24;
  return { x, y: midY(x, t) - 18 + 22 * Math.exp(-3.2 * tau) * Math.cos(9 * tau), ang: -385 + 22 * Math.exp(-1.6 * tau) * Math.cos(6.5 * tau) + Math.atan(sl) * 180 / Math.PI * .45 };
}
const lockK = t => Math.max(1 - eio(seg(t, .125, 2.45)), eio(seg(t, DUR - .125 - 2.15, DUR - .125)));
const q12 = t => Math.floor(t * 12 + 1e-6) / 12;

// spray: bursts of paper dots on ballistic arcs
const BURSTS = (() => {
  const mkB = (t0, x, y, n, dir, spread, v0, v1, life, seed, r) => {
    const R = mulberry(seed), ps = [];
    for (let i = 0; i < n; i++) { const a = dir + (R() - .5) * spread, v = lerp(v0, v1, R()); ps.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: r * (.5 + R()), d: R() * .18, life: life * (.6 + R() * .5), ox: (R() - .5) * 50, oy: (R() - .5) * 26 }); }
    return { t0, x, y, ps };
  };
  const gL = geom(waveG(T_L)), tip = gL.A[N], gC = geom(waveG(6.1)), tipC = gC.A[N - 8];
  return [
    mkB(T_L - .08, tip[0], tip[1], 30, -2.5, 1.5, 160, 520, .95, 5, 10),
    mkB(T_L + .35, tip[0] - 60, tip[1] + 60, 16, -2.3, 1.3, 120, 400, .9, 6, 7),
    mkB(6.08, tipC[0] - 30, tipC[1] + 20, 40, -1.9, 2.2, 160, 600, 1.1, 7, 12),
    mkB(T_E, LAND_X, midY(LAND_X, T_E), 22, -Math.PI / 2, 2.1, 140, 430, .8, 8, 7),
  ];
})();
function drawSpray(tq) {
  const cs = [];
  for (const b of BURSTS) for (const p of b.ps) {
    const a = tq - b.t0 - p.d; if (a <= 0 || a >= p.life) continue;
    const r = p.r * Math.pow(1 - a / p.life, .6); if (r < 1.2) continue;
    cs.push([b.x + p.ox + p.vx * a, b.y + p.oy + p.vy * a + 420 * a * a, r]);
  }
  if (cs.length) foam(cs, 1.25);
}
// crest spray while riding: a few dots cycling off the tip
function drawCrestSpray(g, tq) {
  const tip = g.A[N - 3], cs = [];
  for (let i = 0; i < 9; i++) {
    const per = 1.1 + hash(i * 5.3) * .7, a = ((tq + hash(i * 9.1) * 3) % per) / per, dir = -2.3 + (hash(i * 2.7) - .5) * 1.4, v = 60 + hash(i * 4.4) * 90;
    const r = (4.5 + hash(i * 7.7) * 6) * Math.pow(1 - a, .6); if (r < 1.3) continue;
    cs.push([tip[0] + Math.cos(dir) * v * a, tip[1] + Math.sin(dir) * v * a + 90 * a * a, r]);
  }
  if (cs.length) foam(cs, 1.25);
}

// ------------------------------------------------------------------ caption cartouche (screen space)
const CAPS = [{ t0: .3, t1: 5.9, text: 'I rode a wave as tall as a mountain' }, { t0: 5.9, t1: DUR - .3, text: 'Under a woodblock sky' }];
const CAP_H = 100, CAP_Y = 892;
let REVEAL = [];
function sealGlyph(x, cx, cy, s) {   // a carved seal: a bottle cut out of red
  const R = mulberry(4); x.save(); x.translate(cx, cy);
  x.fillStyle = PAL.beni; x.beginPath(); x.moveTo(-s / 2 + R() * 2, -s / 2 + R() * 2); x.lineTo(s / 2 - R() * 2, -s / 2 + R() * 2); x.lineTo(s / 2 - R() * 2, s / 2 - R() * 2); x.lineTo(-s / 2 + R() * 2, s / 2 - R() * 2); x.closePath(); x.fill();
  x.globalCompositeOperation = 'destination-out'; x.save(); x.rotate(-.44); const b = bottleShapes(s * .78); x.lineWidth = s * .07; x.strokeStyle = '#000'; x.stroke(b.glass); x.fill(b.thread); x.restore();
  x.lineWidth = s * .06; x.lineCap = 'round';
  for (let k = 0; k < 2; k++) { x.beginPath(); const y = s * (.26 + k * .13); x.moveTo(-s * .36, y); x.quadraticCurveTo(-s * .18, y - s * .1, 0, y); x.quadraticCurveTo(s * .18, y + s * .1, s * .36, y); x.stroke(); }
  for (let i = 0; i < s * 2.2; i++) { x.globalAlpha = .15 + R() * .5; x.beginPath(); const ed = R() < .45, px = ed ? (R() < .5 ? -s / 2 + R() * 3 : s / 2 - R() * 3) : (R() - .5) * s, py = ed ? (R() - .5) * s : (R() - .5) * s; x.arc(px, py, .4 + R() * 1.4, 0, TAU); x.fill(); }
  x.restore();
}
function buildCaptions() {
  for (const c of CAPS) {
    const m = mk(W, CAP_H + 24), x = m.getContext('2d'); x.font = '500 56px Shippori'; const tw = x.measureText(c.text).width, w = Math.round(tw + 190), x0 = Math.round((W - w) / 2), y0 = 12;
    x.fillStyle = '#f3e8c9'; x.fillRect(x0, y0, w, CAP_H);
    x.globalAlpha = .5; x.drawImage(TX.paper, 300, 300, w, CAP_H, x0, y0, w, CAP_H); x.globalAlpha = .55; x.fillStyle = '#f6ecd0'; x.fillRect(x0, y0, w, CAP_H); x.globalAlpha = 1;
    x.strokeStyle = PAL.sumi; x.lineWidth = 3.4; x.strokeRect(x0, y0, w, CAP_H); x.lineWidth = 1.3; x.strokeRect(x0 + 7, y0 + 7, w - 14, CAP_H - 14);
    sealGlyph(x, x0 + 54, y0 + CAP_H / 2, 46);
    x.fillStyle = PAL.sumi; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(c.text, x0 + 108, y0 + CAP_H / 2 + 20);
    // specks so the slip is printed too
    x.globalCompositeOperation = 'destination-out'; x.globalAlpha = .12; x.drawImage(TX.speck, 200, 700, W, CAP_H + 24, 0, 0, W, CAP_H + 24); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    c.cv = m; c.x0 = x0; c.w = w;
  }
  // printing reveal: a diagonal baren sweep with a noisy edge, 12 levels
  const w = 480, h = Math.round((CAP_H + 24) / 4), m = fbm(w, h, [60, 20, 6, 2], 51, [1, .7, .45, .35]);
  for (let k = 0; k <= 12; k++) {
    const thr = 1.35 - k / 12 * 1.75, c = mk(w, h), x = c.getContext('2d'), id = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const px = i % w, py = (i / w) | 0, v = 1 - (px / w * .8 + py / h * .2) + (m[i] - .5) * .55; id.data[i * 4 + 3] = clamp((v - thr) / .06) * 255; }
    x.putImageData(id, 0, 0); REVEAL.push(c);
  }
}
const TMP = mk(W, CAP_H + 24), TMPX = TMP.getContext('2d');
function drawCaption(t) {
  for (const c of CAPS) {
    if (t < c.t0 || t >= c.t1) continue;
    const rv = seg(t, c.t0, c.t0 + .36), out = c.t1 > 9 ? 1 - seg(t, c.t1 - .22, c.t1) : 1;
    X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = out;
    if (rv >= 1) X.drawImage(c.cv, 0, CAP_Y - 12);
    else {
      const e = 1 - eo(rv), k = Math.round(rv * 12);
      TMPX.globalCompositeOperation = 'copy'; TMPX.drawImage(c.cv, 5 * e, -4 * e); TMPX.globalCompositeOperation = 'destination-in'; TMPX.drawImage(REVEAL[k], 0, 0, W, CAP_H + 24); TMPX.globalCompositeOperation = 'source-over';
      X.drawImage(TMP, 0, CAP_Y - 12);
    }
    X.globalAlpha = 1;
  }
}
window.TEXTS = t => CAPS.filter(c => t >= c.t0 && t < c.t1).map((c, i) => ({ id: 'cap' + CAPS.indexOf(c), text: c.text, x0: c.x0, y0: CAP_Y, x1: c.x0 + c.w, y1: CAP_Y + CAP_H }));

// ------------------------------------------------------------------ frame
function render(t) {
  t = clamp(t, 0, DUR);
  const tq = q12(t), k = lockK(t);
  // bottle: stepped with the water in the wide, exact on the match pose
  const bs = bottleAt(t), bq = bottleAt(tq), target = t < 5.6 ? -25 : -385;
  const B = { x: lerp(bq.x, bs.x, k), y: lerp(bq.y, bs.y, k), ang: lerp(bq.ang, target, k) };
  // camera (on ones)
  const zW = 1 + .04 * ss(seg(t, 2.4, 7.6)), z = Math.exp(lerp(Math.log(zW), Math.log(Z0), k));
  let cx = lerp(960 + 10 * ss(seg(t, 2.4, 7.6)), bs.x, k), cy = lerp(540, bs.y - 20 / z, k);
  cx = clamp(cx, 960 / z, W - 960 / z); cy = clamp(cy, 540 / z, H - 540 / z);
  CAM = { x: cx, y: cy, z };

  for (const c of [C, K]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H); }
  drawStatic();
  drawSwell(SW.back, tq, PAL.prusL, REG.blueL, PAL.sky, 2.2, 3);
  const g = geom(waveG(tq));
  drawBigWave(g, tq);
  if (tq < 6.0) drawCrestSpray(g, tq);
  const riding = tq < T_L, flying = tq >= T_L && tq < T_E, dx = B.x - bq.x, dy = B.y - bq.y;
  if (riding) {
    drawBottle(B);
    // a lip of foam in front of the bottle, so it sits in the crest
    const R = mulberry(31), cs = [], bob = Math.floor(tq * 6) % 2;
    for (let j = 0; j < 8; j++) { const o = j - 3.5; cs.push([bq.x + dx + o * 17 - 4 + R() * 4, bq.y + dy + 31 + Math.abs(o) * 2.6 + (j % 2 ? bob : -bob) * 1.5, 13 + R() * 6 - Math.abs(o) * .8]); }
    foam(cs, 1.5);
  }
  // what the breaker leaves behind: rafts of foam on the water
  if (tq > 6.0) {
    const a = tq - 6.0, R = mulberry(88), cs = [];
    for (let j = 0; j < 5; j++) {
      const cx = 1010 + j * 95 + R() * 40 - 30 * a, cy = 800 + R() * 24 + 5 * Math.sin(tq * 2 + j), grow = eo(seg(a, j * .06, .4 + j * .06)), die = 1 - ss(seg(a, 1.2 + R() * .8, 3.4));
      for (let m = 0; m < 5; m++) { const r = (9 + R() * 9) * grow * die; if (r > 2) cs.push([cx + (m - 2) * 15 + R() * 6, cy + Math.abs(m - 2) * 3 + R() * 5, r]); }
    }
    if (cs.length) foam(cs, 1.5);
  }
  if (!riding && !flying) drawBottle(B);       // afloat: the swell in front hides what is under water
  drawSwell(SW.mid, tq, PAL.prus, REG.blueD, PAL.prusM, 2.6, 4);
  if (flying) drawBottle(B);
  if (tq >= T_E) {   // landing: a crown of foam that opens and sinks, then a small collar at the waterline
    const tau = tq - T_E, R = mulberry(57), cs = [], open = eo(seg(tau, 0, .25)), sink = ss(seg(tau, .3, 1.1)), sy = midY(bq.x, tq) + dy;
    if (sink < 1) for (let j = 0; j < 9; j++) { const an = -Math.PI * (.08 + .84 * j / 8), d = (30 + 56 * open) * (1 - .35 * sink), r = (14 + R() * 8) * (1 - sink) * (.5 + .5 * open); if (r > 1.5) cs.push([B.x + Math.cos(an) * d * 1.25, sy + 8 + Math.sin(an) * d * .8 + 30 * sink, r]); }
    const w = 1 - .3 * ss(seg(tau, .4, 2.2));
    for (let j = 0; j < 4; j++) cs.push([B.x - 64 + j * 13 + R() * 3, sy + 3 + (j % 2) * 3 - j * 1.2, (9.5 - Math.abs(j - 1.5) * 1.6 + R() * 2) * w]);
    for (let j = 0; j < 2; j++) cs.push([B.x + 26 + j * 12, sy - 1 + j * 2, (6.5 - j * 1.5) * w]);
    foam(cs, 1.5);
  }
  drawSwell(SW.front, tq, PAL.prusD, REG.blueD, PAL.prus, 3.0, 5);
  drawSpray(tq);

  // the blocks become print: woodgrain, baren, specks (anchored to the sheet)
  setT(C); C.globalCompositeOperation = 'source-atop'; C.globalAlpha = .17; C.drawImage(TX.grain, 0, 0, W, H);
  C.globalCompositeOperation = 'destination-out'; C.globalAlpha = .2; C.drawImage(TX.baren, 0, 0, W, H); C.globalAlpha = .34; C.drawImage(TX.speck, 0, 0, W, H);
  setT(K); K.globalCompositeOperation = 'destination-out'; K.globalAlpha = .26; K.drawImage(TX.speck, -300, -200, W * 1.2, H * 1.2);
  C.globalAlpha = 1; K.globalAlpha = 1; C.globalCompositeOperation = 'source-over'; K.globalCompositeOperation = 'source-over';

  // sheet
  X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.globalCompositeOperation = 'source-over';
  setT(X); X.imageSmoothingQuality = 'high'; X.drawImage(TX.paper, 0, 0, W, H);
  X.save(); X.beginPath(); X.rect(FR.x0, FR.y0, FR.x1 - FR.x0, FR.y1 - FR.y0); X.clip();
  X.setTransform(1, 0, 0, 1, 0, 0); X.drawImage(CC, 0, 0); X.drawImage(KC, 0, 0);
  setT(X); X.globalAlpha = .9; X.drawImage(TX.fiber, 0, 0, W, H); X.globalAlpha = 1;
  X.restore();
  setT(X); X.strokeStyle = PAL.sumi; X.lineWidth = 4; X.strokeRect(FR.x0, FR.y0, FR.x1 - FR.x0, FR.y1 - FR.y0); X.lineWidth = 1.4; X.strokeRect(FR.x0 + 8, FR.y0 + 8, FR.x1 - FR.x0 - 16, FR.y1 - FR.y0 - 16);
  drawCaption(t);

  if (QS.get('guide')) {   // match-pose overlay
    X.setTransform(1, 0, 0, 1, 0, 0); X.save(); X.translate(960, 560); X.rotate(-25 * Math.PI / 180); X.strokeStyle = '#ff00ff'; X.lineWidth = 1.5; X.stroke(bottleShapes(300).glass); X.strokeRect(-150, -45, 300, 90); X.restore();
  }
  window.__dbg = { B, CAM };
}

window.DUR = DUR;
window.EV = [
  { t: .15, type: 'whoosh' }, { t: 3.05, type: 'whoosh' }, { t: 4.3, type: 'thump' }, { t: T_L, type: 'whoosh' },
  { t: 6.1, type: 'thunder' }, { t: T_E, type: 'splash' }, { t: 7.7, type: 'whoosh' },
];
window.render = render;
document.fonts.load('500 56px Shippori').then(() => document.fonts.ready).then(() => { buildTextures(); buildCaptions(); render(0); window.READY = true; });
