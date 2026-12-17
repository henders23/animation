// DEAR WHOEVER — scene 08, 1930s rubber-hose cartoon.
// One shot: the bottle (match pose) -> pull out -> a sailor in a bouncing tug scoops it up,
// peers down its neck like a spyglass, tips his hat to it, lobs it back -> match pose.
import { hash, vnoise, clamp, lerp, seg, ss, eio, eo, ei, mulberry } from '/core/lib.js';

const DUR = 230 / 24;
window.DUR = DUR;
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const RED = new URLSearchParams(location.search).get('red') === '1';   // optional hand-tinted thread

// ---------- palette: warm paper greys; characters own white and ink ----------
const P = {
  ink: '#151310', white: '#f7f3e7', band: '#c6c1b3', paper: '#efeadc',
  skyT: '#9a968b', skyB: '#bdb9ab', cloud: '#d3cfc1', cloudS: '#b4b0a3',
  seaFar: '#8b887f', sea: ['#7f7c74', '#716e67', '#85827a', '#6a6761', '#7b7870', '#63605a', '#74716a', '#5c5954'],
  hull: '#3a3835', cabin: '#e9e5d8', dark: '#55524d', mid: '#8f8b82', thread: RED ? '#c3251b' : '#151310',
};

// ---------- timing helpers ----------
const E = { ss, eio, eo, ei, lin: u => u, hold: () => 0, back: u => { const s = 2.2; u -= 1; return 1 + u * u * ((s + 1) * u + s); } };
const mix = (a, b, u) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * u) : a + (b - a) * u;
function K(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [t0, v0] = keys[i - 1], [t1, v1, e = 'ss'] = keys[i];
    return mix(v0, v1, E[e](clamp((t - t0) / (t1 - t0))));
  }
  return keys[keys.length - 1][1];
}
const wob = (t, t0, amp, f, d) => t < t0 ? 0 : amp * Math.exp(-d * (t - t0)) * Math.sin(TAU * f * (t - t0));
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const BEAT = 0.5;                                    // 12 frames: every beat lands on a drawing of the twos
const breathe = t => Math.cos(TAU * t / BEAT);

// key moments (all on the 12 fps grid)
const GRAB = 49 / 24 * 1 - 1 / 24 + 1 / 24;          // 2.0417
const REL = 95 / 12, FLY = 0.8, LAND = REL + FLY;    // release 7.917, splash 8.717
const END = [-420, 0];                               // where the bottle lands (world)

// ---------- camera (on ones) ----------
const CAMK = [[0, [0, 0, 3]], [0.125, [0, 0, 3]], [1.5, [250, -178, 1.3], 'eio'], [2.6, [250, -178, 1.3]],
  [5.2, [212, -205, 1.5], 'ss'], [7.3, [212, -205, 1.5]], [7.9, [196, -200, 1.4], 'ss']];
function camAt(t) {
  let [x, y, z] = K(t, CAMK);
  if (t > 7.9) {
    const kp = ss(seg(t, 7.9, 9.1)), kz = eio(seg(t, 7.95, 9.3));
    x = lerp(x, END[0], kp); y = lerp(y, END[1], kp); z = lerp(z, 3, kz);
  }
  return { x, y, z };
}

// ---------- the bottle (L = 100 units, long axis +x, cork at +x) ----------
function bottlePath(g) {
  const r = 3;
  g.beginPath();
  g.moveTo(-50 + r, -15); g.lineTo(8, -15);
  g.bezierCurveTo(15.5, -15, 14.5, -5.5, 22, -5.5);
  g.lineTo(41, -5.5); g.lineTo(41, -6.8); g.lineTo(44, -6.8); g.lineTo(44, -4.5); g.lineTo(50, -4.5);
  g.lineTo(50, 4.5); g.lineTo(44, 4.5); g.lineTo(44, 6.8); g.lineTo(41, 6.8); g.lineTo(41, 5.5); g.lineTo(22, 5.5);
  g.bezierCurveTo(14.5, 5.5, 15.5, 15, 8, 15); g.lineTo(-50 + r, 15);
  g.quadraticCurveTo(-50, 15, -50, 15 - r); g.lineTo(-50, -15 + r); g.quadraticCurveTo(-50, -15, -50 + r, -15);
  g.closePath();
}
function drawBottle(g, x, y, a, lw) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // glass
  bottlePath(g); g.fillStyle = 'rgba(232,228,216,.62)'; g.fill();
  g.save(); bottlePath(g); g.clip();
  g.fillStyle = 'rgba(120,116,108,.38)'; g.fillRect(-52, 9.5, 76, 8); g.fillRect(20, 2.6, 24, 5);      // form shadow band, lower side
  g.restore();
  // rolled note
  g.fillStyle = P.white; g.strokeStyle = P.ink; g.lineWidth = lw * .62;
  g.beginPath(); g.roundRect(-38, -7.5, 39, 15, 2.2); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(1, 0, 2.6, 7.5, 0, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.arc(1.2, .6, 3.2, -1.2, 1.9); g.stroke();
  g.fillStyle = P.band; g.fillRect(-36.5, 3, 35, 3);
  // thread: band + little bow
  g.fillStyle = P.thread; g.strokeStyle = P.thread;
  g.fillRect(-20.4, -7.9, 4.6, 15.8);
  g.lineWidth = lw * .55;
  g.beginPath(); g.ellipse(-21.5, -10.2, 3.6, 2.1, -.5, 0, TAU); g.stroke();
  g.beginPath(); g.ellipse(-14.6, -10.2, 3.6, 2.1, .5, 0, TAU); g.stroke();
  // cork
  g.fillStyle = P.band; g.strokeStyle = P.ink; g.lineWidth = lw * .62;
  g.beginPath(); g.roundRect(43.4, -4.5, 6.6, 9, 1.4); g.fill();
  g.beginPath(); g.moveTo(44, -6.4); g.lineTo(44, 6.4); g.moveTo(41, -6.4); g.lineTo(41, 6.4); g.stroke();
  // highlights along the upper side
  g.strokeStyle = P.white; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(-43, -11); g.lineTo(-4, -11); g.stroke();
  g.beginPath(); g.moveTo(1, -11); g.lineTo(5, -10.8); g.stroke();
  g.lineWidth = 1.6; g.beginPath(); g.moveTo(25, -2.9); g.lineTo(38, -2.9); g.stroke();
  // ink outline
  bottlePath(g); g.strokeStyle = P.ink; g.lineWidth = lw; g.stroke();
  g.restore();
}

