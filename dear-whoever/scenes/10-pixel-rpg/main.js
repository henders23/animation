// DEAR WHOEVER — scene 10, 16-bit pixel RPG coast.
// 320x180 indexed framebuffer, integer scaling only. World layer zooms x20 -> x12 -> x20 (integer steps); the UI layer stays at x6.
import { hash, clamp, lerp, seg, ss, eio } from '/core/lib.js';

const DUR = 115 / 24;
window.DUR = DUR;
const W = 320, H = 180, RAD = Math.PI / 180;

// ---------- palette (original, 36 indices; 25 = the protected red) ----------
const PAL = ['#000000', '#1a1626', '#1b3470', '#2658a6', '#3b86cf', '#7cc6ee', '#e6f6f8', '#a4d9ea', '#b78748', '#e2bd74', '#f4de9e', '#96775a',
  '#39364e', '#625f7a', '#9c9aae', '#2c6a40', '#4e9f4a', '#95d15c', '#f3ba8a', '#c8805c', '#eba826', '#a9651c', '#218380', '#124c55',
  '#ffffff', '#dc2a1e', '#c4eee0', '#6dbba6', '#c99b5e', '#fff4d2', '#18245f', '#25398c', '#b9c1da', '#5b3a28', '#e2603a', '#8a4a2a'];
const INK = 1, RED = 25;
const rgb = PAL.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
// index lighting: one step up each ramp (red is protected)
const LIGHT = PAL.map((_, i) => i);
for (const ramp of [[2, 3, 4, 5, 6], [7, 6], [11, 8, 9, 10, 24], [12, 13, 14, 32, 24], [15, 16, 17], [19, 18, 29], [21, 20, 10], [23, 22, 27, 26, 24], [33, 35, 28], [30, 31]])
  for (let i = 0; i < ramp.length - 1; i++) LIGHT[ramp[i]] = ramp[i + 1];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16;
const mod = (n, m) => ((n % m) + m) % m;

// ---------- framebuffers ----------
const fb = new Uint8Array(W * H), ui = new Uint8Array(W * H);
const px = (b, x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) b[y * W + x] = c; };
const rect = (b, x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(b, i, j, c); };

// ---------- sprites: tiny index grids with 0 = transparent ----------
function mk(w, h) { return { w, h, d: new Uint8Array(w * h) }; }
function outline(s, c = INK) {
  const o = mk(s.w, s.h); o.d.set(s.d);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (s.d[y * s.w + x]) continue;
    if ((x > 0 && s.d[y * s.w + x - 1]) || (x < s.w - 1 && s.d[y * s.w + x + 1]) || (y > 0 && s.d[(y - 1) * s.w + x]) || (y < s.h - 1 && s.d[(y + 1) * s.w + x])) o.d[y * s.w + x] = c;
  }
  return o;
}
function blit(b, s, x0, y0, clipH = 99, flip = false) {
  for (let y = 0; y < Math.min(s.h, clipH); y++) for (let x = 0; x < s.w; x++) {
    const c = s.d[y * s.w + (flip ? s.w - 1 - x : x)]; if (c) px(b, x0 + x, y0 + y, c);
  }
}
const KEY = { '.': 0, k: 1, t: 22, T: 23, w: 24, s: 18, S: 19, y: 20, Y: 21, b: 33, B: 35, h: 33, g: 32, r: 25, o: 34 };
function ascii(rows, w) { const s = mk(w, rows.length); rows.forEach((r, y) => { for (let x = 0; x < w; x++) s.d[y * w + x] = KEY[r[x] || '.'] || 0; }); return s; }

