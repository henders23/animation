// DEAR WHOEVER · scene 06 · woodcut storm. Canvas 2D only; render(t) depends only on t.
import { clamp, lerp, seg, ss, eio, eo, mulberry, hash, TAU } from '/core/lib.js';

const W = 1920, H = 1080, DUR = 228 / 24;
const cv = document.getElementById('c'), g = cv.getContext('2d');
const INK = '#17120f', PAPER = '#efe5cf', RED = '#c8261c';
const PL = { x0: 70, y0: 46, x1: 1850, y1: 902 };          // plate (image) area inside the paper margin
const ZMAX = 3.0, LW = 300 / ZMAX;                          // bottle length in world units (close-up)
const ZWIDE = 1.2, BWIDE = 1.36;                            // wide shot: camera zoom, and how much the bottle is enlarged (hieratic scale) → ≈163 px
const WCX = 1010, WCY = 640;                                // wide-shot camera centre (world)
const TL = 134 / 24;                                        // lightning strike
const D25 = -25 * Math.PI / 180;
const q2 = t => Math.floor(t * 12 + 1e-6) / 12;             // on twos

// ---------------------------------------------------------------- knife
let WF = 1;                                                 // width factor (keeps cuts from ballooning in close-up)
function cut(pts, w, seed = 0, taper = .5) {
  const n = pts.length; w *= WF; if (n < 2 || w < .2) return;
  const Lx = new Array(n), Ly = new Array(n), Rx = new Array(n), Ry = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[i > 0 ? i - 1 : 0], b = pts[i < n - 1 ? i + 1 : n - 1];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const s = i / (n - 1);
    let pr = s < .1 ? .5 + .5 * s / .1 : s > taper ? Math.pow(1 - (s - taper) / (1 - taper), .75) : 1;
    pr *= .86 + .28 * hash(seed + i * 3.17);
    const hw = Math.max(.25, w * .5 * pr);
    Lx[i] = pts[i][0] - dy * hw; Ly[i] = pts[i][1] + dx * hw; Rx[i] = pts[i][0] + dy * hw; Ry[i] = pts[i][1] - dx * hw;
  }
  g.beginPath(); g.moveTo(Lx[0], Ly[0]);
  for (let i = 1; i < n; i++) g.lineTo(Lx[i], Ly[i]);
  for (let i = n - 1; i >= 0; i--) g.lineTo(Rx[i], Ry[i]);
  g.closePath(); g.fill();
}
const line = (x0, y0, x1, y1, w, seed = 0, taper = .6) => cut([[x0, y0], [lerp(x0, x1, .33), lerp(y0, y1, .33)], [lerp(x0, x1, .66), lerp(y0, y1, .66)], [x1, y1]], w, seed, taper);
function stab(x, y, r, seed) {                               // a stab cut: small chipped lozenge
  r *= WF; const a = hash(seed) * TAU;
  g.beginPath();
  for (let i = 0; i < 5; i++) { const b = a + i / 5 * TAU, rr = r * (.6 + .7 * hash(seed + i * 1.7)); i ? g.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr) : g.moveTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr); }
  g.closePath(); g.fill();
}

// ---------------------------------------------------------------- flash / light
function flash(t) {
  let F = .2;
  const pre = t - (TL - .92); if (pre >= 0 && pre < 2 / 24) F = .42;      // sheet lightning inside the cloud: anticipation
  const s = t - TL;
  if (s >= 0) {
    F = Math.max(F, .3);
    if (s < .25) F = 1; else F = Math.max(F, 1 - ss(seg(s, .25, 1.5)) * .74);
    if (s >= 12 / 24 - 1e-6 && s < 15 / 24 - 1e-6) F = Math.max(F, .9);
  }
  return F;
}
const fidx = t => Math.round((t - TL) * 24);
const inverted = t => { const f = fidx(t); return f === 2 || f === 3 || f === 13; };
const boltOn = t => { const f = fidx(t); return (f >= 0 && f <= 5) || (f >= 12 && f <= 14); };
const vis = (F, th) => clamp((F - th) / .12);               // each stroke has its own threshold: light is carved stroke by stroke

// ---------------------------------------------------------------- sea
const LAY = [
  { y: 500, A: 62, lam: 470, c: -46, ph: .13, seed: 11, w: 3.2, J: 3, dd: 9 },
  { y: 566, A: 100, lam: 660, c: -78, ph: .52, seed: 23, w: 4.4, J: 4, dd: 12 },
  { y: 640, A: 140, lam: 880, c: -112, ph: .31, seed: 37, w: 6, J: 5, dd: 15 },
  { y: 742, A: 165, lam: 1120, c: -160, ph: .77, seed: 41, w: 8, J: 6, dd: 18 },
  { y: 838, A: 205, lam: 1400, c: -210, ph: 0, seed: 53, w: 11, J: 7, dd: 22, hero: true },
];
const HERO = LAY[4];
const bottleX = t => 770 - 9 * t;
HERO.ph = 1 - (bottleX(7.5) - HERO.c * 7.5) / HERO.lam;      // crest n = 1 reaches the bottle at about t = 7.5
function crestAmp(L, n) {
  if (L.hero) { if (n === 1) return L.A * 1.5; if (n === 0) return L.A * .78; if (n === 2) return L.A * .7; }
  return L.A * (.5 + .8 * hash(n * 7.31 + L.seed));
}
const P = f => Math.pow(.5 + .5 * Math.cos(TAU * f), 2.3);
function wave(L, x, tt) {                                    // → [y, crest index, f', amplitude, peakedness]
  const u = (x - L.c * tt) / L.lam + L.ph, n = Math.floor(u + .5), f = u - n;
  const fs = f + .55 * (.25 - f * f) - .11;                  // lean the crest forward (steep front face, toward the left)
  const A = crestAmp(L, n), p = P(clamp(fs, -.5, .5));
  const chop = L.A * .055 * Math.sin(x / L.lam * 21 + tt * 2.3 + L.seed) + L.A * .03 * Math.sin(x / L.lam * 47 - tt * 3.1 + L.seed * 2);
  const heave = L.A * .08 * Math.sin(tt * 1.1 + L.seed);
  return [L.y - A * p + chop + heave, n, fs, A, p];
}
const surf = (L, x, tt) => wave(L, x, tt)[0];

