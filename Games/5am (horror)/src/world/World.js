// World.js
// @version 0.9.0
// Puts the forest and the cabin together: ground, plants, buildings, sky and
// moonlight. Tells the other systems about it with "world:ready".

import * as THREE from 'three';
import { onlyStillThings } from '../core/layers.js';
import { smoothstep } from '../core/math.js';
import { Atmosphere } from './Atmosphere.js';
import { buildCabin, cabinPad } from './Cabin.js';
import { measureCanopy } from './Canopy.js';
import { Clock } from './Clock.js';
import { Colliders } from './Colliders.js';
import { Daylight } from './Daylight.js';
import { plantForest } from './Forest.js';
import { buildGate } from './Gate.js';
import { Hearth } from './Hearth.js';
import { buildLogBox } from './LogBox.js';
import { Lamps } from './Lamps.js';
import { NightRoad } from './NightRoad.js';
import { PLACES } from './places.js';
import { buildProps } from './Props.js';
import { buildSigns } from './Signs.js';
import { createSky } from './Sky.js';
import { Terrain } from './Terrain.js';
import { Truck } from './Truck.js';
import { buildYard } from './Yard.js';

const SHADOW_REACH = 26; // metres of moonlit ground with shadows, either side of the player
const SHADOW_STEP = 4; // redraw them after walking this far; it costs more than a whole frame
const ROOM_WITHIN = 7; // metres from the middle of another building at which its room takes over from the cabin's
const CHUNK_STEP = 1.5; // check which pieces of forest are near after walking this far

export class World {
  #shadowAt = new THREE.Vector2(Infinity, Infinity);
  #chunksAt = new THREE.Vector2(Infinity, Infinity);
  #away = false;

  // road: the long way out, see "road" in truck.json. Test pages do without it.
  constructor(bus, scene, config, items, road) {
    this.bus = bus;
    this.scene = scene;
    this.config = config;
    this.items = items;
    this.roadPlan = road;
    this.atmosphere = new Atmosphere(config);
    this.pads = [cabinPad(config.cabin), ...PLACES.map(({ id, pad }) => pad(config.places[id]))];
    this.terrain = new Terrain(config, this.pads);
    this.canopy = measureCanopy(this.terrain, config, this.pads);
    this.atmosphere.setCanopy(this.canopy);
    this.colliders = new Colliders(config.bounds.radius);
    this.lampGlow = new THREE.Color(0);
    this.shelter = -1;
    bus.on('player:moved', ({ position, eye }) => {
      this.#approach(position);
      this.#follow(position);
      this.#shut(position);
      this.#lookOut(eye);
    });
    bus.on('door:moved', ({ id }) => this.#swing(id));
    bus.on('story:time', ({ night }) => this.setNight(night));
    bus.on('flashlight:beam', (beam) => this.#bounce(beam));
  }

  async build() {
    const { night } = this.config;
    this.scene.add(createSky(this.atmosphere));

    this.skyLight = new THREE.HemisphereLight(night.sky.color, night.sky.ground, night.sky.strength);
    this.scene.add(this.skyLight);

    const moon = new THREE.DirectionalLight(this.atmosphere.moonColor, night.moon.strength);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.04;
    moon.shadow.radius = 2.2;
    Object.assign(moon.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 110 });
    moon.shadow.autoUpdate = false; // the moon stands still, so only redraw when the player moves
    onlyStillThings(moon);
    this.moon = moon;
    this.scene.add(moon, moon.target);
    this.daylight = new Daylight(this.config, this.atmosphere, { light: moon, skyLight: this.skyLight });

    const [forest, cabin] = await Promise.all([plantForest(this), buildCabin(this)]);
    this.scatter = forest.scatter;
    this.placed = forest.placed;
    this.forestMaterials = forest.materials;
    this.cabin = cabin;
    this.#enter(cabin); // the lamps and the hearth measure from this room
    this.places = await Promise.all(PLACES.map(({ id, build }) => build(this, this.config.places[id])));
    this.gate = buildGate(this, cabin.materials);
    this.truck = new Truck(this, cabin.materials);
    this.nightRoad = this.roadPlan ? new NightRoad(this, forest, this.roadPlan) : null;
    this.signs = await buildSigns(this, cabin.materials);
    this.hearth = new Hearth(cabin, this.atmosphere, this.config.fire, this.config.seed);
    this.lamps = new Lamps(this.bus, cabin, this.atmosphere, this.config.lamps, this.config.seed);
    this.clock = new Clock(this.bus, cabin);
    this.yard = buildYard(this);
    this.logBox = buildLogBox(cabin, this.config.seed);
    this.props = await buildProps(this, this.items);
    const spawn = (this.spawn = this.#start());
    this.#follow({ x: spawn.x, y: 0, z: spawn.z });
    const all = (what) => [cabin, ...this.places].flatMap((place) => place[what] ?? []);
    this.bus.emit('world:ready', { terrain: this.terrain, colliders: this.colliders, spawn, cabin, places: this.places, doors: all('doors'), hidingSpots: all('hidingSpots'), props: this.props, hearth: this.hearth, yard: this.yard, logBox: this.logBox, gate: this.gate, truck: this.truck, nightRoad: this.nightRoad, signs: this.config.signs });
  }

  // 0 is sunset, 1 the dead of night.
  setNight(amount) {
    if (this.daylight.set(amount)) this.#shadowAt.set(Infinity, Infinity);
    const reach = this.config.view.thick / this.atmosphere.uniforms.uFogDensity.value;
    if (Math.abs(reach - this.scatter.distance) < 0.5) return;
    this.scatter.distance = reach;
    this.scatter.fine = reach * this.config.view.fine;
    this.#chunksAt.set(Infinity, Infinity);
  }

  // Where the player wakes up, turned from the cabin's own measurements into the world's.
  #start() {
    const { x, z, lookX, lookZ } = this.config.cabin.start;
    const at = this.cabin.frame.toWorld(x, z);
    const look = this.cabin.frame.toWorld(lookX, lookZ);
    return { ...at, yaw: (Math.atan2(at.x - look.x, at.z - look.z) * 180) / Math.PI };
  }

  #follow(position) {
    if (!this.scatter) return;
    const { x, z } = position;
    if (Math.hypot(x - this.#chunksAt.x, z - this.#chunksAt.y) >= CHUNK_STEP) {
      this.#chunksAt.set(x, z);
      this.scatter.showAround(x, z);
    }
    const away = Boolean(this.nightRoad) && z > this.nightRoad.from; // on the long road out
    if (away !== this.#away) this.atmosphere.setCanopy((this.#away = away) ? this.nightRoad.canopy : this.canopy);
    const step = away ? SHADOW_STEP * 3 : SHADOW_STEP; // at the speed of the truck, every 4 m would be too often
    if (Math.hypot(x - this.#shadowAt.x, z - this.#shadowAt.y) < step) return;
    this.#shadowAt.set(x, z);
    const texel = (SHADOW_REACH * 2) / 2048;
    const snap = (v) => Math.round(v / texel) * texel;
    this.moon.target.position.set(snap(position.x), snap(position.y), snap(position.z));
    this.moon.position.copy(this.moon.target.position).addScaledVector(this.atmosphere.moonDirection, 60);
    this.moon.shadow.needsUpdate = true;
  }

  // The shaders know one dark room at a time: the cabin's, or that of the building
  // the player has come close to. They stand too far apart to look from one into
  // another.
  #approach({ x, z }) {
    if (!this.places) return;
    const near = this.places.find(({ indoors, frame, near = ROOM_WITHIN }) => indoors && Math.hypot(x - frame.x, z - frame.z) < near);
    if ((near ?? this.cabin) !== this.building) this.#enter(near ?? this.cabin);
  }

  #enter(building) {
    this.building = building;
    this.atmosphere.setRoom(building.indoors);
    for (const { id } of building.doors ?? []) this.#swing(id);
  }

  // How far a building's first door stands open, from 0 to 1. Without one it is shut.
  static #gap({ doors }) {
    return doors?.length ? Math.sin(Math.min(doors[0].leaf.rotation.y, Math.PI / 2)) : 0;
  }

  // The leaf's shadow and the night air in the doorway follow the door.
  #swing(id) {
    const door = this.building.doors?.find((d) => d.id === id);
    if (door) this.atmosphere.setLeaf(door, Math.sin(Math.min(door.leaf.rotation.y, Math.PI / 2)));
  }