// ---------- drawing kit ----------
let BOIL = 0, LW = 2;                                  // boil drawing index (0..2), ink width in world units
const jb = s => (hash(s * 12.9898 + BOIL * 78.233) - .5) * 2 * LW * .22;   // ±1.3 px of line boil
function inkFill(g, fill, lw = LW) { g.fillStyle = fill; g.fill(); g.strokeStyle = P.ink; g.lineWidth = lw; g.stroke(); }
function shadeBand(g, pathFn, dx, dy, col = P.band) {  // one hard-edged form shadow on the lower right
  g.save(); pathFn(); g.clip(); g.fillStyle = col; g.fillRect(-2000, -2000, 4000, 4000);
  g.translate(dx, dy); pathFn(); g.fillStyle = P.white; g.fill(); g.restore();
}
function noodle(g, ax, ay, bx, by, bend, w, seed, fill = P.white) {
  const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
  const cx = mx - dy / d * bend + jb(seed), cy = my + dx / d * bend + jb(seed + 1);
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, bx, by);
  g.strokeStyle = P.ink; g.lineWidth = w + LW * 2; g.stroke();
  g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  return Math.atan2(by - cy, bx - cx);
}
// white four-finger glove; wrist at origin, fingers toward +x
function glove(g, x, y, a, type, seed, flip = 1) {
  g.save(); g.translate(x + jb(seed), y + jb(seed + 1)); g.rotate(a); g.scale(1, flip);
  const parts = [];
  parts.push(() => { g.beginPath(); g.moveTo(-9, -12); g.quadraticCurveTo(-4, 0, -9, 12); g.lineTo(6, 16); g.quadraticCurveTo(9, 0, 6, -16); g.closePath(); });   // flared cuff
  parts.push(() => { g.beginPath(); g.ellipse(21, 0, 17, 16, 0, 0, TAU); });
  const cap = (px, py, ang, len, r) => parts.push(() => { const [ex, ey] = rot(len, 0, ang); g.beginPath(); g.ellipse(px + ex / 2, py + ey / 2, len / 2 + r, r, ang, 0, TAU); });
  if (type === 'open') { cap(31, -10, -.55, 15, 7.2); cap(35, 0, 0, 17, 7.4); cap(31, 10, .55, 15, 7.2); cap(14, -12, -1.35, 10, 6.6); }
  else if (type === 'flat') { cap(30, -8, -.06, 22, 6.2); cap(32, 0, 0, 25, 6.4); cap(30, 8, .06, 22, 6.2); cap(18, 11, .9, 8, 6); }
  else { cap(31, -9, .3, 5, 7.6); cap(35, 1, 0, 5, 7.8); cap(31, 11, -.3, 5, 7.4); cap(17, -11, -.4, 9, 6.6); }   // fist / grip
  g.lineJoin = 'round'; g.strokeStyle = P.ink; g.lineWidth = LW * 2;
  for (const p of parts) { p(); g.stroke(); }
  g.fillStyle = P.white; for (const p of parts) { p(); g.fill(); }
  g.strokeStyle = P.ink; g.lineWidth = LW * .55; g.lineCap = 'round';
  g.beginPath(); g.moveTo(5.5, -11); g.quadraticCurveTo(8, 0, 5.5, 11); g.stroke();
  if (type !== 'fist') for (const yy of [-6, 0, 6]) { g.beginPath(); g.moveTo(15, yy); g.lineTo(25, yy * 1.15); g.stroke(); }
  else { g.beginPath(); g.moveTo(28, -3.5); g.lineTo(36, -4.5); g.moveTo(28, 5); g.lineTo(36, 6); g.stroke(); }
  g.restore();
}
function pieEye(g, x, y, rx, ry, look, state, seed) {
  x += jb(seed); y += jb(seed + 1);
  g.lineCap = 'round';
  if (state === 'happy' || state === 'squeeze') {
    g.strokeStyle = P.ink; g.lineWidth = LW * .9; g.beginPath();
    if (state === 'happy') { g.moveTo(x - rx, y + 3); g.quadraticCurveTo(x, y - ry * .75, x + rx, y + 3); }
    else { g.moveTo(x + rx, y - ry * .4); g.lineTo(x - rx * .7, y); g.lineTo(x + rx, y + ry * .4); }
    g.stroke(); return;
  }
  if (state === 'blink') { g.strokeStyle = P.ink; g.lineWidth = LW * .9; g.beginPath(); g.moveTo(x - rx, y); g.quadraticCurveTo(x, y + 5, x + rx, y); g.stroke(); return; }
  const k = state === 'wide' ? 1.32 : 1;
  rx *= k; ry *= k;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); inkFill(g, P.white, LW * .8);
  const px = x + look[0] * rx * .34, py = y + look[1] * ry * .24, prx = rx * .64, pry = ry * .74;
  g.save(); g.translate(px, py); g.scale(prx, pry);
  g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 1, -.22, -1.18 + TAU); g.closePath(); g.fillStyle = P.ink; g.fill();   // pie cut, upper right
  g.restore();
}

// ---------- the sailor: Breton stripes, pom-pom cap, bell-bottoms. Local origin = between the feet ----------
function sailorPose(tc) {
  const p = {};
  p.sq = K(tc, [[0, 1], [1.3, 1], [1.42, 1.1, 'back'], [1.72, .82], [1.8, .82], [GRAB, 1.1, 'ei'], [2.25, .92], [2.56, 1.14, 'back'], [2.9, 1], [4.28, 1],
    [4.42, 1.14, 'back'], [4.55, 1], [5.3, 1], [5.58, .8], [5.74, .8], [6.04, 1.13, 'back'], [6.3, 1.04], [6.66, 1.04], [6.917, 1], [6.96, .86, 'lin'], [7.25, 1, 'back'], [7.4, 1],
    [7.72, .85], [7.8, .85], [REL, 1.15, 'ei'], [8.3, 1, 'back']]);
  p.lean = K(tc, [[0, -9], [1.3, -9], [1.42, 4], [1.72, 13], [1.8, 13], [GRAB, -26, 'ei'], [2.25, -28], [2.56, 8, 'back'], [2.9, 0], [3.3, 0], [3.58, -5], [3.88, -5], [3.96, -11, 'eo'], [4.28, -11],
    [4.42, 9, 'back'], [4.62, 0], [5.3, 0], [5.58, 5], [5.74, 5], [6.04, -9, 'back'], [6.66, -9], [6.95, 0], [7.4, 0], [7.72, 17], [7.8, 18], [REL, -22, 'ei'], [8.35, -4, 'back'], [9.6, -4]]);
  p.jump = 0;
  if (tc >= 4.5417 && tc < 5.2917) {                       // two hops of delight
    const u = ((tc - 4.5417) / .375) % 1;
    p.jump = -34 * 4 * u * (1 - u); p.sq = u < .12 ? .86 : u > .86 ? .9 : 1.08;
  }
  p.sq *= 1 + .022 * breathe(tc);
  p.tilt = K(tc, [[0, -8], [1.3, -8], [1.42, 7, 'back'], [1.72, 4], [GRAB, -12], [2.25, -12], [2.56, 17, 'back'], [3.3, 17], [3.58, -4], [4.28, -4], [4.45, 9, 'back'], [4.7, -3], [5.3, -4],
    [5.58, 9], [5.74, 9], [6.04, -19, 'back'], [6.66, -19], [6.95, 0], [7.4, 0], [7.72, 10], [REL, -14, 'ei'], [8.4, -5]]) + wob(tc, 6.917, 5, 3.2, 7);
  // hat, relative to its home on the head: [x, y, rot°], and squash
  const hk = K(tc, [[5.5, [0, 0, 0]], [5.6, [0, 6, -3]], [5.74, [0, 7, -3]], [6.04, [62, -92, 36], 'back'], [6.66, [62, -92, 36]], [6.917, [0, 0, 0], 'ei']]);
  p.hat = { x: hk[0] + wob(tc, 6.04, -7, 2.6, 6), y: hk[1] + wob(tc, 6.04, 9, 2.6, 6), r: hk[2] + wob(tc, 6.04, 10, 2.6, 5) + wob(tc, 6.917, 9, 3.2, 6),
    sy: (tc >= 5.58 && tc < 5.76 ? .8 : 1) - (tc >= 6.917 ? .45 * Math.exp(-8 * (tc - 6.917)) * Math.cos(TAU * 3.2 * (tc - 6.917)) : 0) };
  p.curl = tc < 5.76 ? 0 : tc < 6.917 ? 1 + wob(tc, 5.76, -.9, 3.4, 5) - Math.exp(-14 * (tc - 5.76)) : 0;
  p.hR = K(tc, [[5.4, 0], [5.58, 1], [6.96, 1], [7.12, 0]]);
  // hands (local)
  p.L = K(tc, [[0, [-78, -300]], [1.3, [-78, -300]], [1.42, [-96, -334], 'back'], [1.72, [-4, -128]], [1.8, [-2, -128]], [GRAB, [-150, -60], 'ei'], [2.25, [-150, -60]],
    [2.56, [-22, -398], 'back'], [3.3, [-22, -396]], [3.58, [-108, -268]], [4.28, [-108, -268]], [4.5, [-130, -206], 'back'], [5.3, [-130, -206]], [5.6, [-134, -198]], [5.74, [-134, -198]],
    [6.04, [-138, -226], 'back'], [6.7, [-138, -226]], [7.0, [-130, -206]], [7.4, [-130, -206]], [7.72, [108, -322]], [7.8, [114, -318]], [REL, [-178, -300], 'ei'], [8.05, [-172, -168], 'eo'],
    [8.4, [-92, -150]], [8.7, [-70, -336], 'back'], [9.6, [-70, -336]]]);
  if (tc > 8.7) p.L = [p.L[0] + 26 * Math.sin(TAU * (tc - 8.7) * 2), p.L[1] + 6 * Math.cos(TAU * (tc - 8.7) * 4)];
  p.wL = K(tc, [[1.8, 0], [GRAB, 1, 'ei'], [2.25, 1], [2.48, 0, 'eo']]);
  p.R = K(tc, [[0, [60, -112]], [1.45, [60, -112]], [1.72, [-44, -150]], [1.8, [-44, -150]], [GRAB, [122, -232], 'ei'], [2.25, [122, -226]], [2.56, [60, -112]], [4.28, [60, -112]],
    [4.5, [98, -306], 'back'], [5.3, [98, -306]], [5.5, [60, -300]], [7.12, [60, -300]], [7.3, [72, -160]], [7.4, [72, -160]], [7.72, [-104, -192]], [7.8, [-106, -190]], [REL, [112, -196], 'ei'],
    [8.4, [60, -112], 'back'], [9.6, [60, -112]]]);
  if (tc >= 4.5 && tc < 5.3) p.R = [p.R[0] + 12 * Math.sin(TAU * tc * 4), p.R[1]];
  p.gL = tc < 1.3 ? 'flat' : tc < GRAB ? 'open' : tc < REL ? 'fist' : 'open';
  p.gR = (tc >= 1.8 && tc < 2.5) || (tc >= 4.45 && tc < 5.45) || (tc >= 7.72 && tc < 8.3) ? 'open' : 'fist';
  // the bottle in his hand: world angle (deg) and grip point along the bottle
  p.bA = K(tc, [[GRAB, -25], [2.25, -25], [2.56, -90, 'back'], [3.3, -90], [3.58, -7], [4.28, -7], [4.5, -62, 'back'], [7.4, -62], [7.72, -20], [7.8, -16], [REL, -150, 'ei']]) + wob(tc, 2.56, 9, 2.4, 5);
  p.gx = K(tc, [[GRAB, 14], [2.25, 14], [2.56, -40], [3.3, -40], [3.58, 20], [4.28, 20], [4.5, -40], [REL, -40]]);
  // face
  p.look = tc < 1.3 ? [-.7, .5] : tc < 2.3 ? [-.8, .7] : tc < 3.35 ? [-.25, -.95] : tc < 4.3 ? [-.9, 0] : tc < 7.45 ? [-.95, .15] : tc < 7.8 ? [.6, .2] : [-.9, .1];
  const blink = (tc >= .75 && tc < .9) || (tc >= 3.0 && tc < 3.12) || (tc >= 5.0 && tc < 5.12) || (tc >= 8.45 && tc < 8.6);
  p.eyeN = blink ? 'blink' : tc >= 1.3 && tc < 1.55 ? 'wide' : tc >= 3.5 && tc < 4.3 ? 'squeeze' : tc >= 4.3 && tc < 4.55 ? 'wide' : tc >= 5.95 && tc < 6.92 ? 'happy' : 'open';
  p.eyeF = blink ? 'blink' : tc >= 1.3 && tc < 1.55 ? 'wide' : tc >= 4.3 && tc < 4.62 ? 'huge' : tc >= 5.95 && tc < 6.92 ? 'happy' : 'open';
  p.mouth = tc < 1.3 ? 'smile' : tc < 1.6 ? 'o' : tc < 2.3 ? 'tongue' : tc < 3.4 ? 'grin' : tc < 4.3 ? 'pucker' : tc < 4.5 ? 'O' : tc < 5.45 ? 'grin' : tc < 5.8 ? 'smile' : tc < 7.0 ? 'grin' : tc < 7.45 ? 'smile' : tc < 7.85 ? 'tongue' : 'grin';
  return p;
}

