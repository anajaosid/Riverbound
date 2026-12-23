import * as THREE from 'three';
/** Uniforms shared by every material: time, wind, sun, height fog, underwater tint, wetness. */
export const U = {
  uTime: { value: 0 }, uWind: { value: new THREE.Vector4(.8, .6, .5, 0) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogA: { value: new THREE.Vector4(.010, .045, 0, 0) }, // density, height falloff, underwater 0/1, sun glow
  uFogCol: { value: new THREE.Color(.6, .7, .7) }, uWaterFog: { value: new THREE.Color(.05, .13, .10) }, uWet: { value: 0 }, uPlayer: { value: new THREE.Vector3() }, uCaustic: { value: 1 }, uPollute: { value: 1 },
};
export const FOG_FN = /* glsl */`
uniform vec4 uFogA; uniform vec3 uFogCol; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uWaterFog;
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 rd = d / max(L, 1e-4);
  if (uFogA.z > .5) { float k = 1. - exp(-L * .085); vec3 a = exp(-L * vec3(.16,.06,.075)); float up = smoothstep(-6., .2, wp.y); return c * a + uWaterFog * (.35 + .65 * up + .5 * pow(max(rd.y, 0.), 2.)) * k; }
  float b = uFogA.y, ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y; float amt = uFogA.x * exp(-max(cameraPosition.y, 0.) * b) * (1. - exp(-L * ry * b)) / (ry * b); float f = 1. - exp(-max(amt, 0.));
  float s = pow(max(dot(rd, uSunDir), 0.), 6.); vec3 fc = mix(uFogCol, uSunCol * .55 + uFogCol * .5, clamp(s * uFogA.w, 0., 1.)); return mix(c, fc, clamp(f, 0., 1.)); }
`;
const WIND = /* glsl */`uniform float uTime; uniform vec4 uWind;
vec3 windOffset(vec3 wp, float sway, float ph){ float t = uTime; float g = sin(dot(wp.xz, uWind.xy) * .07 - t * 1.1) * .5 + .5; float a = uWind.z * (.35 + .9 * g); return vec3(uWind.x, 0., uWind.y) * sway * a * (.35 + .25 * sin(t * 1.7 + ph * 6.28)) + vec3(sin(t * 5.3 + ph * 41. + wp.x * 2.), sin(t * 6.1 + ph * 23.), cos(t * 4.7 + ph * 31. + wp.z * 2.)) * sway * sway * a * .07; }`;
let id = 0;
/**
 * Adds shared fog/wind/wetness to a built-in material.
 * opt.wind: 'aux' (sway from vertex attribute) | 'height' (sway grows with local y) ; opt.tint: 1.4 brightening for packed vertex colours;
 * opt.vert / opt.frag : extra replacements [[needle, code], ...]; opt.uniforms
 */
export function patch(m, opt = {}) {
  if (m.userData.patched) return m; m.userData.patched = true; m.fog = false; const key = 'rb' + (opt.key || id++);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, opt.uniforms || {}); m.userData.shader = s;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${opt.wind ? WIND : ''}\n${opt.wind === 'aux' ? 'attribute vec4 aux; varying float vAO;' : ''}\n${opt.vpars || ''}`);
    const inst = `vec4 wpI = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwpI = instanceMatrix * wpI;\n#endif\nwpI = modelMatrix * wpI;`;
    let w = inst; if (opt.wind) w += `float sw_ = ${opt.wind === 'aux' ? 'aux.r' : `smoothstep(0., ${(opt.windH || 1).toFixed(2)}, transformed.y)`}; float ph_ = ${opt.wind === 'aux' ? 'aux.b' : 'fract(position.x * 3.1 + position.z * 5.3)'}; vec3 wo_ = windOffset(wpI.xyz, sw_ * ${(opt.windAmp || 1).toFixed(2)}, ph_ + fract(wpI.x * .13));`;
    if (opt.wind === 'aux') w += 'vAO = aux.g;';
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `${w}\n${opt.vert || ''}\n${opt.wind ? 'wpI.xyz += wo_;' : ''} vWP = wpI.xyz; vec4 mvPosition = viewMatrix * wpI; gl_Position = projectionMatrix * mvPosition;`);
    s.vertexShader = s.vertexShader.replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(vWP, 1.);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uWet;\n${opt.wind === 'aux' ? 'varying float vAO;' : ''}\n${FOG_FN}\n${opt.fpars || ''}`);
    if (opt.color) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${opt.color}`);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, roughnessFactor * .45, uWet * ${(opt.wet ?? 1).toFixed(1)}); diffuseColor.rgb *= 1. - .28 * uWet * ${(opt.wet ?? 1).toFixed(1)};`);
    if (opt.normal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${opt.normal}`);
    if (opt.light) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${opt.light}`);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${opt.out || ''}\n#include <opaque_fragment>\ngl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWP);`);
    opt.after?.(s);
  };
  m.customProgramCacheKey = () => key; return m;
}
/** Leaves: soft translucency when lit from behind, baked occlusion from the vertex attribute. */
export const LEAF = { wind: 'aux', wet: .7, light: `{ float bl = pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(uSunDir, 0.)).xyz)), 0.), 3.) ; float leafy = step(.2, diffuseColor.g - diffuseColor.b * .9 + .12); reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * bl * .55 * leafy * vAO; reflectedLight.indirectDiffuse *= .35 + .75 * vAO; reflectedLight.directDiffuse *= .45 + .55 * vAO; reflectedLight.directSpecular *= .35; reflectedLight.indirectSpecular *= vAO * .5; }` };
/** Depth material that repeats the wind + alpha cut-out so shadows match. */
export function leafDepth(map, cut = .4) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: cut, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: U.uTime, uWind: U.uWind }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux;' + WIND).replace('#include <project_vertex>', 'vec4 wpI = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwpI = instanceMatrix * wpI;\n#endif\nwpI = modelMatrix * wpI; wpI.xyz += windOffset(wpI.xyz, aux.r, aux.b + fract(wpI.x * .13)); vec4 mvPosition = viewMatrix * wpI; gl_Position = projectionMatrix * mvPosition;'); }; m.customProgramCacheKey = () => 'leafdepth'; return m; }
