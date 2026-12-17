// DEAR WHOEVER · scene 13 · impasto. 2026: the bottle comes home; she reads her own handwriting.
import { Impasto, Strokes, KNIFE, BRUSH, DAB, LINE, hex, mixc } from './engine/impasto.js';
import { buildWorld, HOR, SUN, LH, shore, shoreAt } from './world.js';
import { MATCH } from './bottle.js';
import { buildNote } from './hand.js';
import { clamp, lerp, seg, ss, eio, eo, ei, hash, track, monotone } from '/core/lib.js';

export const DUR = 384 / 24;
const W = 1920, H = 1080;
const Q = new URLSearchParams(location.search);

// ——— timeline (local seconds) ———
const T_WALK = 2.6, T_KNEEL0 = 2.6, T_KNEEL1 = 3.4, T_GRAB = 3.82, T_UP = 4.38, T_POP = 4.7, T_OUT0 = 4.86, T_OUT1 = 5.2, T_DOWN = 5.56, T_UNR0 = 5.66, T_UNR1 = 6.06;
const T_LOWER0 = 13.5, T_LOOK = 14.0;
export const EV = [{ t: 0.9, type: 'splash' }, { t: 3.85, type: 'thump' }, { t: 4.7, type: 'click' }, { t: 5.7, type: 'paper' }, { t: 13.75, type: 'paper' }, { t: 14.1, type: 'chime' }];
const CAPS = [{ a: 0.3, b: 5.5, text: 'It\u2019s bigger than a letter, wider than a lifetime' }, { a: 5.8, b: 8.75, text: 'And it brought me back to you' }];

// ——— palette ———
const C = Object.fromEntries(Object.entries({
  coatD: '#1b2847', coatM: '#2b3e6d', coatL: '#48639c', rim: '#f0ac6c', leg: '#2a2536', boot: '#35261f', bootL: '#80593f',
  skinL: '#f6c69c', skinM: '#dc9c78', skinD: '#a56c5c', hairL: '#fff8ea', hairM: '#e9e2e0', hairD: '#a9a5c4',
  red: '#d8261c', redL: '#f65a3c', redD: '#8e1a24', glass: '#9fc7b4', glassL: '#d8eede', glassD: '#3f6a60', cork: '#dcb47c', corkD: '#a97d4c',
  paper: '#f6ecd2', paperD: '#dfcda4', shadow: '#4a3552', foam: '#fdf3e4', foamD: '#e3cfc0', sheet: '#8fb0b8', glint: '#fff3c6', glintD: '#ffd486', gull: '#3a3448', band: '#241f30', bandL: '#3a3148',
}).map(([k, v]) => [k, hex(v)]));

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const R = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const mix2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
function ik(a, b, l1, l2, s) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1e-3, D = Math.min(d, l1 + l2 - .5), ux = dx / d, uy = dy / d;
  const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return { j: [a[0] + ux * x - uy * h * s, a[1] + uy * x + ux * h * s], e: [a[0] + ux * D, a[1] + uy * D] };
}
// one knife stroke from a to b
function K(S, a, b, wid, c, c2, seed, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  S.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ang: Math.atan2(dy, dx), len: Math.hypot(dx, dy) * (o.over ?? 1.1) + (o.pad ?? 0), wid, c, c2: c2 || c, seed, type: o.type ?? KNIFE, alpha: o.alpha ?? 1, hgt: o.hgt ?? 1, bend: o.bend ?? 0, skew: o.skew ?? 0, taper: o.taper ?? 0, app: o.app ?? 0 });
}
const D_ = (S, p, len, wid, ang, c, c2, seed, o = {}) => S.push({ x: p[0], y: p[1], ang, len, wid, c, c2: c2 || c, seed, type: o.type ?? DAB, alpha: o.alpha ?? 1, hgt: o.hgt ?? 1, taper: o.taper ?? 0, bend: o.bend ?? 0 });

// ——— the bottle: where it lies, and its journey through her hands ———
const LB = 135, Z0 = MATCH.L / LB;
const B0 = [1095, 745];
const XK = 890, GY = 800;                     // where she kneels (hip x), ground line
const N0 = [1105, 428], NW = 150, NH = 112;    // the note, held in front of her
const HELD = [1080, 500];
const WS = 1.4;                               // she is drawn in her own space, then scaled about the spot where she kneels
const toW = p => [XK + (p[0] - XK) * WS, GY + (p[1] - GY) * WS], toL = p => [XK + (p[0] - XK) / WS, GY + (p[1] - GY) / WS];
const MW = [WS, 0, 0, WS, XK * (1 - WS), GY * (1 - WS)];
const bottleTrack = track([[0, [B0[0], B0[1], -25]], [T_GRAB, [B0[0], B0[1], -25]], [T_UP, [HELD[0], HELD[1], -74]], [T_POP - .1, [HELD[0] - 2, HELD[1] + 5, -72]], [T_POP + .06, [HELD[0] + 3, HELD[1] - 6, -78]], [T_POP + .3, [HELD[0], HELD[1], -74]], [T_OUT1, [HELD[0] - 6, HELD[1] + 6, -60]], [T_DOWN, [1150, 814, -6]], [DUR, [1150, 814, -6]]]);
function bottleAt(t) { const v = bottleTrack(t); const a = v[2] * Math.PI / 180; return { x: v[0], y: v[1], a, ax: [Math.cos(a), Math.sin(a)] }; }
const bPt = (b, u, v = 0) => [b.x + (b.ax[0] * u - b.ax[1] * v) * LB, b.y + (b.ax[1] * u + b.ax[0] * v) * LB];