function drawLayer(L, tt, F, lightX) {
  const X0 = -420, X1 = 2340, ST = 14;
  // the uncut wood: a black mass
  g.fillStyle = '#000'; g.beginPath(); g.moveTo(X0, 1500);
  for (let x = X0; x <= X1; x += ST) g.lineTo(x, surf(L, x, tt));
  g.lineTo(X1, 1500); g.closePath(); g.fill();
  g.fillStyle = '#fff';
  // cuts live in wave space (u), so they travel with the water and do not boil
  const u0 = (X0 - L.c * tt) / L.lam + L.ph, u1 = (X1 - L.c * tt) / L.lam + L.ph;
  const xOf = u => (u - L.ph) * L.lam + L.c * tt;
  for (let n = Math.floor(u0); n <= Math.ceil(u1); n++) {
    const A = crestAmp(L, n), big = A / L.A;
    const cx = xOf(n + .08), lit = lightX > cx ? 1 : -1;     // which flank faces the bolt
    // crest contour: the white knife line that separates this sea from the one behind
    let f = -.5, k = 0;
    while (f < .5) {
      const len = .07 + .09 * hash(n * 13.7 + k * 5.1 + L.seed), f1 = Math.min(.5, f + len), pts = [];
      for (let i = 0; i <= 6; i++) { const x = xOf(n + lerp(f, f1, i / 6)), wv = wave(L, x, tt); pts.push([x, wv[0] + L.w * .55 * WF]); }
      const pk = wave(L, xOf(n + (f + f1) / 2), tt)[4];
      const th = pk > .25 ? 0 : .08 + .5 * hash(n * 3.3 + k * 9.7 + L.seed);
      const v = vis(F, th);
      if (v > 0) cut(pts, L.w * (.45 + 1.5 * pk) * v, n * 31 + k, .6);
      f = f1 + .012 + .02 * hash(n + k * 2.2); k++;
    }
    // form-following hatching under the crest
    for (let j = 1; j <= L.J; j++) {
      const d = L.dd * Math.pow(j, 1.32) * (.8 + .5 * big), damp = 1 - j / (L.J + 2.2);
      let f = -.4 + .05 * hash(n * 2.9 + j), k = 0;
      while (f < .42) {
        const len = .1 + .14 * hash(n * 17.3 + j * 7.7 + k * 3.9 + L.seed), f1 = Math.min(.45, f + len), fm = (f + f1) / 2;
        const side = (fm - .08) * lit > 0 ? 1 : .45;
        const base = j === 1 && hash(n * 5.5 + k * 1.3 + L.seed) < .55;
        const th = base ? 0 : .2 + .62 * hash(n * 9.1 + j * 4.3 + k * 6.7 + L.seed) + (side < 1 ? .12 : 0);
        const v = vis(F, th);
        if (v > 0) {
          const pts = []; let pk = 0;
          for (let i = 0; i <= 5; i++) { const x = xOf(n + lerp(f, f1, i / 5)), wv = wave(L, x, tt); pk = Math.max(pk, wv[4]); pts.push([x, L.y - (L.y - wv[0]) * damp + d * (.55 + .45 * damp)]); }
          cut(pts, L.w * (.3 + .95 * pk) * damp * side * v * (base ? .7 : 1), n * 77 + j * 13 + k, .45);
        }
        f = f1 + .03 + .05 * hash(n * 1.9 + j * 3.1 + k); k++;
      }
    }
    // foam cap on the high crests: carved white, torn lower edge
    if (big > .78) {
      const fa = -.02, fb = .2 + .05 * big, N = 16, top = [], bot = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N, x = xOf(n + lerp(fa, fb, s)), y = surf(L, x, tt);
        const th = A * .13 * Math.sin(Math.PI * Math.pow(s, .7)) * (.55 + .9 * hash(n * 4.1 + i * 2.3 + Math.floor(tt * 12) * .37 + L.seed));
        top.push([x, y - L.w * .4]); bot.push([x - th * .35, y + th + 2]);
      }
      g.beginPath(); g.moveTo(top[0][0], top[0][1]);
      for (const p of top) g.lineTo(p[0], p[1]);
      for (let i = N; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
      g.closePath(); g.fill();
      // spindrift torn off the crest, blown left
      const cxx = xOf(n + .08), cy = surf(L, cxx, tt), NS = Math.round(9 + 16 * big);
      for (let i = 0; i < NS; i++) {
        const h1 = hash(n * 3.7 + i * 11.3 + L.seed), h2 = hash(n * 8.9 + i * 5.7 + L.seed);
        const ph = (tt * (.9 + h1 * .8) + h2 * 7) % 1;
        const sx = cxx - ph * A * (1.0 + h1) - 10 + A * .2 * h2, sy = cy - A * (.05 + .5 * h2) * Math.sin(Math.PI * Math.min(1, ph * 1.25)) + ph * ph * A * .5;
        const th = i < 6 ? 0 : .15 + .6 * h1;
        if (F > th) stab(sx, sy, L.w * (.3 + .55 * h2) * (1 - ph * .6), i + n * 3.3);
      }
    }
  }
}

