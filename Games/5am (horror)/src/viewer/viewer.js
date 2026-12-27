// viewer.js
// @version 0.11.0
// A page for looking at the mimic outside the game. It uses the game's own
// forest, light and lens, and drives the body with the same "mimic:moved" event
// the hunting behaviour sends.

import * as THREE from 'three';
import { MimicBody } from '../ai/body/MimicBody.js';
import flashlightConfig from '../config/flashlight.json';
import itemsConfig from '../config/items.json';
import bodyConfig from '../config/mimic-body.json';
import playerConfig from '../config/player.json';
import worldConfig from '../config/world.json';
import { EventBus } from '../core/EventBus.js';
import { clamp, damp, lerp, smoothstep } from '../core/math.js';
import { Renderer } from '../core/Renderer.js';
import { Flashlight } from '../player/Flashlight.js';
import { FogBeam } from '../world/FogBeam.js';
import { World } from '../world/World.js';
import './viewer.css';

const SPOT = { x: 1.6, z: 28.4 }; // the yard in front of the cabin
const UNFOLD_SECONDS = 3;
const FOLD_SECONDS = 4;
const RUN = 5.6;

const ACTS = [['stand', 'Stand'], ['move', 'Walk'], ['run', 'Run'], ['wave', 'Wave'], ['listen', 'Listen'], ['look', 'Look at you'], ['call', 'Call'], ['reach', 'Reach'], ['window', 'Reach into the cabin'], ['check', 'Look under things'], ['catch', 'Grab']];
const LIGHTS = [['night', 'Moonlight'], ['lamp', 'Flashlight'], ['bright', 'Bright']];
const GIANT_ONLY = ['run', 'window'];
const VIEWS = [['orbit', 'Free'], ['eyes', 'Your height']];

const $ = (id) => document.getElementById(id);

function choices(id, list, chosen, onChange) {
  for (const [value, text] of list) {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: id, value, id: `${id}-${value}`, checked: value === chosen });
    const span = Object.assign(document.createElement('span'), { textContent: text });
    label.append(input, span);
    input.addEventListener('change', () => onChange(value));
    $(id).append(label);
  }
}

