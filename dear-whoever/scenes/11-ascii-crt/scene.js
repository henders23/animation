// Scene 11 — ASCII / CRT terminal. Everything is a glyph on a fixed 8×16 character grid (240 columns),
// lit as P1 green phosphor; the one red-phosphor cluster is the thread round the note.
// The camera is the world sliding and scaling UNDER the fixed grid: glyphs change in place, they never leave their cells.
// CRT (persistence, bloom, scanlines, barrel curvature, flicker, noise) is built in canvas 2D — no WebGL.
import { clamp, lerp, seg, ss, eio, hash, vnoise, monotone, TAU } from '/core/lib.js';

const W = 1920, H = 1080, FPS = 24;
const DUR = 209 / 24;
const CW = 8, CH = 16, COLS = W / CW, ROWS = Math.ceil(H / CH), BASE = 13;
const FONT = s => `${20 * s}px VT323`;

// ---------------------------------------------------------------- phosphor palette
const GLASS = '#010803', BEZEL = '#050605';
const LV = [null, '#0e6a2c', '#22cc55', '#96ffae', '#ff3a26', '#c02a1a', '#17983f'];   // 1 dim · 2 normal · 3 bold · 4 red bold · 5 red

// ---------------------------------------------------------------- timeline
const HOLD = 0.125;
const T_OUT0 = HOLD, T_OUT1 = 1.75, T_IN0 = 7.15, T_IN1 = DUR - HOLD;
const LW = 200, ZM = 300 / LW;               // zoom at the match pose (the bottle is LW world px long)
const zoomAt = t => {
  if (t <= T_OUT0 || t >= T_IN1) return ZM;
  if (t < T_OUT1) return Math.exp(lerp(Math.log(ZM), 0, eio(seg(t, T_OUT0, T_OUT1))));
  if (t < T_IN0) return Math.exp(lerp(0, Math.log(0.96), ss(seg(t, T_OUT1, T_IN0))));
  return Math.exp(lerp(Math.log(0.96), Math.log(ZM), eio(seg(t, T_IN0, T_IN1))));
};
const envAt = t => ss(seg(t, HOLD, 1.3)) * (1 - ss(seg(t, DUR - 1.25, DUR - HOLD)));   // 0 at both match poses
const offX = monotone([[0, 0], [HOLD, 0], [1.9, -46], [4.6, -30], [6.5, -8], [7.55, 62], [T_IN1, 0], [DUR, 0]]);
const offY = monotone([[0, 0], [HOLD, 0], [1.9, 26], [6.6, 30], [7.5, 14], [T_IN1, 0], [DUR, 0]]);
// the swell that carries the bottle on (a long hump travelling right through the world)
const SW_T = 7.02, SW_V = 330;
const swellX = t => BX(t) + (t - SW_T) * SW_V;
const BX = t => 3000 + 24 * t;               // bottle drifts right through the world
const swellLift = (wx, t) => { const u = (wx - swellX(t)) / 250; return 26 * Math.exp(-u * u) * ss(seg(t, 5.6, 6.4)) * (1 - ss(seg(t, 8.0, 8.6))); };

// ---------------------------------------------------------------- the sea: bands of crest lines, perspective spacing
const D_BOTTLE = 385;                        // bottle depth below the horizon (world px)
const bands = [];
{
  let d = 4; const ds = [];
  while (d < 1500) { ds.push(d); d = d * 1.19 + 1.6; }
  let near = ds.reduce((a, b) => Math.abs(b - 400) < Math.abs(a - 400) ? b : a);
  const k = 400 / near;
  ds.forEach((d0, i) => {
    const dd = d0 * k, s = dd / 400;
    bands.push({ d: dd, s, amp: 15 * Math.pow(s, 0.95), lam: 270 * Math.pow(s, 0.85), c: 76 * Math.pow(s, 0.5), seed: hash(i * 7.3 + 1.7) * 9, i });
  });
}
const KB = bands.findIndex(b => Math.abs(b.d - 400) < 0.01);
// crest height above the band's base line (world px, + = up)
function waveH(b, wx, tw) {
  const ph = (wx - b.c * tw) / b.lam + b.seed;
  const a = b.amp * (0.55 + 0.9 * vnoise(wx / (b.lam * 2.6) + b.seed * 5 + tw * 0.11));
  const cr = Math.pow(0.5 + 0.5 * Math.cos(TAU * (ph + 0.05 * Math.sin(TAU * ph))), 1.45) * 2 - 0.85;
  return a * (cr + 0.3 * Math.sin(TAU * (ph * 2.37 + b.seed * 3.1) + tw * 1.3)) + swellLift(wx, tw) * Math.min(1.5, b.s);
}