// ---------------------------------------------------------------- sky
const rng = mulberry(606);
const CLOUDS = []; for (let i = 0; i < 20; i++) CLOUDS.push({ x: rng() * 2900, y: 30 + rng() * 330 + (i % 3) * 30, r: 110 + rng() * 170, s: rng() * 100, v: 26 + rng() * 26 });
const RAIN = []; for (let i = 0; i < 190; i++) RAIN.push({ x: rng() * 2800, y: rng() * 1500, l: 70 + rng() * 110, w: 1.6 + rng() * 2.2, v: 1500 + rng() * 800, th: i < 60 ? 0 : .14 + rng() * .7, fg: i % 4 === 0 });
const BOLT = (() => {
  const r = mulberry(4242), main = []; let x = 1075, y = -30;
  while (y < 640) { main.push([x, y]); const big = r() < .4; x += (r() - .56) * (big ? 190 : 70); y += 46 + r() * 62; }
  main.push([x - 12, 665]);
  const br = (i0, dir, n) => { const o = []; let [bx, by] = main[i0]; for (let i = 0; i < n; i++) { o.push([bx, by]); bx += dir * (40 + r() * 80); by += 26 + r() * 58; } return o; };
  return { main, b1: br(3, -1, 5), b2: br(6, 1, 4), b3: br(8, -1, 3), hit: [x - 12, 665] };
})();
function drawSky(t, tt, F) {
  g.fillStyle = '#fff';
  const lx = BOLT.main[4][0], ly = 520;
  // carved light: rays fanning from the bolt (only while it burns)
  if (F > .55) for (let i = 0; i < 46; i++) {
    const h1 = hash(i * 3.3 + 1), h2 = hash(i * 7.9 + 2), a = lerp(.12, Math.PI - .12, (i + h1 * .8) / 46), th = .56 + .36 * h2, v = vis(F, th);
    if (v <= 0) continue;
    const r0 = 150 + 240 * h1, r1 = r0 + 240 + 560 * h2, ox = 1075, oy = -60;
    line(ox + Math.cos(a) * r0, oy + Math.sin(a) * r0, ox + Math.cos(a) * r1, oy + Math.sin(a) * r1, (6 + 13 * h1) * v, i, .15);
  }
  // cloud rolls: arcs of U-gouge wrapped round each mass, lit from the bolt's side
  for (const c of CLOUDS) {
    const cx = ((c.x - c.v * t) % 2900 + 2900) % 2900 - 480, cy = c.y + 10 * Math.sin(t * .8 + c.s);
    const a0 = Math.atan2(ly - cy, lx - cx) * .55 + Math.PI * .5 * .45 - .5 + .12 * Math.sin(tt * 1.3 + c.s);
    for (let k = 0; k < 6; k++) {
      const rr = c.r - k * (c.r * .13 + 5); if (rr < 24) break;
      const span = (.95 - k * .09) * (.8 + .4 * hash(c.s + k)), segs = k < 2 ? 3 : 2;
      for (let s = 0; s < segs; s++) {
        const th = k === 0 ? 0 : (k === 1 && hash(c.s * 3 + s) < .7 ? .1 : .27 + .55 * hash(c.s + k * 3.1 + s * 5.3));
        const v = vis(F, th); if (v <= 0) continue;
        const b0 = a0 - span + (2 * span) * (s / segs) + .05, b1 = a0 - span + (2 * span) * ((s + 1) / segs) - .05, pts = [];
        for (let i = 0; i <= 7; i++) { const b = lerp(b0, b1, i / 7), wob = 1 + .035 * Math.sin(b * 5 + c.s + k); pts.push([cx + Math.cos(b) * rr * 1.25 * wob, cy + Math.sin(b) * rr * .8 * wob]); }
        cut(pts, (17 - k * 2.3) * (.6 + .4 * v) * (k === 0 ? .8 : 1), c.s * 9 + k * 5 + s, .55);
      }
    }
  }
}
function drawRain(t, F, fg) {
  g.fillStyle = '#fff';
  for (let i = 0; i < RAIN.length; i++) {
    const r = RAIN[i]; if (r.fg !== fg || F <= r.th) continue;
    const y = (r.y + r.v * t) % 1500 - 200, x = ((r.x - r.v * .42 * t) % 2800 + 2800) % 2800 - 400;
    line(x, y, x - r.l * .42, y + r.l, r.w * (fg ? 1.5 : 1), i, .3);
  }
}
function drawBolt(t) {
  const f = fidx(t), thin = f >= 12 ? .6 : 1;
  g.fillStyle = '#fff';
  cut(BOLT.main, 34 * thin, 5, .25);
  cut(BOLT.b1, 15 * thin, 6, .1); cut(BOLT.b2, 12 * thin, 7, .1); cut(BOLT.b3, 9 * thin, 8, .1);
  const [hx, hy] = BOLT.hit;                                  // the strike on the water: a burst of radial cuts
  for (let i = 0; i < 22; i++) { const a = Math.PI + (i + .5) / 22 * Math.PI, r0 = 16 + 26 * hash(i), r1 = r0 + 60 + 150 * hash(i * 3.1); line(hx + Math.cos(a) * r0 * 1.6, hy + Math.sin(a) * r0 * .7, hx + Math.cos(a) * r1 * 1.6, hy + Math.sin(a) * r1 * .7, 11 * thin, i, .2); }
}

