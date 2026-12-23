/** The valley as data: heights, water, regions, trails and named places. Pure maths, no rendering, so AI, physics and tests share it. */
import { clamp, lerp, smooth, noise, fbm, dist2 } from '../core/util.js';
export const SIZE = 440, N = 353, CELL = SIZE / (N - 1), HALF = SIZE / 2;
export const PLACES = {
  home: { x: -66, z: 24, r: 17, h: .85 }, station: { x: 34, z: 78, r: 17, h: 3.4 }, village: { x: 112, z: 118, r: 24, h: 2.6 }, dev: { x: 122, z: -62, r: 44, h: 3.0 }, crossing: { x: 58, z: -52 }, wetland: { x: -100, z: 112, r: 52 }, sanctuary: { x: -22, z: -142, r: 40 },
  dock: { x: 22, z: 41 }, lookout: { x: -8, z: 104, r: 7, h: 8.5 }, camp: { x: 2, z: 52, r: 7, h: 1.7 }, outfall: { x: 78, z: -8 }, quiet: { x: -134, z: -34, r: 9, h: 1.0 }, nest: { x: -112, z: 34 }, lily: { x: -98, z: 104 }, logjam: { x: -46, z: -78 }, restore: { x: 92, z: -30, r: 13 },
};
export const REGIONS = [
  { id: 'river', name: 'The Old River', x: -66, z: 10, r: 62 }, { id: 'wetlands', name: 'The Forgotten Wetlands', x: -100, z: 112, r: 58 }, { id: 'station', name: 'The Ranger Station', x: 30, z: 74, r: 42 }, { id: 'dev', name: 'The Development Zone', x: 112, z: -60, r: 60 }, { id: 'sanctuary', name: 'The Hidden Sanctuary', x: -22, z: -142, r: 46 }, { id: 'village', name: 'Riverside Village', x: 112, z: 118, r: 38 },
];
export const regionAt = (x, z) => { let b = null, bd = 1; for (const r of REGIONS) { const d = dist2(x, z, r.x, r.z) / r.r; if (d < bd) { bd = d; b = r; } } return b; };
const spline = (pts, step = 2) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], n = Math.max(2, Math.ceil(dist2(p1[0], p1[1], p2[0], p2[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1, 2].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3))); } } o.push([...pts.at(-1)]); return o; };
/** Water courses: [x, z, half-width]. */
export const CHANNELS = [
  { id: 'main', depth: 3.6, slope: .15, flow: 1.0, pts: spline([[-228, -86, 13], [-176, -62, 12], [-134, -14, 11], [-88, 4, 14], [-46, 4, 13], [-12, 24, 11], [34, 30, 12], [76, 14, 11], [118, 34, 12], [160, 66, 13], [228, 84, 14]]) },
  { id: 'gorge', depth: 3.1, slope: .85, flow: -.25, pts: spline([[-52, 0, 5], [-54, -30, 4.6], [-46, -62, 4.2], [-46, -92, 4.4], [-34, -116, 5.4], [-24, -134, 7]]) },
  { id: 'marsh', depth: 1.9, slope: .10, flow: .2, pts: spline([[-104, 6, 5], [-120, 40, 4.6], [-112, 72, 5.5], [-98, 100, 8], [-84, 124, 6]]) },
  { id: 'drain', depth: 1.5, slope: .42, flow: .5, pts: spline([[104, -92, 2.2], [80, -76, 2.4], [58, -52, 2.7], [62, -26, 2.6], [76, -4, 3.0], [80, 10, 4]]) },
];
export const TRAILS = [
  { w: 1.7, mud: .35, pts: spline([[34, 90, 0], [58, 98, 0], [88, 112, 0], [112, 118, 0]]) }, { w: 1.3, mud: .2, pts: spline([[34, 74, 0], [26, 58, 0], [20, 46, 0]]) }, { w: 1.2, mud: .15, pts: spline([[24, 84, 0], [6, 96, 0], [-8, 104, 0], [-34, 98, 0], [-58, 100, 0]]) },
  { w: 3.2, mud: 1, pts: spline([[122, -62, 0], [152, -44, 0], [168, 2, 0], [172, 36, 0]]) }, { w: 3.2, mud: 1, pts: spline([[122, -62, 0], [98, -56, 0], [72, -58, 0]]) }, { w: 3, mud: .8, pts: spline([[162, 92, 0], [140, 112, 0], [112, 118, 0]]) }, { w: 1.1, mud: .1, pts: spline([[24, 56, 0], [2, 52, 0], [-22, 44, 0], [-50, 32, 0], [-66, 26, 0]]) }, { w: 1.1, mud: .1, pts: spline([[60, -44, 0], [40, -30, 0], [14, -6, 0], [-20, -4, 0]]) },
];
const FAR = { d: 1e9, w: 0, dx: 0, dz: 0, k: 0 };
const near = (pts, x, z) => { const q = pts.bb ??= pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]); if (x < q[0] - 62 || z < q[1] - 62 || x > q[2] + 62 || z > q[3] + 62) return FAR; let b = 1e9, w = 0, dx = 0, dz = 0, k = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], c = pts[i + 1], ex = c[0] - a[0], ez = c[1] - a[1], l = ex * ex + ez * ez, t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / l), px = a[0] + ex * t - x, pz = a[1] + ez * t - z, d = px * px + pz * pz; if (d < b) { b = d; w = a[2] + (c[2] - a[2]) * t; const q = Math.sqrt(l); dx = ex / q; dz = ez / q; k = i + t; } } return { d: Math.sqrt(b), w, dx, dz, k }; };
const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
export function rawHeight(x, z) {
  const R = Math.pow(x ** 4 + z ** 4, .25) * 1.02 + fbm(x * .018, z * .018 + 3, 2) * 22, S = PLACES.sanctuary, W = PLACES.wetland;
  let h = 3.4 + fbm(x * .011 + 5, z * .011, 4) * 13 + Math.abs(fbm(x * .03, z * .03 + 9, 3)) * 5; h += smooth(168, 214, R) * (24 + 10 * fbm(x * .02, z * .02, 3));
  h = Math.max(h, 1.0 + .6 * noise(x * .08, z * .08));
  const an = Math.atan2(z - S.z, x - S.x), ds = dist2(x, z, S.x, S.z) * (1 + .13 * Math.sin(an * 2 + 1) + .09 * Math.sin(an * 3 + 4) + .16 * noise(x * .05, z * .05)); h = lerp(h, 1.1 + noise(x * .07, z * .07) * .9, smooth(50, 34, ds)); h += Math.exp(-(((ds - 51) / 10) ** 2)) * (19 + 5 * noise(x * .05, z * .05)) * (.85 + .3 * noise(x * .13, z * .13));
  const dw = dist2(x, z, W.x, W.z); h = lerp(h, .22 + fbm(x * .055 + 3, z * .055 + 8, 3) * 2.5, smooth(56, 40, dw));
  for (const k of ['home', 'station', 'village', 'dev', 'lookout', 'camp', 'quiet']) { const f = PLACES[k], d = dist2(x, z, f.x, f.z) * (k === 'lookout' ? .5 : 1); if (d < f.r * 1.8) h = lerp(h, f.h + noise(x * .11, z * .11) * (k === 'dev' ? .7 : .3), smooth(f.r * 1.75, f.r * .8, d)); }
  for (const c of CHANNELS) { const n = near(c.pts, x, z); if (n.d > n.w + 60) continue; const wob = 1 + .16 * noise(x * .06, z * .06) + .08 * noise(x * .19, z * .19), w = n.w * wob, t = n.d / w; const bed = -c.depth * (1 - Math.pow(Math.min(1, t), 2.6)) * (1 + .18 * noise(x * .09, z * .09)); const prof = t < 1 ? bed : (n.d - w) * c.slope * (1 + .5 * noise(x * .045 + 4, z * .045)) + (n.d - w) ** 2 * .006; h = smin(h, prof + .02, c.slope > .3 ? 1.1 : 1.6); }
  const l = Math.max(0, 1 - ds / 21); if (l > 0) h = smin(h, lerp(.6, -3.4, smooth(0, .62, l)), .8);
  return h;
}
export class WorldMap {
  constructor() {
    this.H = new Float32Array(N * N); this.flow = new Float32Array(N * N * 2); this.ctl = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.H[j * N + i] = rawHeight(i * CELL - HALF, j * CELL - HALF);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, k = j * N + i; let fx = 0, fz = 0;
      if (this.H[k] < 1.2) for (const c of CHANNELS) { const n = near(c.pts, x, z); const f = c.flow * smooth(n.w * 1.25, n.w * .3, n.d); fx += n.dx * f; fz += n.dz * f; }
      this.flow[k * 2] = fx; this.flow[k * 2 + 1] = fz;
      let mud = 0, trail = 0; for (const t of TRAILS) { const n = near(t.pts, x, z), v = smooth(t.w * 1.5, t.w * .5, n.d + noise(x * .4, z * .4) * .7); trail = Math.max(trail, v); mud = Math.max(mud, v * t.mud); }
      const D = PLACES.dev; mud = Math.max(mud, smooth(D.r * 1.08, D.r * .62, dist2(x, z, D.x, D.z) + noise(x * .07, z * .07) * 14)); const canopy = clamp(.55 + fbm(x * .03 + 2, z * .03, 3) * 1.6);
      const poll = Math.max(smooth(34, 8, dist2(x, z, PLACES.outfall.x + 4, PLACES.outfall.z + 14)), smooth(8, 2, near(CHANNELS[3].pts, x, z).d)); this.ctl.set([mud * 255, trail * 255, canopy * 255, poll * 255], k * 4);
    }
  }
  height(x, z) { const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, H = this.H, k = j * N + i; return a + b < 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N] - H[k]) * b : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - a) + (H[k + 1] - H[k + N + 1]) * (1 - b); }
  normal(x, z, out, e = .7) { return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  slope(x, z, e = 1) { return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
  flowAt(x, z) { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1), k = (j * N + i) * 2; return [this.flow[k], this.flow[k + 1]]; }
  control(x, z, c) { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1); return this.ctl[(j * N + i) * 4 + c] / 255; }
  depth(x, z) { return Math.max(0, -this.height(x, z)); }
  /** Ray against terrain; returns distance or max. */
  ray(o, d, max, pad = .25) { let t = 0; for (let i = 0; i < 40 && t < max; i++) { const g = o.y + d.y * t - this.height(o.x + d.x * t, o.z + d.z * t) - pad; if (g < 0) return Math.max(0, t - .2); t += Math.max(.15, g * .5); } return max; }
}