// the bottle, rasterised from the film's proportions. L = body length in native px, a = angle
function bottleSprite(L, aDeg, size) {
  const s = mk(size, size), a = aDeg * RAD, c = Math.cos(a), sn = Math.sin(a), h = (size - 1) / 2;
  const cls = (u, v) => {        // u along the axis (cork at +), v across; in units of L
    const av = Math.abs(v);
    let hw = 0;
    if (u < -.5 || u > .5) return 0;
    if (u <= .08) hw = .15; else if (u <= .22) { const k = (u - .08) / .14, e = k * k * (3 - 2 * k); hw = .15 + (.055 - .15) * e; } else if (u <= .41) hw = .058; else if (u <= .44) hw = .07; else hw = .05;
    if (av > hw) return 0;
    if (u > .44) return 28;
    if (u > .40) return 27;
    if (u > -.38 && u < .02 && av <= .078) return (u > -.235 && u < -.125) ? RED : (v > .03 ? 10 : 29);
    if (u <= .22 && v < -.085) return 24;
    if (v > .085) return 27;
    return 26;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const votes = {}; let best = 0, bn = 0, inside = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const dx = x - h + (i - 1) * .33, dy = y - h + (j - 1) * .33, u = (dx * c + dy * sn) / L, v = (-dx * sn + dy * c) / L, k = cls(u, v);
      if (k) { inside++; votes[k] = (votes[k] || 0) + (k === RED ? 1.6 : 1); if (votes[k] > bn) { bn = votes[k]; best = k; } }
    }
    if (inside >= 4) s.d[y * size + x] = best;
  }
  return outline(s, 30);
}
const BL = 13.6, BS = 21, BH = 10;                 // sprite 21x21, centre pixel (10,10)
const BOT = []; for (let k = 0; k < 8; k++) BOT.push(bottleSprite(BL, -25 - 45 * k, BS));
const PORTRAIT = bottleSprite(27, -32, 32);

// ---------- hero: teal feathered hat, mustard poncho ----------
const HEAD_SIDE = ascii([
  '......ww........',
  '.....wwtTT......',
  '....wttttTT.....',
  '...ttttttttT....',
  '.tttttttttttTT..',
  'TTTTTTTTTTTTTTT.',
  '...sssshhh......',
  '...sksshhh......',
  '..ssssSShh......',
  '...sssSSh.......',
  '....sSS.........'], 16);
const HEAD_FRONT = ascii([
  '.........ww.....',
  '.....tttwwT.....',
  '....ttttttTT....',
  '...ttttttttTT...',
  '.ttttttttttttTT.',
  'TTTTTTTTTTTTTTTT',
  '...hsssssssh....',
  '...hsksssksh....',
  '...hsssssssh....',
  '....sSsssSs.....',
  '.....sSSSs......'], 16);
const BODY_SIDE = ascii([
  '....yyyyY.......',
  '...yyyyyyY......',
  '...yyyyyyYY.....',
  '..yyyyyyyyY.....',
  '..yyyyyyyyYY....',
  '.yyyyyyyyyYY....',
  '.YyYyYyYyYYY....'], 16);
const BODY_FRONT = ascii([
  '....yyyyyyY.....',
  '...yyyyyyyyY....',
  '...yyyyyyyyY....',
  '..yyyyyyyyyyY...',
  '..yyyyyyyyyyY...',
  '.yyyyyyyyyyyYY..',
  '.YyYyYyYyYyYYY..'], 16);
const LEGS = {
  a: ['....bb..bb......', '....bb..bb......', '...BBB.BBB......'],
  b: ['.....bbbb.......', '....bb..bb......', '..BBB....BBB....'],
  f: ['....bb...bb.....', '....bb...bb.....', '...BBB...BBB....'],
};
// pose -> 28x34 sprite (anchor = feet centre at (14, 33))
function heroSprite(pose) {
  const s = mk(28, 34), ox = 6, front = pose === 'get' || pose === 'hop';
  const put = (sp, x, y) => { for (let j = 0; j < sp.h; j++) for (let i = 0; i < sp.w; i++) { const c = sp.d[j * sp.w + i]; if (c && x + i >= 0 && x + i < 28 && y + j >= 0 && y + j < 34) s.d[(y + j) * 28 + x + i] = c; } };
  const line = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / (n || 1)), y = Math.round(y0 + (y1 - y0) * i / (n || 1)); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + a >= 0 && x + a < 28 && y + b >= 0 && y + b < 34) s.d[(y + b) * 28 + x + a] = c; } };
  const hand = (x, y) => { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s.d[(y + b) * 28 + x + a] = 18; };
  const crouch = pose === 'reach' || pose === 'wind' ? 2 : 0, hy = 13 + crouch;
  const lean = pose === 'reach' ? -2 : pose === 'throw' ? -2 : pose === 'wind' ? 2 : 0;
  put(ascii(LEGS[front ? 'f' : pose === 'walkB' || pose === 'throw' ? 'b' : 'a'], 16), ox, 31);
  if (front) {
    put(BODY_FRONT, ox, hy + 11);
    line(ox + 2, hy + 12, ox - 1, hy + 2, 21); line(ox + 12, hy + 12, ox + 15, hy + 2, 21);     // both arms straight up
    put(HEAD_FRONT, ox, hy);
    hand(ox - 1, hy - 1); hand(ox + 15, hy - 1);
  } else {
    // far arm first, then body, head, near arm
    if (pose === 'wind') line(ox + 4 + lean, hy + 13, ox - 3, hy + 14, 21);
    if (pose === 'throw') line(ox + 9, hy + 13, ox + 14, hy + 17, 21);
    if (pose === 'wave' || pose === 'wave2') { const hx = pose === 'wave' ? ox - 3 : ox - 1; line(ox + 3, hy + 12, hx, hy + 2, 21); hand(hx, hy + 1); }
    put(BODY_SIDE, ox + lean, hy + 11);
    put(HEAD_SIDE, ox + lean * 2, hy);
    if (pose === 'reach') { line(ox + 3, hy + 13, ox - 4, hy + 17, 21); hand(ox - 5, hy + 17); }
    else if (pose === 'wind') { line(ox + 9, hy + 12, ox + 16, hy + 6, 21); hand(ox + 16, hy + 5); }
    else if (pose === 'throw') { line(ox + 1, hy + 12, ox - 5, hy + 8, 21); hand(ox - 6, hy + 7); }
    else if (pose === 'walkA') { line(ox + 5, hy + 13, ox + 3, hy + 17, 21); hand(ox + 3, hy + 17); }
    else if (pose === 'walkB') { line(ox + 6, hy + 13, ox + 8, hy + 17, 21); hand(ox + 8, hy + 17); }
    else { line(ox + 6, hy + 13, ox + 6, hy + 17, 21); hand(ox + 6, hy + 17); }
  }
  return outline(s);
}
const HERO = {}; for (const p of ['walkA', 'walkB', 'reach', 'get', 'wind', 'throw', 'wave', 'wave2', 'stand']) HERO[p] = heroSprite(p);