// ---------------------------------------------------------------- the ship (original two-master, storm canvas only)
function sail(pts, F, seed, foldFrom) {
  g.save();
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, bow = a[2] || 0; const dx = b[0] - a[0], dy = b[1] - a[1]; g.quadraticCurveTo(mx - dy * bow, my + dx * bow, b[0], b[1]); }
  g.closePath(); g.strokeStyle = '#000'; g.lineWidth = 9 * WF; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.clip();
  // what stays black inside the sail: shadow hatch in the dark, a few fold lines in the flash
  g.fillStyle = '#000';
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const dark = 1 - clamp((F - .3) / .5), n = 9;
  for (let i = 0; i < n; i++) {
    const s = (i + .5) / n, keep = i % 3 === 1, wd = keep ? 2.4 : (s > .5 ? 9 : 0) * dark;
    if (wd < .5) continue;
    const xa = lerp(x0, x1, s), b = 10 * Math.sin(s * 9 + seed);
    cut([[xa + b, y0 - 6], [xa + b * .3 + 5, lerp(y0, y1, .35)], [xa - b * .4 + 7, lerp(y0, y1, .7)], [xa - b + 4, y1 + 6]], wd / WF, seed + i, .8);
  }
  g.restore();
}
function drawShip(F, tt) {
  const W_ = '#fff', K = '#000';
  const hull = () => { g.beginPath(); g.moveTo(-262, -30); g.quadraticCurveTo(-236, 22, -200, 52); g.lineTo(186, 56); g.quadraticCurveTo(232, 34, 246, -44); g.lineTo(206, -40); g.quadraticCurveTo(0, 6, -262, -30); g.closePath(); };
  g.fillStyle = W_;
  // spars: white knife lines against the black sky
  const fx = -112, mx = 96;
  line(fx + 2, 4, fx - 4, -338, 7, 1, .9); line(mx + 2, 4, mx - 4, -382, 7.5, 2, .9);
  line(-250, -32, -372, -74, 6, 3, .85);
  const yards = [[fx, -118, 84], [fx, -212, 64], [fx, -288, 46], [mx, -132, 92], [mx, -238, 70], [mx, -326, 50]];
  for (let i = 0; i < yards.length; i++) { const [x, y, h] = yards[i]; line(x - h - 2, y + 5, x + h - 2, y - 5, i % 3 === 0 ? 9 : 5, 10 + i, .92); }
  // standing rigging: only the flash finds it
  const rig = [[fx - 4, -338, -372, -74], [fx - 3, -230, -330, -60], [mx - 4, -382, fx - 3, -250], [mx - 4, -382, 240, -46], [fx - 4, -300, -40, -6], [fx - 4, -300, -150, -10], [mx - 4, -340, 140, -6], [mx - 4, -340, 20, -2]];
  for (let i = 0; i < rig.length; i++) { const v = vis(F, i < 2 ? .05 : .3 + .08 * i); if (v > 0) line(rig[i][0], rig[i][1], rig[i][2], rig[i][3], 2.2 * v, 30 + i, .95); }
  // storm canvas: two topsails and a staysail
  const fl = .5 + .5 * Math.sin(tt * 5.1), fl2 = .5 + .5 * Math.sin(tt * 4.3 + 1);
  sail([[fx - 60, -207, .04], [fx + 56, -215, .1 + .05 * fl], [fx + 76, -126, -.1 - .05 * fl], [fx - 80, -116, .1]], F, 1);
  sail([[mx - 66, -233, .04], [mx + 62, -241, .1 + .05 * fl2], [mx + 84, -140, -.1 - .05 * fl2], [mx - 88, -130, .1]], F, 2);
  sail([[-360, -72, .0], [fx - 12, -268, -.1 - .04 * fl], [fx - 96, -70, .1 + .05 * fl2]], F, 3);
  // furled courses: a white roll under each lower yard, tied with black gaskets
  for (const [x, y, h] of [[fx, -106, 78], [mx, -120, 86]]) { g.fillStyle = W_; line(x - h, y + 5, x + h, y - 5, 13, x, .95); g.fillStyle = K; for (let i = -3; i <= 3; i++) line(x + i * h * .27, y - 8, x + i * h * .27 + 3, y + 9, 2.4 / WF, i + 50, .9); }
  // torn pennant at the main truck
  g.fillStyle = W_; { const pts = []; for (let i = 0; i <= 8; i++) pts.push([mx - 4 + i * 11, -384 + Math.sin(i * 1.1 - tt * 9) * (2 + i * 1.3) - i * 1.5]); cut(pts, 9, 77, .2); }
  // hull: black, haloed by the knife, then cut along the sheer
  hull(); g.lineJoin = 'round'; g.strokeStyle = W_; g.lineWidth = 7 * WF; g.stroke(); g.fillStyle = K; g.fill();
  g.fillStyle = W_;
  { const pts = []; for (let i = 0; i <= 10; i++) { const s = i / 10, x = lerp(-246, 232, s); pts.push([x, -26 + 30 * Math.sin(Math.PI * s) * .93 - (s > .9 ? (s - .9) * 120 : 0)]); } cut(pts, 6, 91, .85); }
  for (let j = 0; j < 3; j++) { const v = vis(F, .35 + j * .14); if (v <= 0) continue; for (let k = 0; k < 4; k++) { const xa = -210 + k * 108 + j * 18, pts = []; for (let i = 0; i <= 4; i++) { const x = xa + i * 22, s = (x + 246) / 478; pts.push([x, -10 + j * 15 + 30 * Math.sin(Math.PI * s) * .9]); } cut(pts, 3.4 * v, 100 + j * 7 + k, .6); } }
  for (let i = 0; i < 4; i++) { g.beginPath(); g.rect(176 + i * 15, -30 + i * 1.5, 8, 9); g.fill(); }   // stern lights
}