class Viewer {
  act = 'stand';
  light = 'lamp';
  view = 'orbit';
  unfold = 0;
  melt = 0;
  goal = 0;
  time = 0;
  angle = 0.6; // round the circle it walks
  state = { active: true, position: new THREE.Vector3(SPOT.x, 0, SPOT.z), yaw: 0, speed: 0, stride: 0, form: 'hiker', unfold: 0, act: 'stand', lookAt: null, watched: false };
  // Starts in front of it, a little to the side.
  camera = { yaw: 0, pitch: 0.06, zoom: 1, at: null, size: 0 };
  indoors = null; // your eye and the way you look, while it reaches into the cabin
  #look = new THREE.Vector3();
  #euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(canvas) {
    this.bus = new EventBus();
    this.renderer = new Renderer(canvas, this.bus);
    this.renderer.exposure = worldConfig.night.exposure;
    this.renderer.eyes = { ...worldConfig.night.eyes };
    const { scene, camera } = this.renderer;
    this.world = new World(this.bus, scene, worldConfig, itemsConfig);
    this.lamp = new Flashlight(this.bus, scene, camera, { ...flashlightConfig, battery: { ...flashlightConfig.battery, lifeSeconds: 1e9 } });
    this.lamp.model.group.visible = false;
    this.renderer.glow = new FogBeam(this.lamp.light, this.lamp.beam, this.world.atmosphere, flashlightConfig.beam);
    this.body = new MimicBody(this.bus, scene, this.world.atmosphere, bodyConfig);
    camera.fov = playerConfig.look.fieldOfView;
    camera.updateProjectionMatrix();
    this.state.yaw = Math.PI * 0.94; // faces away, up the road
    this.camera.yaw = this.state.yaw + Math.PI * 1.1;
    this.#steer(canvas);
  }

  async load() {
    await Promise.all([this.world.build(), this.body.load()]);
    this.state.position.y = this.world.terrain.heightAt(SPOT.x, SPOT.z);
    this.setLight('lamp');
    this.#film(0);
    this.lamp.update(0);
    await this.renderer.warmUp();
  }

  // Reaching into the cabin moves both of you: it to the front window, you to
  // the middle of the room. Any other act brings you back to the yard.
  setAct(act) {
    const { state, world } = this;
    this.act = act;
    if (act === 'window') {
      const { openings, floor } = world.cabin;
      const window = openings.find((o) => o.kind === 'window');
      const yaw = Math.atan2(window.outX - window.x, window.outZ - window.z);
      state.position.set(window.outX, 0, window.outZ);
      state.yaw = yaw;
      state.speed = 0;
      const eye = new THREE.Vector3(window.x - Math.sin(yaw) * 3.15, floor + playerConfig.body.standEyes, window.z - Math.cos(yaw) * 3.15);
      this.indoors = { eye, yaw: yaw + Math.PI, pitch: -0.04, time: 0 };
    } else if (this.indoors) {
      this.indoors = null;
      state.position.set(SPOT.x, 0, SPOT.z);
      state.yaw = Math.PI * 0.94;
      this.angle = 0.6;
      this.camera.at = null;
    }
  }

  setLight(light) {
    this.light = light;
    const { atmosphere, skyLight, moon } = this.world;
    const { night } = worldConfig;
    const bright = light === 'bright';
    if (this.lamp.battery.on !== (light === 'lamp')) this.bus.emit('input:action', { action: 'flashlight' });
    skyLight.intensity = night.sky.strength * (bright ? 9 : 1);
    moon.intensity = night.moon.strength * (bright ? 3.4 : 1);
    atmosphere.uniforms.uFogDensity.value = night.fog.density * (bright ? 0.35 : 1);
    atmosphere.uniforms.uMist.value.x = night.mist.density * (bright ? 0.2 : 1);
    this.renderer.eyes.squintMost = bright ? 0.4 : night.eyes.squintMost;
    this.renderer.lens.uniforms.uNight.value = bright ? 0.1 : 0.72;
  }

  // Drag to turn, scroll or pinch to come closer, arrow keys do the same.
  #steer(canvas) {
    const fingers = new Map();
    let spread = 0;
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, e);
      spread = 0;
    });
    canvas.addEventListener('pointermove', (e) => {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      fingers.set(e.pointerId, e);
      if (fingers.size === 1) this.turn((e.clientX - last.clientX) * -0.0065, (e.clientY - last.clientY) * 0.0045);
      else {
        const [a, b] = [...fingers.values()];
        const now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (spread) this.zoom(spread / now);
        spread = now;
      }
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => { fingers.delete(e.pointerId); spread = 0; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014)); }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const move = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.07], ArrowDown: [0, -0.07] }[e.key];
      if (move) this.turn(...move);
      else if (e.key === '+' || e.key === '=') this.zoom(0.9);
      else if (e.key === '-') this.zoom(1.1);
      else return;
      e.preventDefault();
    });
  }

  turn(yaw, pitch) {
    if (this.indoors) {
      this.indoors.yaw -= yaw * 0.6; // you turn your head here, instead of walking round it
      this.indoors.pitch = clamp(this.indoors.pitch + pitch * 0.6, -1.2, 1.2);
      return;
    }
    this.camera.yaw += yaw;
    this.camera.pitch = clamp(this.camera.pitch + pitch, -0.32, 1.1);
  }

  zoom(by) {
    this.camera.zoom = clamp(this.camera.zoom * by, 0.28, 2.2);
  }

  #move(dt) {
    const { state } = this;
    if (this.unfold !== this.goal) {
      const seconds = this.goal > this.unfold ? UNFOLD_SECONDS : FOLD_SECONDS;
      this.unfold = this.goal > this.unfold ? Math.min(this.goal, this.unfold + dt / seconds) : Math.max(this.goal, this.unfold - dt / seconds);
    }
    const giant = this.unfold >= 1;
    const whole = giant || this.unfold <= 0;
    const going = whole && (this.act === 'move' || (this.act === 'run' && giant));
    const top = !going ? 0 : this.act === 'run' ? RUN : giant ? 1.7 : 1.1;
    state.speed = damp(state.speed, top, whole ? 2.4 : 9, dt);
    if (state.speed < 0.02) state.speed = 0;
    if (state.speed) {
      const radius = lerp(2.6, 4.4, smoothstep(0, 1, this.unfold));
      this.angle += (state.speed / radius) * dt;
      const x = SPOT.x + Math.cos(this.angle) * radius;
      const z = SPOT.z + Math.sin(this.angle) * radius;
      const away = Math.hypot(x - state.position.x, z - state.position.z);
      // Walk onto the circle first, then along it.
      const share = Math.min(1, (state.speed * dt) / Math.max(away, 1e-6));
      const step = { x: (x - state.position.x) * share, z: (z - state.position.z) * share };
      if (away > state.speed * dt * 2) this.angle -= (state.speed / radius) * dt;
      state.position.x += step.x;
      state.position.z += step.z;
      const heading = Math.atan2(-step.x, -step.z);
      const turn = Math.atan2(Math.sin(heading - state.yaw), Math.cos(heading - state.yaw));
      state.yaw += turn * (1 - Math.exp(-5 * dt));
      const length = giant ? lerp(1.35, 2.3, smoothstep(2.2, 6, state.speed)) : 0.62;
      state.stride += (state.speed * dt) / length;
    }
    state.position.y = this.world.terrain.heightAt(state.position.x, state.position.z);
    state.unfold = this.unfold;
    state.melt = this.melt;
    state.meltPace = 9;
    state.form = this.unfold > 0 && this.goal >= this.unfold ? 'true' : this.unfold >= 1 ? 'true' : 'hiker';
    state.act = this.act === 'run' ? (state.speed ? 'move' : 'stand') : this.act === 'move' && !state.speed ? 'stand' : this.act;
    state.lookAt = null;
    const { camera } = this.renderer;
    if (this.indoors) {
      // It looks in, feels about for you, and looks again.
      this.indoors.time += dt;
      const now = this.indoors.time % 9;
      state.act = now > 3.4 && now < 7.6 ? 'reach' : 'listen';
      state.lookAt = this.#look.copy(this.indoors.eye);
      return;
    }
    if (this.act === 'look') state.lookAt = this.#look.copy(camera.position);
    if (this.act === 'reach' || this.act === 'catch') {
      // Towards you, as far as it can turn its shoulders.
      const at = Math.atan2(-(camera.position.x - state.position.x), -(camera.position.z - state.position.z)) - state.yaw;
      const side = state.yaw + clamp(Math.atan2(Math.sin(at), Math.cos(at)), -0.7, 0.7);
      const far = this.act === 'reach' ? lerp(0.85, 3.1, this.unfold) : lerp(0.65, 2.0, this.unfold);
      state.lookAt = this.#look.set(state.position.x - Math.sin(side) * far, state.position.y + lerp(1.3, 1.5, this.unfold), state.position.z - Math.cos(side) * far);
    }
  }

  #film(dt) {
    const { camera } = this.renderer;
    if (this.indoors) {
      const { eye, yaw, pitch } = this.indoors;
      camera.position.copy(eye);
      this.#show(yaw, pitch, pitch);
      return;
    }
    const { position } = this.state;
    const c = this.camera;
    c.size = damp(c.size, smoothstep(0.1, 0.8, this.unfold), 2.5, dt);
    const eyes = this.view === 'eyes';
    const middle = eyes ? lerp(1.3, 2.2, c.size) : lerp(1.0, 1.95, c.size);
    c.at ??= position.clone();
    c.at.lerp(position, 1 - Math.exp(-6 * dt));
    const tall = camera.aspect < 0.8 ? 1.45 : 1;
    const far = lerp(2.9, 5.4, c.size) * c.zoom * tall;
    const pitch = eyes ? 0 : c.pitch;
    const x = c.at.x + Math.sin(c.yaw) * Math.cos(pitch) * far;
    const z = c.at.z + Math.cos(c.yaw) * Math.cos(pitch) * far;
    const ground = this.world.terrain.heightAt(x, z);
    const y = eyes ? ground + playerConfig.body.standEyes : Math.max(ground + 0.25, c.at.y + middle + Math.sin(pitch) * far);
    camera.position.set(x, y, z);
    // The controls cover the bottom of the page, so look a little lower than the middle.
    const aim = c.at.y + middle - far * 0.10;
    const down = Math.atan2(aim - y, Math.hypot(x - c.at.x, z - c.at.z));
    // The flashlight points at its chest and face, not at the middle of the page.
    const lit = Math.atan2(position.y + lerp(1.35, 2.75, c.size) - y, Math.hypot(x - c.at.x, z - c.at.z));
    this.#show(c.yaw, down, lit);
  }

  // Turns the camera, and tells the world and the flashlight where you are.
  #show(yaw, pitch, lamp) {
    const { camera } = this.renderer;
    const { x, z } = camera.position;
    camera.quaternion.setFromEuler(this.#euler.set(pitch, yaw, 0));
    camera.updateMatrixWorld();
    this.bus.emit('player:moved', { position: { x, y: this.world.terrain.heightAt(x, z), z }, eye: camera.position, yaw, pitch: lamp, velocity: { x: 0, z: 0 }, speed: 0, gait: 'still', stance: 'stand', surface: 'leaves', brush: 0, noise: 0, stamina: 1, effort: 0, exhausted: false, stride: 0, chest: 0.5 });
  }

  step(dt) {
    this.time += dt;
    this.#move(dt);
    this.bus.emit('mimic:moved', this.state);
    this.body.update(dt);
    this.#film(dt);
    this.lamp.update(dt);
    this.world.update(dt);
  }

  start() {
    let last = performance.now();
    const frame = (now) => {
      if (this.stopped) return;
      requestAnimationFrame(frame);
      const raw = (now - last) / 1000;
      last = now;
      if (raw <= 0) return;
      this.renderer.measure(raw, this.time);
      this.step(Math.min(raw, 1 / 20));
      this.renderer.render(Math.min(raw, 1 / 20), this.time);
      this.onFrame?.();
    };
    requestAnimationFrame(frame);
  }
}