// ---------- the coast (static layer, built once) ----------
const coast = y => 200 + Math.round(9 * Math.sin(y * .07 + 1) + 4 * Math.sin(y * .19 + 2));
const grassX = y => 268 + Math.round(10 * Math.sin(y * .05 + .6) + 3 * Math.sin(y * .23));
const BG = new Uint8Array(W * H);
(function buildBG() {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = coast(y) - x; let c;
    if (d > 0) {
      const k = d + 6 * Math.sin(y * .11);
      c = k > 120 ? (bay(x, y) < (k - 120) / 60 ? 2 : 3) : k > 48 ? 3 : (bay(x, y) < (48 - k) / 40 ? 4 : 3);
    } else if (d > -5) c = 11;
    else if (x >= grassX(y)) { const r = hash(x * 3.7 + y * 91.3); c = x - grassX(y) < 2 ? 15 : r > .93 ? 17 : r < .09 ? 15 : 16; }
    else if (x >= grassX(y) - 3) c = x >= grassX(y) - 1 ? 12 : 13;                       // little rock lip under the turf
    else { const r = hash(x * 7.3 + y * 53.1); c = r > .955 ? 10 : r < .04 ? 8 : 9; if (d > -8 && bay(x, y) < .5) c = 11; }
    BG[y * W + x] = c;
  }
  const boulder = (cx, cy, rx, ry) => {
    const s = mk(rx * 2 + 3, ry * 2 + 3);
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const u = (i - rx - 1) / rx, v = (j - ry - 1) / ry; if (u * u + v * v > 1) continue;
      const l = -u * .6 - v * .8 + (hash(i * 5.1 + j * 9.7 + cx) - .5) * .25;
      s.d[j * s.w + i] = l > .42 ? 14 : l > -.25 ? 13 : 12;
    }
    const o = outline(s);
    for (let i = -rx; i <= rx; i++) if (hash(i + cx) > .3) { const x = cx + i + 2, y = cy + ry + 1; if (BG[y * W + x] !== undefined && x >= 0 && x < W && y < H) BG[y * W + x] = coast(y) - x > 0 ? 2 : 8; }
    for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const c = o.d[j * o.w + i], x = cx - rx - 1 + i, y = cy - ry - 1 + j; if (c && x >= 0 && x < W && y >= 0 && y < H) BG[y * W + x] = c; }
  };
  for (const [x, y, rx, ry] of [[226, 34, 10, 7], [243, 44, 6, 4], [182, 22, 7, 5], [238, 112, 11, 8], [222, 122, 6, 4], [176, 140, 8, 5], [256, 150, 9, 6], [130, 14, 5, 3], [58, 150, 6, 4], [252, 78, 5, 3]]) boulder(x, y, rx, ry);
  // signpost on the sand
  const post = ascii(['.BBBBBBBBB.', 'BbBbbBbbBbB', 'BbbbbbbbbbB', '.BBBBBBBBB.', '....BB.....', '....Bb.....', '....Bb.....', '....BB.....'], 11);
  const po = outline(post); for (let j = 0; j < po.h; j++) for (let i = 0; i < po.w; i++) { const c = po.d[j * po.w + i]; if (c) BG[(58 + j) * W + 246 + i] = c; }
  // shells, starfish, grass tufts
  for (const [x, y] of [[214, 70], [232, 92], [208, 104], [248, 132], [220, 160], [236, 14]]) { BG[y * W + x] = 24; BG[y * W + x + 1] = 32; BG[(y + 1) * W + x] = 32; }
  for (const [x, y] of [[226, 80], [212, 138]]) for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1]]) BG[(y + b) * W + x + a] = 34;
  for (let i = 0; i < 26; i++) { const y = 6 + Math.floor(hash(i * 3.3) * 168), x = grassX(y) + 6 + Math.floor(hash(i * 7.7) * 40); if (x < W - 2) { BG[y * W + x] = 17; BG[(y - 1) * W + x + 1] = 17; BG[y * W + x + 2] = 15; } }
  for (const [x, y] of [[290, 30], [304, 96], [284, 142], [310, 60]]) for (const [a, b, c] of [[0, 0, 24], [-1, 0, 20], [1, 0, 20], [0, -1, 20], [0, 1, 20], [0, 2, 15]]) BG[(y + b) * W + x + a] = c;   // daisies
})();