function drawBottle(S, b, o = {}) {
  // strokes in units of L, placed by matrix M
  S.clear(); const sd = 300;
  const a = (x0, x1, y, wid, c, c2, seed, oo) => K(S, [x0, y], [x1, y], wid, c, c2, seed, { over: 1, ...oo });
  a(-.5, .09, 0, .3, C.glass, C.glassL, sd + 1, { alpha: .9 });                                  // body
  S.push({ x: .15, y: 0, ang: Math.PI, len: .15, wid: .3, c: C.glassL, c2: C.glass, seed: sd + 2, type: KNIFE, taper: .62, alpha: .9, hgt: 1 });   // shoulder
  a(.2, .43, 0, .11, C.glass, C.glassL, sd + 3, { alpha: .92 });                                 // neck
  a(.405, .445, 0, .136, C.glassL, C.glass, sd + 4);                                             // lip ring
  if (o.note) { a(-.38, .02, 0, .15, C.paper, C.paperD, sd + 5, { hgt: .8 }); K(S, [-.18, -.09], [-.18, .09], .04, C.red, C.redL, sd + 6, { over: 1, hgt: 1.5 }); D_(S, [-.18, -.085], .05, .035, .6, C.red, C.redL, sd + 7); }
  a(-.5, .09, .14, .025, C.glassD, C.glassD, sd + 8, { type: LINE, alpha: .85 });                // underside edge
  a(-.5, -.5, 0, .02, C.glassD, C.glassD, sd + 9, { type: LINE, alpha: 0 });
  K(S, [-.495, -.13], [-.495, .13], .022, C.glassD, C.glassD, sd + 10, { type: LINE, alpha: .7, over: 1 });   // base
  a(.2, .43, .05, .018, C.glassD, C.glassD, sd + 11, { type: LINE, alpha: .7 });
  a(-.42, .05, -.1, .03, hex('#ffffff'), C.glassL, sd + 12, { alpha: .95, hgt: 1.6 });           // the long highlight
  a(.23, .4, -.035, .018, hex('#ffffff'), C.glassL, sd + 13, { alpha: .9 });
  if (o.cork) a(.44, .5, 0, .09, C.cork, C.corkD, sd + 14, { hgt: 1.3 });
  const c = Math.cos(b.a), s = Math.sin(b.a);
  return [c * LB, s * LB, -s * LB, c * LB, b.x, b.y];
}

// ——— the woman ———
const X0 = 590;
function walkX(t) { const p = clamp(t / T_WALK); return X0 + (XK - X0) * (p < .6 ? 1.25 * p : .75 + .25 * (1 - (1 - (p - .6) / .4) ** 2)); }
const leanT = monotone([[0, .1], [2.5, .1], [3.3, .34], [3.78, .8], [T_UP, .26], [6, .25], [13.2, .27], [13.9, .26], [14.7, .12], [15.5, .12], [DUR, .13]]);
const headT = monotone([[0, .1], [1.6, .16], [2.3, .3], [3.78, .5], [T_UP, .36], [5.2, .34], [6, .2], [13.3, .22], [T_LOOK, .34], [14.75, -.22], [15.5, -.18], [DUR, -.16]]);
function womanAt(t) {
  const X = walkX(t), walk = 1 - ss(seg(t, T_WALK - .35, T_WALK + .05)), kn = eio(seg(t, T_KNEEL0, T_KNEEL1));
  const ph = (X - X0) / 208;
  const chuckle = t > 15.45 ? Math.sin((t - 15.45) * 26) * 2.2 * Math.exp(-(t - 15.45) * 4.5) : 0;
  const breathe = Math.sin(t * 1.9) * 1.2;
  const bob = walk * Math.abs(Math.sin(ph * Math.PI * 2)) * 7;
  const hip = [X - 10 * kn, GY - lerp(240, 120, kn) + bob - walk * 7 + chuckle * .3];
  const lean = leanT(t), sh = add(hip, [Math.sin(lean) * 158, -Math.cos(lean) * 158 + breathe * kn + chuckle]), neck = add(hip, [Math.sin(lean) * 176, -Math.cos(lean) * 176 + breathe * kn + chuckle]);
  const ha = lean * .4 + headT(t), headC = add(neck, R([10, -42], ha));
  // feet
  const foot = i => {
    const f = ((ph + i * .5) % 1 + 1) % 1; let fx, fy;
    if (f < .5) { fx = X + 52 * (1 - 4 * f); fy = GY; } else { const u = (f - .5) * 2; fx = X + 52 * (-1 + 2 * (u * u * (3 - 2 * u))); fy = GY - 26 * Math.sin(Math.PI * u); }
    const rest = i ? [X - 20, GY] : [X + 24, GY];
    let p = mix2(rest, [fx, fy], walk);
    const kneelP = i ? [X - 132, GY - 12] : [X + 70, GY];
    return mix2(p, kneelP, kn);
  };
  const legs = [0, 1].map(i => { const ft = foot(i), r = ik(add(hip, [i ? -4 : 6, 0]), ft, 124, 130, -1); return { hip: add(hip, [i ? -4 : 6, 0]), knee: r.j, foot: r.e }; });
  return { t, X, hip, sh, neck, ha, headC, lean, kn, walk, ph, legs };
}