// ---------------------------------------------------------------- camera / bottle state at time t
function stateAt(t) {
  const z = zoomAt(t), e = envAt(t), bx = BX(t);
  const bob = waveH(bands[KB], bx, t) - 15;                         // rides its own band
  const slope = (waveH(bands[KB], bx + 30, t) - waveH(bands[KB], bx - 30, t)) / 60;
  const rock = (Math.atan(slope) * 0.75 + 0.05 * Math.sin(t * 2.1 + 1)) * e;
  return {
    z, bx,
    sx: 960 + offX(t), sy: 560 + offY(t),                              // where the bottle's rest point sits on screen
    by: -bob * e,                                                        // bob (world px, screen-down positive)
    tilt: 25 * Math.PI / 180 + rock,
    L: LW * z,
  };
}

// ---------------------------------------------------------------- bottle profile (brief table, units of L)
function halfW(u) {
  if (u < 0.08) return 0.15;
  if (u < 0.22) return lerp(0.15, 0.055, ss((u - 0.08) / 0.14));
  if (u < 0.41) return 0.055;
  if (u < 0.44) return 0.068;
  return 0.045;
}
function bottleF(lx, ly, L) {            // < 0 inside, ≈ px distance near the wall
  const u = lx / L;
  let f = Math.abs(ly) - halfW(u) * L;
  // rounded base corners r = 0.03 L
  const r = 0.03 * L, qx = (-0.5 * L + r) - lx, qy = Math.abs(ly) - (0.15 * L - r);
  if (qx > 0 && qy > 0) f = Math.hypot(qx, qy) - r;
  return Math.max(f, -lx - 0.5 * L, lx - 0.5 * L);
}
const NOTE = 'DEAR WHOEVER FINDS THIS, WHAT IS THE WORLD LIKE? ';

// ---------------------------------------------------------------- glyph atlas (1× cells), one strip per phosphor level
const GLY = []; for (let i = 32; i < 127; i++) GLY.push(String.fromCharCode(i)); GLY.push('\u00af');
const GI = {}; GLY.forEach((g, i) => GI[g] = i);
const gi = ch => GI[ch] | 0;
let atlas = [];
function buildAtlas() {
  atlas = LV.map(col => {
    if (!col) return null;
    const c = document.createElement('canvas'); c.width = GLY.length * CW; c.height = CH;
    const x = c.getContext('2d'); x.font = FONT(1); x.textBaseline = 'alphabetic'; x.fillStyle = col;
    GLY.forEach((g, i) => x.fillText(g, i * CW, BASE));
    return c;
  });
}

// ---------------------------------------------------------------- UI layout (all on multiples of the fine grid)
const LOGB = { x: 144, y: 96, s: 3, cols: 27, rows: 8, t0: 0.62 };      // 648 × 384
const TELB = { x: 1456, y: 96, s: 2, cols: 20, rows: 17, t0: 0.80 };    // 320 × 544
const STRIP_Y = 896, CAP_Y = 920, CAP_S = 4;
const boxRows = (b, t) => clamp(Math.floor((t - b.t0) / (b.s === 3 ? 0.05 : 0.03)), 0, b.rows);

// log script: [t0, text, level, perChar]
const LOG = [
  { t: 1.30, s: 'OBJECT DETECTED', cps: 0.026 },
  { t: 1.88, s: 'CLASS: BOTTLE, GLASS', cps: 0.022 },
  { t: 2.48, s: 'CONTENTS: 1 NOTE', cps: 0.024 },
  { t: 2.98, s: 'ADRIFT: 21,914 DAYS', cps: 0.022 },
  { t: 3.58, s: 'HEADING: ', cps: 0.024 },
];
const T_HEAD0 = 3.82, T_HEAD1 = 4.46, T_PROMPT = 4.62, T_HOME = 5.25;
const HOME = 'nearly home';
const homeT = []; { let tt = T_HOME; for (let i = 0; i < HOME.length; i++) { homeT.push(tt); tt += HOME[i] === ' ' ? 0.24 : (i === 5 ? 0.2 : 0.105); } }
const T_HOME_END = homeT[homeT.length - 1] + 0.1;
const homeCount = t => { let n = 0; while (n < HOME.length && t >= homeT[n]) n++; return n; };
// lyric 1, typed word by word inside the sung span
const CAP1 = 'A green machine that hummed in numbers';
const cap1W = [0.30, 0.52, 0.92, 1.42, 1.72, 2.20, 2.42];
function cap1Count(t) {
  const words = CAP1.split(' '); let n = 0, pos = 0;
  for (let i = 0; i < words.length; i++) {
    const k = clamp(Math.floor((t - cap1W[i]) / 0.03) + 1, 0, words[i].length);
    if (t >= cap1W[i]) n = pos + k;
    pos += words[i].length + 1;
  }
  return n;
}

