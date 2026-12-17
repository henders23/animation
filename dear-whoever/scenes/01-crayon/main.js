// DEAR WHOEVER · scene 01 · crayon picture book. 1966: the girl writes the note, corks it, throws it.
import { makeComp } from './gl.js';
import * as C from './crayon.js';
import { group, clearGroup, part, tube, curve, erase } from './rig.js';
import { bottleShape, place, MATCH } from './bottle.js';
import { buildNote, penAt } from './hand.js';
import { clamp, lerp, seg, ss, eio, eo, ei, hash, track } from '/core/lib.js';

const DUR = 305 / 24;
const comp = makeComp(document.getElementById('gl'));
const { CAM, BOIL } = C;

// ——— the crayon box (12 + white) ———
const INK = '#2d3263', RED = '#d8372c', SAND = '#e3bf7c', TEAL = '#2b95a5', TURQ = '#84cbd2', LEMON = '#f6cf45', ORANGE = '#ee8a3c',
  PINK = '#ee8ea4', PEACH = '#f2c09a', BROWN = '#49302a', BLUE = '#2b4f9e', GREEN = '#6aa35a';

// ——— the place (shared with scene 13): horizon 400, lighthouse x=300, sun over the water at right ———
const HOR = 400, SUN = [1480, 300], LH = [300, 344];
const SHORE = [[455, 402], [600, 440], [800, 515], [980, 610], [1120, 720], [1260, 850], [1360, 970], [1440, 1090]];
const shore = C.smooth(SHORE, 8, false);

// ——— the note ———
const NOTE = buildNote({ unit: 9.5, pitch: 2.45, seed: 3 });
const N0 = [770, 612], NROT = -0.045;
const nW = p => { const c = Math.cos(NROT), s = Math.sin(NROT); return [N0[0] + p[0] * c - p[1] * s, N0[1] + p[0] * s + p[1] * c]; };
const notePoly = (() => { const w = NOTE.width, h = NOTE.height; return [[-13, -6], [w * .5, -9], [w + 11, -7], [w + 13, h * .5], [w + 10, h + 13], [w * .5, h + 15], [-11, h + 12], [-14, h * .5]].map(nW); })();
const noteC = nW([NOTE.width / 2, NOTE.height / 2]);
const TW0 = 1.0, TW1 = 7.85;
const rollFrac = t => { const tq = Math.floor(t * 12 + 1e-6) / 12; return tq < 8.0 ? 0 : .12 + .7 * seg(tq, 8.0, 8.25); };
const rollRest = fr => { const w = NOTE.width, h = NOTE.height, x = fr * w; return [[x, -8], [w + 11, -7], [w + 13, h * .5], [w + 10, h + 13], [x, h + 14]].map(nW); };                    // writing window
const wu = t => clamp((t - TW0) / (TW1 - TW0));

// ——— timeline ———
const T_R0 = 8.0, T_ROLL = 8.3, T_THREAD0 = 8.42, T_TIE = 8.72, T_BOTTLE = 8.9, T_SLAM = 9.1, T_REL = 10.46, T_HOLD = DUR - 0.125;
export const EV = [{ t: 1.0, type: 'paper' }, { t: 8.05, type: 'paper' }, { t: 9.1, type: 'thump' }, { t: 10.42, type: 'whoosh' }, { t: 12.3, type: 'chime' }];

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const R = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const mix2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

// ——— poses (facing right). Offsets: hip and legs from the ground point, arms from the shoulder ———
const GX = 505, GY = 1000, K = 1.6;
const toL = p => [GX + (p[0] - GX) / K, GY + (p[1] - GY) / K], toW = p => [GX + (p[0] - GX) * K, GY + (p[1] - GY) * K];
const POSE = {
  K1: { g: [0, 0], hip: [-10, -40], lean: .5, head: .25, aF: { e: [60, -20], h: [120, -160] }, aB: { e: [44, 16], h: [96, -52] }, lF: { k: [50, -6], f: [-50, -8] }, lB: { k: [38, -9], f: [-60, -11] }, sc: [2.05, 8], hem: 30, mouth: 0 },
  K2: { g: [0, 0], hip: [-8, -46], lean: .1, head: .2, aF: { e: [40, 40], h: [96, 14] }, aB: { e: [26, 46], h: [50, 30] }, lF: { k: [50, -6], f: [-50, -8] }, lB: { k: [38, -9], f: [-60, -11] }, sc: [1.9, 8], hem: 30, mouth: 1 },
  K3a: { g: [0, 0], hip: [-8, -46], lean: .06, head: .12, aF: { e: [60, -14], h: [92, -76] }, aB: { e: [40, 50], h: [88, 52] }, lF: { k: [50, -6], f: [-50, -8] }, lB: { k: [38, -9], f: [-60, -11] }, sc: [1.9, 8], hem: 30, mouth: 1 },
  K3b: { g: [0, 0], hip: [-8, -42], lean: .14, head: .2, aF: { e: [50, 8], h: [84, -22] }, aB: { e: [38, 52], h: [80, 56] }, lF: { k: [50, -6], f: [-50, -8] }, lB: { k: [38, -9], f: [-60, -11] }, sc: [1.75, 14], hem: 30, mouth: 2 },
  S1: { g: [20, 0], hip: [0, -112], lean: 0, head: -.05, aF: { e: [30, 44], h: [54, 26] }, aB: { e: [14, 46], h: [34, 34] }, lF: { k: [12, -56], f: [14, 0] }, lB: { k: [-10, -56], f: [-12, 0] }, sc: [1.75, 10], hem: 46, mouth: 1 },
  S2: { g: [20, 0], hip: [-30, -100], lean: -.4, head: -.12, aF: { e: [-50, -20], h: [-84, -70] }, aB: { e: [44, -10], h: [88, -28] }, lF: { k: [50, -74], f: [64, -30] }, lB: { k: [-26, -52], f: [-30, 0] }, sc: [.9, 16], hem: 44, mouth: 2 },
  S3: { g: [20, 0], hip: [34, -104], lean: .44, head: -.2, aF: { e: [52, -52], h: [106, -84] }, aB: { e: [-34, 12], h: [-62, 34] }, lF: { k: [58, -50], f: [74, 0] }, lB: { k: [-6, -52], f: [-44, -4] }, sc: [3.0, 18], hem: 44, mouth: 3 },
  S4: { g: [20, 0], hip: [50, -98], lean: .72, head: -.42, aF: { e: [44, 24], h: [50, 70] }, aB: { e: [-44, -18], h: [-80, -46] }, lF: { k: [66, -48], f: [76, 0] }, lB: { k: [-16, -44], f: [-66, -46] }, sc: [3.9, 20], hem: 44, mouth: 3 },
  S5: { g: [40, 0], hip: [10, -116], lean: .06, head: -.22, aF: { e: [44, -36], h: [44, -92] }, aB: { e: [-16, 40], h: [-12, 78] }, lF: { k: [22, -58], f: [24, 0] }, lB: { k: [0, -58], f: [-4, 0] }, sc: [2.3, 12], hem: 46, mouth: 1 },
};
const KEYS = [[0, 'K1'], [T_ROLL - .02, 'K1'], [T_ROLL + .12, 'K2', eio], [T_BOTTLE - .14, 'K2'], [T_BOTTLE, 'K3a', eo], [T_SLAM - .1, 'K3a'], [T_SLAM, 'K3b', ei], [9.28, 'K3b'], [9.62, 'S1', eio], [9.68, 'S1'], [10.14, 'S2', eo], [10.3, 'S2'], [T_REL, 'S3', ei], [10.74, 'S4', eo], [11.05, 'S4'], [11.5, 'S5', eio], [99, 'S5']];
function lerpPose(a, b, k) {
  const o = {};
  for (const key in a) {
    const x = a[key], y = b[key];
    if (typeof x === 'number') o[key] = lerp(x, y, k);
    else if (Array.isArray(x)) o[key] = x.map((v, i) => lerp(v, y[i], k));
    else { o[key] = {}; for (const q in x) o[key][q] = x[q].map((v, i) => lerp(v, y[q][i], k)); }
  }
  return o;
}
function poseAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1]; const e = b[2] || (x => x);
  const k = e(seg(t, a[0], b[0]));
  const p = lerpPose(POSE[a[1]], POSE[b[1]], k);
  p.mouth = k < .5 ? POSE[a[1]].mouth : POSE[b[1]].mouth;
  return p;
}
// skeleton from a pose
function skel(p) {
  const g = [GX + p.g[0], GY + p.g[1]];
  const hip = add(g, p.hip), neck = add(hip, R([0, -100], p.lean)), sh = add(hip, R([0, -84], p.lean));
  const ha = p.lean * .6 + p.head, headC = add(neck, R([6, -46], ha));
  return { g, hip, neck, sh, ha, headC, handF: add(sh, p.aF.h), handB: add(sh, p.aB.h), elF: add(sh, p.aF.e), elB: add(sh, p.aB.e) };
}

