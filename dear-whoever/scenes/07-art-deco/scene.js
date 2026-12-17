// DEAR WHOEVER · scene 07 · art deco harbour at dawn. Canvas 2D only; render(t) depends only on t.
import { clamp, lerp, seg, ss, eio, eo, back, hash, mulberry, TAU } from '/core/lib.js';

const W = 1920, H = 1080, DUR = 262 / 24;
const cv = document.getElementById('c'), g = cv.getContext('2d');
const C = { ink: '#060504', black: '#0d0b09', gold0: '#6f5220', gold1: '#c9a24b', gold2: '#f3d98b', goldHi: '#fff4d2', ivory: '#f2e8d5', ivoryD: '#cbbd9f', ivoryS: '#8f8266',
  teal: '#1c706c', tealD: '#0a2f31', tealK: '#061c1e', tealL: '#4fb0a4', red: '#d3222b', redD: '#7c0f17', redL: '#f0564f' };
const hx = h => parseInt(h.slice(1), 16);
const mix = (a, b, t) => { const A = hx(a), B = hx(b), r = Math.round(lerp(A >> 16 & 255, B >> 16 & 255, t)), gg = Math.round(lerp(A >> 8 & 255, B >> 8 & 255, t)), bb = Math.round(lerp(A & 255, B & 255, t)); return '#' + ((1 << 24) | (r << 16) | (gg << 8) | bb).toString(16).slice(1); };
const rgba = (h, a) => { const n = hx(h); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const D25 = -25 * Math.PI / 180, ZMAX = 3, LW = 300 / ZMAX, AX = 960, HY = 640, WL = 712;
let WF = 1;                                                    // line-width factor so keylines stay fine in close-up

// ---------------------------------------------------------------- gold
function goldGrad(x0, y0, x1, y1, sheen = .4, a = 1) {
  const gr = g.createLinearGradient(x0, y0, x1, y1), s = clamp(sheen, .1, .9);
  gr.addColorStop(0, rgba(C.gold0, a)); gr.addColorStop(clamp(s - .3), rgba(C.gold1, a)); gr.addColorStop(clamp(s - .08), rgba(C.gold2, a)); gr.addColorStop(s, rgba(C.goldHi, a));
  gr.addColorStop(clamp(s + .1), rgba(C.gold1, a)); gr.addColorStop(clamp(s + .32), rgba(C.gold0, a)); gr.addColorStop(1, rgba(C.gold1, a));
  return gr;
}
// the signature stroke: engraved dark underline, gold metal, hairline highlight. The path must already be on the context.
function gstroke(w, style, a = 1, hi = true) {
  w *= WF; g.lineJoin = 'round'; g.lineCap = 'round';
  g.globalAlpha = a * .8; g.strokeStyle = '#120c05'; g.lineWidth = w + 1.8 * WF; g.stroke();
  g.globalAlpha = a; g.strokeStyle = style; g.lineWidth = w; g.stroke();
  if (hi && w > 1.6 * WF) { g.globalAlpha = a * .55; g.strokeStyle = C.goldHi; g.lineWidth = Math.max(.5 * WF, w * .22); g.stroke(); }
  g.globalAlpha = 1;
}
const vgrad = (y0, y1, stops) => { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => gr.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c)); return gr; };
const hgrad = (x0, x1, stops) => { const gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => gr.addColorStop(Array.isArray(c) ? c[0] : i / (stops.length - 1), Array.isArray(c) ? c[1] : c)); return gr; };
function sparkle(x, y, r, a) {
  if (a <= 0 || r <= 0) return;
  g.save(); g.translate(x, y); g.globalAlpha = a; g.fillStyle = C.goldHi; g.beginPath();
  for (let i = 0; i < 8; i++) { const b = i / 8 * TAU, rr = i % 2 ? r * .13 : r * (i % 4 ? .62 : 1); g.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
  g.closePath(); g.fill(); g.restore();
}

// ---------------------------------------------------------------- timing
const dawnOf = t => .12 + .88 * ss(seg(t, 2.7, 5.2));
const openOf = t => seg(t, 2.9, 4.9);

// ---------------------------------------------------------------- sky and sunburst
function drawSky(t) {
  const d = dawnOf(t), o = openOf(t);
  g.fillStyle = vgrad(-300, HY, [[0, C.ink], [.3, C.black], [.72, mix('#0c1716', '#123330', d)], [1, mix('#0f3a3a', '#2f7f74', d)]]);
  g.fillRect(-3000, -3000, 8000, 3000 + HY + 4);
  const R = lerp(90, 372, eio(seg(t, 2.9, 4.9))) + 3 * Math.sin(t * .9);
  // glow
  const gl = g.createRadialGradient(AX, HY, R * .6, AX, HY, R * 4.2);
  gl.addColorStop(0, rgba(C.gold2, .5 * d)); gl.addColorStop(.35, rgba(C.gold1, .2 * d)); gl.addColorStop(1, rgba(C.gold1, 0));
  g.fillStyle = gl; g.fillRect(-600, -600, 3200, 600 + HY);
  // sunburst: wedges and rays unfold from the centre axis outward
  const N = 28;
  for (let i = 0; i < N; i++) {
    const th0 = -Math.PI + i / N * Math.PI, th1 = th0 + Math.PI / N, mid = (th0 + th1) / 2, off = Math.abs(mid + Math.PI / 2) / (Math.PI / 2);
    const rv = back(seg(o, off * .72, off * .72 + .28), 1.4); if (rv <= 0) continue;
    const r1 = R + rv * 1750;
    if (i % 2 === 0) {
      const gr = g.createRadialGradient(AX, HY, R, AX, HY, R + 1500);
      gr.addColorStop(0, rgba(C.gold2, .30 * d)); gr.addColorStop(.3, rgba(C.gold1, .15 * d)); gr.addColorStop(1, rgba(C.gold1, .03 * d));
      g.fillStyle = gr; g.beginPath(); g.moveTo(AX + Math.cos(th0) * R, HY + Math.sin(th0) * R); g.lineTo(AX + Math.cos(th0) * r1, HY + Math.sin(th0) * r1); g.lineTo(AX + Math.cos(th1) * r1, HY + Math.sin(th1) * r1); g.lineTo(AX + Math.cos(th1) * R, HY + Math.sin(th1) * R); g.closePath(); g.fill();
    }
  }
  for (let i = 1; i < N; i++) {
    const th = -Math.PI + i / N * Math.PI, off = Math.abs(th + Math.PI / 2) / (Math.PI / 2);
    const rv = back(seg(o, off * .72, off * .72 + .26), 1.6); if (rv <= 0) continue;
    const long = i % 2 === 0, r0 = R + 14, r1 = R + rv * (long ? 1750 : 520);
    const sh = .25 + .5 * ((t * .22 + off * .6) % 1);
    g.beginPath(); g.moveTo(AX + Math.cos(th) * r0, HY + Math.sin(th) * r0); g.lineTo(AX + Math.cos(th) * r1, HY + Math.sin(th) * r1);
    gstroke(long ? 3 : 2, goldGrad(AX + Math.cos(th) * r0, HY + Math.sin(th) * r0, AX + Math.cos(th) * (R + 1100), HY + Math.sin(th) * (R + 1100), sh, long ? .95 : .7));
  }
  // the sun: banded metal disc with stepped rings
  g.save(); g.beginPath(); g.rect(-3000, -3000, 8000, 3000 + HY); g.clip();
  g.fillStyle = vgrad(HY - R, HY, [[0, C.goldHi], [.25, C.gold2], [.62, C.gold1], [1, mix(C.gold1, C.gold0, .5)]]);
  g.beginPath(); g.arc(AX, HY, R, 0, TAU); g.fill();
  for (const [k, w] of [[1, 4], [.8, 2.2], [.62, 2.2], [.46, 1.6]]) { g.beginPath(); g.arc(AX, HY, R * k, Math.PI, TAU); gstroke(w, goldGrad(AX - R, HY - R, AX + R, HY, .3 + .4 * ((t * .15) % 1))); }
  g.fillStyle = rgba(C.goldHi, .16); for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(AX, HY, R * (.8 - k * .18), Math.PI, TAU); g.arc(AX, HY, R * (.71 - k * .18), TAU, Math.PI, true); g.closePath(); g.fill(); }
  g.restore();
}
function drawSearchlights(t) {
  const a = (1 - ss(seg(t, 2.9, 4.3))) * ss(seg(t, .4, 1.2)); if (a <= .01) return;
  for (const s of [-1, 1]) {
    const x0 = AX + s * 548, y0 = 318, sw = .34 + .2 * Math.sin(t * .85 + .6), th = -Math.PI / 2 - s * sw;
    const gr = g.createRadialGradient(x0, y0, 0, x0, y0, 900); gr.addColorStop(0, rgba(C.gold2, .34 * a)); gr.addColorStop(1, rgba(C.gold2, 0));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(th - .1) * 1100, y0 + Math.sin(th - .1) * 1100); g.lineTo(x0 + Math.cos(th + .1) * 1100, y0 + Math.sin(th + .1) * 1100); g.closePath(); g.fill();
    for (let i = -2; i <= 2; i++) { const b = th + i * .05; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(b) * 1000, y0 + Math.sin(b) * 1000); gstroke(i === 0 ? 2.2 : 1.3, goldGrad(x0, y0, x0 + Math.cos(b) * 1000, y0 + Math.sin(b) * 1000, .2, .8 * a), a, false); }
  }
}