// ---------------------------------------------------------------- picture → cells
const cg = new Uint8Array(COLS * ROWS), cl = new Uint8Array(COLS * ROWS);
let hot = [];                                   // bottle cells that get extra beam current
const dith = new Float32Array(COLS * ROWS); for (let i = 0; i < dith.length; i++) dith[i] = hash(i * 1.37 + 11.1);
const put = (i, j, ch, lv) => { if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return; const k = j * COLS + i; cg[k] = gi(ch); cl[k] = lv; };
// a near-horizontal stroke crossing a cell at fraction f from the cell top, with slope dy (px per column)
function strokeGlyph(f, dy, flatAlt) {
  if (dy < -9) return '/'; if (dy > 9) return '\\';
  if (f < 0.25) return dy < -3.2 ? "'" : dy > 3.2 ? '`' : '\u00af';
  if (f < 0.6) return flatAlt ? '~' : '-';
  if (f < 0.72 && Math.abs(dy) > 3.2) return dy < 0 ? ',' : '.';
  return '_';
}
const stars = []; for (let i = 0; i < 70; i++) stars.push({ rx: (hash(i * 3.1) - 0.5) * 2100, ry: 14 + hash(i * 5.7 + 2) * 330, k: hash(i * 9.9 + 4) });

function picture(t) {
  cg.fill(0); cl.fill(0);
  const st = stateAt(t), z = st.z;
  const tw = Math.floor(t * 12 + 1e-6) / 12;                 // the sea redraws on twos
  const horizonY = st.sy - D_BOTTLE * z;                     // screen y of the horizon
  const wxAt = i => st.bx + ((i + 0.5) * CW - st.sx) / z;

  // --- sky: sparse stars (fixed relative to the bottle: they are far away)
  if (horizonY > 0) {
    for (const s of stars) {
      const x = st.sx + s.rx * z, y = horizonY - s.ry * z; if (y < 0 || x < 0 || x >= W) continue;
      const tw2 = hash(s.k * 40 + Math.floor(t * 4 + s.k * 7));
      put(Math.floor(x / CW), Math.floor(y / CH), s.k > 0.86 ? (tw2 > 0.5 ? '+' : '*') : s.k > 0.5 ? '.' : (tw2 > 0.3 ? '.' : "'"), s.k > 0.86 ? 2 : 1);
    }
    // the headland and its light, far right on the horizon: where the sea is carrying the bottle
    const hr = Math.floor(horizonY / CH), hc = Math.floor((st.sx + 250 * z) / CW);
    if (z < 1.5 && hr > 4) {
      const land = "_,.-~'^^^^'~-.,__";
      for (let i = 0; i < land.length; i++) put(hc - 8 + i, hr - 1, land[i], 2);
      put(hc, hr - 2, '|', 2); put(hc, hr - 3, 'A', 2);
      const fl = ((t + 0.35) % 1.3) < 0.28;
      put(hc, hr - 4, fl ? '*' : '.', fl ? 3 : 2);
      if (fl) { put(hc - 1, hr - 4, '-', 2); put(hc + 1, hr - 4, '-', 2); put(hc - 2, hr - 4, '-', 1); put(hc + 2, hr - 4, '-', 1); }
    }
  }

  // --- sea: far → near, each band = one crest stroke + a shaded face under it
  const yOf = new Float32Array(COLS + 2), lift = new Float32Array(COLS + 2);
  for (let k = 0; k < bands.length; k++) {
    const b = bands[k];
    const baseY = st.sy + (b.d - D_BOTTLE) * z;
    if (baseY < -60 || baseY > H + 80 * z) continue;
    const gap = ((bands[k + 1] ? bands[k + 1].d : b.d * 1.2) - b.d) * z;
    for (let i = -1; i <= COLS; i++) { const wx = wxAt(i); yOf[i + 1] = baseY - waveH(b, wx, tw) * z; lift[i + 1] = swellLift(wx, tw) * Math.min(1.5, b.s) * z; }
    const far = b.s < 0.28, mid = b.s < 0.7;
    const lvC = far ? 1 : 2;
    for (let i = 0; i < COLS; i++) {
      const y = yOf[i + 1], dy = (yOf[i + 2] - yOf[i]) / 2;
      const r = Math.floor(y / CH), f = y / CH - r;
      const peak = yOf[i + 1] <= yOf[i] && yOf[i + 1] < yOf[i + 2] && !far;
      const hsh = dith[((r & 63) * COLS + i) % dith.length];
      let g = strokeGlyph(f, dy, hsh > 0.93);
      let lv = lvC;
      if (peak && f < 0.6) { g = '^'; lv = mid ? 2 : 3; }
      else if (!far && lift[i + 1] > 9 * z) lv = 3;             // the swell that carries the bottle is lit
      put(i, r, g, lv);
      if (Math.abs(dy) > 12) { const n = Math.min(4, Math.floor(Math.abs(dy) / CH)); for (let q = 1; q <= n; q++) put(i + (dy < 0 ? 1 : 0), r + (dy < 0 ? -q : q), dy < 0 ? '/' : '\\', lv); }
      // shaded face: clear what the swell hides, then a dithered gradient fading into dark water
      const rows = Math.min(40, Math.ceil((gap + 12) / CH));
      for (let q = 1; q <= rows; q++) {
        const j = r + q; if (j < 0) continue; if (j >= ROWS) break;
        const u = ((j + 0.5) * CH - y) / Math.max(gap, CH);
        const v = (far ? 0.42 : 0.62) * Math.pow(Math.max(0, 1 - u), 2.4) + (dith[j * COLS + i] - 0.5) * 0.34;
        const kk = j * COLS + i;
        if (v > 0.44) { cg[kk] = gi(dith[kk] > 0.5 ? ':' : ';'); cl[kk] = 1; }
        else if (v > 0.27) { cg[kk] = gi(dith[kk] > 0.6 ? '-' : '.'); cl[kk] = 1; }
        else if (v > 0.19 && dith[(kk * 7) % dith.length] > 0.55) { cg[kk] = gi('.'); cl[kk] = 1; }
        else { cg[kk] = 0; cl[kk] = 0; }
      }
    }
    if (k === KB) drawBottle(st, t);
  }
  // horizon stroke
  if (horizonY > 0 && horizonY < H) {
    const r = Math.floor(horizonY / CH), f = horizonY / CH - r;
    for (let i = 0; i < COLS; i++) if (!cg[r * COLS + i]) put(i, r, strokeGlyph(f, 0, false), 1);
  }
  // re-assert the bottle over the nearer swells (it is never lost)
  drawBottle(st, t);
  drawBracket(st, t);

  // --- knock-outs under the terminal's text windows and the LOG strip
  for (const b of [LOGB, TELB]) {
    const n = boxRows(b, t); if (!n) continue;
    const i0 = b.x / CW - 1, i1 = (b.x + b.cols * CW * b.s) / CW, j0 = b.y / CH, j1 = (b.y + n * CH * b.s) / CH;
    for (let j = j0; j < j1; j++) for (let i = i0; i <= i1; i++) { const k = j * COLS + i; cg[k] = 0; cl[k] = 0; }
  }
  for (let j = STRIP_Y / CH - 1; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const k = j * COLS + i; cg[k] = 0; cl[k] = 0; }
}