// ——— bottle flight ———
const SK3 = skel(POSE.S3);
const K1HB = skel(POSE.K1).handB;
const P0 = toW(add(SK3.handF, [8, -8])), P1 = [1405, 338], PC = [1150, 40];
const LW = 150, LL = LW / K;                                   // bottle length in the wide drawing
function bottleFlight(t) {
  const x = seg(t, T_REL, T_HOLD), u = 1 - Math.pow(1 - x, 2.3);
  const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  return { x: a * P0[0] + b * PC[0] + c * P1[0], y: a * P0[1] + b * PC[1] + c * P1[1], ang: (-25 - Math.pow(1 - u, 1.6) * 755) * Math.PI / 180, u };
}
// ——— camera ———
const camClose = track([[0, [800, 628, 9.5]], [0.9, [800, 630, 9.2]], [3.0, [775, 668, 4.9]], [5.2, [770, 672, 4.6]], [7.75, [772, 674, 4.55]]]);
function camAt(t) {
  let c;
  if (t < 7.75) { const v = camClose(t); c = { x: v[0], y: v[1], s: v[2] }; }
  else {
    const k = eio(seg(t, 7.85, 8.75));            // close -> medium (the rolling, the thread, the cork)
    const k2 = eio(seg(t, 9.15, 10.0));           // medium -> wide as she stands: the whole beach
    const v = camClose(7.75);
    const mx = lerp(700, 960, k2), my = lerp(806, 540, k2), ms = Math.exp(lerp(Math.log(1.85), 0, k2)) * (1 + .03 * ss(seg(t, 10.0, 10.5)));
    c = { x: lerp(v[0], mx, Math.pow(k, 1.3)), y: lerp(v[1], my, Math.pow(k, 1.3)), s: Math.exp(lerp(Math.log(v[2]), Math.log(ms), k)) };
    if (t > T_REL) {
      const B = bottleFlight(t), sL = MATCH.L / LW;
      const kk = eio(seg(t, T_REL, 12.0));
      const s = Math.exp(lerp(Math.log(c.s), Math.log(sL), kk));
      const lx = B.x, ly = B.y - (MATCH.y - 540) / s;
      c = { x: lerp(c.x, lx, eo(seg(t, T_REL, 11.5))), y: lerp(c.y, ly, eo(seg(t, T_REL, 11.5))), s };
    }
  }
  return c;
}

// ——— layers ———
const bgF = C.layer(), bgL = C.layer(), G = group();
const P = (F, L, poly, fo, lo) => { erase(F, poly); erase(L, poly); if (fo) C.fill(F, poly, fo); if (lo) C.line(L, [...poly, poly[0], poly[1]], lo); };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// visible world box (to skip far-away work)
const vis = (x0, y0, x1, y1, m = 60) => { const hw = 960 / CAM.s + m, hh = 540 / CAM.s + m; return x1 > CAM.x - hw && x0 < CAM.x + hw && y1 > CAM.y - hh && y0 < CAM.y + hh; };