// ---------------------------------------------------------------- the bottle
function bottlePath(L) {
  const b = .15 * L, r = .03 * L;
  g.beginPath();
  g.moveTo(-.5 * L + r, -b); g.lineTo(.08 * L, -b);
  g.bezierCurveTo(.15 * L, -b, .15 * L, -.055 * L, .22 * L, -.055 * L);
  g.lineTo(.41 * L, -.055 * L); g.lineTo(.41 * L, -.068 * L); g.lineTo(.44 * L, -.068 * L);
  g.lineTo(.44 * L, .068 * L); g.lineTo(.41 * L, .068 * L); g.lineTo(.41 * L, .055 * L); g.lineTo(.22 * L, .055 * L);
  g.bezierCurveTo(.15 * L, .055 * L, .15 * L, b, .08 * L, b);
  g.lineTo(-.5 * L + r, b); g.quadraticCurveTo(-.5 * L, b, -.5 * L, b - r); g.lineTo(-.5 * L, -b + r); g.quadraticCurveTo(-.5 * L, -b, -.5 * L + r, -b);
  g.closePath();
}
function drawBottle(L, k = 0) {                                      // local frame: +x base → cork, −y is the upper side
  const wf = WF; WF = 1;
  g.lineJoin = 'round';
  g.fillStyle = '#fff'; g.fillRect(.44 * L, -.045 * L, .06 * L, .09 * L);                     // cork, carved white
  bottlePath(L); g.strokeStyle = '#000'; g.lineWidth = .085 * L; g.stroke();                   // black keep-line so it survives on foam
  g.fillStyle = '#000'; g.fillRect(.435 * L, -.07 * L, .09 * L, .14 * L);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(.445 * L, -.043 * L); g.lineTo(.497 * L, -.04 * L); g.lineTo(.5 * L, .036 * L); g.lineTo(.445 * L, .043 * L); g.closePath(); g.fill();
  g.fillStyle = '#000'; line(.462 * L, -.04 * L, .466 * L, .04 * L, .008 * L, 1, .9); line(.482 * L, -.03 * L, .484 * L, .04 * L, .007 * L, 2, .9);
  bottlePath(L); g.strokeStyle = '#fff'; g.lineWidth = lerp(.05, .066, k) * L; g.stroke(); g.fillStyle = '#000'; g.fill();   // the knife halo: glass as a white contour
  // the rolled note: carved white, a black spiral at the open end, grazing hatch below
  g.fillStyle = '#fff';
  g.beginPath(); const n0 = -.38 * L, n1 = .02 * L, hw = .075 * L;
  g.moveTo(n0, -hw); g.lineTo(n1, -hw * .97); g.quadraticCurveTo(n1 + .03 * L, 0, n1, hw * .97); g.lineTo(n0, hw); g.quadraticCurveTo(n0 - .022 * L, 0, n0, -hw); g.closePath(); g.fill();
  g.fillStyle = '#000';
  cut([[n1 - .004 * L, -hw * .8], [n1 + .012 * L, -hw * .2], [n1 + .008 * L, hw * .45], [n1 - .012 * L, hw * .5], [n1 - .016 * L, 0], [n1 - .004 * L, -.3 * hw]], .008 * L, 3, .8);
  for (let i = 0; i < 4; i++) { const xa = n0 + .03 * L + i * .088 * L + (i > 1 ? .05 * L : 0); line(xa, hw * (.52 + .1 * (i % 2)), xa + .07 * L, hw * (.5 + .1 * (i % 2)), .011 * L, 10 + i, .5); }
  line(n0 + .02 * L, hw * .86, n0 + .3 * L, hw * .84, .009 * L, 15, .6);
  // glass: one long highlight along the upper side, a short one on the neck, a base glint
  g.fillStyle = '#fff';
  cut([[-.43 * L, -.118 * L], [-.3 * L, -.121 * L], [-.14 * L, -.121 * L], [0, -.12 * L], [.07 * L, -.113 * L]], .02 * L, 20, .55);
  line(.235 * L, -.03 * L, .385 * L, -.03 * L, .013 * L, 21, .5);
  line(-.455 * L, -.06 * L, -.455 * L, .09 * L, .012 * L, 22, .5);
  line(-.3 * L, .118 * L, -.02 * L, .118 * L, .009 * L, 23, .4);
  WF = wf;
}
function drawThread(L, k = 0) {                                      // the one colour plate: printed on the carved white of the note
  const x = -.18 * L, hw = .075 * L;
  g.translate(x, 0); g.scale(1 + .45 * k, 1); g.translate(-x, 0);          // a broader band in the wide shot so the red still prints
  g.fillStyle = RED;
  g.beginPath(); g.moveTo(x - .027 * L, -hw * 1.03); g.quadraticCurveTo(x - .004 * L, 0, x - .025 * L, hw * 1.03); g.lineTo(x + .025 * L, hw * 1.03); g.quadraticCurveTo(x + .046 * L, 0, x + .023 * L, -hw * 1.03); g.closePath(); g.fill();
  g.beginPath(); g.arc(x + .004 * L, -hw * .98, .019 * L, 0, TAU); g.fill();                    // the knot
  g.strokeStyle = RED; g.lineWidth = .012 * L; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x + .004 * L, -hw * .98); g.quadraticCurveTo(x + .05 * L, -hw * 1.2, x + .07 * L, -hw * .72); g.stroke();
  g.beginPath(); g.moveTo(x + .004 * L, -hw * .98); g.quadraticCurveTo(x + .045 * L, -hw * .8, x + .052 * L, -hw * .4); g.stroke();
}