// ---------------------------------------------------------------- the city: stepped towers, mirrored about the axis
const TOWERS = [ // dx (from the axis), base width, height, type, far?
  [205, 70, 120, 0, 1], [282, 84, 176, 1, 1], [372, 96, 232, 2, 1], [470, 80, 196, 0, 1], [640, 110, 300, 1, 1], [800, 96, 250, 2, 1], [935, 120, 330, 0, 1],
  [330, 104, 150, 2, 0], [548, 132, 322, 0, 0], [716, 150, 420, 1, 0], [892, 170, 520, 2, 0], [1060, 150, 430, 0, 0],
];
function tower(x, w, h, type, far, t, d, seed) {
  const tiers = type === 0 ? [[0, .56, 1], [.56, .74, .76], [.74, .86, .54], [.86, .94, .32], [.94, 1, .14]]
    : type === 1 ? [[0, .5, 1], [.5, .7, .8], [.7, .82, .6], [.82, .9, .42], [.9, .96, .26], [.96, 1, .12]]
      : [[0, .64, 1], [.64, .8, .7], [.8, .9, .44], [.9, 1, .2]];
  const lit = far ? mix('#17474a', '#5f9a86', d) : mix('#123c40', '#8fae8a', d * .85), mid = far ? mix('#0d2b2e', '#1d5552', d) : mix('#0a2224', '#14403f', d), shade = far ? mix('#08191b', '#0d2c2d', d) : C.tealK;
  for (let k = 0; k < tiers.length; k++) {
    const [a, b, f] = tiers[k], hw = w * f / 2, y0 = HY - h * a, y1 = HY - h * b;
    g.fillStyle = hgrad(x - hw, x + hw, [[0, lit], [.16, mid], [.6, shade], [1, far ? shade : C.ink]]);
    g.fillRect(x - hw, y1, hw * 2, y0 - y1 + 1);
    // flutes
    g.fillStyle = rgba(C.ink, far ? .25 : .4); const nf = Math.max(2, Math.round(hw * 2 / (far ? 15 : 17)));
    for (let i = 1; i < nf; i++) g.fillRect(x - hw + i * hw * 2 / nf - 1, y1 + 4, 2, y0 - y1 - 4);
    // windows: the night's last lights go out one by one as the sun opens
    if (!far) for (let i = 0; i < nf; i++) { const wx = x - hw + (i + .5) * hw * 2 / nf; for (let wy = y0 - 12, r = 0; wy > y1 + 8; wy -= 13, r++) { const hsh = hash(seed * 13.1 + k * 7.7 + i * 3.3 + r * 1.9); if (hsh > .42) continue; const off = 3.2 + hash(seed + i * 9.1 + r * 4.7 + k) * 5.2; if (t > off) continue; g.fillStyle = rgba(C.gold2, t > off - .08 ? 1 : .78); g.fillRect(wx - 2.2, wy - 7, 4.4, 7); } }
    // gold rim on the lit edge and the setback
    g.beginPath(); g.moveTo(x - hw, y0); g.lineTo(x - hw, y1); g.lineTo(x + hw, y1); gstroke(far ? 1.3 : 2, goldGrad(x - hw, y1, x + hw, y0, .12 + .25 * d, far ? .55 + .3 * d : .8 + .2 * d), 1, !far);
  }
  // crown
  const top = HY - h, cw = w * tiers[tiers.length - 1][2];
  g.beginPath(); g.moveTo(x, top); g.lineTo(x, top - h * .16); gstroke(far ? 1.4 : 2.4, C.gold2, .9);
  if (!far) { for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x, top); g.lineTo(x + i * cw * .5, top - h * (.07 - Math.abs(i) * .014)); gstroke(1.3, C.gold1, .85, false); } sparkle(x, top - h * .16, 7 + 5 * d, .5 + .5 * d); }
}
function drawCity(t) {
  const d = dawnOf(t);
  for (const far of [1, 0]) for (const s of [1, -1]) {
    g.save(); g.translate(AX, 0); g.scale(s, 1); g.translate(-AX, 0);       // mirrored: the lit side always faces the sun
    TOWERS.forEach((T, i) => { if (T[4] === far) tower(AX - T[0], T[1], T[2], T[3], far, t, d, i + (s > 0 ? 0 : 50)); });
    g.restore();
  }
  // quay
  g.fillStyle = C.tealK; g.fillRect(-3000, HY - 9, 8000, 12);
  g.beginPath(); g.moveTo(-3000, HY - 9); g.lineTo(5000, HY - 9); gstroke(2, hgrad(AX - 900, AX + 900, [C.gold0, C.gold1, C.goldHi, C.gold1, C.gold0]));
}