// hand targets and props
function stageAt(t) {
  const w = womanAt(t), b = bottleAt(t);
  const sw = Math.sin(w.ph * Math.PI * 2);
  const swingN = toW(add(w.sh, [-sw * 44 + 12, 170 - Math.abs(sw) * 8])), swingF = toW(add(w.sh, [sw * 44 + 12, 170 - Math.abs(sw) * 8]));
  // note
  const sway = [Math.sin(t * 1.1) * 1.4, Math.sin(t * .9 + 1) * 1.8];
  const low = eio(seg(t, T_LOWER0, T_LOOK + .1));
  const settle = 1 - ss(seg(t, 13.0, 13.4)) * .8;
  const N = add(N0, [sway[0] * settle - 14 * low, sway[1] * settle + 96 * low]);
  const nrot = -.05 + .13 * low + Math.sin(t * .8) * .006 * settle;
  const crop = clamp(.09 + .91 * eio(seg(t, T_UNR0, T_UNR1)));
  const nP = (u, v) => add(N, R([(u - .5) * NW, (v - .5) * NH], nrot));       // u,v in 0..1 on the sheet
  // cork
  const tip = bPt(b, .47);
  let cork = null;
  if (t < T_POP) cork = { p: bPt(b, .47), a: b.a, on: true };
  else { const u = t - T_POP; const p0 = bPt(bottleAt(T_POP), .47), ax = bottleAt(T_POP).ax; const fly = [p0[0] + ax[0] * 70 * eo(u / .22) + 60 * seg(u, .22, .75), p0[1] + ax[1] * 70 * eo(u / .22) + 520 * Math.max(0, u - .2) ** 2];
    const land = [1196, 818]; cork = fly[1] >= land[1] || u > .9 ? { p: land, a: .4, on: false } : { p: fly, a: bottleAt(T_POP).a + u * 9, on: false }; }
  // the rolled note leaving the bottle
  const outK = eio(seg(t, T_OUT0, T_OUT1));
  let tube = null;
  if (t >= T_OUT0 && t < T_UNR0) { const inB = bPt(b, -.18 + .86 * outK); const toN = eio(seg(t, T_OUT1 - .05, T_UNR0)); tube = { p: mix2(inB, nP(.05, .5), toN), a: lerp(b.a, nrot + Math.PI / 2, toN) }; }
  // near hand (her right, toward us)
  let hN;
  { const grip = bPt(b, -.12, -.02), keys = [];
    const reach = eio(seg(t, 3.32, T_GRAB));
    hN = mix2(swingN, toW(add(w.hip, [84, -96])), w.kn);                    // resting on the knee as she kneels
    hN = mix2(hN, bPt(bottleAt(0), -.1, -.03), reach);
    if (t >= T_GRAB) hN = grip;
    const toCork = eio(seg(t, T_UP - .05, T_UP + .17));
    if (t >= T_UP - .05) hN = mix2(grip, add(tip, [2, -4]), toCork);
    if (t >= T_POP) { const u = t - T_POP; const out = add(bPt(bottleAt(T_POP), .47), [bottleAt(T_POP).ax[0] * 78 * eo(u / .2), bottleAt(T_POP).ax[1] * 78 * eo(u / .2)]); hN = mix2(out, add(tip, [0, -2]), eio(seg(t, T_POP + .1, T_OUT0))); }
    if (tube) hN = add(tube.p, R([0, -6], tube.a));
    if (t >= T_UNR0) hN = nP(crop * .58, 1.04);
    const toScarf = eio(seg(t, T_LOOK, T_LOOK + .75));
    if (t >= T_LOOK) hN = mix2(nP(.58, 1.04), toW(add(w.neck, [30, 36])), toScarf); }
  // far hand
  let hF;
  { const grip = bPt(b, .02, .04);
    hF = mix2(swingF, toW(add(w.hip, [96, -118])), w.kn);
    const come = eio(seg(t, T_GRAB + .05, T_UP));
    hF = mix2(hF, grip, come);
    if (t >= T_UP) hF = grip;
    const toNote = eio(seg(t, T_DOWN, T_DOWN + .28));
    if (t >= T_DOWN) hF = mix2(bPt(bottleAt(T_DOWN), .02, .04), nP(-.02, .58), toNote);
    if (t >= T_DOWN + .28) hF = nP(-.02 + .12 * low, .58); }
  return { w, b, N, nrot, crop, nP, cork, tube, hN, hF, hNl: toL(hN), hFl: toL(hF), low, Xw: toW([w.X, GY])[0] };
}

// one loaded brush stroke from a to b: round ends, optional taper (narrow at a) and bend, so the marks follow the form
function B(S, a, b, wid, c, c2, seed, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  S.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ang: Math.atan2(dy, dx), len: Math.hypot(dx, dy) + wid * (o.cap ?? .8), wid, c, c2: c2 || c, seed, type: BRUSH, alpha: o.alpha ?? 1, hgt: o.hgt ?? 1, bend: o.bend ?? 0, skew: 0, taper: o.taper ?? 0, app: 0 });
}
const dirOf = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];