// ---------------------------------------------------------------- bottle path
const surfAng = (x, tt) => Math.atan2(surf(HERO, x + 30, tt) - surf(HERO, x - 30, tt), 60);
let TC = 7.5; { let best = 1e9; for (let t = 6.6; t < 8.4; t += 1 / 24) { const y = surf(HERO, bottleX(t), q2(t)); if (y < best) { best = y; TC = t; } } TC = Math.round((TC - .09) * 24) / 24; }
const YC = surf(HERO, bottleX(TC), q2(TC)), AC = surfAng(bottleX(TC), q2(TC)) * .75 - .2;
function bottleState(t) {
  const tt = q2(t), mA = 1 - eio(seg(t, .125, 1.4)), mB = eio(seg(t, 8.25, DUR - .125)), m = Math.max(mA, mB);
  const k = 1 - m, L = LW * lerp(1, BWIDE, k);                          // the protagonist is cut larger than life in the wide shot
  let x, y, a;
  if (t < TC) {
    x = bottleX(t); y = surf(HERO, x, tt) - L * .1;
    a = clamp(surfAng(x, tt) * .75, -1, .9) - .2 + .1 * Math.sin(tt * 3.1);
    y -= L * .1 * mA; a = lerp(a, D25, mA);
  } else {
    const s = t - TC;
    x = bottleX(TC) - 9 * s - 60 * (1 - Math.exp(-s * 1.4));
    y = YC - L * .1 - 250 * (1 - Math.exp(-s * 2.5)) - 14 * s;       // flung: full speed in the first frame, then it hangs
    a = lerp(AC, D25 - TAU, eo(seg(t, TC, 9.1)));
  }
  return { x, y, a, m, k, L, air: t >= TC };
}
function camera(t, B) {
  const Z = Math.exp(lerp(Math.log(ZWIDE), Math.log(ZMAX), B.m));
  const wide = [WCX, WCY - 96 * eio(seg(t, 6.2, 8.1)) + 16 * Math.sin(t * .9)];   // tilts up to follow the fling                      // the camera heaves with the sea
  const sx = lerp(960 + (B.x - wide[0]) * ZWIDE, 960, B.m), sy = lerp(540 + (B.y - wide[1]) * ZWIDE, 560, B.m);
  const k = 1 - B.m;
  const roll = k * (.045 * Math.sin(t * 1.55 + .4) + .022 * Math.sin(t * 2.9 + 1));
  const s = t - TL, sh = s >= 0 && s < .9 ? k * 22 * Math.exp(-s * 4.5) : 0, fr = Math.round(t * 24);
  return { Z, cx: B.x - (sx - 960) / Z, cy: B.y - (sy - 540) / Z, roll, shx: sh * (hash(fr * 1.7) - .5) * 2, shy: sh * (hash(fr * 2.9 + 5) - .5) * 2 };
}
function applyCam(c) { g.translate(960 + c.shx, 540 + c.shy); g.rotate(c.roll); g.scale(c.Z, c.Z); g.translate(-c.cx, -c.cy); }