async function start() {
  const viewer = new Viewer($('view'));
  await viewer.load();

  const words = () => {
    const { unfold, goal } = viewer;
    $('name').textContent = unfold <= 0 ? (viewer.melt > 0.1 ? 'The hiker, melting' : 'The hiker') : unfold >= 1 ? 'What he turns into' : goal >= unfold ? 'Changing' : 'Changing back';
    $('about').textContent = unfold <= 0 ? 'About 5 ft 10 in (1.78 m). Friendly, at first.' : unfold >= 1 ? 'About 12 ft (3.7 m), too big for the cabin door.' : '';
    $('change').textContent = viewer.goal > 0.5 ? 'Fold up' : 'Unfold';
    for (const act of GIANT_ONLY) $(`acts-${act}`).disabled = unfold < 1;
    if (document.activeElement !== $('unfold')) $('unfold').value = Math.round(unfold * 100);
  };
  const act = (name) => {
    viewer.setAct(name);
    $(`acts-${name}`).checked = true;
    $('views').disabled = Boolean(viewer.indoors);
  };
  choices('acts', ACTS, viewer.act, act);
  choices('lights', LIGHTS, viewer.light, (light) => viewer.setLight(light));
  choices('views', VIEWS, viewer.view, (view) => (viewer.view = view));
  $('change').addEventListener('click', () => {
    viewer.goal = viewer.goal > 0.5 ? 0 : 1;
    if (viewer.goal === 0 && GIANT_ONLY.includes(viewer.act)) act(viewer.act === 'run' ? 'move' : 'stand');
  });
  $('melt').addEventListener('input', (e) => (viewer.melt = e.target.value / 100));
  $('unfold').addEventListener('input', (e) => {
    viewer.goal = viewer.unfold = e.target.value / 100;
    if (viewer.goal < 1 && GIANT_ONLY.includes(viewer.act)) act('stand');
  });
  $('controls').addEventListener('submit', (e) => e.preventDefault());
  let shown = null;
  viewer.onFrame = () => {
    const now = `${viewer.unfold}/${viewer.goal}`;
    if (now !== shown) words();
    shown = now;
  };
  words();
  $('controls').hidden = false;
  viewer.start();
  window.mimicViewer = viewer; // for tests and the browser console
}

start().catch((error) => {
  console.error(error);
  $('name').textContent = 'The viewer could not start';
  $('about').textContent = 'It needs WebGL 2. Try a current version of Chrome, Edge or Firefox with hardware acceleration turned on.';
});
