import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
/** Everything is fetched relative to the page, so any sub-path (GitHub Pages) works. */
export const BASE = import.meta.env.BASE_URL;
export const url = p => BASE + 'assets/' + p;
const MODELS = ['capybara', 'mara', 'elias', 'noah', 'rosa', 'worker', 'resident', 'hclips_f', 'hclips_m', 'duck_m', 'duck_f', 'deer', 'sparrow', 'macaw', 'frog', 'morpho', 'coati', 'toto', 'trees', 'structures', 'vehicles', 'nature', 'props'];
export class Assets {
  constructor() { this.gltf = {}; this.failed = []; this.loader = new GLTFLoader(); this.loader.setMeshoptDecoder(MeshoptDecoder); this.done = 0; this.total = MODELS.length + 1; }
  async load(onProgress, size = 1024) {
    const tick = n => { this.done++; onProgress?.(this.done / this.total, n); };
    const queue = [...MODELS]; const worker = async () => { while (queue.length) { const n = queue.shift(); for (let a = 0; ; a++) { try { this.gltf[n] = await this.loader.loadAsync(url(`models/${n}.glb`)); break; } catch (e) { if (a >= 2) { console.error('asset failed', n, e); this.failed.push(n); break; } await new Promise(r => setTimeout(r, 400 * (a + 1))); } } tick(n); } };
    await Promise.all([worker(), worker(), worker(), worker(), this.ground(size).then(() => tick('ground'))]);
    if (this.failed.length) throw new Error('Could not load: ' + this.failed.join(', '));
  }
  /** Six terrain layers as two texture arrays: colour, and normal.xy + roughness. */
  async ground(size) {
    const L = 6, cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d', { willReadFrequently: true });
    const mk = async s => { const d = new Uint8Array(size * size * 4 * L); for (let i = 0; i < L; i++) { const im = await new THREE.ImageLoader().loadAsync(url(`textures/ground${i}_${s}.webp`)); cx.drawImage(im, 0, 0, size, size); d.set(cx.getImageData(0, 0, size, size).data, i * size * size * 4); } const t = new THREE.DataArrayTexture(d, size, size, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (s === 'c') t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    this.groundC = await mk('c'); this.groundN = await mk('n');
  }
  /** Named node of a packed library file. */
  node(file, name) { const n = this.gltf[file].scene.getObjectByName(name); if (!n) throw new Error(`missing node ${file}/${name}`); return n; }
}
/** Turns a (possibly quantised) mesh into a plain float geometry with its node transform applied. */
export function bake(mesh, root = null) {
  mesh.updateWorldMatrix(true, false); const M = mesh.matrixWorld.clone(); if (root) { root.updateWorldMatrix(true, false); M.premultiply(root.matrixWorld.clone().invert()); }
  const g = new THREE.BufferGeometry(), s = mesh.geometry; for (const k of Object.keys(s.attributes)) { const a = s.attributes[k], f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
  if (s.index) g.setIndex(s.index.clone()); g.applyMatrix4(M); return g;
}