// ---------------------------------------------------------------- the sea
const ROWS = (() => { const o = []; let y = 664, dy = 10; for (let i = 0; i < 13; i++) { o.push({ y, r: dy * .92, i }); y += dy; dy *= 1.235; } return o; })();
function farWater(t) {
  const d = dawnOf(t);
  g.fillStyle = vgrad(HY, 1300, [[0, mix('#0d3b3c', '#2c7f76', d)], [.12, mix('#0a2c2e', '#134a4a', d)], [1, C.tealK]]);
  g.fillRect(-3000, HY + 2, 8000, 2000);
  // the sun's road: counted gold dashes on the axis
  for (let i = 0; i < 9; i++) { const y = HY + 7 + i * 2.6 + i * i * .22, hw = (70 + 26 * i) * (.25 + .75 * d) * (.8 + .2 * Math.sin(t * 1.3 + i * 1.7)); g.beginPath(); g.moveTo(AX - hw, y); g.lineTo(AX + hw, y); gstroke(1.2 + i * .12, hgrad(AX - hw, AX + hw, [rgba(C.gold1, 0), C.gold2, C.goldHi, C.gold2, rgba(C.gold1, 0)]), .35 + .6 * d, false); }
}
const rowY = (R, t) => R.y + R.r * .1 * Math.sin(t * 1.05 + R.i * .8);
function drawRow(R, t, X0, X1) {
  const d = dawnOf(t), r = R.r, per = r * 1.72, y = rowY(R, t);
  const sh = (R.i % 2 ? per / 2 : 0) + (R.i % 2 ? 1 : -1) * r * .5 * Math.sin(t * .55 + R.i * 1.3) + AX;
  const k0 = Math.floor((X0 - sh) / per) - 1, k1 = Math.ceil((X1 - sh) / per) + 1, cy = y + r * .86, a0 = Math.PI + .52, a1 = TAU - .52;
  const depth = R.i / 12;
  g.fillStyle = vgrad(y, y + r * 1.9, [[0, mix(mix('#1d6a66', '#3d9c8f', d), C.tealD, depth * .35)], [.28, mix(C.teal, C.tealD, .35 + depth * .3)], [.62, C.tealD], [1, C.tealK]]);
  g.beginPath(); g.moveTo(X0 - per, y + r * 3);
  for (let k = k0; k <= k1; k++) g.arc(sh + k * per, cy, r, a0, a1);
  g.lineTo(X1 + per, y + r * 3); g.closePath(); g.fill();
  const hot = .5, gold = hgrad(AX - 980, AX + 980, [[0, rgba(C.gold0, .6)], [hot - .2, rgba(C.gold1, .75)], [hot - .05, C.gold2], [hot, d > .5 ? C.goldHi : C.gold2], [hot + .05, C.gold2], [hot + .2, rgba(C.gold1, .75)], [1, rgba(C.gold0, .6)]]);
  g.beginPath(); for (let k = k0; k <= k1; k++) { g.moveTo(sh + k * per + Math.cos(a0) * r, cy + Math.sin(a0) * r); g.arc(sh + k * per, cy, r, a0, a1); }
  gstroke(lerp(1.1, 3.2, depth), gold, .9);
  g.beginPath(); for (let k = k0; k <= k1; k++) { g.moveTo(sh + k * per + Math.cos(a0 + .16) * r * .7, cy + Math.sin(a0 + .16) * r * .7); g.arc(sh + k * per, cy, r * .7, a0 + .16, a1 - .16); }
  gstroke(lerp(.7, 1.7, depth), gold, .45, false);
  if (R.i > 4) { g.beginPath(); for (let k = k0; k <= k1; k++) { g.moveTo(sh + k * per + Math.cos(a0 + .4) * r * .42, cy + Math.sin(a0 + .4) * r * .42); g.arc(sh + k * per, cy, r * .42, a0 + .4, a1 - .4); } gstroke(lerp(.6, 1.2, depth), gold, .28, false); }
}