function drawWorld(t) {
  const st = Math.floor(t * 12 + 1e-6);
  const F = bgF, L = bgL;
  // sky: a light band of turquoise at the top, lots of bare paper
  C.fill(F, [[-40, -40], [1960, -40], [1960, 215], [1300, 250], [700, 205], [-40, 240]], { col: TURQ, p: .34, ang: .05, gap: 15, w: 15, seed: 11, boil: 0, over: 12 });
  // sea
  const seaPoly = [[455, HOR], [1960, HOR], [1960, 1120], [1440, 1120], ...shore.slice().reverse()];
  C.fill(F, seaPoly, { col: TEAL, p: .6, ang: .015, gap: 12, w: 13, seed: 21, boil: 0, over: 5 });
  C.fill(F, seaPoly, { col: TURQ, p: .34, ang: -.5, gap: 22, w: 12, seed: 23, boil: 0, over: 3 });
  // sun glitter on the water: lemon zig-zag under the sun
  for (let i = 0; i < 7; i++) {
    const y = HOR + 16 + i * 27, w = 26 + i * 15 + 10 * Math.sin(st * .9 + i * 1.7), x = SUN[0] + 8 * Math.sin(i * 2.1 + st * .5);
    if (!vis(x - w, y - 6, x + w, y + 6)) continue;
    erase(F, [[x - w, y - 5], [x + w, y - 5], [x + w, y + 5], [x - w, y + 5]]);
    C.line(L, [[x - w, y], [x - w * .3, y - 3], [x + w * .3, y + 3], [x + w, y]], { col: LEMON, w: 9, p: .95, seed: 300 + i, boil: 1 });
  }
  // little waves: curly navy-teal marks that step sideways on twos
  for (let i = 0; i < 26; i++) {
    const wy = HOR + 22 + hash(i * 3.3) * 560, wx0 = 560 + hash(i * 7.7) * 1400;
    const shoreX = 455 + (wy - 402) * 1.45; if (wx0 < shoreX + 70) continue;
    const wx = wx0 + Math.sin(st * .5 + i) * 7, sz = 15 + hash(i * 1.3) * 12 + (wy - HOR) * .03;
    if (!vis(wx - 50, wy - 20, wx + 50, wy + 20) || Math.abs(wx - SUN[0]) < 80 && wy < 610) continue;
    C.line(L, C.bez([[wx - sz * 1.6, wy], [wx - sz, wy - sz * .8], [wx - sz * .3, wy - sz * .8], [wx, wy], [wx + sz * .3, wy + sz * .5], [wx + sz, wy + sz * .4], [wx + sz * 1.5, wy - sz * .1]], 8), { col: i % 3 ? INK : '#1d6f86', w: 4.5, p: .75, seed: 400 + i, boil: .6 });
  }
  // a small boat on the horizon (child logic: an orange sail)
  if (vis(1130, 330, 1230, 410)) {
    const bx = 1175, by = 396;
    P(F, L, [[bx - 26, by - 8], [bx + 26, by - 8], [bx + 17, by + 6], [bx - 17, by + 6]], { col: BROWN, p: .8, gap: 5, w: 6, seed: 31, boil: 0 }, { col: INK, w: 4, seed: 32, boil: .6 });
    P(F, L, [[bx - 2, by - 12], [bx - 2, by - 54], [bx + 24, by - 14]], { col: ORANGE, p: .8, gap: 5, w: 6, seed: 33, boil: 0 }, { col: INK, w: 4, seed: 34, boil: .6 });
  }
  // sand
  const sandPoly = [[-40, 430], [455, 402], ...shore, [1440, 1120], [-40, 1120]];
  C.fill(F, sandPoly, { col: SAND, p: .56, ang: .55, gap: 12.5, w: 13, seed: 41, boil: 0, over: 4 });
  C.fill(F, sandPoly, { col: SAND, p: .3, ang: -.8, gap: 19, w: 12, seed: 43, boil: 0, over: 2 });
  // the tide's edge: a bare-paper foam ribbon and a wobbling line that breathes
  const breathe = Math.sin(st * .26) * 5;
  const foam = shore.map(([x, y], i) => [x + 9 + breathe + 5 * Math.sin(i * .9), y - 5]);
  { const g = F.g; g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = C.ws(11); g.lineCap = 'round'; g.beginPath(); foam.forEach(([x, y], i) => i ? g.lineTo(C.sx(x), C.sy(y)) : g.moveTo(C.sx(x), C.sy(y))); g.stroke(); g.restore(); }
  C.line(L, foam, { col: '#1d6f86', w: 4.5, p: .7, seed: 51, boil: .6, wob: 2.4 });
  C.line(L, shore.map(([x, y], i) => [x - 12 - breathe * .5 + 6 * Math.sin(i * .7 + 2), y + 5]), { col: SAND, w: 6, p: .9, seed: 52, boil: .6, wob: 2 });
  // sun
  if (vis(SUN[0] - 130, SUN[1] - 130, SUN[0] + 130, SUN[1] + 130)) {
    const sc = C.handCircle(SUN[0], SUN[1], 62, 5, 0, 40);
    erase(F, sc);
    C.fill(F, sc, { col: LEMON, p: .92, ang: .7, gap: 8, w: 10, seed: 61, boil: 0, cross: true, over: 3 });
    C.line(L, C.handCircle(SUN[0], SUN[1], 63, 5, .1), { col: ORANGE, w: 6, p: .9, seed: 62, boil: .7 });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .12 + (st % 2) * .05, r0 = 80, r1 = 104 + 12 * (i % 2); C.line(L, [[SUN[0] + Math.cos(a) * r0, SUN[1] + Math.sin(a) * r0], [SUN[0] + Math.cos(a) * r1, SUN[1] + Math.sin(a) * r1]], { col: ORANGE, w: 6, p: .9, seed: 70 + i, boil: 1 }); }
  }
  // clouds (outline only: bare paper)
  for (const [cx, cy, k, sd] of [[1010, 170, 1, 81], [1700, 120, .8, 83], [640, 110, .7, 85]]) {
    if (!vis(cx - 120, cy - 60, cx + 120, cy + 60)) continue;
    const pts = C.smooth([[cx - 90 * k, cy + 18 * k], [cx - 70 * k, cy - 14 * k], [cx - 30 * k, cy - 20 * k], [cx - 8 * k, cy - 44 * k], [cx + 36 * k, cy - 34 * k], [cx + 52 * k, cy - 10 * k], [cx + 92 * k, cy], [cx + 84 * k, cy + 22 * k], [cx, cy + 26 * k]], 8);
    P(F, L, pts, null, { col: INK, w: 4.5, p: .7, seed: sd, boil: .6 });
  }
  // headland + lighthouse
  if (vis(-40, 80, 560, 470)) {
    const head = C.smooth([[-60, 338], [90, 316], [210, 322], [330, 344], [430, 380], [500, 404], [470, 424], [300, 440], [120, 452], [-60, 470]], 8);
    P(F, L, head, { col: GREEN, p: .62, ang: .3, gap: 10, w: 12, seed: 91, boil: 0, cross: true }, { col: INK, w: 5.5, seed: 92, boil: .6 });
    const [lx, ly] = LH, hT = 226, wb = 33, wt = 21;
    const tw = y => lerp(wb, wt, (ly - y) / hT);
    const tower = [[lx - wb, ly], [lx - wt, ly - hT], [lx + wt, ly - hT], [lx + wb, ly]];
    erase(F, tower); erase(L, tower);
    for (let i = 0; i < 5; i += 2) { const ya = ly - hT * i / 5, yb = ly - hT * (i + 1) / 5; C.fill(F, [[lx - tw(ya), ya], [lx + tw(ya), ya], [lx + tw(yb), yb], [lx - tw(yb), yb]], { col: RED, p: .9, ang: .1, gap: 7, w: 9, seed: 100 + i, boil: 0, over: 1 }); }
    C.line(L, [...tower, tower[0]], { col: INK, w: 5.5, seed: 95, boil: .6 });
    for (let i = 1; i < 5; i++) { const y = ly - hT * i / 5; C.line(L, [[lx - tw(y), y], [lx + tw(y), y]], { col: INK, w: 3.5, p: .7, seed: 110 + i, boil: .6 }); }
    const ty = ly - hT;
    P(F, L, rect(lx - 31, ty - 9, lx + 31, ty), { col: INK, p: .7, gap: 4, w: 5, seed: 121, boil: 0 }, { col: INK, w: 4.5, seed: 122, boil: .6 });
    P(F, L, rect(lx - 17, ty - 42, lx + 17, ty - 9), { col: LEMON, p: .9, gap: 6, w: 8, seed: 123, boil: 0 }, { col: INK, w: 4.5, seed: 124, boil: .6 });
    C.line(L, [[lx, ty - 42], [lx, ty - 9]], { col: INK, w: 3, p: .7, seed: 125, boil: .6 });
    P(F, L, [[lx - 24, ty - 42], [lx, ty - 68], [lx + 24, ty - 42]], { col: RED, p: .9, gap: 6, w: 8, seed: 126, boil: 0 }, { col: INK, w: 4.5, seed: 127, boil: .6 });
    P(F, L, rect(lx - 6, ly - 30, lx + 6, ly - 2), { col: BROWN, p: .8, gap: 4, w: 5, seed: 128, boil: 0 }, { col: INK, w: 3.5, seed: 129, boil: .6 });
    // grass tufts
    for (let i = 0; i < 7; i++) { const gx = 30 + i * 62 + hash(i) * 20, gy = 330 + hash(i * 3) * 80; if (Math.abs(gx - lx) < 50) continue; C.line(L, [[gx - 8, gy - 12], [gx, gy], [gx + 2, gy - 16], [gx + 4, gy], [gx + 12, gy - 11]], { col: '#3f7a3a', w: 3.5, p: .8, seed: 140 + i, boil: .6 }); }
  }
  // gulls
  for (const [x0, y0, vx, sd, k] of [[1150, 215, 14, 161, 1], [1290, 150, 10, 163, .8], [860, 250, -8, 165, .7], [1560, 205, 9, 167, .9], [520, 170, 6, 169, .6]]) {
    const x = x0 + vx * t, y = y0 + Math.sin(t * 1.3 + sd) * 8, fl = (st % 4 < 2 ? 1 : .35) * 14 * k;
    if (!vis(x - 40, y - 30, x + 40, y + 30)) continue;
    C.line(L, C.bez([[x - 30 * k, y - fl * .2], [x - 20 * k, y - fl - 6], [x - 8 * k, y - fl], [x, y + 2], [x + 8 * k, y - fl], [x + 20 * k, y - fl - 6], [x + 30 * k, y - fl * .2]], 8), { col: INK, w: 4.5, p: .85, seed: sd, boil: 1 });
  }
  // beach bits: starfish, shells, pebbles, footprints
  const star = (cx, cy, r, rot, sd) => { const pts = []; for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } if (vis(cx - r, cy - r, cx + r, cy + r)) P(F, L, pts, { col: ORANGE, p: .85, gap: 5, w: 6, seed: sd, boil: 0 }, { col: INK, w: 4, seed: sd + 1, boil: .6 }); };
  star(1060, 905, 30, .3, 171); star(330, 720, 22, 1.1, 173);
  for (const [cx, cy, r, sd] of [[300, 640, 16, 181], [1130, 1000, 14, 183], [180, 620, 12, 185], [960, 742, 6.5, 187], [745, 598, 5, 189], [560, 560, 10, 191], [150, 1040, 15, 193]]) {
    if (!vis(cx - r, cy - r, cx + r, cy + r)) continue;
    const sh = C.ellipse(cx, cy, r * 1.25, r, 14);
    P(F, L, sh, { col: sd % 4 === 1 ? PINK : '#fbfaf4', p: .6, gap: 4, w: 5, seed: sd, boil: 0 }, { col: INK, w: 3.5, p: .8, seed: sd + 1, boil: .6 });
    C.line(L, [[cx - r * .6, cy + r * .2], [cx, cy - r * .5], [cx + r * .6, cy + r * .2]], { col: INK, w: 2.5, p: .6, seed: sd + 2, boil: .6 });
  }
  // her footprints, coming from the lighthouse side
  for (let i = 0; i < 7; i++) { const fx = 20 + i * 58, fy = 900 + (i % 2) * 22 + i * 9; if (!vis(fx - 20, fy - 12, fx + 20, fy + 12)) continue; C.line(L, C.ellipse(fx, fy, 13, 6.5, 14, 0, Math.PI * 2, -.1), { col: '#b98a4a', w: 3.5, p: .7, seed: 200 + i, boil: .5 }); }

  // ——— the note on the sand + the handwriting ———
  if (t < T_ROLL) {
    const fr = rollFrac(t);
    if (fr <= 0) P(F, L, notePoly, null, { col: INK, w: 4.2, p: .8, seed: 211, boil: .6, wob: 1.6 });
    else { const g = F.g; g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); rollRest(fr).forEach(([x, y], i) => i ? g.lineTo(C.sx(x), C.sy(y)) : g.moveTo(C.sx(x), C.sy(y))); g.fill(); g.restore(); }
    const u = wu(t), sw = Math.max(1.7, 2.05 * CAM.s) / Math.pow(CAM.s, .45);
    for (let i = 0; i < NOTE.strokes.length; i++) {
      const s = NOTE.strokes[i]; if (u < s.u0) break;
      const d = s.dot ? 1 : clamp((u - s.u0) / (s.u1 - s.u0));
      if (s.dot) { const q = nW(s.pts[0]); C.line(L, [[q[0] - .5, q[1] - .4], [q[0] + .6, q[1] + .5]], { col: BLUE, w: sw * 1.25, p: 1, seed: 500 + i, boil: .5, taper: 0, streak: 1 }); }
      else C.line(L, s.pts.map(nW), { col: BLUE, w: sw, p: .98, seed: 500 + i, boil: .5, draw: d, taper: .12, wob: .5, streak: 2 });
    }
    if (fr > 0) {     // the part already rolled up: back to sand; then the roll itself
      const w = NOTE.width, h = NOTE.height, x = fr * w;
      const gone = [[-30, -30], [x, -30], [x, h + 34], [-30, h + 34]].map(nW);
      erase(L, gone); C.fill(F, [[-15, -8], [x, -9], [x, h + 15], [-13, h + 13]].map(nW), { col: SAND, p: .56, ang: .55, gap: 12.5, w: 13, seed: 41, boil: 0, over: 0 });
      const rest = rollRest(fr); C.line(L, [...rest, rest[0]], { col: INK, w: 4.2, p: .8, seed: 211, boil: .6, wob: 1.6 });
      const roll = [[x - 9, -12], [x + 9, -12], [x + 9, h + 17], [x - 9, h + 17]].map(nW);
      P(F, L, roll, { col: '#f3dc9a', p: .5, ang: 1.4, gap: 5, w: 6, seed: 215, boil: 0 }, { col: INK, w: 4.4, seed: 216, boil: 1 });
      C.line(L, C.ellipse(...nW([x, -10]), 7.5, 3.4, 12, 0, Math.PI * 2, NROT), { col: INK, w: 2.6, p: .8, seed: 217, boil: 1 });
    }
  } else {
    // the crayon she left behind
    const cp = [[838, 690], [866, 700]];
    P(F, L, tube(cp, 7), { col: BLUE, p: .95, gap: 3, w: 5, seed: 221, boil: 0 }, { col: INK, w: 3, seed: 222, boil: .6 });
  }
  // the empty bottle waiting on the sand, cork beside it
  if (t < T_BOTTLE) drawBottle({ f: F, l: L, k: null }, 858, 566, LW * .8, .12, { note: false, cork: false, seedBase: 240, boil: .6 });
  if (t < T_BOTTLE) { const ck = place(SH.cork.map(([x, y]) => [x - .47, y]), 948, 584, LW * .8, 1.9); P(F, L, ck, { col: '#c99a5b', p: .85, gap: 3.5, w: 5, seed: 251, boil: 0 }, { col: INK, w: 3.2, seed: 252, boil: .6 }); }
  // a little crab that crosses the top of the page in the first seconds
  { const cx = 742 + t * 34, cy = 601 + Math.sin(st * 1.7) * 1.2, a = (st % 2) * .35;
    if (t < 4 && vis(cx - 14, cy - 12, cx + 14, cy + 12)) {
      for (let i = 0; i < 3; i++) for (const sgn of [-1, 1]) C.line(L, [[cx + sgn * 5, cy + (i - 1) * 3], [cx + sgn * (11 + i), cy + (i - 1) * 4.5 - 2 + sgn * a * 3], [cx + sgn * 13, cy + (i - 1) * 5 + 3]], { col: INK, w: 1.5, p: .9, seed: 260 + i, boil: 1 });
      P(F, L, C.ellipse(cx, cy, 7.5, 5.2, 16), { col: ORANGE, p: .95, gap: 2.2, w: 3, seed: 265, boil: 0 }, { col: INK, w: 1.6, seed: 266, boil: 1 });
      for (const sgn of [-1, 1]) { C.line(L, [[cx + sgn * 3, cy - 4], [cx + sgn * 3.6, cy - 8.5]], { col: INK, w: 1.3, p: .9, seed: 268, boil: 1 }); C.line(L, [[cx + sgn * 7, cy - 3], [cx + sgn * 12, cy - 7 - a * 3], [cx + sgn * 10, cy - 10]], { col: ORANGE, w: 2.2, p: 1, seed: 269, boil: 1 }); }
    } }
}