// ---------- story beats ----------
const B0 = [150, 82], B1 = [100, 82];              // bottle centre pixel at start / end
const T_REACH = 1.5, T_GET = 1.8333, T_SPARK = 2.1667, T_WIND = 2.9167, T_THROW = 3.1667, T_LAND = 3.8333;
const HX = 166, HY = 93;                           // where the hero stands in the surf (feet)
const f12 = t => Math.floor(t * 12 + 1e-6), f8 = t => Math.floor(t * 8 + 1e-6), f6 = t => Math.floor(t * 6 + 1e-6);

function heroAt(t) {
  if (t < T_REACH) { const k = clamp((f8(t) / 8 - .125) / (T_REACH - .25)), x = Math.round(lerp(246, HX, k)); return { x, y: HY - Math.round(k * 0), pose: k >= 1 ? 'stand' : f8(t) % 2 ? 'walkA' : 'walkB', bob: k < 1 && f8(t) % 2 ? 1 : 0 }; }
  if (t < T_GET) return { x: HX, y: HY, pose: 'reach', bob: 0 };
  if (t < T_WIND) { const tau = t - T_SPARK, hop = tau >= 0 && tau < .25 ? [2, 3, 2][Math.min(2, f12(tau))] : 0; return { x: HX, y: HY, pose: 'get', bob: hop }; }
  if (t < T_THROW) return { x: HX, y: HY, pose: 'wind', bob: 0 };
  if (t < T_THROW + .42) return { x: HX - 2, y: HY, pose: 'throw', bob: 0 };
  return { x: HX, y: HY, pose: f6(t) % 2 ? 'wave' : 'wave2', bob: 0 };
}
function bottleAt(t) {                             // -> {x, y, k (orientation), air, shadow}
  if (t < T_REACH) { const e = t > .125 ? 1 : 0, f = f6(t); return { x: B0[0] + (t > .9 ? Math.min(4, f6(t - .9)) : 0), y: B0[1] + (e && t > .4 && f % 4 === 1 ? 1 : 0), k: 0, air: 0 }; }
  if (t < T_GET) return { x: HX - 17, y: HY - 9 - (f12(t - T_REACH) > 1 ? 3 : 0), k: 0, air: 1 };
  if (t < T_WIND) { const h = heroAt(t); return { x: HX - 2, y: HY - 28 - h.bob, k: 0, air: 1 }; }
  if (t < T_THROW) return { x: HX + 14, y: HY - 19, k: 7, air: 1 };
  if (t < T_LAND) {
    const u = (f12(t) / 12 - T_THROW) / (T_LAND - T_THROW), n = Math.round((T_LAND - T_THROW) * 12);
    return { x: Math.round(lerp(HX - 12, B1[0], u)), y: Math.round(lerp(HY - 26, B1[1], u) - 30 * 4 * u * (1 - u)), k: mod(Math.round(u * n), 8), air: 1, sx: Math.round(lerp(HX - 12, B1[0], u)), sy: Math.round(lerp(HY + 2, B1[1] + 6, u)) };
  }
  const tau = t - T_LAND, dip = tau < .0833 ? 3 : tau < .1667 ? 2 : tau < .25 ? -1 : 0;
  return { x: B1[0], y: B1[1] + dip, k: 0, air: 0 };
}

