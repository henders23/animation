// DEAR WHOEVER — scene 03, ink wash on rice paper. One slow shot: pull out from the bottle as the
// river valley is painted in around it; herons lift from a reed bank and cross the frame; return.
// render(t) depends only on t. Figures step at 12 fps; the camera, the drift and the blooms move on ones.
import { clamp, lerp, seg, ss, eio, eo, mulberry, hash, vnoise, TAU, track } from '/core/lib.js';
import { TONE, INK, mkS, drawS, S } from './ink.js';

const W = 1920, H = 1080, DUR = 242 / 24, SS = 1.5;
const QS = new URLSearchParams(location.search);
const cv = document.getElementById('c'), X = cv.getContext('2d');
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const PAPER = [242, 236, 222], RED = '176,46,34';
const LB = 96, Z0 = 300 / LB;

// ------------------------------------------------------------------ noise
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

// ------------------------------------------------------------------ paper (procedural, anchored to the painting)
const TX = {};
function buildPaper() {
  const TW = W * SS, TH = H * SS, c = mk(TW, TH), x = c.getContext('2d');
  const w = 480, h = 270, m = fbm(w, h, [110, 36, 11, 4], 11), sm = mk(w, h), sx = sm.getContext('2d'), id = sx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = (m[i] - .5) * 20; id.data[i * 4] = PAPER[0] + v; id.data[i * 4 + 1] = PAPER[1] + v * .97; id.data[i * 4 + 2] = PAPER[2] + v * .85; id.data[i * 4 + 3] = 255; }
  sx.putImageData(id, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(sm, 0, 0, TW, TH);
  const R = mulberry(7); x.lineCap = 'round';
  const fib = (n, col, a, lw, len) => { x.strokeStyle = col; for (let i = 0; i < n; i++) { let px = R() * TW, py = R() * TH, ang = R() * TAU; const L = len * (.3 + R()); x.globalAlpha = a * (.4 + R() * .6); x.lineWidth = lw * (.5 + R()); x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 6; s++) { ang += (R() - .5) * .8; px += Math.cos(ang) * L / 6; py += Math.sin(ang) * L / 6; x.lineTo(px, py); } x.stroke(); } x.globalAlpha = 1; };
  fib(7000, '#fffaf0', .24, 1.1, 90); fib(2600, '#b9ab8c', .15, .9, 70); fib(260, '#fffdf6', .4, 2, 240); fib(120, '#a89a7a', .14, 1.4, 200);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(120,96,60,${.04 + R() * .09})`; x.beginPath(); x.arc(R() * TW, R() * TH, .5 + R() * 1.7, 0, TAU); x.fill(); }
  TX.paper = c;
  // paper tooth laid back over the ink (fibres catch less ink)
  const t = mk(TW, TH), xt = t.getContext('2d'), R2 = mulberry(9); xt.lineCap = 'round'; xt.strokeStyle = `rgb(${PAPER})`;
  for (let i = 0; i < 5200; i++) { let px = R2() * TW, py = R2() * TH, ang = R2() * TAU; const L = 80 * (.3 + R2()); xt.globalAlpha = .05 + R2() * .11; xt.lineWidth = .7 + R2() * 1.2; xt.beginPath(); xt.moveTo(px, py); for (let s = 0; s < 6; s++) { ang += (R2() - .5) * .8; px += Math.cos(ang) * L / 6; py += Math.sin(ang) * L / 6; xt.lineTo(px, py); } xt.stroke(); }
  TX.tooth = t;
  // vignette (screen space)
  const v = mk(W, H), xv = v.getContext('2d'), g = xv.createRadialGradient(W / 2, H / 2, 520, W / 2, H / 2, 1180); g.addColorStop(0, 'rgba(120,96,60,0)'); g.addColorStop(1, 'rgba(110,86,52,.17)'); xv.fillStyle = g; xv.fillRect(0, 0, W, H); TX.vig = v;
}

// ------------------------------------------------------------------ wet ink: bleed with a wandering edge, pigment gathered at the rim, granulation
function wetify(src, r, seed) {
  const w = src.width, h = src.height, b1 = mk(w, h), x1 = b1.getContext('2d'), b2 = mk(w, h), x2 = b2.getContext('2d');
  x1.filter = `blur(${r}px)`; x1.drawImage(src, 0, 0); x2.filter = `blur(${r * 4}px)`; x2.drawImage(src, 0, 0);
  const d1 = x1.getImageData(0, 0, w, h).data, d2 = x2.getImageData(0, 0, w, h).data, n = fbm(w, h, [34, 11, 4], seed, [1, .6, .35]);
  const out = x1.createImageData(w, h), o = out.data, R = mulberry(seed + 5), disp = r * 5, [cr, cg, cb] = INK.split(',').map(Number);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, nv = n[i] - .5, nv2 = n[((y + 37) % h) * w + ((x + 101) % w)] - .5;
    const sx = clamp(Math.round(x + nv * disp), 0, w - 1), sy = clamp(Math.round(y + nv2 * disp), 0, h - 1), j = (sy * w + sx) * 4 + 3;
    const a = d1[j] / 255; if (a < .004) continue;
    const aw = d2[j] / 255, edge = Math.max(0, a - aw);
    const v = a * (.86 + .5 * nv) * (.93 + .14 * R()) + edge * .6;
    o[i * 4] = cr; o[i * 4 + 1] = cg; o[i * 4 + 2] = cb; o[i * 4 + 3] = clamp(v) * 255;
  }
  x1.filter = 'none'; x1.clearRect(0, 0, w, h); x1.putImageData(out, 0, 0); return b1;
}
// a static layer of the painting, cropped to its box: wet marks (processed at half resolution) under dry brush marks
function makeLayer(box, wetFn, dryFn, { blur = 5, seed = 1, post = null } = {}) {
  const [x, y, w, h] = box, wet = mk(w * SS / 2, h * SS / 2), xw = wet.getContext('2d');
  xw.setTransform(SS / 2, 0, 0, SS / 2, -x * SS / 2, -y * SS / 2); wetFn(xw);
  const wp = wetify(wet, blur, seed), c = mk(w * SS, h * SS), xc = c.getContext('2d');
  xc.imageSmoothingQuality = 'high'; xc.drawImage(wp, 0, 0, c.width, c.height);
  xc.setTransform(SS, 0, 0, SS, -x * SS, -y * SS); if (dryFn) dryFn(xc); if (post) post(xc);
  return { x, y, w, h, cv: c };
}
// reveal fields: an ink bloom from a point, or a sweep in a direction (the order the brush would take)
function revealField(L, kind, a, b, noiseAmp, seed) {
  const mw = Math.ceil(L.w / 6), mh = Math.ceil(L.h / 6), n = fbm(mw, mh, [22, 8, 3], seed, [1, .6, .3]), F = new Float32Array(mw * mh); let mx = 0;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const wx = L.x + x * 6, wy = L.y + y * 6, i = y * mw + x;
    let f = kind === 'bloom' ? Math.hypot(wx - a[0], (wy - a[1]) * 1.25) / b : ((wx - a[0]) * b[0] + (wy - a[1]) * b[1]);
    F[i] = f; if (f > mx) mx = f;
  }
  for (let i = 0; i < F.length; i++) F[i] = Math.max(0, F[i] / mx) + (n[i] - .5) * noiseAmp;
  L.rev = { mw, mh, F, cv: mk(mw, mh), amp: noiseAmp }; L.rev.id = L.rev.cv.getContext('2d').createImageData(mw, mh);
}
let TMP, TMPX;
function drawLayer(L, p, am = 1) {
  if (p <= 0) return;
  const z = CAM.z; X.setTransform(z, 0, 0, z, 960 - CAM.x * z, 540 - CAM.y * z);
  // skip when off screen
  if ((L.x + L.w - CAM.x) * z < -960 || (L.x - CAM.x) * z > 960 || (L.y + L.h - CAM.y) * z < -540 || (L.y - CAM.y) * z > 540) return;
  X.globalCompositeOperation = 'multiply'; X.globalAlpha = am;
  if (p >= 1 || !L.rev) { X.drawImage(L.cv, L.x, L.y, L.w, L.h); X.globalAlpha = 1; return; }
  const { mw, mh, F, cv: mc, id, amp } = L.rev, d = id.data, soft = .16, thr = p * (1 + amp / 2 + soft) - amp / 2 * (1 - p);
  for (let i = 0; i < F.length; i++) { const v = (thr - F[i]) / soft; d[i * 4 + 3] = v <= 0 ? 0 : v >= 1 ? 255 : v * v * (3 - 2 * v) * 255; }
  mc.getContext('2d').putImageData(id, 0, 0);
  const cw = L.cv.width, ch = L.cv.height;
  TMPX.setTransform(1, 0, 0, 1, 0, 0); TMPX.globalCompositeOperation = 'copy'; TMPX.drawImage(L.cv, 0, 0); TMPX.globalCompositeOperation = 'destination-in'; TMPX.imageSmoothingQuality = 'high'; TMPX.drawImage(mc, 0, 0, cw, ch); TMPX.globalCompositeOperation = 'source-over';
  X.drawImage(TMP, 0, 0, cw, ch, L.x, L.y, L.w, L.h); X.globalAlpha = 1;
}

// ------------------------------------------------------------------ landscape painting (at load)
// peaks: [x, height, width-left, width-right]; a shared shoulder keeps the range one body
function ridge(x0, x1, base, peaks, seed, step = 5, shoulder = .34) {
  const pts = []; let hm = 0, cx = 0; for (const p of peaks) { hm = Math.max(hm, p[1]); cx += p[0] / peaks.length; }
  const span = Math.max(...peaks.map(p => Math.abs(p[0] - cx))) + 140;
  for (let x = x0; x <= x1; x += step) {
    let hgt = 0; for (const [px, h, wl, wr] of peaks) { const d = Math.abs(x - px) / (x < px ? wl : wr); if (d < 1) hgt = Math.max(hgt, h * Math.pow(1 - Math.pow(d, 1.35), 1.25)); }
    hgt = Math.max(hgt, hm * shoulder * Math.exp(-Math.pow((x - cx) / span, 2) * 2.2));
    hgt *= 1 + (vnoise(x / 52 + seed) - .5) * .26 + (vnoise(x / 17 + seed * 3) - .5) * .12;
    hgt += (vnoise(x / 6 + seed * 7) - .5) * 5;
    pts.push([x, base - Math.max(0, hgt)]);
  }
  return pts;
}
// boneless mountain body, per pixel: dense under the ridge, thinning with depth, lost in mist at the foot
function massFill(c, rg, base, tone, D, footFade = 110, seed = 1) {
  const cw = c.canvas.width, ch = c.canvas.height, m = c.getTransform(), sc = m.a, ox = -m.e / sc, oy = -m.f / sc;
  const t = mk(cw, ch), xt = t.getContext('2d'), id = xt.createImageData(cw, ch), d = id.data, [cr, cg, cb] = INK.split(',').map(Number);
  let j = 0;
  for (let px = 0; px < cw; px++) {
    const wx = px / sc + ox; if (wx < rg[0][0] || wx > rg[rg.length - 1][0]) continue;
    while (j < rg.length - 2 && rg[j + 1][0] < wx) j++;
    const u = (wx - rg[j][0]) / (rg[j + 1][0] - rg[j][0]), ry = lerp(rg[j][1], rg[j + 1][1], u), hcol = base - ry; if (hcol <= 1) continue;
    const Dc = D * (.75 + .5 * vnoise(wx / 70 + seed * 5)), y0 = Math.max(0, Math.floor((ry - oy) * sc)), y1 = Math.min(ch - 1, Math.ceil((base + 30 - oy) * sc));
    for (let py = y0; py <= y1; py++) {
      const wy = py / sc + oy, dep = (wy - ry) / Dc, foot = clamp((base - wy) / footFade);
      let a = tone * (.34 + .66 * Math.pow(clamp(1 - dep), 1.5)) * Math.pow(foot, 1.3) * clamp((wy - ry) * sc + 1);
      a *= .82 + .36 * vnoise(wx / 23 + wy / 31 + seed) ;
      const i = (py * cw + px) * 4; d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = clamp(a) * 255;
    }
  }
  xt.putImageData(id, 0, 0); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(t, 0, 0); c.restore();
}
function ridgeStrokes(c, rg, peaks, o, seed) {   // loaded strokes whose dark edge is the contour; never a closed outline
  const R = mulberry(seed);
  for (const [px, h, wl, wr] of peaks) {
    const near = rg.filter(p => p[0] > px - wl * .95 && p[0] < px + wr * .95); if (near.length < 8) continue;
    let ti = 0; near.forEach((p, i) => { if (p[1] < near[ti][1]) ti = i; });
    const left = near.slice(0, ti + 1).reverse(), right = near.slice(ti), long = R() < .5 ? 0 : 1;
    [[left, 1], [right, -1]].forEach(([sg, sd], k) => {
      if (sg.length < 5) return;
      const frac = k === long ? .62 + R() * .3 : .16 + R() * .22, cut = sg.slice(0, Math.max(4, Math.round(sg.length * frac)));
      S(c, cut.filter((p, i) => i % 4 === 0 || i === cut.length - 1).map(p => [p[0], p[1] + o.w * .32]), { w: o.w * (.8 + R() * .5), tone: o.tone * (k === long ? 1 : .8), dry: o.dry, prof: 'brush', side: sd, seed: seed * 31 + px + sd, rough: .24 });
    });
  }
}
function softBlob(c, x, y, rx, ry, a, erase) {
  c.save(); c.translate(x, y); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); const col = erase ? '0,0,0' : INK;
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore();
}
const LAY = {};
function buildLandscape() {
  // far peaks: two pale ranks, hardly more than breath on the paper
  {
    const pk1 = [[985, 215, 70, 95], [1150, 330, 60, 80], [1330, 230, 120, 80], [1470, 300, 65, 75], [1660, 190, 130, 110]], r1 = ridge(850, 1800, 540, pk1, 3);
    const pk2 = [[1560, 230, 90, 70], [1730, 335, 75, 95], [1880, 270, 80, 90]], r2 = ridge(1400, 1930, 600, pk2, 8);
    LAY.far = makeLayer([800, 150, 1120, 480], c => {
      massFill(c, r1, 540, .2, 230, 150, 3); ridgeStrokes(c, r1, pk1, { w: 13, tone: .13, dry: .1 }, 5);
      massFill(c, r2, 600, .3, 250, 150, 4); ridgeStrokes(c, r2, pk2, { w: 14, tone: .2, dry: .1 }, 6);
    }, null, { blur: 4, seed: 21 });
    revealField(LAY.far, 'bloom', [1300, 330], 700, .5, 31);
  }
  // the far shore: a few sandbars, wet
  {
    LAY.bank = makeLayer([1180, 590, 720, 140], c => {
      S(c, [[1290, 668], [1450, 660], [1660, 668], [1850, 662]], { w: 9, tone: .26, dry: .1, prof: 'tip', seed: 41 });
      S(c, [[1440, 694], [1580, 689], [1740, 694]], { w: 6, tone: .18, dry: .15, prof: 'tip', seed: 42 });
      S(c, [[1235, 640], [1330, 636], [1430, 640]], { w: 5, tone: .15, dry: .15, prof: 'tip', seed: 43 });
    }, c => {
      S(c, [[1330, 671], [1500, 664], [1720, 671]], { w: 3, tone: .32, dry: .7, prof: 'tip', seed: 44 });
    }, { blur: 3, seed: 22 });
    revealField(LAY.bank, 'sweep', [1180, 590], [1, 0], .35, 32);
  }
  // middle mountain on the right
  {
    const pk = [[1530, 190, 90, 80], [1690, 330, 95, 110], [1860, 400, 100, 120]], rg = ridge(1380, 1930, 690, pk, 12), R = mulberry(77);
    LAY.mid = makeLayer([1340, 260, 580, 470], c => { massFill(c, rg, 690, .44, 260, 150, 7); }, c => {
      ridgeStrokes(c, rg, pk, { w: 11, tone: .5, dry: .4 }, 13);
      for (let i = 0; i < 30; i++) {   // hemp-fibre strokes running down the slopes
        const p = rg[8 + Math.floor(R() * (rg.length - 16))], len = 30 + R() * 80, lean = (R() - .5) * 36, y0 = p[1] + 12 + R() * 50; if (y0 + len > 600) continue;
        S(c, [[p[0], y0], [p[0] + lean * .4, y0 + len * .5], [p[0] + lean, y0 + len]], { w: 2.2 + R() * 2, tone: .24 + R() * .14, dry: .6 + R() * .25, prof: 'nail', seed: 500 + i });
      }
      for (let i = 0; i < 22; i++) { const p = rg[6 + Math.floor(R() * (rg.length - 12))], x = p[0] + (R() - .5) * 12, y = p[1] + 2 + R() * 14; if (y > 600) continue; S(c, [[x, y], [x + 2 + R() * 3, y + 4 + R() * 4]], { w: 4 + R() * 3, tone: .6, dry: .1, prof: 'dot', seed: 600 + i }); }
    }, { blur: 5, seed: 23 });
    revealField(LAY.mid, 'bloom', [1740, 400], 420, .5, 33);
  }
  // the near crag on the left, dark, with a pine leaning out
  {
    const pk = [[62, 500, 110, 95], [238, 665, 125, 110], [405, 430, 80, 95], [530, 200, 70, 60]], rg = ridge(-20, 640, 800, pk, 17, 5, .5), R = mulberry(91);
    LAY.cliff = makeLayer([0, 80, 680, 780], c => {
      massFill(c, rg, 800, .62, 380, 250, 9);
      for (const [px, h] of pk) softBlob(c, px + 12, 800 - h * .7, 70, h * .26, .26);   // darker cores under the summits
    }, c => {
      ridgeStrokes(c, rg, pk, { w: 15, tone: .82, dry: .45 }, 19);
      for (let i = 0; i < 90; i++) {
        const p = rg[8 + Math.floor(R() * (rg.length - 16))], len = 50 + R() * 150, lean = (R() - .5) * 50, y0 = p[1] + 16 + R() * 130; if (y0 + len > 640) continue;
        S(c, [[p[0], y0], [p[0] + lean * .35, y0 + len * .5], [p[0] + lean, y0 + len]], { w: 2.4 + R() * 3.2, tone: .34 + R() * .3, dry: .55 + R() * .3, prof: 'nail', seed: 700 + i });
      }
      for (let i = 0; i < 16; i++) { const p = rg[12 + Math.floor(R() * (rg.length - 24))], y0 = p[1] + 40 + R() * 180; if (y0 > 560) continue; S(c, [[p[0] - 14, y0], [p[0] + 8, y0 + 10], [p[0] + 14, y0 + 46]], { w: 9 + R() * 8, tone: .4, dry: .7, prof: 'brush', seed: 800 + i }); }
      for (let i = 0; i < 64; i++) { const p = rg[4 + Math.floor(R() * (rg.length - 8))], x = p[0] + (R() - .5) * 16, y = p[1] - 2 + R() * 22; if (y > 610) continue; S(c, [[x, y], [x + 2 + R() * 4, y + 5 + R() * 5]], { w: 5 + R() * 4.5, tone: .92, dry: .08, prof: 'dot', seed: 900 + i }); }
      // the pine, rooted on the shoulder of the third summit
      const rx = 428, ry = rg.reduce((b, p) => Math.abs(p[0] - 428) < Math.abs(b[0] - 428) ? p : b)[1] + 8;
      S(c, [[rx - 8, ry + 22], [rx + 6, ry - 12], [rx + 38, ry - 40], [rx + 82, ry - 50], [rx + 126, ry - 72]], { w: 9, tone: .9, dry: .35, prof: 'brush', seed: 1001, rough: .3 });
      S(c, [[rx + 38, ry - 40], [rx + 58, ry - 72], [rx + 86, ry - 92]], { w: 5, tone: .88, dry: .35, prof: 'brush', seed: 1002 });
      S(c, [[rx + 82, ry - 50], [rx + 108, ry - 38], [rx + 142, ry - 42]], { w: 4, tone: .85, dry: .4, prof: 'brush', seed: 1003 });
      for (const [cx, cy, n] of [[rx + 132, ry - 80, 15], [rx + 90, ry - 100, 13], [rx + 150, ry - 46, 12], [rx + 58, ry - 76, 9], [rx + 108, ry - 62, 8]]) for (let k = 0; k < n; k++) {
        const a = -Math.PI * (.08 + .84 * (k + R() * .6) / n), l = 20 + R() * 12, ox = (R() - .5) * 26;
        S(c, [[cx + ox, cy + 6], [cx + ox + Math.cos(a) * l, cy + 6 + Math.sin(a) * l * .72]], { w: 1.9 + R(), tone: .88, dry: .3, prof: 'nail', seed: 1100 + k + cx });
      }
    }, {
      blur: 6, seed: 24, post: c => {   // the foot of the crag is lost in mist
        c.globalCompositeOperation = 'destination-out'; const g = c.createLinearGradient(0, 520, 0, 800); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.8, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = g; c.fillRect(-10, 520, 700, 400);
        const R3 = mulberry(5); for (let i = 0; i < 9; i++) softBlob(c, R3() * 640, 590 + R3() * 110, 150 + R3() * 190, 50 + R3() * 60, .5, true);
        c.globalCompositeOperation = 'source-over';
      },
    });
    revealField(LAY.cliff, 'sweep', [0, 80], [.18, 1], .4, 34);
  }
  // the reed bank, dark, along the bottom right
  {
    const R = mulberry(123), top = x => 1010 - 92 * ss(seg(x, 1250, 1700)) - 26 * ss(seg(x, 1700, 1920)) + 7 * Math.sin(x / 61);
    LAY.reed = makeLayer([1180, 700, 740, 380], c => {
      const g = c.createLinearGradient(0, 900, 0, 1085); g.addColorStop(0, `rgba(${INK},.5)`); g.addColorStop(1, `rgba(${INK},.74)`);
      c.fillStyle = g; c.beginPath(); c.moveTo(1215, 1090); for (let x = 1215; x <= 1930; x += 12) c.lineTo(x, top(x) + 8 + (x < 1300 ? (1300 - x) * .5 : 0)); c.lineTo(1930, 1090); c.closePath(); c.fill();
      S(c, [[1190, 1050], [1300, 1034], [1420, 1040]], { w: 8, tone: .22, dry: .1, prof: 'tip', seed: 51 });   // its reflection on the water
    }, c => {
      for (let i = 0; i < 120; i++) {
        const u = Math.pow(R(), .7), x = lerp(1300, 1915, u), y0 = top(x) + 14 + R() * 20, hgt = (60 + R() * 170) * (.55 + .45 * ss(seg(x, 1290, 1520))), lean = (R() - .45) * 70, w = 2.4 + R() * 3.4;
        S(c, [[x, y0], [x + lean * .25, y0 - hgt * .55], [x + lean, y0 - hgt]], { w, tone: .7 + R() * .26, dry: .15 + R() * .35, prof: 'nail', seed: 1300 + i });
        if (R() < .5) { const yb = y0 - hgt * (.35 + R() * .4), dir = R() < .5 ? -1 : 1, l = 30 + R() * 50; S(c, [[x + lean * .4, yb], [x + lean * .4 + dir * l * .6, yb - l * .35], [x + lean * .4 + dir * l, yb + l * .2]], { w: w * 1.2, tone: .72, dry: .3, prof: 'tip', seed: 1500 + i }); }
        if (R() < .3) S(c, [[x + lean, y0 - hgt], [x + lean + 4, y0 - hgt - 16 - R() * 12]], { w: 5 + R() * 3, tone: .8, dry: .45, prof: 'dot', seed: 1700 + i });
      }
      for (let i = 0; i < 50; i++) { const x = 1225 + R() * 690, y0 = top(x) + 16 + R() * 14, l = 14 + R() * 30; S(c, [[x, y0], [x + (R() - .5) * 16, y0 - l]], { w: 1.8 + R() * 1.6, tone: .8, dry: .3, prof: 'nail', seed: 1900 + i }); }
    }, { blur: 5, seed: 25 });
    revealField(LAY.reed, 'sweep', [1180, 1080], [1, -.25], .35, 35);
  }
  // soft mist sprites (paper lifted back over the ink)
  { const c = mk(640, 240), x = c.getContext('2d'), g = x.createRadialGradient(320, 120, 0, 320, 120, 120); g.addColorStop(0, `rgba(${PAPER},.92)`); g.addColorStop(.6, `rgba(${PAPER},.5)`); g.addColorStop(1, `rgba(${PAPER},0)`); x.setTransform(2.66, 0, 0, 1, -531, 0); x.fillStyle = g; x.fillRect(0, 0, 640, 240); TX.mist = c; }
  let mw = 0, mh = 0; for (const k in LAY) { mw = Math.max(mw, LAY[k].cv.width); mh = Math.max(mh, LAY[k].cv.height); }
  TMP = mk(mw, mh); TMPX = TMP.getContext('2d');
}

// ------------------------------------------------------------------ the bottle, painted once (brief proportions)
const BL = 450, BW = 620, BH = 300;
function buildBottle() {
  const L = BL, top = [[-.5, 0], [-.5, .12], [-.492, .14], [-.47, .15], [.08, .15]];
  for (let s = 1; s <= 10; s++) { const u = s / 10; top.push([.08 + .14 * u, .15 - .095 * (u * u * (3 - 2 * u))]); }
  top.push([.41, .055], [.41, .068], [.44, .068], [.44, 0]);
  const glass = c => { c.beginPath(); top.forEach(([x, y], i) => i ? c.lineTo(x * L, -y * L) : c.moveTo(x * L, -y * L)); top.slice().reverse().forEach(([x, y]) => c.lineTo(x * L, y * L)); c.closePath(); };
  const wet = mk(BW, BH), xw = wet.getContext('2d'); xw.translate(BW / 2, BH / 2);
  glass(xw); xw.fillStyle = `rgba(${INK},.17)`; xw.fill();
  xw.globalCompositeOperation = 'destination-out'; xw.fillStyle = '#000';
  xw.beginPath(); xw.roundRect(-.385 * L, -.08 * L, .41 * L, .16 * L, .03 * L); xw.fill();                      // the note stays paper
  xw.beginPath(); xw.roundRect(-.42 * L, -.128 * L, .47 * L, .03 * L, .015 * L); xw.fill();                     // the long highlight
  xw.globalCompositeOperation = 'source-over';
  S(xw, [[-.46 * L, .105 * L], [-.1 * L, .112 * L], [.1 * L, .1 * L], [.2 * L, .05 * L], [.4 * L, .036 * L]], { w: 20, tone: .26, dry: .05, prof: 'even', seed: 3 });   // shade under the glass
  xw.beginPath(); xw.roundRect(.445 * L, -.043 * L, .055 * L, .086 * L, .012 * L); xw.fillStyle = `rgba(${INK},.4)`; xw.fill();   // cork
  const wp = wetify(wet, 2.4, 61), c = mk(BW, BH), x = c.getContext('2d'); x.drawImage(wp, 0, 0); x.translate(BW / 2, BH / 2);
  const P = pts => pts.map(([a, b]) => [a * L, b * L]);
  const sh = sg => { const o = []; for (let s = 0; s <= 6; s++) { const u = s / 6; o.push([.08 + .14 * u, sg * (.15 - .095 * (u * u * (3 - 2 * u)))]); } return o; };
  // contour: two loaded strokes, the lower one heavier
  S(x, P([[-.49, -.136], [-.46, -.15], [-.2, -.151], [.08, -.15], ...sh(-1).slice(1), [.3, -.055], [.415, -.055]]), { w: 5.5, tone: .78, dry: .42, prof: 'even', seed: 11, side: 1, rough: .25 });
  S(x, P([[-.497, .1], [-.47, .149], [-.2, .152], [.08, .15], ...sh(1).slice(1), [.3, .055], [.415, .055]]), { w: 9, tone: .88, dry: .2, prof: 'even', seed: 12, side: -1, rough: .22 });
  S(x, P([[-.492, -.13], [-.503, -.04], [-.501, .05], [-.493, .125]]), { w: 7, tone: .84, dry: .25, prof: 'tip', seed: 13 });
  S(x, P([[.426, -.074], [.424, 0], [.427, .074]]), { w: 13, tone: .8, dry: .3, prof: 'even', seed: 14 });        // lip ring
  S(x, P([[.447, -.044], [.5, -.043], [.502, .04], [.447, .045]]), { w: 3.4, tone: .7, dry: .4, prof: 'even', seed: 15 });   // cork
  // the rolled note: two light lines and the curl of its end
  S(x, P([[-.38, -.076], [-.18, -.079], [.02, -.075]]), { w: 2.8, tone: .5, dry: .45, prof: 'tip', seed: 16 });
  S(x, P([[-.38, .076], [-.18, .078], [.02, .075]]), { w: 3, tone: .56, dry: .4, prof: 'tip', seed: 17 });
  S(x, P([[-.38, -.076], [-.39, 0], [-.38, .076]]), { w: 2.6, tone: .5, dry: .4, prof: 'tip', seed: 18 });
  const sp = []; for (let s = 0; s <= 16; s++) { const a = -Math.PI / 2 + s / 16 * TAU * 1.35, r = 1 - s / 16 * .7; sp.push([.02 + Math.cos(a) * .017 * r, Math.sin(a) * .075 * r]); }
  S(x, P(sp), { w: 2.4, tone: .55, dry: .4, prof: 'even', seed: 19 });
  // the red thread — the only colour in the painting besides the seal
  S(x, P([[-.181, -.088], [-.178, 0], [-.182, .088]]), { w: .052 * L, tone: .95, dry: .16, prof: 'even', seed: 20, color: RED, rough: .1 });
  S(x, P([[-.18, -.08], [-.215, -.105], [-.228, -.142]]), { w: 5, tone: .95, dry: .2, prof: 'nail', seed: 21, color: RED });
  S(x, P([[-.18, -.08], [-.155, -.115], [-.13, -.132]]), { w: 5, tone: .95, dry: .2, prof: 'nail', seed: 22, color: RED });
  // where it sits in the water the ink is left out (the water is the paper)
  x.globalCompositeOperation = 'destination-out'; const a = 25 * Math.PI / 180, dx = -Math.sin(a) * -1, dy = Math.cos(a);   // world-down in bottle space = (sin25, cos25)
  const g = x.createLinearGradient(Math.sin(a) * .2 * L, dy * .2 * L, Math.sin(a) * .31 * L, dy * .31 * L); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = g; x.fillRect(-BW, -BH, BW * 2, BH * 2); x.globalCompositeOperation = 'source-over';
  TX.bottle = c;
}

// ------------------------------------------------------------------ seal (vermilion, lines knocked out)
function buildSeal() {
  const s = 120, c = mk(s + 16, s + 16), x = c.getContext('2d'), R = mulberry(4); x.translate(8, 8);
  x.fillStyle = `rgb(${RED})`; x.beginPath(); x.moveTo(R() * 4, R() * 4); x.lineTo(s - R() * 4, R() * 5); x.lineTo(s - R() * 4, s - R() * 4); x.lineTo(R() * 5, s - R() * 4); x.closePath(); x.fill();
  x.globalCompositeOperation = 'destination-out'; x.strokeStyle = '#000'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = s * .07;
  // a river between two peaks, cut in white
  x.beginPath(); x.moveTo(s * .14, s * .56); x.lineTo(s * .3, s * .2); x.lineTo(s * .44, s * .5); x.moveTo(s * .56, s * .46); x.lineTo(s * .72, s * .16); x.lineTo(s * .87, s * .52); x.stroke();
  for (let k = 0; k < 3; k++) { const y = s * (.66 + k * .1); x.beginPath(); x.moveTo(s * .14, y); x.bezierCurveTo(s * .34, y - s * .07, s * .62, y + s * .07, s * .86, y - s * .01); x.stroke(); }
  for (let i = 0; i < 420; i++) { x.globalAlpha = .15 + R() * .5; x.beginPath(); const ed = R() < .4, px = ed ? (R() < .5 ? R() * 7 : s - R() * 7) : R() * s, py = ed ? R() * s : R() * s; x.arc(px, py, .6 + R() * 2.2, 0, TAU); x.fill(); }
  TX.seal = c;
}

// ------------------------------------------------------------------ camera, bottle, water
let CAM = { x: 960, y: 540, z: 1 };
const setCam = c => { const z = CAM.z; c.setTransform(z, 0, 0, z, 960 - CAM.x * z, 540 - CAM.y * z); };
const lockK = t => Math.max(1 - eio(seg(t, .125, 3.1)), eio(seg(t, DUR - .125 - 2.4, DUR - .125)));
function bottleAt(t) { const u = t / DUR; return { x: 1085 - 175 * u + 5 * Math.sin(t * .5), y: 588 + 100 * u + 3.5 * Math.sin(t * 1.3 + 1), ang: -25 + 4 * Math.sin(t * .9) + 2 * Math.sin(t * .37 + 1) }; }
// long dry streaks: the only marks the water gets
const FLOW = (() => {
  const R = mulberry(202), out = [], dir = [-.88, .475];
  const defs = [[1150, 560, 300, .15], [990, 655, 380, .13], [840, 610, 300, .11], [760, 760, 420, .14], [560, 860, 380, .12], [900, 930, 300, .09], [1340, 770, 220, .1], [1180, 470, 200, .09], [430, 980, 300, .1]];
  defs.forEach(([x, y, len, tone], i) => {
    const pts = []; for (let s = 0; s <= 5; s++) { const u = s / 5 - .5; pts.push([x + dir[0] * len * u + (-dir[1]) * 14 * Math.sin(u * 5 + i), y + dir[1] * len * u * .55 + dir[0] * 10 * Math.sin(u * 5 + i)]); }
    out.push({ s: mkS(pts, { w: 9 + R() * 9, tone: tone * .7, dry: .8 + R() * .12, prof: 'tip', seed: 300 + i, rough: .3, nb: 13, body: 0 }), d: Math.hypot(x - 1085, y - 588), ph: R() });
  });
  return out;
})();
function drawWater(t, B) {
  setCam(X); X.globalCompositeOperation = 'multiply';
  for (const f of FLOW) {
    const t0 = Math.max(0, (f.d - 200) / 330), p = t0 <= 0 ? 1 : eo(seg(t, t0, t0 + 1.1));
    if (p <= 0) continue;
    const dr = t * 9; X.save(); X.translate(-.88 * dr, .26 * dr); drawS(X, f.s, p, 1); X.restore();
  }
  // a soft shade and open rings where the bottle sits
  const a = B.ang * Math.PI / 180, bx = B.x - Math.cos(a) * LB * .34, by = B.y - Math.sin(a) * LB * .34 + 9;
  const g = X.createRadialGradient(bx, by + 4, 2, bx, by + 4, 46); g.addColorStop(0, `rgba(${INK},.2)`); g.addColorStop(1, `rgba(${INK},0)`);
  X.save(); X.translate(bx, by + 4); X.scale(1.7, .34); X.translate(-bx, -(by + 4)); X.fillStyle = g; X.beginPath(); X.arc(bx, by + 4, 46, 0, TAU); X.fill(); X.restore();
  X.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const per = 3.2, ph = ((t + k * per / 3 + 1.3) % per) / per, r = 16 + 62 * ph, al = .34 * Math.sin(Math.PI * Math.pow(ph, .7)) * (1 - ph * .3);
    X.strokeStyle = `rgba(${INK},${al})`; X.lineWidth = 1.5 - ph * .6;
    for (const [a0, a1] of [[.12, .86], [1.08, 1.72], [1.86, 1.98]]) { X.beginPath(); X.ellipse(bx - 4 * ph, by + 3, r * 1.25, r * .3, 0, Math.PI * (a0 + .08 * k), Math.PI * (a1 + .05 * k)); X.stroke(); }
  }
}
function drawBottle(B) {
  setCam(X); X.globalCompositeOperation = 'multiply'; X.translate(B.x, B.y); X.rotate(B.ang * Math.PI / 180); const s = LB / BL; X.scale(s, s);
  X.imageSmoothingQuality = 'high'; X.drawImage(TX.bottle, -BW / 2, -BH / 2);
}

// ------------------------------------------------------------------ herons, a few strokes each
const HER = [{ x: 1198, y: 994, s: 1.1, t0: 5.3, seed: 1 }, { x: 1252, y: 1006, s: .94, t0: 5.52, seed: 2 }, { x: 1306, y: 990, s: 1.02, t0: 5.78, seed: 3 }];
HER.forEach((h, i) => {
  h.path = track([[0, [h.x - 6, h.y - 40 * h.s]], [.55, [h.x - 80, h.y - 150]], [1.5, [1065 - 70 * i, 425 + 32 * i]], [2.5, [800 - 55 * i, 215 + 30 * i]], [3.3, [600 - 40 * i, -40]], [4.0, [470 - 40 * i, -260]]]);
  h.paint = 3.45 + i * .22;
});
function heronStand(h, pr, crouch) {
  const { x, y, s, seed } = h, dy = crouch * 9, T = (a, b) => [x + a * s, y + b * s], seq = (k, n) => clamp(pr * n - k);
  drawS(X, mkS([T(-3, -8 + dy), T(-4, 18), T(-5, 44)], { w: 1.9 * s, tone: .8, dry: .3, prof: 'even', seed: seed * 10 + 1 }), seq(3, 5));
  drawS(X, mkS([T(5, -8 + dy), T(7, 16), T(6, 44)], { w: 1.9 * s, tone: .8, dry: .3, prof: 'even', seed: seed * 10 + 2 }), seq(3.5, 5));
  drawS(X, mkS([T(-10, -44 + dy), T(-1, -30 + dy), T(11, -5 + dy)], { w: 23 * s, tone: .25, dry: .1, prof: 'lens', seed: seed * 10 + 3 }), seq(0, 5));
  drawS(X, mkS([T(-3, -41 + dy), T(9, -24 + dy), T(18, -2 + dy)], { w: 7.5 * s, tone: .58, dry: .5, prof: 'brush', seed: seed * 10 + 4 }), seq(.8, 5));
  drawS(X, mkS([T(-8, -44 + dy), T(-15, -58 + dy * 1.5), T(-6, -71 + dy * 2.2), T(-10, -85 + dy * 2.8)], { w: 5.4 * s, tone: .34, dry: .2, prof: 'even', seed: seed * 10 + 5 }), seq(1.5, 5));
  drawS(X, mkS([T(-7, -87 + dy * 2.8), T(-17, -90 + dy * 2.8)], { w: 8 * s, tone: .4, dry: .15, prof: 'dot', seed: seed * 10 + 6 }), seq(2.3, 5));
  drawS(X, mkS([T(-17, -90 + dy * 2.8), T(-39, -85 + dy * 2.8)], { w: 2.6 * s, tone: .95, dry: .1, prof: 'nail', seed: seed * 10 + 7 }), seq(2.6, 5));
  drawS(X, mkS([T(-8, -92 + dy * 2.8), T(6, -88 + dy * 2.8)], { w: 1.6 * s, tone: .75, dry: .3, prof: 'nail', seed: seed * 10 + 8 }), seq(2.9, 5));
}
function heronFly(x, y, s, pitch, flap, dangle, seed, am) {
  const c = Math.cos(pitch), sn = Math.sin(pitch), T = (lx, ly) => [x + s * (-lx * c - ly * sn), y + s * (-lx * sn + ly * c)];
  const A = lerp(-1.3, .8, .5 - .5 * Math.cos(TAU * flap));
  const wing = (sx, sy, A, len, tone, w, sd) => {
    const tx = sx - .3 * len + .12 * len * Math.cos(A), ty = sy + len * Math.sin(A), mx = (sx + tx) / 2 + 6, my = (sy + ty) / 2 - len * .17 * Math.cos(A);
    drawS(X, mkS([T(sx, sy), T(mx, my), T(tx, ty)], { w: w * s, tone, dry: .34, prof: 'brush', seed: sd, rough: .2 }), 1, am);
    const qx = lerp(mx, tx, .1), qy = lerp(my, ty, .1), ex = tx - 9 + (tx - mx) * .12, ey = ty + (ty - my) * .14;
    drawS(X, mkS([T(qx - 7, qy + 2), T((qx + ex) / 2 - 6, (qy + ey) / 2), T(ex, ey)], { w: w * .5 * s, tone: .78, dry: .55, prof: 'tip', seed: sd + 1 }), 1, am);
  };
  wing(7, -4, A * .82 - .22, 96, .2, 25, seed * 20 + 1);                                               // far wing
  drawS(X, mkS([T(-26, 4), T(-50, lerp(8, 26, dangle)), T(-74, lerp(10, 52, dangle))], { w: 1.8 * s, tone: .82, dry: .3, prof: 'even', seed: seed * 20 + 3 }), 1, am);
  drawS(X, mkS([T(-26, 6), T(-48, lerp(12, 30, dangle)), T(-70, lerp(15, 58, dangle))], { w: 1.8 * s, tone: .82, dry: .3, prof: 'even', seed: seed * 20 + 4 }), 1, am);
  drawS(X, mkS([T(-30, 3), T(-2, 1), T(23, -3)], { w: 18 * s, tone: .3, dry: .12, prof: 'lens', seed: seed * 20 + 5 }), 1, am);   // body
  drawS(X, mkS([T(20, -3), T(31, -9), T(25, -15), T(35, -18)], { w: 5.6 * s, tone: .34, dry: .2, prof: 'even', seed: seed * 20 + 6 }), 1, am);
  drawS(X, mkS([T(33, -18), T(41, -18)], { w: 7.5 * s, tone: .4, dry: .15, prof: 'dot', seed: seed * 20 + 7 }), 1, am);
  drawS(X, mkS([T(39, -18), T(62, -12.5)], { w: 2.6 * s, tone: .95, dry: .1, prof: 'nail', seed: seed * 20 + 8 }), 1, am);
  wing(3, -2, A, 108, .3, 30, seed * 20 + 9);                                                            // near wing
}
function drawHerons(t) {
  const tq = Math.floor(t * 12 + 1e-6) / 12;
  setCam(X); X.globalCompositeOperation = 'multiply';
  HER.forEach((h, i) => {
    if (tq < h.t0) { const pr = seg(t, h.paint, h.paint + .7); if (pr > 0) heronStand(h, pr, ss(seg(tq, h.t0 - .42, h.t0 - .08))); return; }
    const tau = tq - h.t0, ts = t - h.t0; if (ts > 3.9) return;
    const [px, py] = h.path(ts * (.82 + .18 * ss(ts / 1.2)));
    const pitch = lerp(1.05, .42, ss(tau / 1.3)), flap = 2.25 * tau + .4 * (1 - Math.exp(-2.5 * tau)) + i * .31, sc = h.s * lerp(1.15, .8, ss(tau / 3.2));
    heronFly(px, py, sc, pitch, flap, 1 - ss(tau / .9), h.seed, 1);
  });
}

// ------------------------------------------------------------------ inscription (screen space)
const CAPS = [{ t0: .3, t1: 5.5, text: 'I slipped down a river of ink and silence' }, { t0: 5.5, t1: DUR - .3, text: 'Where paper herons fly' }];
const CAP_X = 236, CAP_Y = 958, CAP_F = 'italic 500 62px Cormorant';
function drawCaption(t) {
  X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = 'multiply';
  for (const c of CAPS) {
    if (t < c.t0 || t >= c.t1) continue;
    const a = seg(t, c.t0, c.t0 + .3), out = c.t1 > 9 ? 1 - seg(t, c.t1 - .25, c.t1) : 1, wetK = 1 - seg(t, c.t0, c.t0 + .55);
    X.globalAlpha = a * out * (.9 + .1 * wetK);
    if (wetK > 0.02) X.filter = `blur(${(wetK * wetK * 5).toFixed(2)}px)`;
    X.font = CAP_F; X.textBaseline = 'alphabetic'; X.textAlign = 'left'; X.fillStyle = `rgb(${INK})`; X.fillText(c.text, CAP_X, CAP_Y);
    X.fillStyle = `rgb(${RED})`; X.save(); X.translate(CAP_X - 30, CAP_Y - 20); X.rotate(-.05); X.fillRect(-7.5, -7.5, 15, 15); X.restore();
    X.filter = 'none'; X.globalAlpha = 1;
  }
}
window.TEXTS = t => CAPS.filter(c => t >= c.t0 && t < c.t1).map(c => ({ id: 'cap' + CAPS.indexOf(c), text: c.text, x0: CAP_X - 40, y0: CAP_Y - 50, x1: CAP_X + c.w, y1: CAP_Y + 18 }));

// ------------------------------------------------------------------ frame
function render(t) {
  t = clamp(t, 0, DUR);
  const k = lockK(t), b = bottleAt(t), B = { x: b.x, y: b.y, ang: lerp(b.ang, -25, k) };
  const zW = 1 + .035 * ss(seg(t, 3.1, 7.7)), z = Math.exp(lerp(Math.log(zW), Math.log(Z0), k));
  let cx = lerp(960 - 8 * ss(seg(t, 3.1, 7.7)), B.x, k), cy = lerp(540, B.y - 20 / z, k);
  cx = clamp(cx, 960 / z, W - 960 / z); cy = clamp(cy, 540 / z, H - 540 / z);
  CAM = { x: cx, y: cy, z };

  X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = 'source-over'; X.globalAlpha = 1; X.filter = 'none';
  setCam(X); X.imageSmoothingQuality = 'high'; X.drawImage(TX.paper, 0, 0, W, H);
  // the valley is painted in as the view widens; fresh ink is a little darker, then dries
  const dryK = (t0, t1) => 1 - .1 * ss(seg(t, t1, t1 + 1.4));
  drawLayer(LAY.far, seg(t, .8, 2.7), dryK(.8, 2.7));
  drawLayer(LAY.mid, seg(t, 1.3, 3.1), dryK(1.3, 3.1));
  drawLayer(LAY.bank, seg(t, 1.1, 2.3), dryK(1.1, 2.3));
  drawLayer(LAY.cliff, seg(t, 1.5, 3.6), dryK(1.5, 3.6));
  // mist breathing across the feet of the mountains
  setCam(X); X.globalCompositeOperation = 'source-over';
  const mA = ss(seg(t, 1.6, 3.6));
  for (const [mx, my, sx2, sy2, sp, ph] of [[230, 700, 1.5, 1.0, 9, 0], [1560, 560, 1.6, .8, -7, 2], [1100, 520, 1.3, .7, 6, 4], [1780, 700, 1.2, .8, -5, 1]]) {
    X.globalAlpha = mA * (.62 + .2 * Math.sin(t * .5 + ph)); const dx = sp * (t - 5) + 14 * Math.sin(t * .31 + ph);
    X.drawImage(TX.mist, mx - 320 * sx2 + dx, my - 120 * sy2, 640 * sx2, 240 * sy2);
  }
  X.globalAlpha = 1;
  drawWater(t, B);
  drawBottle(B);
  drawLayer(LAY.reed, seg(t, 2.3, 3.7), dryK(2.3, 3.7));
  drawHerons(t);
  // seal
  const sp = seg(t, 3.95, 4.2);
  if (sp > 0) { setCam(X); X.globalCompositeOperation = 'multiply'; const s = lerp(1.35, 1, ss(sp / .8)) * 62 / 120; X.globalAlpha = clamp(sp / .4) * .93; X.translate(1806, 132); X.rotate(.03); X.scale(s, s); X.drawImage(TX.seal, -68, -68); X.globalAlpha = 1; }
  // paper tooth over the ink, vignette, inscription
  setCam(X); X.globalCompositeOperation = 'source-over'; X.globalAlpha = clamp(1.25 - CAM.z * .22); X.drawImage(TX.tooth, 0, 0, W, H); X.globalAlpha = 1;
  X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = 'multiply'; X.drawImage(TX.vig, 0, 0);
  drawCaption(t);
  X.globalCompositeOperation = 'source-over';
  if (QS.get('guide')) {
    X.save(); X.translate(960, 560); X.rotate(-25 * Math.PI / 180); X.strokeStyle = '#ff00ff'; X.lineWidth = 1.5; X.strokeRect(-150, -45, 300, 90); X.strokeRect(-150, -45, 174, 90); X.restore();
  }
}

window.DUR = DUR;
window.EV = [{ t: .9, type: 'paper' }, { t: 1.6, type: 'chime' }, { t: 2.5, type: 'paper' }, { t: 3.95, type: 'thump' }, { t: 5.3, type: 'whoosh' }, { t: 5.55, type: 'whoosh' }, { t: 5.8, type: 'whoosh' }, { t: 8.0, type: 'chime' }];
window.render = render;
document.fonts.load(CAP_F).then(() => document.fonts.ready).then(() => {
  buildPaper(); buildLandscape(); buildBottle(); buildSeal();
  X.font = CAP_F; for (const c of CAPS) c.w = X.measureText(c.text).width;
  render(0); window.READY = true;
});