function drawBottle(st, t) {
  const L = st.L, ca = Math.cos(st.tilt), sa = Math.sin(st.tilt);
  const cx = st.sx, cy = st.sy + st.by * st.z;
  const ext = L * 0.56 + 20;
  const i0 = Math.max(0, Math.floor((cx - ext) / CW)), i1 = Math.min(COLS - 1, Math.ceil((cx + ext) / CW));
  const j0 = Math.max(0, Math.floor((cy - ext) / CH)), j1 = Math.min(ROWS - 1, Math.ceil((cy + ext) / CH));
  const F = (x, y) => { const dx = x - cx, dy = y - cy; return bottleF(dx * ca - dy * sa, dx * sa + dy * ca, L); };
  const thrW = Math.max(0.03 * L, 0.62 * CW);              // the thread is never thinner than a cell
  let noteN = 0; hot = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = (i + 0.5) * CW, y = (j + 0.5) * CH;
    const f = F(x, y);
    if (f > 20) continue;
    let gx = (F(x + 1, y) - F(x - 1, y)) / 2, gy = (F(x, y + 1) - F(x, y - 1)) / 2;
    const gl = Math.max(0.35, Math.hypot(gx, gy)); gx /= gl; gy /= gl;
    const dist = f / gl;
    const dx = x - cx, dy = y - cy, lx = dx * ca - dy * sa, ly = dx * sa + dy * ca, u = lx / L, v = ly / L;
    const k = j * COLS + i;
    // --- the wall: a single stroke of line glyphs following the silhouette
    let edge = null;
    const m = Math.abs(gy) > 1e-3 ? -gx / gy : 99;         // dy/dx of the wall on screen
    if (Math.abs(m) < 1.15) {
      const yc = y - dist / gy, fr = (yc - j * CH) / CH;
      if (fr >= 0 && fr < 1) edge = strokeGlyph(fr, 0, false);
    } else {
      const xc = x - dist / gx, fr = (xc - i * CW) / CW;
      if (fr >= 0 && fr < 1) edge = Math.abs(m) > 4.2 ? '|' : (m < 0 ? '/' : '\\');
    }
    if (edge) { cg[k] = gi(edge); cl[k] = 3; hot.push(k); continue; }
    if (f > 0) { cg[k] = 0; cl[k] = 0; continue; }          // dark halo: negative space keeps the silhouette readable
    // --- inside
    const inNote = u > -0.38 && u < 0.02 && Math.abs(v) < 0.079;
    if (inNote) {
      if (Math.abs(lx + 0.18 * L) < thrW) { cg[k] = gi(Math.abs(v) < 0.03 ? '#' : '8'); cl[k] = 4; hot.push(k); continue; }   // the red thread
      const ch = NOTE[noteN % NOTE.length]; noteN++;
      if (ch === ' ') { cg[k] = gi('.'); cl[k] = 6; } else { cg[k] = gi(ch); cl[k] = 3; }
      continue;
    }
    // the knot's loose end, just above the roll
    if (Math.abs(lx + 0.18 * L) < thrW && v < -0.079 && v > -0.118) { cg[k] = gi(v < -0.1 ? "'" : '%'); cl[k] = 4; continue; }
    if (u > 0.44) { cg[k] = gi(dith[k] > 0.5 ? '%' : 'X'); cl[k] = 2; continue; }                  // cork
    if (u > 0.405) { cg[k] = gi('H'); cl[k] = 3; continue; }                                         // lip ring
    // glass: one long highlight along the upper side, otherwise a few dim dots
    if (u > -0.44 && u < 0.05 && Math.abs(v + 0.112) < Math.max(0.016, 0.45 * CH / L)) { cg[k] = gi('='); cl[k] = 3; continue; }
    if (u >= 0.22 && Math.abs(v + 0.02) < 0.02) { cg[k] = gi('='); cl[k] = 2; continue; }            // highlight continues up the neck
    // the glass itself: a dense, dim mass so the silhouette reads; a dark seam keeps the note apart
    if (u > -0.40 && u < 0.04 && Math.abs(v) < 0.079 + 0.4 * CH / L) { cg[k] = 0; cl[k] = 0; continue; }
    cg[k] = gi(v > 0.03 ? (dith[k] > 0.5 ? '%' : '#') : (dith[k] > 0.5 ? '+' : 'x')); cl[k] = 6;
  }
}