// ---------------------------------------------------------------- paper, ink (cached at load)
const paper = document.createElement('canvas'); paper.width = W; paper.height = H;
const inkTex = document.createElement('canvas'); inkTex.width = W; inkTex.height = H;
function raggedPlate(p, seedOff, amp) {
  const r = mulberry(99 + seedOff), pt = [];
  const edge = (x0, y0, x1, y1) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 9), nx = (y1 - y0), ny = -(x1 - x0), d = Math.hypot(nx, ny); for (let i = 0; i < n; i++) { const s = i / n, j = (r() - .5) * amp + (r() < .06 ? (r() - .3) * amp * 3 : 0); pt.push([lerp(x0, x1, s) + nx / d * j, lerp(y0, y1, s) + ny / d * j]); } };
  edge(PL.x0, PL.y0, PL.x1, PL.y0); edge(PL.x1, PL.y0, PL.x1, PL.y1); edge(PL.x1, PL.y1, PL.x0, PL.y1); edge(PL.x0, PL.y1, PL.x0, PL.y0);
  p.moveTo(pt[0][0], pt[0][1]); for (const q of pt) p.lineTo(q[0], q[1]); p.closePath();
}
function buildPaper() {
  const p = paper.getContext('2d'), r = mulberry(7);
  p.fillStyle = PAPER; p.fillRect(0, 0, W, H);
  const id = p.getImageData(0, 0, W, H), d = id.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, n = (r() - .5) * 11 + (y % 6 === 0 ? -5 : 0) + (x % 148 < 2 ? -5 : 0) + 7 * Math.sin(x * .013 + y * .004) * Math.sin(y * .011);
    d[i] += n; d[i + 1] += n; d[i + 2] += n * .9;
  }
  p.putImageData(id, 0, 0);
  for (let i = 0; i < 900; i++) { p.strokeStyle = `rgba(${r() < .5 ? '120,96,60' : '255,250,235'},${.05 + r() * .09})`; p.lineWidth = .7; const x = r() * W, y = r() * H, a = r() * TAU, l = 6 + r() * 22; p.beginPath(); p.moveTo(x, y); p.quadraticCurveTo(x + Math.cos(a) * l * .5 + (r() - .5) * 8, y + Math.sin(a) * l * .5 + (r() - .5) * 8, x + Math.cos(a) * l, y + Math.sin(a) * l); p.stroke(); }
  // punch the plate out (ragged block edge), leave a faint ink squash round it
  const path = new Path2D(); raggedPlate(path, 0, 5);
  p.save(); p.strokeStyle = 'rgba(23,18,15,.16)'; p.lineWidth = 5; p.stroke(path); p.globalCompositeOperation = 'destination-out'; p.fill(path); p.restore();
  // ink texture inside the plate: grain streaks and specks where the ink did not take
  const q = inkTex.getContext('2d'), r2 = mulberry(31);
  for (let i = 0; i < 520; i++) { const y = PL.y0 + r2() * (PL.y1 - PL.y0), x = PL.x0 + r2() * (PL.x1 - PL.x0), l = 80 + r2() * 420; q.strokeStyle = `rgba(239,229,207,${.035 + r2() * .06})`; q.lineWidth = .8 + r2() * 1.6; q.beginPath(); q.moveTo(x, y); q.bezierCurveTo(x + l * .3, y + (r2() - .5) * 8, x + l * .7, y + (r2() - .5) * 8, x + l, y + (r2() - .5) * 6); q.stroke(); }
  for (let i = 0; i < 5200; i++) { q.fillStyle = `rgba(239,229,207,${.12 + r2() * .5})`; const s = r2() < .93 ? .6 + r2() * 1.1 : 1.5 + r2() * 2; q.fillRect(PL.x0 + r2() * (PL.x1 - PL.x0), PL.y0 + r2() * (PL.y1 - PL.y0), s, s * (.6 + r2() * .8)); }
  for (let i = 0; i < 2600; i++) { q.fillStyle = `rgba(23,18,15,${.15 + r2() * .4})`; const s = .6 + r2() * 1.3; q.fillRect(PL.x0 + r2() * (PL.x1 - PL.x0), PL.y0 + r2() * (PL.y1 - PL.y0), s, s); }
}

// ---------------------------------------------------------------- captions: letterpress in the margin
const CAPS = [[.3, 5.8, 'Oh, dear whoever, you asked me what the world is like'], [5.8, DUR - .3, 'It\u2019s every colour, every line']];
function drawCaption(t) {
  for (const [a, b, s] of CAPS) {
    if (t < a || t >= b) continue;
    const al = Math.min(seg(t, a, a + .1), b < DUR - .31 ? 1 : 1);
    g.save(); g.globalAlpha = al; g.fillStyle = INK; g.font = '56px "IM Fell English"'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(s, 960, 984); g.globalAlpha = al * .35; g.fillText(s, 960.6, 984.5); g.restore();
  }
}
window.TEXTS = t => CAPS.filter(c => t >= c[0] && t < c[1]).map((c, i) => ({ id: 'cap' + c[0], text: c[2], x0: 300, y0: 935, x1: 1620, y1: 1000 }));