// ---------------------------------------------------------------- the liner (original design), profile, heading right
const LS = 1.16;
const linerX = t => AX + 62 * (t - 5.6);
const FUN = [[168, 150], [-12, 140], [-192, 130]];
function drawLiner(t) {
  const d = dawnOf(t), sweep = seg(t, 5.0, 7.4);                // one sheen sweep, stern to bow, after the sun has opened
  g.save(); g.translate(linerX(t), WL + 1.5 * Math.sin(t * .7)); g.scale(LS, LS);
  // smoke: streamlined ribbons laid back along the sky
  for (let f = 0; f < 3; f++) {
    const [fx, fh] = FUN[f], tx = fx - .14 * (178 + fh), ty = -178 - fh;
    for (let k = 0; k < 3; k++) {
      const len = 760 - k * 170 - f * 40, yo = -k * 13, gr = g.createLinearGradient(tx, 0, tx - len, 0);
      gr.addColorStop(0, rgba(C.ivory, .0)); gr.addColorStop(.06, rgba(C.ivory, .5 - k * .1)); gr.addColorStop(1, rgba(C.ivory, 0));
      g.strokeStyle = gr; g.lineWidth = (9 - k * 2.2) * WF; g.lineCap = 'butt'; g.setLineDash([70, 9, 26, 9]); g.lineDashOffset = -(t * 46 + f * 31 + k * 17);
      g.beginPath(); g.moveTo(tx - 4, ty + yo - 4); g.bezierCurveTo(tx - 90, ty + yo - 44, tx - len * .5, ty + yo - 64 - k * 8, tx - len, ty + yo - 78 - k * 12); g.stroke();
    }
  }
  g.setLineDash([]);
  // masts and stays
  const mast = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); gstroke(3, goldGrad(x0 - 6, 0, x0 + 6, 0, .4)); sparkle(x1, y1, 9, .7 * d); };
  for (const st of [[436, -322, 646, -106], [436, -322, 250, -200], [-534, -292, -638, -86], [-534, -292, -300, -180], [436, -322, -534, -292]]) { g.beginPath(); g.moveTo(st[0], st[1]); g.lineTo(st[2], st[3]); gstroke(1, C.gold1, .5, false); }
  mast(450, -100, 436, -322); mast(-520, -86, -534, -292);
  // funnels: teal lacquer cylinders, gold bands, black tops, raked aft
  for (let f = 2; f >= 0; f--) {
    const [fx, fh] = FUN[f], hw = 50;
    g.save(); g.transform(1, 0, .14, 1, fx, -178);
    g.fillStyle = hgrad(-hw, hw, [[0, C.tealK], [.18, C.tealD], [.42, mix(C.teal, C.tealL, .3 + .4 * d)], [.56, mix(C.tealL, C.goldHi, .25 * d)], [.72, C.teal], [1, C.tealK]]);
    g.fillRect(-hw, -fh, hw * 2, fh + 4);
    g.fillStyle = hgrad(-hw, hw, [[0, C.ink], [.5, '#2b2723'], [.62, '#1a1714'], [1, C.ink]]); g.fillRect(-hw, -fh, hw * 2, fh * .22);
    for (const yy of [-fh * .78, -fh * .62, -fh * .56]) { g.beginPath(); g.moveTo(-hw, yy); g.lineTo(hw, yy); gstroke(yy === -fh * .78 ? 3 : 2, goldGrad(-hw, 0, hw, 0, .5)); }
    g.beginPath(); g.moveTo(-hw, 2); g.lineTo(-hw, -fh); g.lineTo(hw, -fh); g.lineTo(hw, 2); gstroke(1.8, goldGrad(-hw, -fh, hw, 0, .3 + .3 * d), .9);
    g.restore();
  }
  // superstructure: cream tiers stepped like setbacks, streamlined fronts
  const tier = (x0, x1, y0, y1, win) => {
    const r = (y0 - y1);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y1 + r * .4); g.quadraticCurveTo(x0, y1, x0 + r * .4, y1); g.lineTo(x1 - r * 1.3, y1); g.quadraticCurveTo(x1, y1, x1, y0); g.closePath();
    g.fillStyle = vgrad(y1, y0, [[0, mix(C.ivory, C.goldHi, .5 * d)], [.3, C.ivory], [1, mix(C.ivoryD, C.ivoryS, .5)]]); g.fill();
    if (win) { g.fillStyle = mix(C.tealD, C.ink, .3); const yy = lerp(y1, y0, .34), n = Math.floor((x1 - x0 - r * 2.2) / 19); for (let i = 0; i < n; i++) g.fillRect(x0 + r * .6 + i * 19, yy, 11, (y0 - y1) * .34); }
    g.beginPath(); g.moveTo(x0, y1 + r * .4); g.quadraticCurveTo(x0, y1, x0 + r * .4, y1); g.lineTo(x1 - r * 1.3, y1); g.quadraticCurveTo(x1, y1, x1, y0); gstroke(1.8, goldGrad(x0, y1, x1, y1 + 1, clamp(lerp(-.2, 1.2, sweep))), .95);
  };
  tier(-300, 258, -148, -182, true); tier(-400, 318, -112, -150, true); tier(-486, 392, -72, -114, true);
  tier(196, 300, -180, -204, false);
  // hull: black lacquer, teal boot-topping, double gold keyline along the sheer
  const hull = () => { g.beginPath(); g.moveTo(-626, 0); g.quadraticCurveTo(-652, -30, -642, -84); g.quadraticCurveTo(-200, -70, 80, -78); g.quadraticCurveTo(420, -86, 650, -108); g.lineTo(602, 0); g.closePath(); };
  hull(); g.fillStyle = vgrad(-108, 0, [[0, '#35302a'], [.16, '#191613'], [.6, C.ink], [1, '#000000']]); g.fill();
  g.save(); hull(); g.clip();
  g.fillStyle = vgrad(-15, 2, [mix(C.teal, C.tealL, .4), C.teal, C.tealD]); g.fillRect(-700, -15, 1400, 20);
  g.beginPath(); g.moveTo(-700, -15); g.lineTo(700, -15); gstroke(1.4, C.gold2, .9, false);
  // lacquer sheen travelling down the hull
  { const sx = lerp(-760, 760, sweep), gr = g.createLinearGradient(sx - 150, 0, sx + 150, 0); gr.addColorStop(0, 'rgba(255,244,210,0)'); gr.addColorStop(.5, 'rgba(255,244,210,.22)'); gr.addColorStop(1, 'rgba(255,244,210,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(sx - 150, 0); g.lineTo(sx - 90, -110); g.lineTo(sx + 210, -110); g.lineTo(sx + 150, 0); g.closePath(); g.fill(); }
  g.restore();
  const sheerY = x => x < 80 ? lerp(-84, -78, (x + 642) / 722) + 8 * Math.sin(Math.PI * (x + 642) / 722) * .7 : lerp(-78, -108, Math.pow((x - 80) / 570, 1.25));
  for (const [off, w, a] of [[0, 2.6, 1], [11, 1.2, .8]]) { g.beginPath(); for (let x = -640; x <= 648; x += 28) { const y = sheerY(x) + off; x === -640 ? g.moveTo(x, y) : g.lineTo(x, y); } gstroke(w, goldGrad(-650, 0, 650, 0, clamp(lerp(-.3, 1.3, sweep)), a), a); }
  g.beginPath(); g.moveTo(650, -108); g.lineTo(602, 0); gstroke(2.2, goldGrad(650, -108, 602, 0, .3)); // the stem
  // portholes: two counted rows, a chase of light runs along them with the sheen
  for (let row = 0; row < 2; row++) for (let i = 0; i < 44 - row * 3; i++) {
    const x = -570 + i * 26.5 + row * 13, y = sheerY(x) + 30 + row * 20, sx = lerp(-760, 760, sweep), hot = Math.exp(-Math.pow((x - sx) / 90, 2));
    g.fillStyle = hot > .3 ? C.goldHi : C.gold2; g.globalAlpha = .65 + .35 * hot; g.beginPath(); g.arc(x, y, 2.4 + 1.6 * hot, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  // bow wave: an ivory fan thrown off the stem, and the wash along the side
  for (let i = 0; i < 5; i++) { const rr = 16 + i * 11 + 3 * Math.sin(t * 2.2 - i * .7); g.beginPath(); g.ellipse(606, 2, rr * 1.5, rr, 0, Math.PI * 1.02, Math.PI * (1.5 + .05 * i)); gstroke(3.2 - i * .4, C.ivory, .95 - i * .14, false); }
  for (let i = 0; i < 4; i++) { const rr = 12 + i * 9; g.beginPath(); g.ellipse(602, 2, rr * 1.3, rr * .8, 0, Math.PI * 1.55, Math.PI * 1.98); gstroke(2.4 - i * .4, C.ivory, .8 - i * .15, false); }
  g.strokeStyle = rgba(C.ivory, .8); g.lineWidth = 2.4 * WF; g.setLineDash([40, 14, 12, 14]); g.lineDashOffset = t * 60; g.beginPath(); g.moveTo(596, 4); g.lineTo(-660, 4); g.stroke(); g.setLineDash([]);
  g.restore();
}
// the wake: parallel arms running down-left from the hull across the foreground; each one lifts the bottle as it passes
const ARM_N = 6, ARM_DX = 150, ARM_SL = 1.8;
const armX = (k, y, t) => linerX(t) + 604 * LS - k * ARM_DX - (y - WL) * ARM_SL;
function drawArm(k, y0, y1, t) {
  const a = .8 - k * .13; if (a <= 0) return;
  for (const [off, w, col, al] of [[0, 1, C.ivory, .8], [1, .5, C.gold2, .5]]) {
    const ya = Math.max(y0, WL + 2), yb = y1; if (yb <= ya) return;
    const p = y => clamp((y - WL) / 380), xo = y => armX(k, y, t) - off * (6 + 30 * p(y));
    g.beginPath(); g.moveTo(xo(ya), ya); g.lineTo(xo(yb), yb);
    g.setLineDash([34 * WF * (1 + 2 * p(ya)), 12 * WF * (1 + 2 * p(ya))]); g.lineDashOffset = -ya * 1.7; gstroke((1.2 + 4.5 * p((ya + yb) / 2)) * w, col, a * al * .7, false); g.setLineDash([]);
  }
}

// ---------------------------------------------------------------- the bottle
function bottlePath(L) {
  const b = .15 * L, r = .03 * L;
  g.beginPath(); g.moveTo(-.5 * L + r, -b); g.lineTo(.08 * L, -b);
  g.bezierCurveTo(.15 * L, -b, .15 * L, -.055 * L, .22 * L, -.055 * L);
  g.lineTo(.41 * L, -.055 * L); g.lineTo(.41 * L, .055 * L); g.lineTo(.22 * L, .055 * L);
  g.bezierCurveTo(.15 * L, .055 * L, .15 * L, b, .08 * L, b);
  g.lineTo(-.5 * L + r, b); g.quadraticCurveTo(-.5 * L, b, -.5 * L, b - r); g.lineTo(-.5 * L, -b + r); g.quadraticCurveTo(-.5 * L, -b, -.5 * L + r, -b); g.closePath();
}
function drawBottle(L, t, glint) {                               // local frame: +x base → cork, −y is the upper side
  const wf = WF; WF = L / 300;
  // cork
  g.fillStyle = vgrad(-.045 * L, .045 * L, ['#f0d6a4', '#d4b27c', '#96703f']); g.fillRect(.44 * L, -.045 * L, .06 * L, .09 * L);
  g.beginPath(); g.rect(.44 * L, -.045 * L, .06 * L, .09 * L); gstroke(1.6, C.gold1, .9, false);
  // glass: faceted sea-green lacquer, airbrushed across the axis
  bottlePath(L); g.fillStyle = rgba('#06191a', .72); g.fill();
  g.fillStyle = vgrad(-.15 * L, .15 * L, [[0, 'rgba(214,250,236,.85)'], [.14, 'rgba(120,210,190,.6)'], [.5, 'rgba(52,150,138,.42)'], [.84, 'rgba(18,84,84,.6)'], [1, 'rgba(130,215,195,.6)']]); g.fill();
  // the note: a cream tube, airbrushed round
  const n0 = -.38 * L, n1 = .02 * L, hw = .075 * L;
  g.beginPath(); g.moveTo(n0, -hw); g.lineTo(n1, -hw); g.quadraticCurveTo(n1 + .03 * L, 0, n1, hw); g.lineTo(n0, hw); g.quadraticCurveTo(n0 - .02 * L, 0, n0, -hw); g.closePath();
  g.fillStyle = vgrad(-hw, hw, [[0, '#fffaf0'], [.3, C.ivory], [.75, C.ivoryD], [1, C.ivoryS]]); g.fill();
  g.beginPath(); g.ellipse(n1, 0, .02 * L, hw * .96, 0, 0, TAU); g.fillStyle = vgrad(-hw, hw, [C.ivoryD, C.ivory, C.ivoryS]); g.fill(); g.strokeStyle = rgba(C.ivoryS, .9); g.lineWidth = 1.3 * WF; g.stroke();
  g.beginPath(); g.ellipse(n1 + .002 * L, 0, .009 * L, hw * .5, 0, 0, TAU); g.stroke();
  // the red thread: the one saturated thing in the harbour
  const x = -.18 * L;
  g.beginPath(); g.moveTo(x - .026 * L, -hw * 1.04); g.quadraticCurveTo(x - .006 * L, 0, x - .026 * L, hw * 1.04); g.lineTo(x + .026 * L, hw * 1.04); g.quadraticCurveTo(x + .046 * L, 0, x + .026 * L, -hw * 1.04); g.closePath();
  g.fillStyle = vgrad(-hw, hw, [[0, C.redL], [.3, C.red], [1, C.redD]]); g.fill();
  g.strokeStyle = C.red; g.lineWidth = .013 * L; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x + .006 * L, -hw); g.quadraticCurveTo(x + .05 * L, -hw * 1.25, x + .072 * L, -hw * .7); g.stroke();
  g.beginPath(); g.moveTo(x + .006 * L, -hw); g.quadraticCurveTo(x + .046 * L, -hw * .8, x + .05 * L, -hw * .36); g.stroke();
  g.fillStyle = C.redL; g.beginPath(); g.arc(x + .006 * L, -hw, .018 * L, 0, TAU); g.fill();
  // highlights on the upper side
  g.lineCap = 'round'; g.strokeStyle = rgba('#ffffff', .88); g.lineWidth = .017 * L; g.beginPath(); g.moveTo(-.44 * L, -.116 * L); g.lineTo(.06 * L, -.116 * L); g.stroke();
  g.strokeStyle = rgba('#ffffff', .6); g.lineWidth = .011 * L; g.beginPath(); g.moveTo(.24 * L, -.03 * L); g.lineTo(.39 * L, -.03 * L); g.stroke();
  g.strokeStyle = rgba('#bff0e0', .4); g.lineWidth = .008 * L; g.beginPath(); g.moveTo(-.4 * L, .118 * L); g.lineTo(.04 * L, .118 * L); g.stroke();
  // gold keyline and lip ring
  bottlePath(L); gstroke(2.6, goldGrad(-.5 * L, -.2 * L, .45 * L, .2 * L, .3 + .4 * ((t * .2) % 1)));
  g.beginPath(); g.rect(.41 * L, -.068 * L, .03 * L, .136 * L); g.fillStyle = vgrad(-.068 * L, .068 * L, [C.goldHi, C.gold2, C.gold1, C.gold0]); g.fill(); gstroke(1.2, C.gold0, .9, false);
  sparkle(.1 * L, -.125 * L, L * (.09 + .1 * glint), .55 + .45 * glint);
  WF = wf;
}
function bottleState(t) {
  const mA = 1 - eio(seg(t, .125, 2.7)), mB = eio(seg(t, 8.35, DUR - .125)), m = Math.max(mA, mB);
  const x = 880 + 12 * t, y0 = 862;
  let lift = 0, tilt = 0, glint = 0;
  for (let k = 0; k < ARM_N; k++) { const dx = (x - armX(k, y0, t)) / 44, e = Math.exp(-dx * dx) * (1 - k * .08); lift += e; tilt += -dx * e; glint = Math.max(glint, e); }
  const y = y0 - 9 * lift + 2.2 * Math.sin(t * 1.5), a = lerp(-.24 + .06 * Math.sin(t * 1.25 + .5) + .2 * tilt, D25, m);
  return { x, y, a, m, glint };
}
function camera(B) {
  const Z = Math.exp(Math.log(ZMAX) * B.m), sx = lerp(B.x, 960, B.m), sy = lerp(B.y, 560, B.m);
  return { Z, cx: B.x - (sx - 960) / Z, cy: B.y - (sy - 540) / Z };
}

// ---------------------------------------------------------------- captions: the stepped lacquer bar, unfolding from the centre
const CAPS = [[.3, 6.2, 'It\u2019s bigger than a letter, wider than a lifetime'], [6.2, DUR - .3, 'And I\u2019m still on my way']];
const FONT = '600 48px "Josefin"';
function drawCaption(t) {
  for (const [a, b, s] of CAPS) {
    if (t < a - 1e-6 || t >= b) continue;
    const op = Math.min(eo(seg(t, a, a + .32)), 1 - seg(t, b - .14, b)), ta = Math.min(seg(t, a + .14, a + .36), 1 - seg(t, b - .14, b - .04));
    g.font = FONT; const tw = g.measureText(s).width, hw = (tw / 2 + 74) * op, cy = 170, hh = 43;
    if (hw < 3) continue;
    const st = Math.min(16, hw * .2);
    const bar = () => { g.beginPath(); g.moveTo(AX - hw + 2 * st, cy - hh); g.lineTo(AX + hw - 2 * st, cy - hh); g.lineTo(AX + hw - 2 * st, cy - hh + 13); g.lineTo(AX + hw - st, cy - hh + 13); g.lineTo(AX + hw - st, cy - hh + 26); g.lineTo(AX + hw, cy - hh + 26); g.lineTo(AX + hw, cy + hh - 26); g.lineTo(AX + hw - st, cy + hh - 26); g.lineTo(AX + hw - st, cy + hh - 13); g.lineTo(AX + hw - 2 * st, cy + hh - 13); g.lineTo(AX + hw - 2 * st, cy + hh);
      g.lineTo(AX - hw + 2 * st, cy + hh); g.lineTo(AX - hw + 2 * st, cy + hh - 13); g.lineTo(AX - hw + st, cy + hh - 13); g.lineTo(AX - hw + st, cy + hh - 26); g.lineTo(AX - hw, cy + hh - 26); g.lineTo(AX - hw, cy - hh + 26); g.lineTo(AX - hw + st, cy - hh + 26); g.lineTo(AX - hw + st, cy - hh + 13); g.lineTo(AX - hw + 2 * st, cy - hh + 13); g.closePath(); };
    bar(); g.fillStyle = 'rgba(8,7,6,.9)'; g.fill(); gstroke(2.4, goldGrad(AX - hw, cy - hh, AX + hw, cy + hh, .25 + .5 * seg(t, a, a + 1.2)));
    g.beginPath(); g.moveTo(AX - hw + 2 * st + 8, cy - hh + 7); g.lineTo(AX + hw - 2 * st - 8, cy - hh + 7); g.moveTo(AX - hw + 2 * st + 8, cy + hh - 7); g.lineTo(AX + hw - 2 * st - 8, cy + hh - 7); gstroke(1, C.gold1, .8, false);
    sparkle(AX - hw - 22, cy, 12, op); sparkle(AX + hw + 22, cy, 12, op);
    if (ta > 0) { g.save(); bar(); g.clip(); g.globalAlpha = ta; g.fillStyle = C.ivory; g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(s, AX, cy + 17 + 8 * (1 - eo(ta))); g.restore(); }
  }
}
window.TEXTS = t => CAPS.filter(c => t >= c[0] && t < c[1]).map(c => ({ id: 'cap' + c[0], text: c[2], x0: 300, y0: 127, x1: 1620, y1: 213 }));

// ---------------------------------------------------------------- vignette (cached)
const vig = document.createElement('canvas'); vig.width = W; vig.height = H;
{ const v = vig.getContext('2d'), gr = v.createRadialGradient(960, 520, 520, 960, 540, 1180); gr.addColorStop(0, 'rgba(6,5,4,0)'); gr.addColorStop(1, 'rgba(6,5,4,.62)'); v.fillStyle = gr; v.fillRect(0, 0, W, H); }

// ---------------------------------------------------------------- frame
function render(t) {
  t = clamp(t, 0, DUR);
  const B = bottleState(t), cam = camera(B);
  WF = Math.pow(cam.Z, -.55);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]);
  g.fillStyle = C.black; g.fillRect(0, 0, W, H);
  g.save(); g.translate(960, 540); g.scale(cam.Z, cam.Z); g.translate(-cam.cx, -cam.cy);
  const X0 = cam.cx - 980 / cam.Z, X1 = cam.cx + 980 / cam.Z, Y0 = cam.cy - 560 / cam.Z, Y1 = cam.cy + 560 / cam.Z;
  if (Y0 < HY + 80) { drawSky(t); drawSearchlights(t); drawCity(t); }
  farWater(t);
  let linerDone = false, bottleDone = false;
  for (let i = 0; i < ROWS.length; i++) {
    const R = ROWS[i], y = rowY(R, t);
    if (!linerDone && R.y > WL - 4) { if (Y0 < WL + 40) drawLiner(t); linerDone = true; }
    if (!bottleDone && R.y > B.y + 16) {
      // ripples under the bottle, then the bottle
      for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(B.x - 4, B.y + LW * .2, LW * (.42 + k * .2), LW * (.05 + k * .028), 0, 0, TAU); gstroke(1.6 - k * .3, C.gold2, .75 - k * .2, false); }
      g.save(); g.translate(B.x, B.y); g.rotate(B.a); drawBottle(LW, t, B.glint); g.restore(); bottleDone = true;
    }
    if (y - R.r * .3 < Y1 && y + R.r * 3 > Y0) drawRow(R, t, X0, X1);
    if (R.y > WL - 4) { const yn = i + 1 < ROWS.length ? rowY(ROWS[i + 1], t) : 1400; for (let k = 0; k < ARM_N; k++) drawArm(k, y - R.r * .12, yn - (i + 1 < ROWS.length ? ROWS[i + 1].r * .12 : 0), t); }
  }
  g.restore();
  g.drawImage(vig, 0, 0);
  drawCaption(t);
}
window.DUR = DUR;
window.render = render;
window.EV = [{ t: 0.2, type: 'whoosh' }, { t: 1.94, type: 'splash' }, { t: 2.9, type: 'chime' }, { t: 4.9, type: 'chime' }, { t: 5.3, type: 'horn' }, { t: 7.8, type: 'splash' }, { t: 8.4, type: 'whoosh' }];
document.fonts.load(FONT).then(() => document.fonts.ready).then(() => { render(0); window.READY = true; });
