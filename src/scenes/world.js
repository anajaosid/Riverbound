import * as THREE from 'three';
import { WorldMap, PLACES } from '../environment/worldmap.js';
import { Terrain } from '../environment/terrain.js';
import { Vegetation, Grass } from '../environment/vegetation.js';
import { Colliders } from '../environment/colliders.js';
import { Settlements } from '../environment/settlements.js';
import { Sky } from '../environment/sky.js';
import { Water } from '../water/water.js';
import { Particles, Weather } from '../weather/particles.js';
import { Schools } from '../animals/schools.js';
import { U } from '../core/shading.js';
import { smooth, dist2 } from '../core/util.js';
/** The living backdrop: everything that exists without the player. */
export class World {
  constructor(renderer, assets, quality) {
    this.scene = new THREE.Scene(); this.q = quality; this.map = new WorldMap(); this.col = new Colliders(this.map); this.sky = new Sky(renderer, this.scene); [this.sky.sun, this.sky.hemi].forEach(l => l.layers.enableAll()); this.terrain = new Terrain(this.map, assets); this.scene.add(this.terrain.group); this.set = new Settlements(this.scene, this.map, assets, this.col); this.veg = new Vegetation(this.scene, this.map, assets, this.col); this.grass = new Grass(this.scene, this.map, this.terrain); this.water = new Water(this.scene, this.map, this.terrain, this.sky); this.parts = new Particles(this.scene); this.weather = new Weather(this.sky, this.water, this.parts); this.fish = new Schools(this.scene, this.map, assets);
    this.sky.dome.layers.enable(1); this.terrain.group.traverse(o => o.layers.enable(1)); this.set.root.traverse(o => o.layers.enable(1)); for (const s of this.veg.species) if (s.far > 100) s.lods.forEach(l => l.m.layers.enable(1)); this.apply(quality); this.clean = 0; this.t = 0;
  }
  apply(q) { this.q = q; this.sky.setShadow(q.shadow, q.shadowR); this.veg.last.x = 1e9; }
  /** 0..1 restoration channels drive every visible change. */
  restore(r) { U.uPollute.value = 1 - r.river; this.terrain.uniforms.uHeal.value.set(r.dev, r.banks, r.corridor, r.sanctuary); this.set.group('litter').visible = r.banks < .5; this.set.group('signs').visible = r.signs > .5; this.set.group('stakes').visible = r.signs < .5; this.set.group('bridgeOld').visible = r.bridge < .5; this.set.group('bridgeNew').visible = r.bridge >= .5; this.set.bridgePlat.on = r.bridge >= .5; this.set.group('jam').visible = r.jam < .5; this.set.jam.on = r.jam < .5; for (const k of ['dev', 'corridor', 'banks', 'sanctuary']) this.veg.grow(k, r[k]); this.clean = r.river; }
  update(dt, cam, focus, under, threats = []) { this.t += dt; U.uTime.value = this.t % 3600; this.sky.update(dt, focus, under); const w = PLACES.wetland, s = PLACES.sanctuary, h = PLACES.home; const flies = Math.max(.25, smooth(70, 40, dist2(focus.x, focus.z, w.x, w.z)), smooth(50, 36, dist2(focus.x, focus.z, s.x, s.z)), smooth(40, 20, dist2(focus.x, focus.z, h.x, h.z)) * .7); this.weather.update(dt, { under, flies }); this.water.update(dt, this.sky); this.parts.update(dt); this.set.night(this.sky.night); this.grass.update(cam, this.sky, this.q); this.veg.update(cam, this.q); this.fish.update(Math.min(dt, .05), focus, threats, this.clean); this.terrain.group.children.forEach(l => l.update(cam)); if (this.set.canoe) { this.set.canoe.position.y = .03 + Math.sin(this.t * .9) * .025; this.set.canoe.rotation.z = Math.sin(this.t * .7) * .02; } }
}