function drawHead(g, p, tc) {
  const S = 300;
  // spring curl under the hat
  if (p.curl > .02) {
    const h = 44 * p.curl; g.strokeStyle = P.ink; g.lineWidth = LW * .8; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(4, -50);
    for (let i = 1; i <= 12; i++) g.lineTo(4 + (i % 2 ? 9 : -9) * (i < 12 ? 1 : 0) + jb(S + 40 + i) * .5, -50 - h * i / 12);
    g.stroke();
  }
  // ear, skull + muzzle (outline the union)
  const skull = () => { g.beginPath(); g.ellipse(jb(S), jb(S + 1), 60, 54, 0, 0, TAU); };
  const muzz = () => { g.beginPath(); g.ellipse(-22 + jb(S + 2), 20 + jb(S + 3), 45, 31, -.1, 0, TAU); };
  g.beginPath(); g.ellipse(53, 2, 14, 16, 0, 0, TAU); inkFill(g, P.white);
  g.beginPath(); g.arc(54, 3, 6.5, .4, 4.2); g.strokeStyle = P.ink; g.lineWidth = LW * .6; g.stroke();
  g.strokeStyle = P.ink; g.lineWidth = LW * 2; skull(); g.stroke(); muzz(); g.stroke();
  g.fillStyle = P.white; skull(); g.fill(); muzz(); g.fill();
  shadeBand(g, () => { g.beginPath(); g.ellipse(0, 0, 60, 54, 0, 0, TAU); g.ellipse(-22, 20, 45, 31, -.1, 0, TAU); }, -10, -8);
  // freckles
  g.fillStyle = P.ink; for (const [fx, fy] of [[14, 16], [22, 22], [13, 26]]) { g.beginPath(); g.arc(fx, fy, 1.7, 0, TAU); g.fill(); }
  // eyes (far one first)
  if (p.eyeF === 'huge') pieEye(g, -34, -22, 22, 34, [-.6, 0], 'open', S + 10);
  else pieEye(g, -34, -20, 12.5, 22, p.look, p.eyeF, S + 10);
  pieEye(g, -4, -21, 15, 24, p.look, p.eyeN, S + 12);
  // mouth
  g.strokeStyle = P.ink; g.lineWidth = LW * .85; g.lineCap = 'round'; g.lineJoin = 'round';
  const m = p.mouth, mj = jb(S + 20);
  if (m === 'smile') {
    g.beginPath(); g.moveTo(-54, 24); g.quadraticCurveTo(-26 + mj, 46, 4, 22); g.stroke();
    g.beginPath(); g.moveTo(1, 15); g.quadraticCurveTo(9, 20, 5, 28); g.stroke();
  } else if (m === 'grin' || m === 'tongue') {
    g.beginPath(); g.moveTo(-56, 20); g.quadraticCurveTo(-26, 26, 4, 18); g.quadraticCurveTo(-8 + mj, 50, -30, 48); g.quadraticCurveTo(-50, 44, -56, 20); g.closePath(); inkFill(g, P.ink, LW * .85);
    g.save(); g.clip(); g.fillStyle = m === 'tongue' ? P.ink : P.mid; g.beginPath(); g.ellipse(-24, 48, 16, 10, 0, 0, TAU); g.fill();
    g.fillStyle = P.white; g.fillRect(-60, 15, 70, 9.5); g.restore();
    g.beginPath(); g.moveTo(1, 11); g.quadraticCurveTo(10, 17, 6, 26); g.stroke();
    if (m === 'tongue') { g.beginPath(); g.ellipse(-50, 40, 9, 6.5, .5, 0, TAU); inkFill(g, P.band, LW * .7); }
  } else {
    const r = m === 'O' ? 13 : m === 'o' ? 8 : 5.5;
    g.beginPath(); g.ellipse(-40, 30, r * .8, r, 0, 0, TAU); inkFill(g, P.ink, LW * .85);
    if (m === 'pucker') { g.beginPath(); g.moveTo(-28, 24); g.lineTo(-22, 22); g.moveTo(-28, 34); g.lineTo(-22, 37); g.stroke(); }
  }
  // nose
  g.beginPath(); g.ellipse(-60 + jb(S + 30), 2 + jb(S + 31), 16, 12.5, -.15, 0, TAU); g.fillStyle = P.ink; g.fill();
  g.beginPath(); g.ellipse(-65, -3, 4.5, 2.6, -.5, 0, TAU); g.fillStyle = P.white; g.fill();
}
// pom-pom cap; origin = bottom centre of its band. vel = hat velocity for follow-through
function drawHat(g, h, vel, tc) {
  g.save(); g.translate(2 + h.x, -44 + h.y); g.rotate((-8 + h.r) * RAD); g.scale(1 / Math.sqrt(Math.max(.4, h.sy)), h.sy);
  const S = 400, lagx = clamp(-vel[0] * .05, -22, 22), lagy = clamp(-vel[1] * .05, -22, 22);
  // ribbons (ink) trailing from the back of the band
  for (let i = 0; i < 2; i++) {
    const ph = tc * 9 + i * 1.7, len = 50 + i * 8, bx = 44, by = -8 + i * 3;
    const ex = bx + len * .55 + lagx * 1.6, ey = by + len * .7 + lagy * 1.6 + i * 6;
    g.beginPath(); g.moveTo(bx, by - 4);
    g.quadraticCurveTo(bx + 22 + Math.sin(ph) * 7 + lagx, by + 6 + lagy * .5, ex + Math.sin(ph + 1) * 5, ey);
    g.lineTo(ex - 9, ey + 5); g.quadraticCurveTo(bx + 12 + Math.sin(ph) * 7 + lagx, by + 16 + lagy * .5, bx - 2, by + 4); g.closePath();
    g.fillStyle = P.ink; g.fill();
  }
  // puffy crown
  const crown = () => { g.beginPath(); g.moveTo(-46, -8); g.bezierCurveTo(-78 + jb(S), -22, -70, -44 + jb(S + 1), -20, -44); g.lineTo(20, -44); g.bezierCurveTo(70, -44 + jb(S + 2), 78 + jb(S + 3), -22, 46, -8); g.closePath(); };
  crown(); inkFill(g, P.white);
  shadeBand(g, crown, -9, -7);
  crown(); g.strokeStyle = P.ink; g.lineWidth = LW; g.stroke();
  // band
  g.beginPath(); g.roundRect(-47, -15, 94, 16, 5); inkFill(g, P.ink);
  g.strokeStyle = P.white; g.lineWidth = LW * .45; g.beginPath(); g.moveTo(-40, -7); g.lineTo(40, -7); g.stroke();
  // pom-pom lags behind
  g.beginPath(); g.arc(lagx * .5, -52 + lagy * .5 + Math.abs(lagx) * .1, 11.5, 0, TAU); inkFill(g, P.dark);
  g.beginPath(); g.arc(-3.5 + lagx * .5, -56 + lagy * .5, 3, 0, TAU); g.fillStyle = P.mid; g.fill();
  g.restore();
}