function drawWoman(S, st, t) {
  const w = st.w, sd = 100, kn = w.kn;
  const up = R([0, -1], w.lean), fw = R([1, 0], w.lean);
  const tb = (u, v) => add(w.hip, [fw[0] * u + up[0] * v, fw[1] * u + up[1] * v]);
  const shF = add(w.sh, [8, 4]), shN = add(w.sh, [-4, 6]);
  const aF = ik(shF, st.hFl, 94, 90, 1), aN = ik(shN, st.hNl, 94, 90, 1);
  // far arm: sleeve rounding over the elbow, narrowing to the wrist
  { const fd = dirOf(aF.j, aF.e);
    B(S, shF, aF.j, 36, C.coatD, C.coatM, sd + 1, { cap: .7 });
    B(S, along(aF.e, fd, -5), aF.j, 33, C.coatD, C.coatM, sd + 2, { taper: .26, cap: .6 });
    B(S, along(aF.e, fd, -2), along(aF.e, fd, 9), 20, C.skinM, mixc(C.skinM, C.skinD, .5), sd + 3, { cap: 1 });
    B(S, along(aF.e, fd, 9), along(aF.e, fd, 16), 12, C.skinM, mixc(C.skinM, C.skinD, .5), sd + 4, { cap: .9 }); }
  // lower legs and boots (far first)
  w.legs.forEach((l, i) => {
    const c = i ? C.leg : mixc(C.leg, C.coatD, .3), q = sd + 10 + i * 5;
    const kneel = kn > .5 && i === 1, up_ = dirOf(l.foot, l.knee);
    B(S, along(l.foot, up_, 10), l.knee, 37, c, C.leg, q, { taper: .3, cap: .5, bend: kneel ? 0 : .05 });      // shin, slim at the ankle
    const heel = add(l.foot, kneel ? [8, 4] : [-11, -1]), toe = kneel ? add(l.foot, [-34, 6]) : add(l.foot, [37, 1]);
    B(S, along(l.foot, up_, 26), along(l.foot, up_, 3), 27, C.boot, C.boot, q + 1, { cap: .5 });                 // boot shaft
    B(S, heel, toe, 22, C.boot, mixc(C.boot, C.bootL, .3), q + 2, { cap: .9, taper: .1 });                       // foot, round toe
    B(S, add(mix2(heel, toe, .55), [0, -6]), add(toe, kneel ? [5, -5] : [-6, -5]), 6, C.bootL, C.bootL, q + 3, { alpha: .6, cap: 1, bend: kneel ? .3 : -.3 });
  });
  // coat skirt: falls from the hips over the thighs to a soft hem
  const drop = lerp(46, 16, kn), hems = w.legs.map(l => add(l.knee, [0, drop]));
  { const hm = mix2(hems[0], hems[1], .5), gap = Math.hypot(hems[0][0] - hems[1][0], hems[0][1] - hems[1][1]);
    B(S, add(w.hip, [0, 10]), mix2(hm, w.hip, .6 * kn), clamp(gap * .9, 52, 90) * (1 - .4 * kn), C.coatD, C.coatM, sd + 19, { cap: .6, taper: .1 });  // the drape between her legs
    w.legs.forEach((l, i) => {
      B(S, l.hip, l.knee, i ? 72 : 64, i ? C.coatM : C.coatD, i ? C.coatL : C.coatM, sd + 20 + i, { cap: .7, taper: .08 });
      B(S, l.knee, hems[i], i ? 66 : 58, i ? C.coatM : C.coatD, C.coatD, sd + 22 + i, { cap: .8 });
    });
    const front = hems[0][0] > hems[1][0] ? 0 : 1;
    if (kn < .98) B(S, hems[1 - front], hems[front], 30, C.coatD, C.coatM, sd + 24, { cap: 1, bend: -.12 * (1 - kn), alpha: .95 * (1 - kn) });   // hem edge, heavy cloth
    B(S, mix2(w.legs[1].hip, w.legs[1].knee, .12), mix2(w.legs[1].knee, hems[1], .6), 22, C.coatL, C.coatM, sd + 25, { alpha: .7, bend: .06, cap: .8 });   // a fold catching light
  }
  if (kn > .05) B(S, tb(-14, 6), [w.hip[0] - 46, GY - 14], 56 * kn, C.coatD, C.coatM, sd + 26, { cap: .8, bend: .1, alpha: Math.min(1, kn * 2) });   // kneeling, the coat tail folds onto the sand behind her
  // scarf tail streaming behind in the sea breeze
  const windy = .5 + .5 * Math.sin(t * .7) + .35 * ss(seg(t, T_LOOK, T_LOOK + .8));
  let p = add(w.neck, R([-20, 10], w.lean));
  for (let i = 0; i < 7; i++) { const u = i / 6; const a = 2.25 + .35 * windy - u * .25 + .26 * Math.sin(t * 2.6 - u * 3.4) * (.3 + u) - w.walk * .25; const q = add(p, [Math.cos(a) * 30, Math.sin(a) * 30]);
    B(S, p, q, 31 - i * 2.1, i % 3 === 1 ? C.redD : C.red, i % 2 ? C.redL : C.red, sd + 30 + i, { cap: .75, hgt: 1.3, bend: (i % 2 ? .12 : -.1) }); p = q; }
  for (let i = -1; i <= 1; i++) K(S, add(p, R([-4, i * 5], 2.3)), add(p, R([17, i * 8], 2.3)), 4.5, C.red, C.redL, sd + 38 + i, { type: LINE });
  // torso: a rounded back, the coat hanging from the shoulders
  B(S, tb(-19, -12), tb(-20, 144), 50, C.coatD, C.coatD, sd + 40, { bend: -.2, cap: .7 });          // the back, bowed
  B(S, tb(2, -22), tb(2, 154), 60, C.coatM, C.coatD, sd + 41, { cap: .6 });
  B(S, tb(22, -8), tb(19, 144), 42, C.coatL, C.coatM, sd + 42, { bend: .12, cap: .7 });              // the lit front
  B(S, tb(-30, 92), tb(-10, 164), 30, C.coatD, C.coatM, sd + 45, { bend: -.3, cap: .8 });            // round of the upper back
  B(S, tb(-22, 150), tb(22, 148), 44, C.coatM, C.coatL, sd + 44, { bend: lerp(-.3, -.3, 0), cap: .8 });   // over the shoulders
  B(S, tb(37, 62), tb(33, 138), 6, C.rim, C.rim, sd + 43, { hgt: 1.4, alpha: .85, bend: .16, cap: 1 });   // sun on her front edge
  for (let i = 0; i < 3; i++) D_(S, tb(27 - i, 38 + i * 34), 8, 8, 0, C.coatD, C.coatD, sd + 46 + i, { alpha: .8 });   // buttons
  // head: neck, hair mass, then the face in planes
  const Hd = v => add(w.headC, R(v, w.ha)), H = (a, b, wid, c, c2, s, o) => B(S, Hd(a), Hd(b), wid, c, c2, s, o);
  const HL = (a, b, wid, c, s, o) => K(S, Hd(a), Hd(b), wid, c, c, s, { type: LINE, over: 1, ...o });
  B(S, Hd([-6, 24]), add(w.neck, R([0, 4], w.lean)), 36, C.skinD, C.skinM, sd + 49, { cap: .4 });    // neck
  const skin = mixc(C.skinM, C.skinL, .55), hairS = mixc(C.hairM, C.hairD, .5);
  D_(S, Hd([-41, -10]), 36, 34, w.ha, C.hairM, C.hairD, sd + 50, { hgt: 1.5 });                      // bun
  D_(S, Hd([-8, -10]), 76, 64, w.ha, C.hairM, hairS, sd + 51, { hgt: 1.2 });                         // skull
  D_(S, Hd([9, 5]), 54, 72, w.ha + .1, C.skinM, mixc(C.skinM, C.skinL, .2), sd + 52);                                      // face
  H([-8, 15], [16, 33], 13, C.skinD, C.skinM, sd + 54, { alpha: .7, bend: .15, cap: .8 });           // jaw, in shadow
  H([3, 0], [15, 23], 30, C.skinM, skin, sd + 53, { bend: -.2, cap: .8 });                           // cheek
  H([12, -6], [24, 16], 20, skin, C.skinL, sd + 153, { bend: -.2, cap: .9 });                        // the lit front of the cheek
  H([23, -27], [26, -13], 18, C.skinL, skin, sd + 55, { bend: -.35, cap: .9 });                       // brow bone and forehead, lit
  H([4, -24], [20, -22], 14, skin, C.skinM, sd + 155, { cap: .9, bend: .15 });                       // temple
  D_(S, Hd([13, 9]), 17, 11, w.ha + .5, mixc(C.skinM, C.redL, .32), C.skinM, sd + 56, { alpha: .4 });   // a flush on the cheekbone
  H([18, 28], [28.5, 31], 16, C.skinM, skin, sd + 57, { cap: 1 });
  H([0, 30], [18, 37], 9, C.skinD, C.skinM, sd + 157, { alpha: .6, cap: 1 });                         // under the jaw                                     // chin
  H([29, -6], [40, 6.5], 13, C.skinL, skin, sd + 58, { taper: .6, cap: .9, bend: .06 });
  H([38, 13.5], [33, 14], 3.5, C.skinD, C.skinD, sd + 59, { alpha: .6, cap: 1 });                        // under the nose
  H([32, 16], [33, 20], 9, skin, C.skinL, sd + 60, { cap: 1 });                                      // upper lip
  H([17, -9], [28, -8], 8, C.skinD, C.skinM, sd + 61, { alpha: .45, cap: 1 });                       // eye socket
  const smile = ss(seg(t, 14.5, 15.2));
  HL([17, -6], [27.5, -5], 3.1, C.leg, sd + 62, { bend: .45 - 1.1 * smile });                         // eye, lid lowered
  HL([26, -5.5], [30, -3], 1.6, C.leg, sd + 162, { alpha: .8 });                                     // lashes
  HL([13, -7], [7, -10], 2, C.skinD, sd + 63, { alpha: .8 }); HL([13, -4], [7, -2], 2, C.skinD, sd + 64, { alpha: .8 });   // crow's feet
  H([17, -15.5], [29, -14], 3.6, C.hairD, C.hairM, sd + 65, { bend: .3, cap: 1 });                    // brow
  HL([30, 12], [24, 21], 2.2, C.skinD, sd + 66, { bend: -.3, alpha: .7 });                           // smile line
  K(S, Hd([22, 23 - 2 * smile]), Hd([34, 22 - 3 * smile]), 3.4, C.skinD, C.redD, sd + 67, { type: LINE, over: 1, bend: .12 + .5 * smile });   // mouth
  H([27, 26], [32, 25.5], 5, mixc(C.skinM, C.red, .22), C.skinM, sd + 68, { alpha: .85, cap: 1 });        // lower lip
  H([-9, -3], [-9, 8], 12, C.skinD, C.skinM, sd + 69, { cap: 1, bend: -.3 });                        // ear
  HL([-8, -2], [-9, 7], 2.2, C.skinD, sd + 90, { bend: .6 });
  H([-26, -2], [-29, 17], 24, C.hairM, C.hairD, sd + 91, { bend: -.2, hgt: 1.3, cap: .8 });          // hair at the nape
  H([-2, -15], [-37, -4], 20, C.hairM, hairS, sd + 92, { bend: .2, hgt: 1.3, cap: .8 });             // swept back over the ear
  H([12, -27], [-37, -19], 20, C.hairL, C.hairM, sd + 93, { bend: .2, hgt: 1.4, cap: .8 });
  H([22, -34], [-30, -32], 21, C.hairL, C.hairM, sd + 94, { bend: .3, hgt: 1.5, cap: .8 });          // crown, lit
  H([-30, -21], [-53, -8], 12, C.hairL, C.hairM, sd + 96, { bend: .7, hgt: 1.5, cap: .9 });          // the bun, coiled
  H([-52, -3], [-34, 2], 11, C.hairD, C.hairM, sd + 97, { bend: .6, hgt: 1.3, cap: .9 });
  for (let i = 0; i < 6; i++) { const y0 = -36 + i * 5.2, x0 = 20 - i * 4.5;                          // strands combed back to the bun
    H([x0, y0], [-33, -27 + i * 4.4], 3.2, i % 2 ? C.hairD : hairS, C.hairM, sd + 170 + i, { bend: .24 - i * .02, alpha: .55, cap: 1, hgt: 1.2 }); }
  HL([-34, 16], [-44, 26], 2.2, C.hairL, sd + 98); HL([-30, 20], [-36, 31], 2, C.hairM, sd + 99);    // loose wisps at the nape
  HL([20, -36], [8, -45], 2, C.hairL, sd + 199, { bend: .4 });
  // scarf round the neck + the knot and its short end on her chest
  const nk = v => add(w.neck, R(v, w.lean));
  B(S, nk([-27, 3]), nk([24, 12]), 32, C.red, C.redL, sd + 70, { cap: .7, hgt: 1.5, bend: .16 });
  B(S, nk([-24, 18]), nk([26, 24]), 24, C.redD, C.red, sd + 71, { cap: .7, hgt: 1.4, bend: -.14 });
  B(S, nk([22, 80]), nk([26, 32]), 23, C.red, C.redD, sd + 73, { cap: .6, hgt: 1.4, taper: .1 });
  B(S, nk([36, 68]), nk([34, 32]), 12, C.redL, C.red, sd + 74, { cap: .8, hgt: 1.5 });
  D_(S, nk([26, 26]), 26, 23, .4, C.redL, C.red, sd + 72, { hgt: 1.7 });
  for (let i = -1; i <= 1; i++) K(S, nk([22 + i * 7, 86]), nk([22 + i * 9, 99]), 3.6, C.red, C.redL, sd + 76 + i, { type: LINE, over: 1 });
  return () => {        // near arm, drawn after the props it holds
    const fd = dirOf(aN.j, aN.e);
    B(S, shN, aN.j, 41, C.coatM, C.coatL, sd + 80, { cap: .75 });
    B(S, along(aN.e, fd, -5), aN.j, 38, C.coatM, C.coatL, sd + 81, { taper: .26, cap: .6 });
    B(S, add(shN, [4, -8]), mix2(shN, aN.j, .8), 14, C.coatL, C.coatM, sd + 85, { alpha: .6, cap: .9 });    // light along the top of the sleeve
    B(S, mix2(aN.j, aN.e, .84), along(aN.e, fd, -1), 31, C.coatL, C.rim, sd + 82, { cap: .35, alpha: .9 });   // cuff catching the sun
    const hs = mixc(C.skinL, C.skinM, .45);
    B(S, add(aN.e, [-5, -2]), add(aN.e, [10, 3]), 23, C.skinL, hs, sd + 83, { cap: 1 });                     // back of the hand
    B(S, add(aN.e, [9, 3]), add(aN.e, [16, 6]), 13, C.skinL, hs, sd + 86, { cap: .9 });                      // knuckles
    for (let i = 0; i < 3; i++) K(S, add(aN.e, [9 + i * 1.5, -3 + i * 5]), add(aN.e, [19 + i * .5, 0 + i * 5]), 1.6, C.skinD, C.skinD, sd + 87 + i, { type: LINE, over: 1, alpha: .5 });
    B(S, add(aN.e, [0, -8]), add(aN.e, [14, -2]), 9, C.skinL, hs, sd + 84, { cap: .9 });                // thumb
  };
}