// ---------- world layer ----------
function drawWorld(t) {
  fb.set(BG);
  const fa = f6(t), fs = Math.floor(t * 4 + 1e-6);
  for (let y = 0; y < H; y++) {
    const cx = coast(y);
    // surf: three foam lines that breathe in and out, stepped
    const ph = fa / 6 * .9 + y * .021, tri = Math.abs(mod(ph, 2) - 1), e1 = Math.round(1 + 9 * tri);
    for (let d = e1; d < e1 + 3; d++) { const x = cx - d; if (hash(x * 1.7 + y * 3.1 + fa) > .16) px(fb, x, y, d === e1 + 2 && bay(x, y) > .5 ? 7 : 6); }
    for (let d = 1; d < e1; d++) if (bay(cx - d, y) < .32) px(fb, cx - d, y, 7);
    const e2 = Math.round(24 + 6 * Math.sin(ph * 3.1 + 1) + 3 * Math.sin(y * .31)), e3 = Math.round(50 + 7 * Math.sin(ph * 2.3 + 4) + 4 * Math.sin(y * .17 + 1));
    if (hash(Math.floor(y / 4) * 9.1 + Math.floor(fa / 2)) > .3) { px(fb, cx - e2, y, 6); px(fb, cx - e2 - 1, y, 6); if (bay(cx, y) < .5) px(fb, cx - e2 + 1, y, 7); }
    if (hash(Math.floor(y / 5) * 4.7 + Math.floor(fa / 3)) > .45) { px(fb, cx - e3, y, 7); if (y & 1) px(fb, cx - e3 - 1, y, 6); }
  }
  // glints and swell dashes on open water
  for (let i = 0; i < 150; i++) {
    const y = Math.floor(hash(i * 2.9) * H), x0 = Math.floor(hash(i * 6.1) * 210) - 6, ph = mod(fs + Math.floor(hash(i) * 4), 4), len = 3 + Math.floor(hash(i * 1.3) * 5);
    if (ph > 1) continue; const x = x0 - ph - (fs >> 2);
    for (let k = 0; k < len; k++) if (coast(y) - (x + k) > 56) px(fb, x + k, y, i % 3 ? 4 : 5);
  }
  // bubbly foam tiles where the bottle drifts, two frames
  const foamTile = (cx, cy, rx, ry, seed) => {
    for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry, r = u * u + v * v + (hash(x * 3.3 + y * 7.1 + seed) - .5) * .5; if (r > 1) continue;
      const tx = (x + (fa & 1)) & 3, ty = (y + ((fa >> 1) & 1)) & 3, on = (tx === 0 && ty < 2) || (tx === 2 && ty >= 2) || (tx === 1 && ty === 1);
      if (r < .45 ? !on : on && bay(x, y) < .8) px(fb, x, y, r < .45 && hash(x + y * 5 + fa) > .5 ? 6 : r < .45 ? 7 : 6);
    }
  };
  foamTile(B0[0] + 2, B0[1] + 4, 17, 8, 1); foamTile(B1[0] - 1, B1[1] + 5, 19, 8, 2); foamTile(132, 112, 12, 5, 3); foamTile(158, 50, 11, 5, 4); foamTile(86, 44, 10, 4, 5); foamTile(74, 112, 12, 5, 6);
  // crab sidles on the sand
  { const cxp = 228 + [0, 1, 2, 3, 2, 1][mod(fs, 6)], cy = 98, legs = fs & 1; for (const [a, b] of [[0, 0], [1, 0], [2, 0], [3, 0], [0, -1], [3, -1]]) px(fb, cxp + a, cy + b, 34); px(fb, cxp - 1, cy + (legs ? 1 : 0), 34); px(fb, cxp + 4, cy + (legs ? 0 : 1), 34); px(fb, cxp, cy + 1, 1); px(fb, cxp + 3, cy + 1, 1); }

  const b = bottleAt(t), h = heroAt(t);
  const drawBottle = () => {
    if (b.air && b.sx !== undefined) for (let i = -4; i <= 4; i++) for (let j = -1; j <= 1; j++) if ((Math.abs(i) < 4 || j === 0) && ((i + j + b.sx) & 1)) px(fb, b.sx + i, b.sy + j, 2);
    blit(fb, BOT[b.k], b.x - BH, b.y - BH);
    if (!b.air) {         // ripples at the waterline
      const r = f6(t) % 2 && t > .125 && t < DUR - .4;
      for (const [a, c] of [[-8, 6], [-7, 7], [-6, 7], [-3, 7], [-2, 6], [3, 4]]) px(fb, b.x + a + (r && a < -5 ? -1 : 0), b.y + c, 6);
      px(fb, b.x - 10, b.y + 5, 7); px(fb, b.x + 1, b.y + 6, 7);
    }
  };
  if (!b.air) {         // a calm dark pool under the bottle so the glass reads against the foam
    const ca = Math.cos(-25 * RAD), sa = Math.sin(-25 * RAD);
    for (let j = -9; j <= 9; j++) for (let i = -11; i <= 11; i++) { const u = i * ca + j * sa, v = -i * sa + j * ca; if (Math.abs(u) < 9.5 && v > -4.6 && v < 5.6 && Math.abs(u) + Math.abs(v) < 12.5) px(fb, b.x + i, b.y + j, v > 2.2 && bay(b.x + i, b.y + j) < .6 ? 2 : 3); }
    drawBottle();
  }
  // hero; legs vanish below the waterline with a foam collar
  const hs = HERO[h.pose], wade = clamp(Math.round((coast(h.y) - h.x) / 3), 0, 5), sunk = h.pose === 'get' && h.bob ? Math.max(0, wade - h.bob) : wade;
  if (t >= .125 / 2) {
    blit(fb, hs, h.x - 14, h.y - 33 - h.bob + (h.pose.startsWith('walk') ? -0 : 0) - (wade ? 0 : 0), 34 - sunk);
    if (wade) { const yy = h.y - sunk - h.bob + (h.pose === 'get' ? h.bob : 0); for (let i = -7; i <= 6; i++) { if (hash(i * 3.3 + f6(t)) > .25) px(fb, h.x + i, yy, 6); if (hash(i * 5.1 + f6(t)) > .6) px(fb, h.x + i + (i < 0 ? -1 : 1), yy + 1, 7); } }
    else for (let i = -5; i <= 5; i++) if ((i + h.x) & 1) px(fb, h.x + i, h.y + 1, 8);
  }
  if (b.air) drawBottle();
  // reach splash, landing splash
  const ring = (cx, cy, t0) => { const n = f12(t - t0); if (t < t0 || n > 4) return; const r = 4 + n * 3; for (let a = 0; a < 20; a++) { const an = a / 20 * Math.PI * 2; if ((a + n) % 3 === 0 && n > 2) continue; px(fb, Math.round(cx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r * .45), a & 1 ? 6 : 7); } if (n < 3) for (const [dx, dy] of [[-4, -3], [4, -4], [-1, -6], [6, -1], [-7, -1]]) px(fb, cx + dx * (1 + n * .5) | 0, cy + dy * (1 + n * .6) + n * n * .5 | 0, 6); };
  ring(HX - 12, HY - 3, T_REACH + .0833); ring(B1[0], B1[1] + 4, T_LAND);
  // ITEM GET: rays, sparkle, twinkles
  if (t >= T_GET && t < T_WIND) {
    const n = f12(t - T_SPARK), cx = HX, cy = HY - 28 - h.bob;
    if (n >= 0) {
      const alt = n & 1, r0 = 15 + Math.min(n, 2), r1 = r0 + 5 + Math.min(n, 3) * 2;
      for (let a = 0; a < 16; a++) { if ((a & 1) !== alt) continue; const an = a / 16 * Math.PI * 2; for (let r = r0; r <= r1; r += 1) { const x = Math.round(cx + Math.cos(an) * r), y = Math.round(cy + Math.sin(an) * r); if (y < h.y - 30 || Math.abs(x - cx) > 12) px(fb, x, y, (r - r0) < 2 ? 24 : 10); } }
      const star = (sx, sy, s) => { px(fb, sx, sy, 24); for (let i = 1; i <= s; i++) { px(fb, sx + i, sy, i === s ? 10 : 24); px(fb, sx - i, sy, i === s ? 10 : 24); px(fb, sx, sy + i, i === s ? 10 : 24); px(fb, sx, sy - i, i === s ? 10 : 24); } if (s > 2) for (const [a, c] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) px(fb, sx + a, sy + c, 24); };
      const s = [1, 2, 4, 5, 4, 3, 2, 1][n]; if (s) star(cx + 7, cy - 6, s);
      for (let i = 0; i < 5; i++) { const m = n - 1 - i * 2; if (m >= 0 && m < 4) star(cx + [-16, 18, -11, 14, -20][i], cy + [-9, 3, 8, -14, 2][i], [0, 1, 1, 0][m]); }
    }
  }
}