// the machine's attention: four corner marks stepping from cell to cell with the bottle
function drawBracket(st, t) {
  if (t < 1.30 || t > 4.6) return;
  if (t < 1.72 && Math.floor((t - 1.30) / 0.07) % 2 === 1) return;      // three quick blinks as it locks on
  const cx = st.sx, cy = st.sy + st.by * st.z, L = st.L;
  const hx = Math.ceil((L * 0.5 * Math.cos(st.tilt) + L * 0.16) / CW) + 2, hy = Math.ceil((L * 0.5 * Math.sin(st.tilt) + L * 0.16) / CH) + 1;
  const ci = Math.floor(cx / CW), cj = Math.floor(cy / CH), lv = 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const i = ci + sx * hx, j = cj + sy * hy;
    put(i, j, '+', 3); put(i - sx, j, '-', lv); put(i - 2 * sx, j, '-', lv); put(i, j - sy, '|', lv);
  }
}

function blitHot(x, alpha) {
  x.globalAlpha = alpha;
  for (const k of hot) { const l = cl[k], g = cg[k]; if (l && g) x.drawImage(atlas[l], g * CW, 0, CW, CH, (k % COLS) * CW, Math.floor(k / COLS) * CH, CW, CH); }
  x.globalAlpha = 1;
}
function blitCells(x, alpha) {
  x.globalAlpha = alpha;
  for (let j = 0; j < ROWS; j++) {
    const row = j * COLS, y = j * CH;
    for (let i = 0; i < COLS; i++) { const l = cl[row + i]; if (!l) continue; const g = cg[row + i]; if (!g) continue; x.drawImage(atlas[l], g * CW, 0, CW, CH, i * CW, y, CW, CH); }
  }
  x.globalAlpha = 1;
}

// ---------------------------------------------------------------- terminal text (larger sizes are whole multiples of the cell)
function txt(x, str, px, py, s, lv, n = 1e9) {
  x.font = FONT(s); x.textBaseline = 'alphabetic'; x.fillStyle = LV[lv];
  const m = Math.min(n, str.length);
  for (let i = 0; i < m; i++) if (str[i] !== ' ') x.fillText(str[i], px + i * CW * s, py + BASE * s);
}
const block = (x, px, py, s, lv) => { x.fillStyle = LV[lv]; x.fillRect(px, py + s, CW * s, CH * s - 2 * s); };
function inverse(x, str, px, py, s, lv) {
  x.fillStyle = LV[lv]; x.fillRect(px, py, str.length * CW * s, CH * s);
  x.font = FONT(s); x.textBaseline = 'alphabetic'; x.fillStyle = '#010503';
  for (let i = 0; i < str.length; i++) x.fillText(str[i], px + i * CW * s, py + BASE * s);
}
function boxFrame(x, b, t, title) {
  const n = boxRows(b, t); if (!n) return 0;
  const cw = CW * b.s, ch = CH * b.s;
  for (let r = 0; r < n; r++) {
    const y = b.y + r * ch;
    if (r === 0 || r === b.rows - 1) {
      let s = '+' + '-'.repeat(b.cols - 2) + '+';
      if (r === 0) s = '+- ' + title + ' ' + '-'.repeat(b.cols - 5 - title.length) + '+';
      txt(x, s, b.x, y, b.s, 1);
      if (r === 0) txt(x, title, b.x + 3 * cw, y, b.s, 2);
    } else { txt(x, '|', b.x, y, b.s, 1); txt(x, '|', b.x + (b.cols - 1) * cw, y, b.s, 1); }
  }
  return n;
}
const pad = (s, n) => (' '.repeat(n) + s).slice(-n);
const hex4 = n => ('000' + Math.floor(hash(n) * 65536).toString(16).toUpperCase()).slice(-4);