  // Indoors, only the forest behind a window or the open door gets drawn.
  #lookOut(eye) {
    if (!this.building) return;
    const { building, scatter } = this;
    if (!building.contains(eye.x, eye.z)) return scatter.showThrough(null);
    const shut = World.#gap(building) < 0.01;
    scatter.showThrough(eye, building.openings.filter(({ kind }) => !(shut && kind === 'door')));
  }

  // How shut in the player is. Sounds from outside follow this.
  #shut(position) {
    if (!this.building) return;
    const { doors, frame, contains, shelter = 1 } = this.building;
    let amount = 0;
    if (contains(position.x, position.z)) {
      const gap = World.#gap(this.building);
      const inside = gap && smoothstep(0, 1.6, doors[0].wall - frame.toLocal(position.x, position.z).z);
      amount = shelter * (1 - gap * (1 - 0.6 * inside));
    }
    if (amount === this.shelter || (Math.abs(amount - this.shelter) < 0.004 && amount > 0 && amount < 1)) return;
    this.shelter = amount;
    this.bus.emit('player:shelter', { amount });
  }

  // Indoors, the flashlight's beam comes back off the walls and faintly lights
  // the whole room.
  #bounce({ position, color }) {
    const inside = this.building?.contains(position.x, position.z);
    this.lampGlow.copy(color).multiplyScalar(inside ? this.config.night.indoors.lampBounce : 0);
  }

  update(dt) {
    this.atmosphere.update(dt);
    this.hearth.update(dt);
    this.lamps.update(dt);
    this.clock.update(dt);
    this.atmosphere.uniforms.uRoomGlow.value.copy(this.lampGlow);
    if (this.building === this.cabin) this.atmosphere.uniforms.uRoomGlow.value.add(this.hearth.glow);
  }
}