// ——— bottle in crayon ———
const SH = bottleShape(8);
function drawBottle(Cg, cx, cy, L, ang, o = {}) {
  const sd = o.seedBase ?? 600, boil = o.boil ?? 1;
  const pp = (poly, fo, lo) => { erase(Cg.l, poly); erase(Cg.f, poly); if (Cg.k) { const g = Cg.k.g; g.save(); g.fillStyle = '#000'; g.beginPath(); poly.forEach(([x, y], i) => i ? g.lineTo(C.sx(x), C.sy(y)) : g.moveTo(C.sx(x), C.sy(y))); g.closePath(); g.fill(); g.restore(); } if (fo) C.fill(Cg.f, poly, fo); if (lo) C.line(Cg.l, [...poly, poly[0], poly[1]], lo); };
  const glass = place(SH.glass, cx, cy, L, ang);
  pp(glass, { col: TURQ, p: .42, ang: ang + 1.0, gap: 8, w: 8, seed: sd, boil: boil * .5, over: 0 }, null);
  // the long highlight along the upper side: a sliver of bare paper
  erase(Cg.f, place([[-.42, -.115], [.06, -.115], [.06, -.085], [-.42, -.085]], cx, cy, L, ang));
  if (o.note !== false) {
    const note = place(SH.note, cx, cy, L, ang);
    erase(Cg.f, note);
    C.fill(Cg.f, note, { col: '#f3dc9a', p: .5, ang: ang + .2, gap: 6, w: 7, seed: sd + 3, boil: 0, over: 0 });
    C.line(Cg.l, [...note, note[0]], { col: INK, w: 3.2, p: .75, seed: sd + 4, boil });
    // a few crayon scribbles showing on the rolled paper
    for (let i = 0; i < 3; i++) { const x0 = -.33 + i * .1 + (i > 0 ? .08 : 0); if (x0 > -.25 && x0 < -.12) continue; C.line(Cg.l, place([[x0, -.04], [x0 + .03, .03], [x0 + .06, -.035]], cx, cy, L, ang), { col: BLUE, w: 2.2, p: .8, seed: sd + 20 + i, boil }); }
    // the red thread
    const tx = SH.threadX;
    C.line(Cg.l, place([[tx - .012, -.088], [tx + .008, 0], [tx - .008, .088]], cx, cy, L, ang), { col: RED, w: 7.5, p: 1, seed: sd + 6, boil: boil * .6, taper: .05 });
    C.line(Cg.l, place(C.bez([[tx, -.08], [tx + .07, -.15], [tx + .1, -.05], [tx + .01, -.07], [tx - .08, -.14], [tx - .1, -.04], [tx - .005, -.075]], 6), cx, cy, L, ang), { col: RED, w: 3.6, p: 1, seed: sd + 7, boil });
  }
  C.line(Cg.l, [...glass, glass[0], glass[1]], { col: INK, w: 5.2, p: .9, seed: sd + 1, boil });
  if (o.cork !== false) {
    const cork = place(SH.cork, cx, cy, L, ang);
    pp(cork, { col: '#c99a5b', p: .9, ang: ang + 1.2, gap: 3.5, w: 5, seed: sd + 8, boil: 0, over: 0 }, { col: INK, w: 3.8, seed: sd + 9, boil });
  }
}