function drawUI(x, t) {
  const blink = Math.floor(t / 0.26) % 2 === 0;
  // ---- header: station line (types on once)
  const head = 'WX-BUOY 07  UNMANNED  AUTO';
  txt(x, head, 880, 32, 2, 1, Math.floor((t - 0.5) / 0.018));

  // ---- LOG window
  let n = boxFrame(x, LOGB, t, 'LOG');
  const lx = LOGB.x + 2 * 24, ly0 = LOGB.y + 48;
  if (n > 1) {
    LOG.forEach((ln, i) => {
      if (t < ln.t || i + 2 > n) return;
      const typed = Math.floor((t - ln.t) / ln.cps) + 1;
      const fresh = t - ln.t < ln.s.length * ln.cps + 0.45;
      let s = ln.s;
      if (i === 3) {                                         // the day counter rolls, fast then slowing, and lands
        const p = seg(t, ln.t + 0.2, ln.t + 0.62);
        if (p < 1) { const step = Math.floor(Math.pow(p, 0.6) * 14); s = 'ADRIFT: 21,' + pad(String(Math.floor(hash(step * 3.3 + 1) * 900 + 100)), 3) + ' DAYS'; }
      }
      txt(x, s, lx, ly0 + i * 48, 3, fresh ? 3 : 2, typed);
      if (typed <= s.length) block(x, lx + Math.min(typed, s.length) * 24, ly0 + i * 48, 3, 3);
      if (i === 4 && t >= T_HEAD0) {                         // heading: the roller computes, slows, settles
        const p = seg(t, T_HEAD0, T_HEAD1);
        const step = Math.floor((1 - Math.pow(1 - p, 2.2)) * 16);
        const val = p >= 1 ? '081' : pad(String(Math.floor(hash(step * 5.1 + 9) * 360)), 3).replace(/ /g, '0');
        txt(x, val, lx + 9 * 24, ly0 + 4 * 48, 3, 3);
        if (p >= 1) txt(x, 'E', lx + 13 * 24, ly0 + 4 * 48, 3, t - T_HEAD1 < 0.5 ? 3 : 2);
      }
    });
    // the pause, the cursor, and the only human sentence it says
    if (t >= T_PROMPT) {
      const y = ly0 + 5 * 48, k = homeCount(t);
      txt(x, '>', lx, y, 3, 3);
      txt(x, HOME, lx + 48, y, 3, 3, k);
      const typing = t >= T_HOME && t < T_HOME_END;
      if (typing || Math.floor((t - T_PROMPT) / 0.29) % 2 === 0) block(x, lx + 48 + k * 24, y, 3, 3);
    } else if (t >= T_HEAD1 + 0.02 && t < T_PROMPT) block(x, lx + 15 * 24, ly0 + 4 * 48, 3, 3);
  }

  // ---- TELEMETRY window: numbers humming along
  n = boxFrame(x, TELB, t, 'TELEMETRY');
  const tx = TELB.x + 32, ty = TELB.y + 32;
  const q = Math.floor(t * 8), jit = (seed, amp, dec) => ((hash(seed * 13.7 + Math.floor(t * (3 + seed % 3))) - 0.5) * amp).toFixed(dec);
  const num = (base, seed, amp, dec, w) => pad((base + parseFloat(jit(seed, amp, dec))).toFixed(dec), w);
  const rows = [
    'WIND ' + num(14.2, 1, 1.6, 1, 7) + ' KT',
    'GUST ' + num(19.6, 2, 2.4, 1, 7) + ' KT',
    'SWELL' + num(2.1 + 0.9 * ss(seg(t, 6.2, 7.3)) * (1 - ss(seg(t, 7.8, 8.6))), 3, 0.2, 1, 7) + ' M',
    'PERIOD' + num(8.4, 4, 0.4, 1, 6) + ' S',
    'PRES ' + num(1013.2, 5, 0.3, 1, 7) + ' HPA',
    'SEA T' + num(11.6, 6, 0.1, 1, 7) + ' C',
    'BATT ' + pad('87', 7) + ' %',
  ];
  rows.forEach((s, i) => { if (i + 2 <= n) { txt(x, s.slice(0, 5), tx, ty + i * 32, 2, 1); txt(x, s.slice(5), tx + 80, ty + i * 32, 2, 2); } });
  if (n > 8) txt(x, '.'.repeat(17), tx, ty + 7 * 32, 2, 1);
  for (let r = 0; r < 7; r++) {                              // a raw stream scrolling up, newest line brightest
    if (r + 10 > n) break;
    const id = q - (6 - r);
    const s = hex4(id * 3.1) + ' ' + hex4(id * 3.1 + 1) + ' ' + pad(String(Math.floor(hash(id * 7.7) * 99999)), 5).replace(/ /g, '0');
    txt(x, s, tx, ty + (8 + r) * 32, 2, r === 6 ? 3 : r >= 4 ? 2 : 1);
  }

  // ---- LOG strip: the lyric line as terminal output
  txt(x, '='.repeat(204), 144, STRIP_Y, 1, 1);
  inverse(x, ' LOG ', 160, CAP_Y, CAP_S, 2);
  const cx0 = 352;
  if (t < T_HOME - 0.05) {
    const k = cap1Count(t);
    txt(x, CAP1, cx0, CAP_Y, CAP_S, 3, k);
    if (k < CAP1.length ? true : blink) block(x, cx0 + (k + (k && k < CAP1.length ? 1 : 0)) * 32, CAP_Y, CAP_S, 2);
  } else {
    const pre = 'Whispered: ', a = clamp(Math.floor((t - (T_HOME - 0.05)) / 0.018) + 1, 0, pre.length), k = a < pre.length ? 0 : homeCount(t);
    txt(x, pre, cx0, CAP_Y, CAP_S, 2, a);
    txt(x, HOME, cx0 + pre.length * 32, CAP_Y, CAP_S, 3, k);
    const typing = t < T_HOME_END;
    if (typing || Math.floor((t - T_PROMPT) / 0.29) % 2 === 0) block(x, cx0 + (a < pre.length ? a : pre.length + k) * 32, CAP_Y, CAP_S, 2);
  }
}