// returns the sailor's own matrix (local -> tug) so callers can map points
function sailorMatrix(p) {
  return new DOMMatrix().translate(-92, -37 + p.jump).rotate(p.lean).scale(1 / Math.sqrt(p.sq), p.sq);
}
const headMatrix = p => new DOMMatrix().translate(0, -200).rotate(p.tilt).translate(-6, -48);

// ---------- tug ----------
function tugState(tc) {
  const x = 330 + 780 * (1 - eo(seg(tc, .12, 1.36)));
  const moving = 1 - seg(tc, 1.0, 1.4);
  const p = sailorPose(tc);
  const rock = wob(tc, 1.33, -6, 1.5, 3.6) + .11 * p.lean + 1.1 * Math.sin(TAU * tc / 1) - 3 * moving + (tc >= LAND ? 0 : 0);
  const y = -5 * Math.abs(Math.sin(Math.PI * tc / BEAT)) * (1 + 1.2 * moving) + (p.jump < -4 ? 3 : 0) + wob(tc, 5.2917, 5, 2, 5);
  return { x, y, rock, sq: 1 + .045 * breathe(tc), p };
}
const tugMatrix = T => new DOMMatrix().translate(T.x, T.y + 6).rotate(T.rock).scale(1 / Math.sqrt(T.sq), T.sq);

function drawTugBack(g, T, tc) {
  const S = 600;
  // flag at the stern
  g.strokeStyle = P.ink; g.lineWidth = LW; g.lineCap = 'round';
  g.beginPath(); g.moveTo(214, -40); g.lineTo(220, -128); g.stroke();
  const fw = Math.sin(TAU * tc * 2);
  g.beginPath(); g.moveTo(220, -128); g.quadraticCurveTo(240, -134 + fw * 6, 262, -116 - fw * 5); g.quadraticCurveTo(240, -112 + fw * 5, 219, -100); g.closePath(); inkFill(g, P.white);
  // cabin
  const cab = () => { g.beginPath(); g.moveTo(52 + jb(S), -36); g.lineTo(60 + jb(S + 1), -150); g.lineTo(196 + jb(S + 2), -150); g.lineTo(204 + jb(S + 3), -36); g.closePath(); };
  cab(); inkFill(g, P.cabin);
  g.save(); cab(); g.clip(); g.fillStyle = P.band; g.fillRect(170, -160, 60, 140); g.restore();
  cab(); g.strokeStyle = P.ink; g.lineWidth = LW; g.stroke();
  // porthole
  g.beginPath(); g.arc(112, -98, 27, 0, TAU); inkFill(g, P.white);
  g.beginPath(); g.arc(112, -98, 19, 0, TAU); inkFill(g, P.dark, LW * .7);
  g.strokeStyle = P.white; g.lineWidth = LW * .8; g.beginPath(); g.arc(112, -98, 12, 3.4, 4.5); g.stroke();
  // lifebuoy on the wall
  g.beginPath(); g.arc(166, -84, 19, 0, TAU); g.arc(166, -84, 8.5, 0, TAU, true); g.fillStyle = P.white; g.fill('evenodd');
  g.strokeStyle = P.ink; g.lineWidth = LW * .8; g.beginPath(); g.arc(166, -84, 19, 0, TAU); g.stroke(); g.beginPath(); g.arc(166, -84, 8.5, 0, TAU); g.stroke();
  g.lineWidth = LW * 1.5; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; g.beginPath(); g.moveTo(166 + Math.cos(a) * 9, -84 + Math.sin(a) * 9); g.lineTo(166 + Math.cos(a) * 18.5, -84 + Math.sin(a) * 18.5); g.stroke(); }
  // smokestack breathes harder than the rest
  g.save(); g.translate(150, -160); g.rotate(.08); const bs = 1 + .1 * breathe(tc); g.scale(1 / Math.sqrt(bs), bs);
  g.beginPath(); g.moveTo(-21, 0); g.lineTo(-25 + jb(S + 8), -92); g.lineTo(25 + jb(S + 9), -92); g.lineTo(21, 0); g.closePath(); inkFill(g, P.white);
  g.fillStyle = P.band; g.beginPath(); g.moveTo(8, 0); g.lineTo(10, -92); g.lineTo(25, -92); g.lineTo(21, 0); g.fill();
  g.beginPath(); g.moveTo(-24.2, -70); g.lineTo(-25, -92); g.lineTo(25, -92); g.lineTo(24.2, -70); g.closePath(); inkFill(g, P.ink);
  g.beginPath(); g.ellipse(0, -93, 27, 6, 0, 0, TAU); inkFill(g, P.ink);
  g.beginPath(); g.moveTo(-21, 0); g.lineTo(-25, -92); g.lineTo(25, -92); g.lineTo(21, 0); g.closePath(); g.strokeStyle = P.ink; g.lineWidth = LW; g.stroke();
  g.restore();
  // roof slab
  g.beginPath(); g.roundRect(40 + jb(S + 5), -166, 176, 17, 6); inkFill(g, P.dark);
}
function drawTugHull(g, T, tc) {
  const S = 650;
  const hull = () => {
    g.beginPath(); g.moveTo(-236 + jb(S), -66);
    g.bezierCurveTo(-226, -10, -196, 44, -150, 52); g.lineTo(196, 52);
    g.bezierCurveTo(226, 46, 240, -4, 244 + jb(S + 1), -46);
    g.quadraticCurveTo(0, -18 + jb(S + 2), -236 + jb(S), -66); g.closePath();
  };
  hull(); inkFill(g, P.hull);
  // white gunwale stripe following the sheer
  g.save(); hull(); g.clip();
  g.beginPath(); g.moveTo(-240, -66); g.quadraticCurveTo(0, -18, 248, -46); g.lineTo(248, -28); g.quadraticCurveTo(0, -1, -240, -46); g.closePath(); g.fillStyle = P.white; g.fill();
  g.strokeStyle = P.ink; g.lineWidth = LW * .8; g.beginPath(); g.moveTo(248, -28); g.quadraticCurveTo(0, -1, -240, -46); g.stroke();
  g.restore();
  hull(); g.strokeStyle = P.ink; g.lineWidth = LW; g.stroke();
  // rivets + tyre fenders
  g.fillStyle = P.mid; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-170 + i * 46, 14 + Math.abs(i - 4) * -1.6, 2.6, 0, TAU); g.fill(); }
  for (const fx of [-128, 20, 150]) {
    const sw = Math.sin(TAU * tc / 1 + fx) * 3;
    g.strokeStyle = P.ink; g.lineWidth = LW * .6; g.beginPath(); g.moveTo(fx, -24 + Math.abs(fx) * .04); g.lineTo(fx + sw, -2); g.stroke();
    g.beginPath(); g.arc(fx + sw, 14, 19, 0, TAU); inkFill(g, P.ink, LW * .6);
    g.beginPath(); g.arc(fx + sw, 14, 8, 0, TAU); g.fillStyle = P.mid; g.fill();
    g.strokeStyle = P.mid; g.lineWidth = LW * .5; g.beginPath(); g.arc(fx + sw, 14, 14, 3.5, 4.6); g.stroke();
  }
}