// ——— the girl ———
function drawGirl(t, tq) {
  let p = poseAt(tq);
  const cam0 = { ...CAM }; CAM.x = GX - (GX - cam0.x) / K; CAM.y = GY - (GY - cam0.y) / K; CAM.s = cam0.s * K;
  if (tq < 7.92) { const u = wu(tq), pn0 = penAt(NOTE, u); const fx = clamp(pn0.x / NOTE.width); p = { ...p, lean: p.lean + .1 * fx, hip: [p.hip[0] + 6 * fx, p.hip[1]] }; }
  const k = skel(p);
  let handF = k.handF, elF = k.elF;
  const writing = tq < 7.92;
  if (writing) {             // the writing arm follows the pen
    const pn = penAt(NOTE, wu(tq)); const tip = toL(nW([pn.x, pn.y])); const lift = tq < TW0 ? 1 - seg(tq, TW0 - .25, TW0) * 1 : pn.lift;
    const hover = tq < TW0 ? [Math.sin(tq * 9) * 1.2 * (1 - seg(tq, .7, 1)), -5 - 2.5 * Math.sin(tq * 6.5) * (1 - seg(tq, .75, 1))] : [0, 0];
    const tp = add(tip, [-.6 * lift + hover[0], -3.2 * lift + hover[1] * (tq < TW0 ? 1 : 0)]);
    k.tip = tp; handF = add(tp, [-11.5, 12.5]);
    const m = mix2(k.sh, handF, .5), d = Math.hypot(handF[0] - k.sh[0], handF[1] - k.sh[1]); elF = add(m, [14 * (1 - d / 300), 16 * (1 - d / 300)]);
  } else if (tq < T_ROLL + .12) {          // both hands roll the paper up, then lift it
    const pn = penAt(NOTE, 1); const hp = add(toL(nW([pn.x, pn.y])), [-11.5, 9]);
    const fr = Math.max(.12, rollFrac(tq)), x = fr * NOTE.width;
    const rF = toL(nW([x + 3, NOTE.height * .22])), rB = toL(nW([x + 1, NOTE.height * .86]));
    const k1 = eio(seg(tq, 7.9, 8.02)), k2 = eio(seg(tq, T_ROLL - .02, T_ROLL + .12));
    handF = mix2(mix2(hp, rF, k1), k.handF, k2); const hB = mix2(mix2(K1HB, rB, k1), k.handB, k2);
    elF = mix2(add(mix2(k.sh, handF, .5), [6, 10]), k.elF, k2); k.elB = mix2(add(mix2(k.sh, hB, .5), [4, 12]), k.elB, k2); k.handB = hB;
  }
  const A = k.ha, hc = k.headC;
  const Hd = v => add(hc, R(v, A));
  const blk = { col: INK, w: 6, seed: 1, boil: 1 };
  // scarf tail (behind the coat)
  const [sdir, samp] = p.sc; const tailA = add(k.neck, R([-20, 6], p.lean));
  const tail = []; const SL = 168;
  for (let i = 0; i <= 9; i++) { const u = i / 9, a = sdir + .5 * Math.sin(tq * 5.2 - u * 3.2) * u * (samp / 14); const prev = i ? tail[i - 1] : tailA; tail.push(i ? add(prev, [Math.cos(a) * SL / 9, Math.sin(a) * SL / 9 + u * 2.2]) : tailA); }
  const tailPoly = tube(curve(tail, 4), 23, 21);
  part(G, tailPoly, { col: RED, p: .96, ang: sdir + 1.3, gap: 6.5, w: 9, seed: 701, cross: true, crossP: .8, boil: .6 }, { col: INK, w: 5, seed: 702 });
  const tipS = tail[9], tdir = Math.atan2(tail[9][1] - tail[8][1], tail[9][0] - tail[8][0]);
  for (let i = -1; i <= 1; i++) C.line(G.l, [add(tipS, R([0, i * 8], tdir)), add(tipS, R([12, i * 10], tdir))], { col: RED, w: 3.6, p: 1, seed: 705 + i });
  k.scarfTip = add(tipS, R([12, 0], tdir));
  // back arm
  const armB = tube(curve([add(k.sh, [-5, 2]), k.elB, k.handB], 5), 25, 21);
  part(G, armB, { col: BLUE, p: .9, ang: .9, gap: 7, w: 9, seed: 711, boil: .6 }, { ...blk, seed: 712 });
  part(G, C.handCircle(k.handB[0], k.handB[1], 12.5, 7, .1, 22), { col: PEACH, p: .6, gap: 5, w: 6, seed: 713, boil: .6 }, { col: INK, w: 4.2, seed: 714 });
  // legs + boots
  for (const [leg, sd, dx] of [[p.lB, 721, -7], [p.lF, 731, 7]]) {
    const hp = add(k.hip, [dx, 6]), kn = add(k.g, leg.k), ft = add(k.g, leg.f);
    part(G, tube(curve([hp, kn, ft], 5), 25, 19), { col: PEACH, p: .5, ang: .4, gap: 6, w: 7, seed: sd, boil: .6 }, { ...blk, w: 5, seed: sd + 1 });
    const fa = Math.atan2(ft[1] - kn[1], ft[0] - kn[0]) - Math.PI / 2;           // boot points along the shin's normal (toes forward)
    const kneel = Math.abs(ft[1] - kn[1]) < 14;
    const boot = kneel ? C.ellipse(ft[0] - 6, ft[1] + 1, 21, 12, 18, 0, Math.PI * 2, .1) : C.ellipse(ft[0] + Math.cos(fa) * 9, ft[1] + Math.sin(fa) * 9 - 6, 23, 13, 18, 0, Math.PI * 2, fa);
    part(G, boot, { col: BROWN, p: .92, ang: .2, gap: 5, w: 7, seed: sd + 2, boil: .6 }, { ...blk, w: 5, seed: sd + 3 });
  }
  // coat
  const Tb = v => add(k.hip, R(v, p.lean));
  const coat = C.smooth([Tb([-28, -92]), Tb([0, -98]), Tb([28, -92]), Tb([35, -40]), Tb([44, p.hem * .4]), Tb([50, p.hem]), Tb([0, p.hem + 5]), Tb([-50, p.hem]), Tb([-44, p.hem * .4]), Tb([-35, -40])], 6);
  part(G, coat, { col: BLUE, p: .9, ang: .95, gap: 7.5, w: 10, seed: 741, cross: true, crossP: .75, boil: .6 }, { ...blk, seed: 742 });
  for (let i = 0; i < 3; i++) { const b = Tb([12, -62 + i * 26]); C.dab(G.f, b[0], b[1], 4.2, { col: LEMON, p: 1, seed: 745 + i, gap: 2.4, w: 3.4 }); }
  // scarf round the neck
  const wrap = tube([add(k.neck, R([-27, 8], p.lean)), add(k.neck, R([0, 13], p.lean)), add(k.neck, R([27, 9], p.lean))], 23);
  part(G, wrap, { col: RED, p: .96, ang: 1.5, gap: 6.5, w: 9, seed: 751, cross: true, boil: .6 }, { col: INK, w: 5, seed: 752 });
  // head
  const face = C.handCircle(hc[0], hc[1], 54, 3, .06, 44);
  part(G, face, { col: PEACH, p: .5, ang: .6, gap: 8, w: 9, seed: 761, boil: .5 }, { ...blk, seed: 762 });
  // hair: a dark bob (outer edge outlined only)
  const outer = [[36, -47], [10, -60], [-24, -58], [-50, -38], [-64, -6], [-67, 26], [-60, 52], [-36, 62]];
  const inner = [[-22, 44], [-24, 16], [-14, -8], [6, -24], [28, -28], [48, -22], [53, -34]];
  const hair = C.smooth([...outer, ...inner].map(Hd), 6);
  part(G, hair, { col: BROWN, p: .97, ang: A + 1.2, gap: 6, w: 9, seed: 771, cross: true, crossP: .85, boil: .6 }, null);
  C.line(G.l, C.smooth(outer.map(Hd), 6, false), { ...blk, seed: 772 });
  C.line(G.l, C.smooth([[-36, 62], ...inner].map(Hd), 6, false), { col: INK, w: 3.2, p: .55, seed: 773 });
  // face
  const eyeDy = p.head > .1 ? 5 : p.head < -.15 ? -3 : 0;
  for (const [ex, r] of [[14, 5.2], [38, 4.8]]) { const e = Hd([ex, 2 + eyeDy]); C.dab(G.l, e[0], e[1], r, { col: INK, p: 1, seed: 781, gap: 2.4, w: 3.6 }); }
  const ch = Hd([27, 25]); C.dab(G.f, ch[0], ch[1], 10.5, { col: PINK, p: .75, seed: 784 }); const ch2 = Hd([-2, 24]); C.dab(G.f, ch2[0], ch2[1], 8, { col: PINK, p: .6, seed: 785 });
  if (p.mouth === 0) C.line(G.l, [Hd([22, 34]), Hd([30, 36])], { col: INK, w: 3.4, seed: 786 });                        // concentrating
  else if (p.mouth === 1) C.line(G.l, C.bez([Hd([14, 30]), Hd([20, 40]), Hd([32, 40]), Hd([38, 29])], 8), { col: INK, w: 3.6, seed: 786 });   // smile
  else if (p.mouth === 2) C.line(G.l, C.ellipse(...Hd([27, 37]), 4.5, 5.5, 12), { col: INK, w: 3.4, seed: 786 });         // "oh"
  else part(G, C.ellipse(...Hd([27, 37]), 8.5, 7, 14), { col: RED, p: .7, gap: 3, w: 4, seed: 787 }, { col: INK, w: 3.4, seed: 786 }, { kn: false });   // shout
  // ——— props between the arms ———
  let held = null;
  if (tq >= T_BOTTLE && tq < T_REL) {
    if (tq < 9.3) { const sq = tq >= T_SLAM && tq < T_SLAM + .09 ? 3 : 0; held = { x: k.handB[0] + 2, y: k.handB[1] - 20 + sq, ang: -Math.PI / 2 + .04, cork: tq >= T_SLAM, corkUp: tq < T_SLAM ? handF : null }; }
    else if (tq < 9.68) { const kk = eio(seg(tq, 9.3, 9.6)); const c = mix2(k.handB, handF, .5); held = { x: lerp(k.handB[0] + 2, c[0] + 4, kk), y: lerp(k.handB[1] - 20, c[1] - 4, kk), ang: lerp(-Math.PI / 2 + .04, -.55, kk), cork: true }; }
    else { const kk = eio(seg(tq, 9.68, 10.1)); const c = mix2(k.handB, handF, .5); const ha = Math.atan2(handF[1] - elF[1], handF[0] - elF[0]);
      held = { x: lerp(c[0] + 4, handF[0] + Math.cos(ha) * 8, kk), y: lerp(c[1] - 4, handF[1] + Math.sin(ha) * 8, kk), ang: lerp(-.55, ha - .25, kk) + (tq > 10.3 ? lerp(0, (-60 * Math.PI / 180) - (ha - .25) + 2 * Math.PI, 0) : 0), cork: true }; }
  }
  const drawHeld = () => { if (!held) return; drawBottle(G, held.x, held.y, LL, held.ang, { cork: held.cork, seedBase: 600 });
 };
  const drawCorkUp = () => { if (held && held.corkUp) { const ck = place(SH.cork.map(([x, y]) => [x - .47, y]), handF[0], handF[1] + 17, LL, -Math.PI / 2); part(G, ck, { col: '#c99a5b', p: .9, gap: 3.5, w: 5, seed: 608, boil: 0 }, { col: INK, w: 3.8, seed: 609 }); } };
  if (held && tq < 9.68) drawHeld();
  // crayon (while writing)
  if (k.tip) {
    const cr = [k.tip, add(k.tip, [-25, 27])];
    const body = tube([add(k.tip, [-4, 4.4]), cr[1]], 7.5);
    part(G, body, { col: BLUE, p: 1, ang: .8, gap: 2.6, w: 4.4, seed: 821, boil: .4 }, { col: INK, w: 2.4, seed: 822 });
    part(G, [add(k.tip, [-5.9, 2.2]), k.tip, add(k.tip, [-2.1, 6.4])], { col: BLUE, p: 1, gap: 1.6, w: 2.6, seed: 823, boil: .4 }, { col: INK, w: 1.8, seed: 824 });
    const bd = [add(k.tip, [-7.2, 7.8]), add(k.tip, [-9.6, 10.4])];   // paper band on the crayon
    for (const b of bd) C.line(G.l, [add(b, [-3.3, -3]), add(b, [3.3, 3])], { col: INK, w: 1.5, p: .8, seed: 825 });
  }
  // front arm + hand
  const armF = tube(curve([add(k.sh, [6, 2]), elF, handF], 5), 25, writing ? 15 : 21);
  part(G, armF, { col: BLUE, p: .9, ang: .9, gap: 7, w: 9, seed: 831, boil: .6 }, { ...blk, seed: 832 });
  const hr = writing ? 10.5 : 12.5;
  part(G, C.handCircle(handF[0], handF[1], hr, 9, .1, 22), { col: PEACH, p: .6, gap: writing ? 3.4 : 5, w: writing ? 4.4 : 6, seed: 833, boil: .6 }, { col: INK, w: writing ? 2.6 : 4.2, seed: 834 });
  if (writing) { C.line(G.l, [add(handF, [-1, -9.5]), add(handF, [4.5, -3]), add(handF, [1, 2])], { col: INK, w: 2, p: .8, seed: 835 }); }   // thumb fold
  if (tq >= T_ROLL && tq < T_BOTTLE) {             // the rolled note in her hands
    const c = mix2(k.handB, handF, .5), a = -.18;
    const tb = [[-32, -10.5], [32, -10.5], [32, 10.5], [-32, 10.5]].map(v => add(c, R(v, a)));
    part(G, tb, { col: '#f3dc9a', p: .5, ang: .2, gap: 5, w: 6, seed: 801, boil: .4 }, { col: INK, w: 4, seed: 802 });
    C.line(G.l, C.ellipse(...add(c, R([28, 0], a)), 3.8, 8, 12, 0, Math.PI * 2, a), { col: INK, w: 2.6, p: .8, seed: 803 });
    for (let i = 0; i < 2; i++) C.line(G.l, [add(c, R([-24 + i * 30, -4], a)), add(c, R([-19 + i * 30, 4], a)), add(c, R([-14 + i * 30, -4], a))], { col: BLUE, w: 2.2, p: .8, seed: 805 + i });
    if (tq >= T_THREAD0 && tq < T_TIE) {          // the red thread, pulled from the scarf
      const d = seg(tq, T_THREAD0, T_TIE - .1); const a0 = k.scarfTip, b0 = add(c, R([-4, 0], a));
      const mid = [lerp(a0[0], b0[0], .5) + 10, Math.max(a0[1], b0[1]) + 46];
      C.line(G.l, C.bez([a0, [a0[0] + 12, a0[1] + 40], [mid[0] - 30, mid[1]], mid, [mid[0] + 34, mid[1]], [b0[0] - 8, b0[1] + 44], b0], 10), { col: RED, w: 5.5, p: 1, seed: 811, draw: d, wob: 2 });
    }
    if (tq >= T_TIE) {
      const q = add(c, R([-4, 0], a));
      C.line(G.l, [add(q, R([0, -12], a)), add(q, R([1, 12], a))], { col: RED, w: 7, p: 1, seed: 812, taper: .05 });
      C.line(G.l, C.bez([add(q, R([0, -9], a)), add(q, R([9, -22], a)), add(q, R([14, -8], a)), add(q, R([1, -9], a)), add(q, R([-10, -21], a)), add(q, R([-14, -7], a)), add(q, R([0, -9], a))], 6), { col: RED, w: 3.4, p: 1, seed: 813 });
    }
  }
  drawCorkUp();
  if (held && tq >= 9.68) drawHeld();
  // effort lines on the slam and the throw
  if (tq >= T_SLAM && tq < T_SLAM + .2 && held) for (let i = -1; i <= 1; i += 2) C.line(G.l, [[held.x + i * 22, held.y - 74], [held.x + i * 38, held.y - 90]], { col: INK, w: 3.4, seed: 841 + i });
  Object.assign(CAM, cam0);
}