// ---------------------------------------------------------------- canvases + CRT post (2D)
const out = document.getElementById('c'), ox = out.getContext('2d');
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const S = mk(W, H), sx = S.getContext('2d');                 // the signal (flat screen)
const A = mk(W, H), ax = A.getContext('2d');                 // warp pass 1
const B = mk(W, H), bx2 = B.getContext('2d');                // on the curved glass
const G1 = mk(W / 4, H / 4), g1 = G1.getContext('2d'), G2 = mk(W / 8, H / 8), g2 = G2.getContext('2d'), G3 = mk(W / 16, H / 16 | 0), g3 = G3.getContext('2d');
let corner, scan, vign, glare, noise;
function buildStatic() {
  // rounded tube face: bezel colour outside
  corner = mk(W, H); let x = corner.getContext('2d');
  x.fillStyle = BEZEL; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'destination-out';
  x.beginPath(); x.roundRect(6, 6, W - 12, H - 12, 70); x.fill();
  // scanlines, 3 px period
  scan = mk(4, H); x = scan.getContext('2d');
  for (let y = 0; y < H; y++) { const v = 1 - 0.34 * (0.5 - 0.5 * Math.cos(TAU * y / 3)); x.fillStyle = `rgb(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0})`; x.fillRect(0, y, 4, 1); }
  // vignette (multiply)
  vign = mk(W / 4, H / 4); x = vign.getContext('2d');
  const id = x.createImageData(W / 4, H / 4);
  for (let j = 0; j < H / 4; j++) for (let i = 0; i < W / 4; i++) {
    const u = (i + 0.5) / (W / 4) * 2 - 1, v = (j + 0.5) / (H / 4) * 2 - 1;
    const k = clamp(1 - 0.30 * (0.35 * (u * u + v * v) + 0.9 * u * u * v * v) * 2.2), p = (j * (W / 4) + i) * 4;
    id.data[p] = id.data[p + 1] = id.data[p + 2] = k * 255; id.data[p + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  // faint reflection on the glass, upper left
  glare = mk(W / 4, H / 4); x = glare.getContext('2d');
  const gr = x.createRadialGradient(110, 60, 0, 110, 60, 230); gr.addColorStop(0, 'rgba(190,255,205,0.05)'); gr.addColorStop(1, 'rgba(190,255,205,0)');
  x.fillStyle = gr; x.fillRect(0, 0, W / 4, H / 4);
  // fine noise tile
  noise = mk(512, 512); x = noise.getContext('2d'); const nd = x.createImageData(512, 512);
  for (let i = 0; i < 512 * 512; i++) { const v = hash(i * 0.731 + 5.5) * hash(i * 1.913 + 2.2); nd.data[i * 4] = v * 90; nd.data[i * 4 + 1] = v * 255; nd.data[i * 4 + 2] = v * 110; nd.data[i * 4 + 3] = 255; }
  x.putImageData(nd, 0, 0);
}
const KX = 0.030, KY = 0.042;                               // barrel curvature
function warp() {
  // pass 1: each row shrinks about the centre by its distance from the middle row
  ax.fillStyle = BEZEL; ax.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) { const v = (y + 1 - H / 2) / (H / 2), s = 1 / (1 + KX * v * v), w = W * s; ax.drawImage(S, 0, y, W, 2, (W - w) / 2, y, w, 2); }
  // pass 2: each column likewise
  bx2.fillStyle = BEZEL; bx2.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 4) { const u = (x + 2 - W / 2) / (W / 2), s = 1 / (1 + KY * u * u), h = H * s; bx2.drawImage(A, x, 0, 4, H, x, (H - h) / 2, 4, h); }
}