function drawSailor(g, CM, TM, T, tc, held) {
  const p = T.p, SM = sailorMatrix(p), HM = headMatrix(p), full = CM.multiply(TM).multiply(SM);
  const inv = TM.multiply(SM).inverse();
  // hat hand point (sailor local)
  const hat = p.hat, hv = (() => { const q = sailorPose(tc - 1 / 12).hat; return [(hat.x - q.x) * 12, (hat.y - q.y) * 12]; })();
  const [hox, hoy] = rot(44, -20, (-8 + hat.r) * RAD);
  const hatHand = HM.transformPoint({ x: 2 + hat.x + hox, y: -44 + hat.y + hoy });
  let L = p.L, R = mix(p.R, [hatHand.x, hatHand.y], p.hR);
  if (p.wL > 0 && held.grabWorld) { const q = inv.transformPoint({ x: held.grabWorld[0], y: held.grabWorld[1] }); L = mix(L, [q.x, q.y], p.wL); }
  // spyglass: keep the cork on his far eye
  let tele = null;
  if (tc >= 3.58 - 1e-6 && tc < 4.28) {
    const e = HM.transformPoint({ x: -40, y: -21 }), a = p.bA * RAD, [ox, oy] = rot(-50 + p.gx, 0, a);
    // hand sits at grip point gx along the bottle whose cork tip touches the eye
    L = [e.x + rot(-50, 0, a)[0] + rot(50 + p.gx, 0, a)[0] * 0 + rot(p.gx, 0, a)[0], e.y + rot(-50, 0, a)[1] + rot(p.gx, 0, a)[1]];
    tele = 1;
  }
  g.setTransform(full);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // legs: white bell-bottoms, big shoes
  const legs = [[-17, -84, -20, -16, 5, 100], [19, -84, 26, -16, -5, 110]];
  for (const [ax, ay, bx, by, bend, sd] of legs) {
    noodle(g, ax, ay, bx, by, bend, 17, sd);
    g.beginPath(); g.moveTo(bx - 9, by - 12); g.lineTo(bx - 17 + jb(sd + 5), by + 6); g.lineTo(bx + 17 + jb(sd + 6), by + 6); g.lineTo(bx + 9, by - 12); g.closePath(); inkFill(g, P.white);
    g.beginPath(); g.ellipse(bx - 14, by + 12, 34, 15, -.06, 0, TAU); inkFill(g, P.ink);
    g.beginPath(); g.ellipse(bx - 30, by + 6, 9, 3.6, -.35, 0, TAU); g.fillStyle = P.white; g.fill();
  }
  // pear body
  const body = () => { g.beginPath(); g.moveTo(-30 + jb(200), -196); g.bezierCurveTo(-52, -182, -72 + jb(201), -116, -54, -80); g.quadraticCurveTo(0, -62 + jb(202), 54, -80); g.bezierCurveTo(72 + jb(203), -116, 52, -182, 30 + jb(204), -196); g.quadraticCurveTo(0, -206, -30 + jb(200), -196); g.closePath(); };
  body(); inkFill(g, P.white);
  g.save(); body(); g.clip();
  g.fillStyle = P.band; g.beginPath(); g.ellipse(74, -120, 38, 90, 0, 0, TAU); g.fill();
  g.strokeStyle = P.ink; g.lineWidth = 8.5;
  for (let i = 0; i < 5; i++) { const yy = -186 + i * 18.5; g.beginPath(); g.moveTo(-80, yy - 4); g.quadraticCurveTo(0, yy + 9, 80, yy - 4); g.stroke(); }
  g.fillStyle = P.white; g.fillRect(-90, -106, 180, 60);
  g.fillStyle = P.band; g.beginPath(); g.ellipse(76, -84, 34, 40, 0, 0, TAU); g.fill();
  g.strokeStyle = P.ink; g.lineWidth = LW * .8; g.beginPath(); g.moveTo(-80, -110); g.quadraticCurveTo(0, -97, 80, -110); g.stroke();
  g.fillStyle = P.ink; for (const bx of [-18, 6]) { g.beginPath(); g.arc(bx, -92, 3.4, 0, TAU); g.fill(); }
  g.restore();
  body(); g.strokeStyle = P.ink; g.lineWidth = LW; g.stroke();
  const armBack = tc >= 7.5 && tc < REL - 1e-6, SL = [-36, -176], dL = Math.hypot(L[0] - SL[0], L[1] - SL[1]), visor = p.gL === 'flat';
  const drawArmL = () => noodle(g, SL[0], SL[1], L[0] - (visor ? -20 : 0), L[1] + (visor ? 6 : 0), (visor ? -1 : 1) * clamp(44 - dL * .12, 6, 44) * (L[0] > 0 ? -1 : 1), 15, 240);
  let aL0 = 0; if (armBack) aL0 = drawArmL();
  // head (+hat)
  g.setTransform(full.multiply(HM));
  drawHead(g, p, tc);
  drawHat(g, hat, hv, tc);
  g.setTransform(full);
  // neckerchief knot
  g.beginPath(); g.moveTo(-34, -196); g.lineTo(-10 + jb(210), -168); g.lineTo(-20, -148 + jb(211)); g.lineTo(-30, -166); g.lineTo(-44, -152); g.lineTo(-40, -174); g.closePath(); inkFill(g, P.ink, LW * .6);
  // right (screen-right) arm
  const SR = [38, -176];
  const dR = Math.hypot(R[0] - SR[0], R[1] - SR[1]);
  const aR = noodle(g, SR[0], SR[1], R[0], R[1], clamp(46 - dR * .12, 8, 46) * (R[1] < -230 ? 1 : 1), 15, 220);
  const gRa = p.hR > .5 ? aR : aR;
  glove(g, R[0], R[1], gRa, p.gR, 230, -1);
  // left arm (the bottle arm)
  if (!armBack) aL0 = drawArmL();
  let aL = visor ? Math.PI : aL0;
  let bottle = null;
  if (held.on) {
    const a = p.bA * RAD, w = TM.multiply(SM).transformPoint({ x: L[0], y: L[1] }), [ox, oy] = rot(p.gx, 0, a);
    bottle = { x: w.x - ox, y: w.y - oy, a };
    g.setTransform(CM); drawBottle(g, bottle.x, bottle.y, a, LW);
    g.setTransform(full);
    // grip across the bottle
    aL = a + Math.PI / 2 - p.lean * RAD;
    const [gx0, gy0] = rot(-21, 0, aL); glove(g, L[0] + gx0, L[1] + gy0, aL, 'fist', 250);
  } else if (visor) glove(g, L[0] + 20, L[1] + 6, aL, 'flat', 250);
  else glove(g, L[0], L[1], aL, p.gL, 250);
  return { bottle, headW: TM.multiply(SM).multiply(HM).transformPoint({ x: 0, y: 0 }) };
}