// ——— build ———
export async function setup(canvas) {
  const ss_ = +(Q.get('ss') || 2);
  const E = new Impasto(canvas, { W, H, ss: ss_ });
  const { ref, strokes } = buildWorld();
  const GROUND = [.5, .42, .34];
  const batch = E.batch(strokes.data().slice());
  const under = E.texture(ref.ctx.canvas, 1.5);
  const PS = +(Q.get('ps') || 2);
  const PLATE = E.bakePlate(W, H, PS, GROUND, P => { E.under(under, W, H, { cam: P.cam, grey: 0 }); E.draw(batch, { cam: P.cam, grey: 0, t: 0, run: 1 }); });

  // the child's handwriting: crayon wax on the note (a deliberate style break inside the oil painting)
  const NOTE = buildNote({ unit: 9.3, pitch: 2.45, seed: 3 });
  const NS = 7, noteCv = document.createElement('canvas'); noteCv.width = NW * NS; noteCv.height = NH * NS;
  { const g = noteCv.getContext('2d'); const ox = (NW - NOTE.width) / 2 + 1, oy = (NH - NOTE.height) / 2 - 2; g.lineCap = 'round'; g.lineJoin = 'round';
    const rr = (() => { let s = 77; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    for (const pass of [0, 1]) for (const s of NOTE.strokes) {
      g.strokeStyle = pass ? 'rgba(52,96,178,.55)' : 'rgba(36,70,150,.95)'; g.lineWidth = (pass ? 1.2 : 2.15) * NS;
      g.beginPath(); const jx = pass ? (rr() - .5) * 3 : 0, jy = pass ? (rr() - .5) * 3 : 0;
      if (s.dot) { g.arc((s.pts[0][0] + ox) * NS, (s.pts[0][1] + oy) * NS, .5 * NS, 0, 7); } else s.pts.forEach(([x, y], i) => { const X = (x + ox) * NS + jx, Y = (y + oy) * NS + jy; i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.stroke();
    }
    // wax only catches the tooth of the paper: speckle the marks
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26000; i++) { const x = rr() * noteCv.width, y = rr() * noteCv.height, r = .6 + rr() * 2.1; g.globalAlpha = .35 + rr() * .6; g.beginPath(); g.ellipse(x, y, r * (1 + rr() * 2), r, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  const noteTex = E.texture(noteCv, 0);

  // lyric captions: serif italics on a band laid in with the knife
  await document.fonts.load('italic 64px "IM Fell English"'); await document.fonts.ready;
  const caps = CAPS.map((c, i) => { const cv = document.createElement('canvas'), g = cv.getContext('2d'); const fs = 66, f = `italic ${fs * 2}px "IM Fell English"`; g.font = f; const tw = Math.ceil(g.measureText(c.text).width); cv.width = tw + 40; cv.height = fs * 2 * 1.5; const g2 = cv.getContext('2d'); g2.font = f; g2.textBaseline = 'alphabetic'; g2.fillStyle = '#fff2d6'; g2.fillText(c.text, 20, fs * 2 * 1.08); return { ...c, tex: E.texture(cv, 0), w: cv.width / 2, h: cv.height / 2, i }; });

  // ——— camera ———
  const lz = Math.log;
  const closeC = [N0[0] - 45, N0[1] - 22], ZN = 3.1;
  const camT = track([[0, [B0[0], B0[1] - (MATCH.y - 540) / Z0, lz(Z0)]], [.125, [B0[0], B0[1] - (MATCH.y - 540) / Z0, lz(Z0)]], [2.5, [960, 540, 0]], [4.5, [985, 540, lz(1.12)]], [5.95, [closeC[0], closeC[1], lz(ZN)]], [9.0, [closeC[0] + 3, closeC[1] + 2, lz(ZN * 1.04)]], [12.6, [966, 506, lz(1.2)]], [DUR, [974, 498, lz(1.26)]]]);
  const camAt = t => { const v = camT(t); return { x: v[0], y: v[1], zoom: Math.exp(v[2]), rot: 0 }; };

  const S = new Strokes(2048), SB = new Strokes(64);
  const scr = { x: W / 2, y: H / 2, zoom: 1, rot: 0 };

  function sea(t, cam) {
    S.clear();
    // sun glitter: stacks of short horizontal knife dabs that wink
    for (let i = 0; i < 230; i++) {
      const y = HOR + 5 + Math.pow(hash(i * 1.37), 1.7) * 640, sp = 10 + (y - HOR) * .36, x = SUN[0] + (hash(i * 5.11) - .5) * 2 * sp * (.4 + .6 * hash(i * 9.7));
      if (x < shoreAt(y) + 14) continue;
      const tw = Math.sin(t * (1.3 + hash(i * 3.3) * 2.6) + hash(i * 7.7) * 6.283), a = clamp(tw * 1.4 + .15);
      if (a <= .02) continue;
      const len = (9 + (y - HOR) * .085) * (.6 + hash(i * 2.1)), wid = 2.6 + (y - HOR) * .014;
      S.push({ x: x + Math.sin(t * .6 + i) * 3, y, ang: (hash(i) - .5) * .08, len, wid, c: C.glint, c2: C.glintD, seed: 500 + i, type: KNIFE, alpha: a * .95, hgt: 1.5 });
    }
    D_(S, SUN, 108, 104, 0, hex('#fff3c2'), hex('#ffe29a'), 480, { hgt: 1.5 }); D_(S, SUN, 70, 66, .5, hex('#fffdf2'), hex('#fff3c2'), 481, { hgt: 1.8 });
    // a slow swell: long soft strokes sliding along the water
    for (let i = 0; i < 26; i++) {
      const y = HOR + 30 + hash(i * 4.9) * 600, sx = shoreAt(y), span = W + 300 - sx, x = sx + 40 + ((hash(i * 8.3) * span + t * (10 + hash(i) * 16)) % span);
      const a = .22 + .2 * Math.sin(t * .9 + i * 1.9);
      S.push({ x, y, ang: 0, len: 110 + hash(i * 2.7) * 150, wid: 5 + (y - HOR) * .02, c: i % 2 ? hex('#a9c7cf') : hex('#1f4664'), c2: hex('#6f97a8'), seed: 800 + i, type: KNIFE, alpha: a, hgt: .8 });
    }
    // the wash: a thin sheet of water sliding up the wet sand and back, edged with foam
    for (let i = 4; i < shore.length - 1; i += 2) {
      const [x, y] = shore[i], [x2, y2] = shore[i + 1], ang = Math.atan2(y2 - y, x2 - x);
      const A = 16 + 22 * Math.sin(t * 1.12 - i * .045 + .9) + 9 * Math.sin(t * .63 + i * .11);
      const reach = Math.max(2, A);
      S.push({ x: x - reach * .5, y: y + reach * .06, ang: ang, len: 34, wid: reach + 10, c: C.sheet, c2: hex('#c8b8ae'), seed: 900 + i, type: KNIFE, alpha: .42, hgt: .5 });
      if (hash(i * 1.7) > .2) S.push({ x: x - reach + (hash(i * 4.1) - .5) * 8, y: y + reach * .12 + (hash(i * 6.3) - .5) * 5, ang: ang + (hash(i) - .5) * .5, len: 12 + hash(i * 3) * 34, wid: 3.5 + hash(i * 5) * 5.5, c: C.foam, c2: C.foamD, seed: 1000 + i, type: KNIFE, alpha: .55 + .4 * hash(i * 8.8), hgt: 1.6 });
      if (hash(i * 2.9) > .55) S.push({ x: x - reach - 7 - hash(i) * 6, y: y + reach * .12 + 4, ang: 0, len: 6, wid: 5, c: C.foam, c2: C.foamD, seed: 1050 + i, type: DAB, alpha: .7, hgt: 1.4 });
      if (i % 4 === 0) S.push({ x: x - reach * .45 + 6, y: y + 2, ang: ang, len: 20, wid: 4, c: C.foam, c2: C.foamD, seed: 1100 + i, type: KNIFE, alpha: .6, hgt: 1.2 });
    }
    // the lighthouse lamp turns
    const lamp = Math.pow(.5 + .5 * Math.sin(t * 1.6 - 1), 6);
    S.push({ x: LH[0] + 2, y: LH[1] - 226 - 26, ang: 0, len: 22 + 40 * lamp, wid: 14 + 8 * lamp, c: hex('#fff6c8'), c2: hex('#ffd98a'), seed: 1200, type: DAB, alpha: .35 + .65 * lamp, hgt: 1.6 });
    // gulls
    for (const [x0, y0, vx, k, sd] of [[1210, 232, 16, 1, 1], [1330, 180, 12, .8, 2], [1680, 250, -11, .9, 3], [760, 205, 9, .7, 4]]) {
      const x = x0 + vx * t, y = y0 + Math.sin(t * 1.1 + sd) * 7, fl = Math.sin(t * 5.2 + sd * 2) * .5;
      for (const sg of [-1, 1]) K(S, [x, y], [x + sg * 17 * k, y - (5 + 9 * fl) * k], 4.2 * k, C.gull, C.gull, 1300 + sd * 2 + sg, { type: KNIFE, over: 1 });
    }
    E.drawNow(S.data(), { cam, grey: 0, run: 0, t });
  }

  function captions(t) {
    for (const c of caps) {
      if (t < c.a || t > c.b + .35) continue;
      const out = 1 - ss(seg(t, c.b, c.b + .3));
      const bw = c.w + 110, x0 = W / 2 - bw / 2, y = 934;
      SB.clear();
      for (let i = 0; i < 3; i++) SB.push({ x: W / 2 + (i - 1) * 9, y: y - 30 + i * 30, ang: (i - 1) * .006, len: bw * (1 - .03 * (i % 2)), wid: 44, c: i === 1 ? C.band : C.bandL, c2: C.band, seed: 60 + i + c.i * 7, type: KNIFE, alpha: .86 * out, hgt: .9, app: i * .07, skew: .5 });
      E.drawNow(SB.data(), { cam: scr, grey: 0, run: .35, t, appear: c.a, appDur: .4 });
      const ta = ss(seg(t, c.a + .22, c.a + .6)) * out;
      if (ta > .01) E.under(c.tex, c.w, c.h, { cam: scr, grey: 0, alpha: ta, M: [1, 0, 0, 1, W / 2 - c.w / 2, y - c.h / 2 - 4], crop: seg(t, c.a + .2, c.a + .75) * 1.05, hgt: .5 });
    }
  }

  return function frame(t) {
    t = clamp(t, 0, DUR);
    const cam = camAt(t);
    const st = stageAt(t);
    E.begin(GROUND);
    E.drawPlate(PLATE, cam, Math.pow(cam.zoom, .8));
    sea(t, cam);
    const o = { cam, grey: 0, run: 0, t };
    // her long evening shadow, and the footprints she leaves
    S.clear();
    for (let i = -4; i < 4; i++) { const fx = toW([X0 + i * 104 + 24, 0])[0], fy = GY + 8 + (i % 2 ? 12 : -4); if (fx > st.Xw - 40) continue; D_(S, [fx, fy], 40, 15, -.1, C.shadow, hex('#6a4a58'), 40 + i, { alpha: .5, hgt: .4 }); }
    const shA = .42 * (1 - .25 * st.w.walk);
    S.push({ x: st.Xw + 20 - lerp(470, 330, st.w.kn) / 2, y: GY + 27, ang: Math.atan2(-34, lerp(470, 330, st.w.kn) + 40), len: lerp(470, 330, st.w.kn) + 60, wid: lerp(78, 110, st.w.kn), c: C.shadow, c2: hex('#5d4560'), seed: 30, type: BRUSH, alpha: shA, hgt: .4, taper: .45 });
    if (st.b.y > 700) { const sb = st.b; K(S, [sb.x + 40, sb.y + 26], [sb.x - 150, sb.y + 40], 22, C.shadow, hex('#5d4560'), 31, { alpha: .45, hgt: .4, over: 1 }); }
    E.drawNow(S.data(), o);
    // the bottle while it lies on the sand (before she lifts it / after she sets it down) sits behind her arms
    const bottleFirst = t < T_GRAB || t >= T_DOWN;
    const doBottle = () => { const M = drawBottle(S, st.b, { note: t < T_OUT0 + .1, cork: false }); E.drawNow(S.data(), { ...o, M }); if (st.cork) { S.clear(); K(S, add(st.cork.p, R([-4, 0], st.cork.a)), add(st.cork.p, R([4, 0], st.cork.a)), 12, C.cork, C.corkD, 314, { over: 1, hgt: 1.3 }); E.drawNow(S.data(), o); } };
    if (bottleFirst) doBottle();
    S.clear();
    const nearArm = drawWoman(S, st, t);
    E.drawNow(S.data(), { ...o, M: MW });
    if (!bottleFirst) doBottle();
    // the note
    if (st.tube) { S.clear(); K(S, add(st.tube.p, R([-27, 0], st.tube.a)), add(st.tube.p, R([27, 0], st.tube.a)), 19, C.paper, C.paperD, 320, { over: 1 }); if (t < T_OUT1 + .25) K(S, add(st.tube.p, R([-2, -10], st.tube.a)), add(st.tube.p, R([-2, 10], st.tube.a)), 5.5, C.red, C.redL, 321, { over: 1, hgt: 1.5 }); E.drawNow(S.data(), o); }
    if (t >= T_UNR0) {
      S.clear(); const cw = st.crop;
      for (let i = 0; i < 3; i++) K(S, st.nP(0, (i + .5) / 3), st.nP(cw, (i + .5) / 3), NH / 3 * 1.16, i === 1 ? C.paper : hex('#f1e5c6'), C.paper, 330 + i, { over: 1.0, hgt: .45, pad: 4 });
      K(S, st.nP(0, 0), st.nP(0, 1), 7, C.paperD, C.paper, 334, { over: 1, hgt: .7 });
      if (cw < .99) K(S, st.nP(cw, -.04), st.nP(cw, 1.04), 17, C.paperD, C.paper, 335, { over: 1, hgt: 1.2 }); else K(S, st.nP(1, 0), st.nP(1, 1), 8, C.paper, C.paperD, 336, { over: 1, hgt: .9 });
      E.drawNow(S.data(), o);
      const c = Math.cos(st.nrot), s = Math.sin(st.nrot), o0 = st.nP(0, 0);
      E.under(noteTex, NW, NH, { cam, grey: 0, M: [c, s, -s, c, o0[0], o0[1]], crop: cw, hgt: .5 });
      // the red thread, kept between her fingers
      S.clear(); let p = st.nP(-.03, .7);
      for (let i = 0; i < 6; i++) { const a = 1.75 + .35 * Math.sin(t * 1.7 - i * .8) + i * .05; const q = add(p, [Math.cos(a) * 11, Math.sin(a) * 11]); K(S, p, q, 3.4, C.red, C.redL, 340 + i, { over: 1.15, hgt: 1.4 }); p = q; }
      E.drawNow(S.data(), o);
    }
    // far hand's thumb over the paper edge, then the near arm in front of everything she holds
    S.clear();
    if (t >= T_DOWN + .28) { const h = st.hF; S.push({ x: h[0] + 7, y: h[1] - 2, ang: .2, len: 22, wid: 14, c: C.skinM, c2: mixc(C.skinM, C.skinL, .5), seed: 350, type: BRUSH, alpha: 1, hgt: 1 }); E.drawNow(S.data(), o); }
    S.clear(); nearArm();
    E.drawNow(S.data(), { ...o, M: MW });
    captions(t);
    const rake = Math.exp(-((t - 14.75) ** 2) / .5);     // the light drops to a grazing angle as she recognises it
    E.finish({ light: [.62, -.4, .62 - .3 * rake], norm: 3.0, amb: .8, dif: .3 + .06 * rake, spec: .17 + .1 * rake, expo: 1.02 + .05 * rake, sat: 1.06, vig: .24, contrast: 1.04, ground: GROUND, lightCol: [1, .93, .8] });
  };
}
