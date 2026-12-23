/** Preferences live in LocalStorage; every access is guarded because storage can be blocked. */
const KEY = 'riverbound.settings';
export const QUALITY = {
  low: { samples: 0, reflect: 0, bloom: false, shafts: false, shadow: 1024, shadowR: 24, dist: .62, lod: .6, density: .62, grass: .22, fur: 8, scale: .8, tex: 512 },
  medium: { samples: 2, reflect: 1, bloom: true, shafts: true, shadow: 2048, shadowR: 32, dist: .85, lod: .85, density: .85, grass: .6, fur: 14, scale: 1, tex: 1024 },
  high: { samples: 4, reflect: 2, bloom: true, shafts: true, shadow: 2048, shadowR: 38, dist: 1.1, lod: 1.15, density: 1, grass: 1, fur: 20, scale: 1, tex: 1024 },
};
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const DEFAULTS = { quality: touch ? 'low' : 'medium', scale: 1, master: .85, music: .6, sfx: .85, ambience: .8, voice: 1, subtitles: true, subSize: 1, camSens: 1, touchSens: 1, invertY: false, dayLength: 26, fov: 58, reduceMotion: false, hints: true };
export class Settings {
  constructor() { this.v = { ...DEFAULTS }; try { Object.assign(this.v, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { this.blocked = true; } this.fns = []; }
  get(k) { return this.v[k]; }
  set(k, x) { this.v[k] = x; try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { this.blocked = true; } this.fns.forEach(f => f(k, x)); }
  on(f) { this.fns.push(f); }
  quality() { const q = { ...QUALITY[this.v.quality] || QUALITY.medium }; q.scale *= this.v.scale; return q; }
}
