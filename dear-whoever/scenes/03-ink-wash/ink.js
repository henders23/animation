// A small ink brush for Canvas 2D: a stroke is a centreline × a pressure profile, a soft body and a
// set of bristles whose ink runs out along the stroke (flying white). Everything is seeded, so a
// stroke looks the same on every frame.
import { clamp, lerp, mulberry, vnoise } from '/core/lib.js';

export const TONE = { jiao: .96, nong: .82, zhong: .6, dan: .34, qing: .16 };
export const INK = '26,23,24';

function densify(P, per) {
  const out = [], n = P.length, g = i => P[clamp(i, 0, n - 1)];
  if (n < 3) { const a = P[0], b = P[n - 1]; for (let i = 0; i <= per; i++) { const t = i / per; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2] ?? 1, b[2] ?? 1, t)]); } return out; }
  for (let i = 0; i < n - 1; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), lerp(p1[2] ?? 1, p2[2] ?? 1, t)]);
    }
  }
  const l = P[n - 1]; out.push([l[0], l[1], l[2] ?? 1]); return out;
}
function resample(D, ds) {
  const acc = [0]; for (let i = 1; i < D.length; i++) acc.push(acc[i - 1] + Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1]));
  const L = acc[acc.length - 1] || 1e-6, n = Math.max(3, Math.min(500, Math.ceil(L / ds) + 1)), out = []; let j = 0;
  for (let i = 0; i < n; i++) {
    const s = L * i / (n - 1); while (j < D.length - 2 && acc[j + 1] < s) j++;
    const u = clamp((s - acc[j]) / ((acc[j + 1] - acc[j]) || 1e-6));
    out.push([lerp(D[j][0], D[j + 1][0], u), lerp(D[j][1], D[j + 1][1], u), lerp(D[j][2], D[j + 1][2], u)]);
  }
  return { P: out, len: L };
}
const PROF = {
  brush: s => Math.min(1, .45 + s / .1 * .55) * Math.pow(1 - s * .9, .45),
  even: s => Math.min(1, .55 + s / .05 * .45) * Math.min(1, .5 + (1 - s) / .06 * .5),
  tip: s => Math.pow(Math.sin(Math.PI * clamp(s * .96 + .02)), .6),
  lens: s => Math.pow(Math.sin(Math.PI * clamp(s)), .75),
  nail: s => Math.pow(1 - s, .7) * Math.min(1, .7 + s * 6),
  rise: s => Math.min(1, .12 + s / .14 * .88) * Math.min(1, (1 - s) / .08 * .7 + .3),
  fan: s => (.35 + .65 * Math.pow(s, .7)) * Math.min(1, (1 - s) / .1 * .7 + .3) * Math.min(1, s / .05 * .5 + .5),
  dot: s => Math.pow(Math.sin(Math.PI * clamp(s * .9 + .05)), .45),
};

// pts: [[x,y,(pressure)]]; o: {w, tone, dry, prof, rough, seed, side, fade, color, nb}
export function mkS(pts, o = {}) {
  const w = o.w ?? 4, seed = o.seed ?? 1, ds = o.ds ?? Math.max(.5, w * .22);
  const { P, len } = resample(densify(pts, o.per ?? 8), ds), n = P.length, prof = typeof o.prof === 'function' ? o.prof : PROF[o.prof || 'brush'];
  const rough = o.rough ?? .14, ws = [], nx = [], ny = [], gl = o.gapLen ?? len;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    ws.push(Math.max(w * .05, w * prof(s) * P[i][2] * (1 + rough * (vnoise(seed * .013 + s * gl / (w * 1.4 + 1)) * 2 - 1))));
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    nx.push(-dy / L); ny.push(dx / L);
  }
  const dry = o.dry ?? .25, nb = o.nb ?? Math.round(clamp(w * .9, 3, 34)), R = mulberry(seed * 7919 + 13), br = [];
  for (let j = 0; j < nb; j++) {
    const off = (j + .5) / nb - .5 + (R() - .5) * .6 / nb, edge = Math.abs(off) * 2;
    let a = .5 + R() * .5;
    if (o.side) a *= lerp(.3, 1.2, clamp(.5 + off * Math.sign(o.side) * 1.2));     // loaded brush: one side carries the dark ink
    br.push({ off, bw: w / nb * (1 + R() * 1.1), a, ph: R() * 1000, load: 1 - dry * (.15 + .85 * edge) * (.5 + R() * .7), gs: .5 + R() * 1.6, end: 1 - R() * dry * .35 });
  }
  return { P, n, len, gl, ws, nx, ny, w, tone: o.tone ?? TONE.nong, dry, br, seed, fade: o.fade ?? dry * .55, color: o.color || INK, bodyK: o.body ?? 1, brK: o.bristle ?? 1 };
}
// draw the stroke up to p (0..1) with overall opacity am
export function drawS(c, s, p = 1, am = 1) {
  if (p <= 0 || am <= 0) return; p = clamp(p);
  const { P, n, ws, nx, ny } = s, cnt = Math.max(2, Math.round((n - 1) * p) + 1);
  const bodyA = s.tone * Math.pow(1 - s.dry, 1.5) * s.bodyK * am;
  if (bodyA > .004) {
    c.beginPath();
    for (let i = 0; i < cnt; i++) { const hw = ws[i] / 2 * (p < 1 && i >= cnt - 2 ? .6 : 1), x = P[i][0] + nx[i] * hw, y = P[i][1] + ny[i] * hw; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let i = cnt - 1; i >= 0; i--) { const hw = ws[i] / 2 * (p < 1 && i >= cnt - 2 ? .6 : 1); c.lineTo(P[i][0] - nx[i] * hw, P[i][1] - ny[i] * hw); }
    c.closePath();
    const g = c.createLinearGradient(P[0][0], P[0][1], P[n - 1][0], P[n - 1][1]);
    g.addColorStop(0, `rgba(${s.color},${clamp(bodyA)})`); g.addColorStop(1, `rgba(${s.color},${clamp(bodyA * (1 - s.fade))})`);
    c.fillStyle = g; c.fill();
  }
  // bristles
  const k = s.tone * (.35 + .65 * s.dry) * s.brK * am; if (k < .01) return;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const b of s.br) {
    c.beginPath(); let on = false, any = false;
    for (let i = 0; i < cnt; i++) {
      const u = i / (n - 1), ink = b.load - u * s.fade * .9 - s.dry * 1.15 * vnoise(b.ph + u * s.gl / (26 * b.gs)) + (1 - s.dry) * .25;
      if (ink > 0 && u <= b.end) { const x = P[i][0] + nx[i] * b.off * ws[i], y = P[i][1] + ny[i] * b.off * ws[i]; if (on) c.lineTo(x, y); else { c.moveTo(x, y); on = true; } any = true; } else on = false;
    }
    if (!any) continue;
    c.strokeStyle = `rgba(${s.color},${clamp(k * b.a)})`; c.lineWidth = Math.max(.5, b.bw * .9); c.stroke();
  }
}
export const S = (c, pts, o, p = 1, am = 1) => drawS(c, mkS(pts, o), p, am);