function render(t) {
  t = clamp(t, 0, DUR);
  const frame = Math.round(t * FPS);
  // ---- signal
  sx.globalCompositeOperation = 'source-over'; sx.globalAlpha = 1;
  sx.fillStyle = GLASS; sx.fillRect(0, 0, W, H);
  sx.globalCompositeOperation = 'lighter';
  // phosphor persistence: the two previous refreshes are still decaying on the glass
  if (t - 2 / FPS >= 0) { picture(t - 2 / FPS); blitCells(sx, 0.09); }
  if (t - 1 / FPS >= 0) { picture(t - 1 / FPS); blitCells(sx, 0.20); }
  picture(t); blitCells(sx, t - 1 / FPS >= 0 ? (t - 2 / FPS >= 0 ? 0.80 : 0.88) : 1); blitHot(sx, 0.7);
  sx.globalCompositeOperation = 'source-over';
  drawUI(sx, t);
  sx.drawImage(corner, 0, 0);
  // ---- glass
  warp();
  ox.globalCompositeOperation = 'source-over'; ox.globalAlpha = 1; ox.filter = 'none';
  ox.drawImage(B, 0, 0);
  ox.globalCompositeOperation = 'lighter'; ox.globalAlpha = 0.22;            // beam spread along the scan direction
  ox.drawImage(B, 1, 0); ox.drawImage(B, -1, 0);
  ox.globalAlpha = 1; ox.globalCompositeOperation = 'multiply';
  ox.drawImage(scan, 0, 0, 4, H, 0, 0, W, H);
  // bloom: three blurred levels added over the scanlines (bright text fills its own gaps)
  g1.filter = 'blur(1.6px)'; g1.clearRect(0, 0, G1.width, G1.height); g1.drawImage(B, 0, 0, G1.width, G1.height);
  g2.filter = 'blur(2.2px)'; g2.clearRect(0, 0, G2.width, G2.height); g2.drawImage(G1, 0, 0, G2.width, G2.height);
  g3.filter = 'blur(3px)'; g3.clearRect(0, 0, G3.width, G3.height); g3.drawImage(G2, 0, 0, G3.width, G3.height);
  ox.globalCompositeOperation = 'lighter'; ox.imageSmoothingQuality = 'high';
  ox.globalAlpha = 0.40; ox.drawImage(G1, 0, 0, W, H);
  ox.globalAlpha = 0.32; ox.drawImage(G2, 0, 0, W, H);
  ox.globalAlpha = 0.28; ox.drawImage(G3, 0, 0, W, H);
  ox.globalAlpha = 1; ox.drawImage(glare, 0, 0, W, H);
  ox.globalAlpha = 0.05;                                                    // fine noise, new every frame
  const nx = Math.floor(hash(frame * 3.7) * 512), ny = Math.floor(hash(frame * 9.1 + 4) * 512);
  for (let y = -ny; y < H; y += 512) for (let x = -nx; x < W; x += 512) ox.drawImage(noise, x, y);
  ox.globalAlpha = 1; ox.globalCompositeOperation = 'multiply';
  ox.drawImage(vign, 0, 0, W, H);
  // ~1.5 % HV flicker
  ox.globalCompositeOperation = 'source-over'; ox.globalAlpha = hash(frame * 0.73 + 3) * 0.03;
  ox.fillStyle = '#000'; ox.fillRect(0, 0, W, H); ox.globalAlpha = 1;
}

// ---------------------------------------------------------------- page contract
window.DUR = DUR;
window.EV = [
  { t: 0.62, type: 'click' },      // terminal windows draw themselves
  { t: 1.30, type: 'blip' },       // OBJECT DETECTED
  { t: 2.98, type: 'click' },      // day counter rolls
  { t: 3.82, type: 'blip' },       // heading computes
  { t: 4.46, type: 'click' },      // heading settles; silence, cursor
  { t: 5.25, type: 'chime' },      // > nearly home
  { t: 7.05, type: 'whoosh' },     // the swell lifts the bottle and carries it on
];
window.render = render;
window.__state = stateAt;
document.fonts.load(FONT(1)).then(() => document.fonts.ready).then(() => { buildAtlas(); buildStatic(); render(0); window.READY = true; });