// ---------- sea ----------
const ROWS = [   // y, amplitude, period, speed, phase; rows 0-2 behind the bottle, 3+ in front
  { y: -40, a: 4, p: 44, v: 10 }, { y: -18, a: 6, p: 58, v: -16 }, { y: 6, a: 8, p: 74, v: 22 },
  { y: 38, a: 9, p: 92, v: -30 }, { y: 62, a: 12, p: 112, v: 38 }, { y: 104, a: 14, p: 136, v: -46 }, { y: 154, a: 16, p: 160, v: 54 }, { y: 212, a: 18, p: 190, v: -62 },
];
function waveRow(g, i, tc, x0, x1, yb) {
  const r = ROWS[i], off = r.v * tc + i * 37, y = r.y + Math.sin(TAU * tc / (BEAT * 2) + i * 1.9) * r.a * .32;
  const s = Math.floor((x0 - off) / r.p) - 1, n = Math.ceil((x1 - x0) / r.p) + 3;
  const top = () => { let x = s * r.p + off; g.moveTo(x, y - r.a); for (let k = 0; k < n; k++, x += r.p) g.quadraticCurveTo(x + r.p / 2, y + r.a * 1.5, x + r.p, y - r.a); return x; };
  g.beginPath(); const xe = top(); g.lineTo(xe, yb); g.lineTo(s * r.p + off, yb); g.closePath(); g.fillStyle = P.sea[i]; g.fill();
  g.beginPath(); top(); g.strokeStyle = P.ink; g.lineWidth = LW * .8; g.lineJoin = 'round'; g.stroke();
  // foam curl under every crest + a white lick
  g.lineCap = 'round';
  for (let k = 0, x = s * r.p + off; k < n; k++, x += r.p) {
    g.strokeStyle = P.white; g.lineWidth = Math.max(LW * .7, r.a * .22);
    g.beginPath(); g.moveTo(x + r.p * .14, y - r.a * .1); g.quadraticCurveTo(x + r.p * .3, y + r.a * .85, x + r.p * .52, y + r.a * .72); g.stroke();
    if ((k + s + i) % 3 === 0) { g.strokeStyle = P.ink; g.lineWidth = LW * .5; g.beginPath(); g.moveTo(x + r.p * .6, y + r.a * 2.3); g.quadraticCurveTo(x + r.p * .78, y + r.a * 2.9, x + r.p * .96, y + r.a * 2.3); g.stroke(); }
  }
}
function splash(g, x, y, t, t0, size) {
  const tau = t - t0; if (tau < 0 || tau > .6) return;
  const tq = Math.floor(tau * 12) / 12;
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * .3 + (hash(i * 3.1 + t0) - .5) * .2, v = size * (2.6 + hash(i * 7.7 + t0) * 1.8);
    const dx = Math.cos(a) * v * tq, dy = Math.sin(a) * v * tq + size * 6.5 * tq * tq;
    if (dy > 4) continue;
    const r = size * (.07 + hash(i + t0) * .05) * (1 - tau * .5);
    g.save(); g.translate(x + dx, y + dy); g.rotate(Math.atan2(Math.sin(a) * v + size * 13 * tq, Math.cos(a) * v) - Math.PI / 2);
    g.beginPath(); g.moveTo(0, -r * 2.4); g.quadraticCurveTo(r * 1.3, 0, 0, r); g.quadraticCurveTo(-r * 1.3, 0, 0, -r * 2.4); g.closePath(); inkFill(g, P.white, LW * .6); g.restore();
  }
  for (let k = 0; k < 2; k++) {
    const rr = size * (.5 + tq * 2.2 + k * .5); g.strokeStyle = k ? P.ink : P.white; g.lineWidth = LW * (k ? .5 : .9);
    g.beginPath(); g.ellipse(x, y + 4, rr, rr * .22, 0, Math.PI * 1.05, Math.PI * 1.95, false); g.stroke();
  }
}

// ---------- sky painting, cached once ----------
const SKW = 2160, SKH = 1620;
const sky = document.createElement('canvas'); sky.width = SKW; sky.height = SKH;
(function paintSky() {
  const g = sky.getContext('2d'), R = mulberry(8108);
  const gr = g.createLinearGradient(0, 0, 0, SKH); gr.addColorStop(0, P.skyT); gr.addColorStop(.75, P.skyB); gr.addColorStop(1, '#c6c2b4');
  g.fillStyle = gr; g.fillRect(0, 0, SKW, SKH);
  for (let i = 0; i < 130; i++) {      // watercolour blotches
    const x = R() * SKW, y = R() * SKH, r = 60 + R() * 220, d = R() > .5;
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, d ? 'rgba(60,58,52,.07)' : 'rgba(250,246,232,.08)'); rg.addColorStop(1, 'rgba(128,128,128,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // sun with stubby rays
  const sx = 520, sy = 420;
  g.fillStyle = '#dedacc'; g.strokeStyle = '#6d6a63'; g.lineWidth = 3;
  g.beginPath(); g.arc(sx, sy, 92, 0, TAU); g.fill(); g.stroke();
  g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#d2cebf';
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.beginPath(); g.moveTo(sx + Math.cos(a) * 118, sy + Math.sin(a) * 118); g.lineTo(sx + Math.cos(a) * (150 + (i % 2) * 26), sy + Math.sin(a) * (150 + (i % 2) * 26)); g.stroke(); }
  // clouds: lumpy, outlined, one shadow band
  const cloud = (cx, cy, s) => {
    const lumps = [[-1.5, .1, .62], [-.75, -.35, .8], [.1, -.6, 1], [.95, -.3, .78], [1.6, .12, .58], [.2, .1, .9], [-.6, .15, .8]];
    const path = () => { g.beginPath(); for (const [x, y, r] of lumps) { g.moveTo(cx + x * s + r * s * .7, cy + y * s); g.arc(cx + x * s, cy + y * s, r * s * .7, 0, TAU); } g.rect(cx - 1.6 * s, cy, 3.3 * s, s * .5); };
    g.lineWidth = 7; g.strokeStyle = '#6d6a63'; g.lineJoin = 'round'; path(); g.stroke();
    g.fillStyle = P.cloud; path(); g.fill();
    g.save(); path(); g.clip(); g.fillStyle = P.cloudS; g.fillRect(cx - 3 * s, cy + s * .22, 6 * s, s); g.restore();
  };
  for (const [x, y, s] of [[1500, 330, 120], [960, 620, 84], [300, 800, 100], [1880, 760, 96], [1250, 950, 70], [640, 1090, 60], [1700, 1150, 80], [200, 240, 70], [1040, 180, 64], [1960, 200, 60]]) cloud(x, y, s);
  // paper grain
  const n = document.createElement('canvas'); n.width = n.height = 256; const ng = n.getContext('2d'), id = ng.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = R() * 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 16; }
  ng.putImageData(id, 0, 0); g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, SKW, SKH);
})();