// ---------------------------------------------------------------- frame
function render(t) {
  t = clamp(t, 0, DUR);
  const tt = q2(t), B = bottleState(t), cam = camera(t, B), F = Math.max(flash(t), .2 + .5 * B.m);
  WF = Math.pow(cam.Z, -.5);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(PL.x0 - 8, PL.y0 - 8, PL.x1 - PL.x0 + 16, PL.y1 - PL.y0 + 16); g.clip();
  applyCam(cam);
  const lightX = BOLT.hit[0];
  drawSky(t, tt, F);
  drawRain(t, F, false);
  if (boltOn(t)) drawBolt(t);
  drawLayer(LAY[0], tt, F, lightX);
  drawLayer(LAY[1], tt, F, lightX);
  { // the ship labours on the third sea, heeled hard over
    const sx = 1400 + 26 * Math.sin(tt * .55), sy = surf(LAY[2], sx, tt), sl = Math.atan2(surf(LAY[2], sx + 150, tt) - surf(LAY[2], sx - 150, tt), 300);
    g.save(); g.translate(sx, sy - 62 + 8 * Math.sin(tt * 1.7)); g.rotate(.27 + sl * .5 + .05 * Math.sin(tt * 2.1)); g.scale(1.12, 1.12); drawShip(F, tt); g.restore();
  }
  drawLayer(LAY[2], tt, F, lightX);
  drawLayer(LAY[3], tt, F, lightX);
  drawLayer(LAY[4], tt, F, lightX);
  // the fling: a burst of stab cuts off the crest
  if (t >= TC - 1 / 24) {
    const s = t - TC + 1 / 24; g.fillStyle = '#fff';
    for (let i = 0; i < 90; i++) {
      const h1 = hash(i * 3.1 + 9), h2 = hash(i * 7.7 + 4), h3 = hash(i * 1.3 + 2), a = -Math.PI * (.12 + .76 * h1), v = 240 + 620 * h2, life = .8 + 1.6 * h3;
      if (s > life) continue;
      const px = bottleX(TC) + Math.cos(a) * v * s * .8 - 70 * s, py = YC + Math.sin(a) * v * s + 520 * s * s;
      stab(px, py, (5 + 9 * h3) * (1 - s / life), i);
      if (i % 3 === 0 && s < .5) line(px, py, px - Math.cos(a) * v * .05, py - Math.sin(a) * v * .05 - 6, 5, i, .2);
    }
  }
  // the bottle, and the water torn round it
  g.save(); g.translate(B.x, B.y); g.rotate(B.a);
  { // uncut wood kept round the figure (clear water), ringed by a glory of short knife cuts so it never drowns in the wave carving
    const BL = B.L, e = B.air ? 1 : B.k, gr = B.air ? 1 : ss(clamp(B.k * 4)), rx = BL * lerp(.6, .74, e) * gr, ry = BL * lerp(.24, .4, e) * gr;   // grows out of nothing after the match pose
    g.fillStyle = '#000'; g.beginPath();
    for (let i = 0; i < 26; i++) { const b = i / 26 * TAU, rr = 1 + .16 * (hash(i * 3.7) - .5); const px = Math.cos(b) * rx * rr, py = Math.sin(b) * ry * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath(); g.fill();
    if (B.k > .02) { g.fillStyle = '#fff'; const wf = WF; WF = 1;
      for (let i = 0; i < 30; i++) {
        const b = (i + .5) / 30 * TAU, h = hash(i * 5.3 + 1.7), c = Math.cos(b), sn = Math.sin(b);
        if (!B.air && sn > .35) continue;                                  // afloat: the water side stays dark, the wake is cut there instead
        const r0 = 1.07 + .05 * h, r1 = r0 + (.1 + .16 * hash(i * 2.9 + 4)) * B.k;
        line(c * rx * r1, sn * ry * r1 * 1.12, c * rx * r0, sn * ry * r0, BL * .034 * B.k, i + 40, .35);
      }
      WF = wf; }
    if (!B.air) { g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const h = hash(i * 2.3 + Math.floor(tt * 12) * .71); line(-BL * (.72 - i * .05), BL * (.2 + i * .045), -BL * (.2 + h * .2) + i * BL * .1, BL * (.25 + i * .04), BL * .035 / WF, i, .4); } }
    drawBottle(BL, B.k); }
  g.restore();
  drawRain(t, F, true);
  g.restore();
  // the negative impression of the flash
  if (inverted(t)) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  g.globalCompositeOperation = 'multiply'; g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighten'; g.fillStyle = INK; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  // colour plate (two frames of misregistration: a new impression)
  { const fr = Math.round(t * 24), mis = fr < 2 ? [3, -2] : [.8, -.6];
    g.save(); g.beginPath(); g.rect(PL.x0, PL.y0, PL.x1 - PL.x0, PL.y1 - PL.y0); g.clip(); g.translate(mis[0], mis[1]); applyCam(cam); g.translate(B.x, B.y); g.rotate(B.a);
    g.globalCompositeOperation = 'multiply'; drawThread(B.L, B.k); g.restore(); g.globalCompositeOperation = 'source-over'; }
  g.drawImage(inkTex, 0, 0);
  g.drawImage(paper, 0, 0);
  drawCaption(t);
}

window.DUR = DUR;
window.render = render;
window.EV = [
  { t: 0.15, type: 'whoosh' }, { t: 2.6, type: 'splash' }, { t: +(TL - .92).toFixed(3), type: 'rumble' },
  { t: +TL.toFixed(3), type: 'thunder' }, { t: +(TL + .5).toFixed(3), type: 'thunder' },
  { t: +TC.toFixed(3), type: 'splash' }, { t: +(TC + .1).toFixed(3), type: 'whoosh' },
];
buildPaper();
document.fonts.load('56px "IM Fell English"').then(() => document.fonts.ready).then(() => { render(0); window.READY = true; });