// ---------- pixel font (original, cap 7, x-height 5) ----------
const G = {
  A: ['..#..', '.#.#.', '#...#', '#...#', '#####', '#...#', '#...#'], S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  a: ['', '', '.##.', '...#', '.###', '#..#', '.###'], d: ['...#', '...#', '.###', '#..#', '#..#', '#..#', '.###'], e: ['', '', '.##.', '#..#', '####', '#...', '.###'],
  f: ['.##', '#..', '###', '#..', '#..', '#..', '#..'], h: ['#...', '#...', '###.', '#..#', '#..#', '#..#', '#..#'], i: ['#', '.', '#', '#', '#', '#', '#'], l: ['#', '#', '#', '#', '#', '#', '#'],
  m: ['', '', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'], o: ['', '', '.##.', '#..#', '#..#', '#..#', '.##.'], q: ['', '', '.###', '#..#', '#..#', '#..#', '.###', '...#', '...#'],
  r: ['', '', '#.##', '##..', '#...', '#...', '#...'], s: ['', '', '.###', '#...', '.##.', '...#', '###.'], t: ['.#.', '.#.', '###', '.#.', '.#.', '.#.', '..#'], u: ['', '', '#..#', '#..#', '#..#', '#..#', '.###'],
  v: ['', '', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
};
const gw = ch => ch === ' ' ? 3 : Math.max(...G[ch].map(r => r.length));
function text(b, str, x, y, n, col = 24, sh = 30) {
  for (let i = 0; i < Math.min(n, str.length); i++) {
    const ch = str[i]; if (ch !== ' ') G[ch].forEach((r, j) => { for (let k = 0; k < r.length; k++) if (r[k] === '#') { px(b, x + k + 1, y + j + 1, sh); } });
    if (ch !== ' ') G[ch].forEach((r, j) => { for (let k = 0; k < r.length; k++) if (r[k] === '#') px(b, x + k, y + j, col); });
    x += gw(ch) + 1;
  }
}
// ---------- dialogue box (UI layer, always x6) ----------
const CAPS = [{ text: 'A hero made of little squares', t0: .3, t1: 2.5, s1: 2.4 }, { text: 'Saved me from the foam', t0: 2.5, t1: DUR - .3, s1: 4.4 }];
const BX = 30, BY = 124, BW = 260, BHh = 42;
function drawUI(t) {
  ui.fill(0);
  const c = CAPS.find(c => t >= c.t0 && t < c.t1); if (!c) return;
  const first = c === CAPS[0], sl = first ? Math.round((1 - clamp((f12(t - c.t0)) / 2)) * 20) : 0, y0 = BY + sl;
  // layered border: ink / white / silver, dithered blue fill
  rect(ui, BX + 1, y0, BW - 2, BHh, INK); rect(ui, BX, y0 + 1, BW, BHh - 2, INK);
  rect(ui, BX + 2, y0 + 1, BW - 4, BHh - 2, 24); rect(ui, BX + 1, y0 + 2, BW - 2, BHh - 4, 24);
  rect(ui, BX + 3, y0 + 2, BW - 6, BHh - 4, 32); rect(ui, BX + 2, y0 + 3, BW - 4, BHh - 6, 32);
  rect(ui, BX + 3, y0 + 3, BW - 6, BHh - 6, INK);
  for (let y = y0 + 4; y < y0 + BHh - 4; y++) for (let x = BX + 4; x < BX + BW - 4; x++) px(ui, x, y, bay(x, y) < (y - y0) / BHh * .9 ? 30 : 31);
  // portrait: the bottle speaks
  const pxo = BX + 6, pyo = y0 + 5;
  rect(ui, pxo - 1, pyo - 1, 34, 34, 32); rect(ui, pxo, pyo, 32, 32, 2);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(ui, pxo + x, pyo + y, bay(x, y) < y / 40 ? 4 : 3);
  const pb = f6(t) % 4 === 0 ? 1 : 0;
  for (let y = 0; y < 32 - pb; y++) for (let x = 0; x < 32; x++) { const k = PORTRAIT.d[y * 32 + x]; if (k) px(ui, pxo + x, pyo + y + pb, k === 30 ? INK : k); }
  for (let x = 2; x < 30; x++) if ((x + f6(t)) % 5 < 3) px(ui, pxo + x, pyo + 27 + ((x >> 2) & 1), 6);
  // text types on inside the sung span
  const n = Math.floor((t - c.t0) * 26), tx = BX + 48, ty = y0 + 17;
  text(ui, c.text, tx, ty, n);
  if (n > c.text.length + 3 && f6(t) % 2) { const ax = BX + BW - 14, ay = y0 + BHh - 11; for (let j = 0; j < 3; j++) for (let i = j; i < 5 - j; i++) px(ui, ax + i, ay + j, 24); }
}

// ---------- camera: integer scale, integer offsets ----------
const VS = 12;                                     // the game view: world pixels at exactly 2x the UI's x6 pixels (scaled layer under a fixed HUD)
function camAt(t) {
  let k, c0, c1;
  if (t < 2) { k = eio(seg(t, .125, .86)); c0 = [B0[0] + .5, B0[1] + .5]; return mk2(k, c0); }
  k = 1 - eio(seg(t, 3.72, 4.52)); return mk2(k, [B1[0] + .5, B1[1] + .5]);
}
function mk2(k, c) {     // k = 0 close on the bottle (x20), 1 = game view (x12)
  const S = Math.round(20 * Math.pow(VS / 20, k)), cx = lerp(c[0], 160, k), cy = lerp(c[1], 80, k), ay = lerp(560, 540, k);
  return { S, ox: clamp(Math.round(960 - cx * S), 1920 - W * S, 0), oy: clamp(Math.round(ay - cy * S), 1080 - H * S, 0) };
}

// ---------- present ----------
const cv = document.getElementById('c'), g = cv.getContext('2d');
const wc = document.createElement('canvas'); wc.width = W; wc.height = H; const wg = wc.getContext('2d'), wid = wg.createImageData(W, H);
const uc = document.createElement('canvas'); uc.width = W; uc.height = H; const ug = uc.getContext('2d'), uid = ug.createImageData(W, H);
const GUIDE = new URLSearchParams(location.search).get('guide') === '1';
window.render = t => {
  t = clamp(t, 0, DUR);
  drawWorld(t); drawUI(t);
  const flash = t >= T_SPARK && t < T_SPARK + .0834;       // one light step for two frames on the item-get
  for (let i = 0; i < W * H; i++) {
    const c = rgb[flash ? LIGHT[fb[i]] : fb[i]]; wid.data[i * 4] = c[0]; wid.data[i * 4 + 1] = c[1]; wid.data[i * 4 + 2] = c[2]; wid.data[i * 4 + 3] = 255;
    const u = ui[i]; if (u) { const d = rgb[u]; uid.data[i * 4] = d[0]; uid.data[i * 4 + 1] = d[1]; uid.data[i * 4 + 2] = d[2]; uid.data[i * 4 + 3] = 255; } else uid.data[i * 4 + 3] = 0;
  }
  wg.putImageData(wid, 0, 0); ug.putImageData(uid, 0, 0);
  const cam = camAt(t);
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
  g.fillStyle = PAL[3]; g.fillRect(0, 0, 1920, 1080);
  g.drawImage(wc, cam.ox, cam.oy, W * cam.S, H * cam.S);
  g.drawImage(uc, 0, 0, W * 6, H * 6);
  if (GUIDE) { g.save(); g.translate(960, 560); g.rotate(-25 * RAD); g.strokeStyle = '#f0f'; g.lineWidth = 2; g.strokeRect(-150, -45, 174, 90); g.strokeRect(24, -17, 126, 34); g.restore(); }
};
window.EV = [{ t: .13, type: 'whoosh' }, { t: 1.58, type: 'splash' }, { t: 1.83, type: 'blip' }, { t: 2.17, type: 'chime' }, { t: 3.17, type: 'whoosh' }, { t: 3.83, type: 'splash' }];
window.TEXTS = t => CAPS.filter(c => t >= c.t0 && t < c.t1).map(c => ({ id: 'cap' + c.t0, text: c.text, x0: BX * 6, y0: BY * 6, x1: (BX + BW) * 6, y1: (BY + BHh) * 6 }));
window.render(0); window.READY = true;