// ---------- title-card captions with a bouncing ball ----------
const CAPS = [
  { text: 'A sailor made of ink and rubber', t0: .3, t1: 5.3, s0: .3, s1: 3.3 },
  { text: 'Tipped his hat to me', t0: 5.3, t1: DUR - .3, s0: 5.3, s1: 7.4 },
];
const CAPSIZE = 62, CAPY = 944;
function caption(g, t) {
  const c = CAPS.find(c => t >= c.t0 && t < c.t1); if (!c) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.font = `${CAPSIZE}px "IM Fell English SC"`; g.textAlign = 'left'; g.textBaseline = 'middle';
  const tw = g.measureText(c.text).width, w = tw + 120, h = 104, x0 = 960 - w / 2, y0 = CAPY - h / 2;
  g.fillStyle = '#0f0e0c'; g.beginPath(); g.roundRect(x0, y0, w, h, 12); g.fill();
  g.strokeStyle = P.paper; g.lineWidth = 2.6; g.beginPath(); g.roundRect(x0 + 8, y0 + 8, w - 16, h - 16, 8); g.stroke();
  g.lineWidth = 1.1; g.beginPath(); g.roundRect(x0 + 14, y0 + 14, w - 28, h - 28, 5); g.stroke();
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const ax = sx > 0 ? x0 + 14 : x0 + w - 14, ay = sy > 0 ? y0 + 14 : y0 + h - 14;
    g.fillStyle = '#0f0e0c'; g.beginPath(); g.arc(ax + sx * 9, ay + sy * 9, 10, 0, TAU); g.fill();
    g.fillStyle = P.paper; g.beginPath(); g.arc(ax + sx * 9, ay + sy * 9, 3.4, 0, TAU); g.fill();
    g.lineWidth = 1.5; g.beginPath(); g.arc(ax + sx * 9, ay + sy * 9, 8, 0, TAU); g.stroke();
  }
  g.fillStyle = P.paper; g.fillText(c.text, 960 - tw / 2, CAPY + 2);
  // the ball hops from word to word across the sung span (on twos, like the cast)
  const words = c.text.split(' '), n = words.length, cs = []; let acc = 0;
  for (const wd of words) { const ww = g.measureText(wd).width; cs.push(960 - tw / 2 + acc + ww / 2); acc += ww + g.measureText(' ').width; }
  const tq = Math.floor(t * 12 + 1e-6) / 12, u = clamp((tq - c.s0) / (c.s1 - c.s0), 0, .9999) * n, i = Math.floor(u), f = u - i;
  const hop = .45, k = clamp(f / hop);                       // first part of each slot is the hop, the rest sits on the word
  const xa = i ? cs[i - 1] : cs[0] - 90, bx = lerp(xa, cs[i], ss(k)), by = y0 - 15 - 46 * 4 * k * (1 - k);
  const sqz = k >= 1 && f < hop + .2 ? .72 : 1;
  g.beginPath(); g.ellipse(bx, by + (1 - sqz) * 16 - 3, 16 / Math.sqrt(sqz), 16 * sqz, 0, 0, TAU);
  g.fillStyle = P.white; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 5; g.stroke();
  g.beginPath(); g.arc(bx - 4, by - 4 + (1 - sqz) * 13, 3, 0, TAU); g.fillStyle = '#fff'; g.fill();
  g.restore();
}

// ---------- the scene ----------
const main = document.getElementById('c'), mg = main.getContext('2d');
const scene = document.createElement('canvas'); scene.width = 1920; scene.height = 1080;
const g = scene.getContext('2d');
const GATE = { x: 240, y: 0, w: 1440, h: 1080, r: 28 };

function freeBottle(t) {
  const e0 = ss(seg(t, .125, .75));
  return { x: 0, y: 2.6 * Math.sin(TAU * t / 1.0) * e0, a: (-25 + 3.2 * Math.sin(TAU * t / 1.0 + 1.1) * e0) * RAD };
}
function heldBottleAt(tc) {     // world pose of the bottle in his hand (used for the release)
  const T = tugState(tc), p = T.p, M = tugMatrix(T).multiply(sailorMatrix(p)), w = M.transformPoint({ x: p.L[0], y: p.L[1] }), a = p.bA * RAD, [ox, oy] = rot(p.gx, 0, a);
  return { x: w.x - ox, y: w.y - oy, a };
}
const REL_POSE = heldBottleAt(REL);
function flyBottle(t) {
  if (t < LAND) {
    const u = (t - REL) / FLY;
    return { x: lerp(REL_POSE.x, END[0], u), y: lerp(REL_POSE.y, END[1], u) - 215 * 4 * u * (1 - u), a: lerp(REL_POSE.a, -385 * RAD, u) };
  }
  const tau = t - LAND, env = 1 - ss(seg(t, 9.12, 9.44));
  return { x: END[0], y: 30 * Math.exp(-4.2 * tau) * Math.sin(TAU * 1.35 * tau) * env, a: (-25 - 17 * Math.exp(-4.2 * tau) * Math.sin(TAU * 1.35 * tau)) * RAD * 1 + 0 * env };
}

function drawScene(t) {
  const tc = Math.floor(t * 12 + 1e-6) / 12;
  BOIL = Math.floor(t * 12 + 1e-6) % 3;
  const cam = camAt(t), z = cam.z; LW = 6 / z;
  const CM = new DOMMatrix().translate(960, 560).scale(z).translate(-cam.x, -cam.y);
  const wx0 = cam.x - 760 / z, wx1 = cam.x + 760 / z, wyb = cam.y + 560 / z;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  // sky with a slower parallax
  const zs = 1 + (z - 1.3) * .2, sxo = 960 - (1080 + cam.x * .28) * zs, syo = 560 - (930 + cam.y * .28) * zs;
  g.drawImage(sky, sxo, syo, SKW * zs, SKH * zs);
  g.setTransform(CM); g.lineJoin = 'round'; g.lineCap = 'round';
  // far sea + horizon
  g.fillStyle = P.seaFar; g.fillRect(wx0, -62, wx1 - wx0, wyb + 62 + 20);
  g.strokeStyle = P.ink; g.lineWidth = LW * .55; g.beginPath(); g.moveTo(wx0, -62); g.lineTo(wx1, -62); g.stroke();
  // lighthouse rock on the horizon
  g.save(); g.translate(-128, -62);
  g.beginPath(); g.moveTo(-64, 0); g.quadraticCurveTo(-46, -30, -14, -26); g.quadraticCurveTo(22, -40, 44, -16); g.quadraticCurveTo(60, -10, 66, 0); g.closePath(); inkFill(g, P.dark, LW * .7);
  g.beginPath(); g.moveTo(-8, -26); g.lineTo(-3, -92); g.lineTo(15, -92); g.lineTo(20, -28); g.closePath(); inkFill(g, P.cloud, LW * .7);
  g.fillStyle = P.hull; g.fillRect(-6.4, -52, 25, 11); g.fillRect(-4.4, -78, 21, 8);
  g.beginPath(); g.rect(-6, -106, 24, 14); inkFill(g, P.paper, LW * .7);
  g.beginPath(); g.moveTo(-10, -106); g.lineTo(6, -122); g.lineTo(22, -106); g.closePath(); inkFill(g, P.hull, LW * .7);
  g.restore();
  for (let i = 0; i < 3; i++) waveRow(g, i, tc, wx0, wx1, wyb + 20);

  // who has the bottle?
  const T = tugState(tc), TM = tugMatrix(T);
  const heldOn = tc >= GRAB - 1e-6 && tc < REL - 1e-6;
  const fb = freeBottle(tc < 1.7 ? t : tc);
  const held = { on: heldOn, grabWorld: null };
  { const [gx, gy] = rot(14, 0, fb.a); held.grabWorld = [fb.x + gx, fb.y + gy + (tc >= GRAB ? 7 * seg(tc, GRAB, 2.25) : 0)]; }
  if (!heldOn) { const b = t < GRAB ? fb : flyBottle(t); if (t < GRAB || t >= LAND) drawBottle(g, b.x, b.y, b.a, LW); }
  // smoke puffs, one per beat, scattered and growing
  for (let k = 0; k < 6; k++) {
    const n = Math.floor(tc / BEAT) - k, tb = n * BEAT, age = tc - tb; if (n < 0) continue;
    const Tb = tugState(tb), top = tugMatrix(Tb).transformPoint({ x: 158, y: -262 });
    const px = top.x + age * (34 + hash(n * 3.3) * 30) + Math.sin(age * 3 + n) * 8, py = top.y - 16 - age * (70 + hash(n * 5.1) * 26), r = (11 + age * 17) * (age > 2.3 ? Math.max(0, 1 - (age - 2.3) * 2) : 1);
    if (r < 1) continue;
    const lump = () => { g.beginPath(); for (let j = 0; j < 4; j++) { const a = j * 1.7 + n; const cx = px + Math.cos(a) * r * .55, cy = py + Math.sin(a) * r * .4; g.moveTo(cx + r * .7, cy); g.arc(cx, cy, r * .7, 0, TAU); } };
    g.strokeStyle = P.ink; g.lineWidth = LW * 1.6; lump(); g.stroke(); g.fillStyle = P.cloud; lump(); g.fill();
  }
  // tug back parts, sailor, hull
  g.setTransform(CM.multiply(TM)); drawTugBack(g, T, tc);
  const res = drawSailor(g, CM, TM, T, tc, held);
  g.setTransform(CM.multiply(TM)); drawTugHull(g, T, tc);
  g.setTransform(CM);
  // surprise / delight marks round his head
  const marks = (t0, n, r0, r1) => {
    if (tc < t0 || tc >= t0 + .34) return; const k = (tc - t0) / .34, h = res.headW;
    g.strokeStyle = P.ink; g.lineWidth = LW * .9;
    for (let i = 0; i < n; i++) { const a = -Math.PI * .95 + i / (n - 1) * Math.PI * .9; g.beginPath(); g.moveTo(h.x + Math.cos(a) * (r0 + k * 30), h.y - 20 + Math.sin(a) * (r0 + k * 30)); g.lineTo(h.x + Math.cos(a) * (r1 + k * 36), h.y - 20 + Math.sin(a) * (r1 + k * 36)); g.stroke(); }
  };
  marks(1.3333, 5, 96, 118); marks(4.3333, 7, 100, 130);
  // drips off the hoisted bottle
  if (res.bottle && tc >= 2.25 && tc < 3.2) for (let i = 0; i < 5; i++) {
    const t0 = 2.3 + i * .14, tau = tc - t0; if (tau < 0 || tau > .5) continue;
    const b = heldBottleAt(t0), dx = b.x - 14 + i * 9 + (i % 2 ? -6 : 6) * tau, dy = b.y + 20 + 380 * tau * tau;
    g.beginPath(); g.moveTo(dx, dy - 11); g.quadraticCurveTo(dx + 6, dy, dx, dy + 5); g.quadraticCurveTo(dx - 6, dy, dx, dy - 11); g.closePath(); inkFill(g, P.white, LW * .6);
  }
  // speed lines on the throw
  if (tc >= REL - 1e-6 && tc < REL + .26) {
    g.strokeStyle = P.ink; g.lineWidth = LW * .8;
    for (let i = 0; i < 4; i++) { const yy = REL_POSE.y + 60 - i * 22, xx = REL_POSE.x + 40 + i * 14; g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + 50, yy + 26, xx + 96 - i * 12, yy + 70); g.stroke(); }
  }
  // the bottle in the air goes in front of everything
  if (!heldOn && t >= GRAB && t < LAND) { const b = flyBottle(t); drawBottle(g, b.x, b.y, b.a, LW); }
  // front wave rows
  for (let i = 3; i < ROWS.length; i++) {
    waveRow(g, i, tc, wx0, wx1, wyb + 20);
    if (i === 3) { splash(g, 6, 18, tc, GRAB, 26); splash(g, END[0], 16, t >= LAND ? tc : -9, Math.ceil(LAND * 12 - 1e-6) / 12, 34); }
  }
  caption(g, t);
}

