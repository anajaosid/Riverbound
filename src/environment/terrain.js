import * as THREE from 'three';
import { N, SIZE, CELL, HALF } from './worldmap.js';
import { patch, U } from '../core/shading.js';
/** Chunked heightfield, two detail levels with skirts, six blended ground layers and caustics under water. */
export class Terrain {
  constructor(map, assets) {
    this.group = new THREE.Group(); this.map = map; const ctl = new THREE.DataTexture(map.ctl, N, N, THREE.RGBAFormat); ctl.minFilter = ctl.magFilter = THREE.LinearFilter; ctl.needsUpdate = true; this.ctl = ctl;
    const hf = new THREE.DataTexture(map.H, N, N, THREE.RedFormat, THREE.FloatType); hf.needsUpdate = true; this.heightTex = hf; this.uniforms = { gC: { value: assets.groundC }, gN: { value: assets.groundN }, ctlT: { value: ctl }, uHeal: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const m = this.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    patch(m, { key: 'terrain', wet: 1, uniforms: this.uniforms, vpars: 'varying vec3 vGN;', vert: 'vGN = normal;', fpars: /* glsl */`precision highp sampler2DArray; varying vec3 vGN; uniform sampler2DArray gC, gN; uniform sampler2D ctlT; uniform vec4 uHeal; uniform float uTime, uCaustic, uPollute; float gW[6]; vec3 gNrm; float gRough;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      vec4 lay(sampler2DArray t, vec2 uv, float l){ vec4 a = texture(t, vec3(uv, l)); return a; }
      float caustic(vec2 p){ float t = uTime * .55; vec2 q = p; float c = 1.; for (int i = 0; i < 3; i++) { float k = t * (1. - .3 / float(i + 1)); q = p + vec2(cos(k - q.x) + sin(k + q.y), sin(k - q.y) + cos(k + q.x)); c += 1. / length(vec2(p.x / (sin(q.x + k) / .006), p.y / (cos(q.y + k) / .006))); } c /= 3.; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.), 0., 1.); }`,
      color: /* glsl */`{ vec2 P = vWP.xz; float y = vWP.y; vec4 ct = texture2D(ctlT, P / ${SIZE.toFixed(1)} + .5); float sl = 1. - vGN.y; float n1 = vn(P * .21), n2 = vn(P * .9 + 7.), n3 = vn(P * .055 + 3.);
        float mud = ct.r * (1. - uHeal.x * .9), trail = ct.g, canopy = ct.b, poll = ct.a * uPollute;
        float rock = smoothstep(.15, .32, sl + (n2 - .5) * .12); float shore = smoothstep(1.05, .30, y + (n1 - .5) * .7); float deep = smoothstep(-.1, -1.1, y + (n2 - .5) * .6); float sand = smoothstep(.35, .62, n3 + (n1 - .5) * .35);
        gW[5] = rock * (1. - deep * .5); float r = 1. - gW[5]; float wetz = max(shore, deep); gW[4] = r * wetz * sand; gW[3] = r * wetz * (1. - sand); r *= 1. - wetz; gW[2] = r * clamp(max(mud, trail * .55) * (.75 + .5 * n2), 0., 1.); r -= gW[2]; float lit = smoothstep(.38, .72, canopy + (n1 - .5) * .5); gW[1] = r * lit; gW[0] = r * (1. - lit);
        vec3 col = vec3(0.); vec3 nn = vec3(0.); float ro = 0., W = 0.; float d = distance(vWP, cameraPosition); float far = smoothstep(10., 46., d);
        for (int i = 0; i < 6; i++) { if (gW[i] < .02) continue; float s = i == 3 ? .30 : i == 5 ? .17 : .27; vec2 uv = P * s; float fi = float(i); vec4 c = lay(gC, uv, fi); vec4 f = lay(gC, uv.yx * .23 + .37, fi); c.rgb = mix(c.rgb, f.rgb, .25 + .55 * far); if (i == 5) { vec4 sx = lay(gC, vWP.zy * s, fi), sz = lay(gC, vWP.xy * s, fi); vec3 an = abs(vGN); an = pow(an, vec3(4.)); an /= an.x + an.y + an.z; c.rgb = sx.rgb * an.x + c.rgb * an.y + sz.rgb * an.z; }
          float hgt = dot(c.rgb, vec3(.33)); float w = gW[i] * (.25 + hgt * 1.6); w = pow(w, 1.6); vec4 q = lay(gN, uv, fi); col += c.rgb * w; nn += vec3(q.xy * 2. - 1., 0.) * w; ro += q.z * w; W += w; }
        col /= W; nn /= W; gRough = ro / W; gNrm = vec3(nn.xy, 1.) * vec3(1. - far * .7, 1. - far * .7, 1.);
        vec3 green = vec3(.50, .74, .28); float lum = dot(col, vec3(.3, .5, .2)); col = mix(col, vec3(lum) * vec3(1.02, 1.0, .72), gW[1] * .55); col *= mix(vec3(1.), green * 1.05, gW[0] * .9 + gW[1] * .45); col *= .80 + .40 * n3 * (.6 + .8 * n1); col *= mix(1., .82, canopy * (1. - ct.r)); col = mix(col, vec3(dot(col, vec3(.33))) * vec3(.86, 1.02, .74), gW[5] * .45);
        float damp_ = smoothstep(.55, .05, y); col *= 1. - .42 * damp_; gRough = mix(gRough, .32, damp_ * smoothstep(-.05, .1, y) * .8); col = mix(col, col * vec3(.42, .36, .30) + vec3(.025, .022, .012), poll * smoothstep(1.4, .1, y) * .85);
        if (y < 0.02) { col *= mix(vec3(1.), vec3(.62, .80, .66), smoothstep(0., -2.5, y)); } diffuseColor.rgb = col; }`,
      normal: `{ vec3 t = normalize(gNrm * vec3(1., 1., .9)); vec3 wn = normalize(vGN * t.z + vec3(1.,0.,0.) * t.x - vec3(0.,0.,1.) * t.y); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); roughnessFactor = clamp(gRough, .25, 1.); }`,
      out: `if (vWP.y < 0.) { float ca = caustic(vWP.xz * .9) * .8 + caustic(vWP.xz * .43 + 9.) * .5; outgoingLight += diffuseColor.rgb * uSunCol * ca * 1.5 * uCaustic * smoothstep(0., -.35, vWP.y) * exp(vWP.y * .32); }` });
    const C = 8, S = (N - 1) / C; this.chunks = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const l = new THREE.LOD(), x0 = i * S, z0 = j * S, cx = (x0 + S / 2) * CELL - HALF, cz = (z0 + S / 2) * CELL - HALF; l.position.set(cx, 0, cz); for (const [st, d] of [[1, 0], [2, 95], [4, 190]]) { const me = new THREE.Mesh(this.build(x0, z0, S, st, cx, cz), m); me.receiveShadow = true; me.castShadow = st === 1; l.addLevel(me, d); } this.group.add(l); this.chunks.push(l); }
    this.group.name = 'terrain'; map.nrmCache = null;
  }
  build(x0, z0, S, st, cx, cz) {
    const n = Math.round(S / st) + 1, H = this.map.H, P = [], Nn = [], I = [], hh = (i, j) => H[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
    const put = (i, j, dy) => { const gx = Math.min(N - 1, x0 + i * st), gz = Math.min(N - 1, z0 + j * st), a = hh(gx - 1, gz) - hh(gx + 1, gz), b = hh(gx, gz - 1) - hh(gx, gz + 1), l = Math.hypot(a, 2 * CELL, b); P.push(gx * CELL - HALF - cx, hh(gx, gz) - dy, gz * CELL - HALF - cz); Nn.push(a / l, 2 * CELL / l, b / l); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(i, j, 0); for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const edge = (f, flip) => { const s = P.length / 3; for (let k = 0; k < n; k++) { const [i, j] = f(k); put(i, j, 0); put(i, j, 1.6 * st); } for (let k = 0; k < n - 1; k++) { const a = s + k * 2; flip ? I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) : I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } };
    edge(k => [k, 0], false); edge(k => [k, n - 1], true); edge(k => [0, k], true); edge(k => [n - 1, k], false);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setIndex(I); return g;
  }
}
