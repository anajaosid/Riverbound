import * as THREE from 'three';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent damping factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
/** Deterministic PRNG so every visitor walks the same forest. */
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const P = new Uint8Array(512); { const r = rng(1337), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const G = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
export function noise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10); const g = (a, b, c, d) => { const q = G[P[P[a & 255] + (b & 255)] & 7]; return q[0] * c + q[1] * d; }; return lerp(lerp(g(xi, yi, xf, yf), g(xi + 1, yi, xf - 1, yf), u), lerp(g(xi, yi + 1, xf, yf - 1), g(xi + 1, yi + 1, xf - 1, yf - 1), u), v); }
export function fbm(x, y, o = 4) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; }
export const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
export class Events { constructor() { this.m = new Map(); } on(k, f) { if (!this.m.has(k)) this.m.set(k, new Set()); this.m.get(k).add(f); return () => this.m.get(k)?.delete(f); } emit(k, d) { this.m.get(k)?.forEach(f => f(d)); this.m.get('*')?.forEach(f => f(k, d)); } }
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Frees GPU memory of a subtree. */
export function disposeTree(o) { o.traverse(n => { n.geometry?.dispose(); (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { if (!m) return; for (const k in m) m[k]?.isTexture && m[k].dispose(); m.dispose(); }); }); o.parent?.remove(o); }