// ---------- film: 4:3 gate, weave, flicker, scratches, dust ----------
function post(t) {
  const f = Math.floor(t * 24 + 1e-6);
  const hold = Math.min(seg(t, .125, .5), 1 - seg(t, DUR - .5, DUR - .125));     // no weave on the match frames
  mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalAlpha = 1; mg.fillStyle = '#000'; mg.fillRect(0, 0, 1920, 1080);
  const wx = ((vnoise(t * 1.3) - .5) * 2.4 + (hash(f * 7.1) > .985 ? (hash(f) - .5) * 5 : 0)) * hold;
  const wy = ((vnoise(t * 1.1 + 40) - .5) * 2.6 + (hash(f * 3.3) > .985 ? (hash(f + 9) - .5) * 6 : 0)) * hold;
  const { x, y, w, h, r } = GATE;
  mg.save(); mg.beginPath(); mg.roundRect(x + .5, y - 4, w - 1, h + 8, r); mg.clip();
  mg.filter = 'blur(0.5px) contrast(1.13)'; mg.drawImage(scene, wx, wy); mg.filter = 'none';
  const fl = (hash(f * 1.618) - .5) * .075 + (vnoise(t * 3) - .5) * .04;
  mg.fillStyle = fl > 0 ? `rgba(255,252,240,${fl})` : `rgba(0,0,0,${-fl})`; mg.fillRect(x, y, w, h);
  const sg = Math.floor(t * 2.3);
  for (let i = 0; i < 3; i++) {
    if (hash(sg * 13.7 + i * 3.1) < .5) continue;
    const sx = x + hash(sg * 5.3 + i) * w + Math.sin(t * 7 + i) * 6, light = hash(sg + i * 9) > .4;
    mg.strokeStyle = light ? 'rgba(245,242,230,.42)' : 'rgba(10,10,8,.4)'; mg.lineWidth = .8 + hash(sg * 2 + i) * 1.3;
    const y0 = hash(sg * 3 + i) * h * .5; mg.beginPath(); mg.moveTo(sx, y0); mg.lineTo(sx + (hash(f + i) - .5) * 3, y0 + h * (.4 + hash(sg + i * 5) * .6)); mg.stroke();
  }
  const nd = 3 + Math.floor(hash(f * 2.7) * 6);
  for (let i = 0; i < nd; i++) {
    const dx = x + hash(f * 11.1 + i * 1.7) * w, dy = y + hash(f * 17.3 + i * 2.9) * h, rr = .8 + hash(f + i * 4.4) * 2.6, dark = hash(f * 1.3 + i) > .35;
    mg.fillStyle = dark ? 'rgba(12,11,10,.72)' : 'rgba(250,248,240,.66)';
    mg.beginPath(); mg.ellipse(dx, dy, rr * (1 + hash(i + f) * 1.5), rr, hash(i * 3 + f) * 3, 0, 7); mg.fill();
  }
  if (hash(Math.floor(t * 1.5) * 9.9) > .8) {
    const s0 = Math.floor(t * 1.5), hx = x + hash(s0 * 2.2) * w, hy = y + hash(s0 * 4.4) * h;
    mg.strokeStyle = 'rgba(15,14,12,.55)'; mg.lineWidth = 1.3; mg.beginPath(); mg.moveTo(hx, hy);
    for (let i = 1; i <= 8; i++) mg.lineTo(hx + i * 7 + Math.sin(i * 1.3 + s0) * 8, hy + Math.sin(i * .9 + s0 * 2) * 10 + i * 3);
    mg.stroke();
  }
  const vg = mg.createRadialGradient(960, 540, 400, 960, 540, 930);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(.7, 'rgba(0,0,0,.16)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
  mg.fillStyle = vg; mg.fillRect(x, y, w, h);
  mg.strokeStyle = 'rgba(0,0,0,.5)'; mg.lineWidth = 16; mg.filter = 'blur(6px)'; mg.beginPath(); mg.roundRect(x, y - 4, w, h + 8, r); mg.stroke(); mg.filter = 'none';
  mg.restore();
}

const GUIDE = new URLSearchParams(location.search).get('guide') === '1';   // review only: match-pose overlay
window.render = t => {
  t = clamp(t, 0, DUR); drawScene(t); post(t);
  if (GUIDE) { mg.save(); mg.translate(960, 560); mg.rotate(-25 * RAD); mg.scale(3, 3); bottlePath(mg); mg.strokeStyle = '#f00'; mg.lineWidth = .5; mg.stroke(); mg.restore(); }
};
window.EV = [
  { t: 1.33, type: 'thump' }, { t: 2.04, type: 'splash' }, { t: 2.4, type: 'whoosh' }, { t: 4.33, type: 'chime' },
  { t: 5.8, type: 'whoosh' }, { t: 6.92, type: 'thump' }, { t: 7.85, type: 'whoosh' }, { t: 8.72, type: 'splash' },
];
window.TEXTS = t => CAPS.filter(c => t >= c.t0 && t < c.t1).map((c, i) => ({ id: 'cap' + c.t0, text: c.text, x0: 400, y0: 892, x1: 1520, y1: 996 }));
document.fonts.load(`${CAPSIZE}px "IM Fell English SC"`).then(() => document.fonts.ready).then(() => { window.render(0); window.READY = true; });
