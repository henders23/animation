// The bottle's canonical proportions (BRIEF.md). Local coords: long axis +x, base at -L/2, cork top at +L/2.
// Returns closed polygons in units of L (multiply by L, rotate, translate).
const sstep = t => t * t * (3 - 2 * t);
export function bottleShape(n = 10) {
  const up = [];                       // upper profile, base -> lip (y = -halfwidth)
  const r = 0.03;
  for (let i = 0; i <= 5; i++) { const a = Math.PI / 2 * (1 - i / 5); up.push([-0.5 + r - Math.sin(a) * r + 0, -(0.15 - r + Math.cos(a) * r)]); }  // rounded base corner
  up.push([0.08, -0.15]);
  for (let i = 1; i <= n; i++) { const u = i / n; up.push([0.08 + 0.14 * u, -(0.15 + (0.055 - 0.15) * sstep(u))]); }
  up.push([0.41, -0.055], [0.41, -0.068], [0.44, -0.068]);
  const glass = [...up, ...up.slice().reverse().map(([x, y]) => [x, -y])];
  const cork = [[0.44, -0.045], [0.5, -0.042], [0.5, 0.042], [0.44, 0.045]];
  const note = [[-0.38, -0.075], [0.02, -0.075], [0.02, 0.075], [-0.38, 0.075]];
  return { glass, cork, note, threadX: -0.18, upper: up };
}
// place local (units of L) points: centre (cx,cy), length L, angle a (canvas radians)
export function place(pts, cx, cy, L, a) { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x * c - y * s) * L, cy + (x * s + y * c) * L]); }
export const MATCH = { x: 960, y: 560, L: 300, a: -25 * Math.PI / 180 };