// ——— the bottle in the air ———
function drawFlight(t, tq) {
  const B = bottleFlight(t >= T_HOLD ? T_HOLD : (t > 12.1 ? t : tq));
  // speed marks trailing behind, shorter as it slows
  const v = 1 - B.u;
  if (v > .08) { const B2 = bottleFlight(Math.max(T_REL, tq - .1)); const dx = B.x - B2.x, dy = B.y - B2.y, d = Math.hypot(dx, dy) || 1;
    for (let i = -1; i <= 1; i++) { const o = [-dy / d * i * 16, dx / d * i * 16], len = (30 + 26 * v) * (i ? .7 : 1);
      C.line(G.l, [[B.x - dx / d * 58 + o[0], B.y - dy / d * 58 + o[1]], [B.x - dx / d * (58 + len) + o[0], B.y - dy / d * (58 + len) + o[1]]], { col: INK, w: 3.2, p: .7, seed: 900 + i }); } }
  drawBottle(G, B.x, B.y, LW, B.ang, { cork: true, seedBase: 600, boil: t >= T_HOLD ? 0 : 1 });
}

function frame(t) {
  t = clamp(t, 0, DUR);
  const tq = Math.floor(t * 12 + 1e-6) / 12;
  BOIL.step = t >= T_HOLD ? Math.floor(T_HOLD * 12) : Math.floor(t * 12 + 1e-6);
  BOIL.amp = 1;
  const c = camAt(t); CAM.x = c.x; CAM.y = c.y; CAM.s = c.s;
  C.clear(bgF); C.clear(bgL); clearGroup(G);
  drawWorld(t);
  if (vis(GX - 320, GY - 560, GX + 560, GY + 60, 160) || t < 8) drawGirl(t, tq);
  if (t >= T_REL) drawFlight(t, tq);
  comp.paperCam(CAM.x, CAM.y, CAM.s);
  comp.begin();
  comp.crayon(bgF.c); comp.crayon(bgL.c);
  comp.group(G);
  comp.finish({ vig: .3, emb: .55 });
}

window.DUR = DUR; window.EV = EV;
window.render = frame;
window.DEBUG = { camAt, bottleFlight, G, C, skel, poseAt, tube, curve };
window.READY = true;
