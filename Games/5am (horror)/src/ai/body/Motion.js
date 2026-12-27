// Motion.js
// @version 0.11.0
// Turns "it is here, going this fast, doing this" into a pose for every bone.
// Feet are planted on the ground and stay there until it is their turn to step;
// everything above them follows. No drawing, so it can be tested alone.

import * as THREE from 'three';
import { clamp, damp, degrees, lerp, smoothstep } from '../../core/math.js';
import { CHANGE, POSES } from './poses.js';
import { Rig } from './Rig.js';

const TURNS = ['spine', 'chest', 'neck', 'head', 'arm', 'armL'];
const NUMBERS = ['elbow', 'elbowL', 'curl', 'drop', 'ahead', 'apart', 'jaw', 'lips', 'hold'];
const FORWARD = new THREE.Vector3(0, 0, -1);
const BACK = new THREE.Vector3(0, 0, 1);
const EYES = [0, 0.13, -0.175]; // of the monster, from the joint of its head
const OVER = 2.2; // radians: further round than this is behind its back
const LIMBS = [
  // Order of a step: on two legs right then left; on all fours feet together, then hands.
  { name: 'foot_r', side: 1, walk: 0, run: 0 },
  { name: 'foot_l', side: -1, walk: 1, run: 0.28 },
  { name: 'hand_r', side: 1, walk: 1, run: 1.28, hand: true },
  { name: 'hand_l', side: -1, walk: 0, run: 1, hand: true },
];

const blank = () => ({ ...Object.fromEntries(TURNS.map((k) => [k, [0, 0, 0]])), ...Object.fromEntries(NUMBERS.map((k) => [k, 0])) });

// Fills in the left side and everything left out.
function whole(pose) {
  const out = blank();
  for (const key of TURNS) out[key] = [...(pose[key] ?? (key === 'armL' ? pose.arm ?? out.arm : out[key]))];
  for (const key of NUMBERS) out[key] = pose[key] ?? (key === 'elbowL' ? pose.elbow ?? 0 : 0);
  return out;
}

function add(into, pose, share) {
  if (!share) return;
  for (const key of TURNS) for (let k = 0; k < 3; k++) into[key][k] += pose[key][k] * share;
  for (const key of NUMBERS) into[key] += pose[key] * share;
}

function blend(a, b, t) {
  const out = blank();
  add(out, a, 1 - t);
  add(out, b, t);
  return out;
}

// A pose written for the right side, for the other one.
const mirrored = (pose, left) => (left ? { ...pose, ...Object.fromEntries(['spine', 'chest', 'neck', 'head'].map((k) => [k, [pose[k][0], -pose[k][1], -pose[k][2]]])) } : pose);

const LIBRARY = Object.fromEntries(Object.entries(POSES).map(([form, set]) => [form, Object.fromEntries(Object.entries(set).map(([name, pose]) => [name, whole(pose)]))]));
const MOMENTS = CHANGE.map((moment) => ({ at: moment.at, pose: whole(moment) }));

function changePose(u) {
  const i = clamp(MOMENTS.findIndex((m) => m.at > u) - 1, 0, MOMENTS.length - 2);
  const [a, b] = [MOMENTS[u >= 1 ? MOMENTS.length - 2 : i], MOMENTS[u >= 1 ? MOMENTS.length - 1 : i + 1]];
  const t = smoothstep(a.at, b.at, u);
  // The first and last moments only say "let go", so they borrow their neighbour's pose.
  const from = a.pose.hold ? a.pose : { ...b.pose, hold: 0 };
  const to = b.pose.hold ? b.pose : { ...a.pose, hold: 0 };
  return blend(from, to, t);
}

// Slow wandering between -1 and 1.
const drift = (t, seed) => Math.sin(t + seed * 7.1) * 0.5 + Math.sin(t * 1.73 + seed * 3.3) * 0.3 + Math.sin(t * 2.91 + seed * 11.7) * 0.2;

export class Motion {
  position = new THREE.Vector3();
  #shares = {}; // how much of each act is in the pose now
  #time = 0;
  #breath = 0;
  #look = { yaw: 0, pitch: 0 };
  #shoulder = 0; // the one it looks over: 1 left, -1 right, 0 neither
  #reach = [0, 0]; // right, left
  #reachAt = new THREE.Vector3();
  #way = null; // the window or door it reaches through: { opening, side, yaw }
  #entry = 0; // 0 arm down, 1 hand at the opening, 2 arm all the way in
  #peek = 0; // 1 with its face at the opening
  #voice = 0; // 1 while it speaks
  #thread = { hole: new THREE.Vector3(), wrist: new THREE.Vector3(), elbow: new THREE.Vector3(), shoulder: new THREE.Vector3(), out: new THREE.Vector3(), deep: 0 };
  #speed = 0;
  #ahead = new THREE.Vector3(0, 0, -1); // way it is going, world
  #lastSpot = null;
  #down = false; // on all fours
  #sinceDrop = 9;
  #lastStride = 0;
  #step = 1;
  #e = new THREE.Euler();
  #q = new THREE.Quaternion();
  #heading = new THREE.Quaternion();
  #unheading = new THREE.Quaternion();

  constructor(model, config, heightAt = () => 0) {
    this.config = config;
    this.heightAt = heightAt;
    this.openings = []; // windows and doors, as "world:ready" brings them
    this.yaw = 0; // the way it faces; against a wall this is not quite state.yaw
    this.rig = new Rig(model);
    this.limbs = LIMBS.map((limb) => ({ ...limb, planted: new THREE.Vector3(), from: new THREE.Vector3(), now: new THREE.Vector3(), yaw: 0, fromYaw: 0, t: -1, lift: 0 }));
    this.fours = 0;
    this.unfold = 0;
    this.pose = blank();
    this.eye = new THREE.Vector3();
    this.mouth = new THREE.Vector3();
  }

  #turn([x, y, z], mirror = 1) {
    return this.#q.setFromEuler(this.#e.set(degrees(x), degrees(y) * mirror, degrees(z) * mirror, 'YXZ'));
  }

  // state: { position, yaw, speed, stride, form, unfold, act, lookAt, hand, speaking, voice, strain, melt }
  update(dt, told) {
    this.#time += dt;
    const state = this.#enter(dt, told);
    this.position.copy(state.position);
    this.unfold = clamp(state.unfold, 0, 1);
    this.#grow(this.unfold);
    this.#follow(dt, state);

    const u = this.unfold;
    const giant = smoothstep(0.35, 0.75, u); // which form's habits it has
    const response = lerp(this.config.hiker.poseResponse, this.config.true.poseResponse, giant);
    const act = LIBRARY.hiker[state.act] ? state.act : 'stand';
    const odd = (this.odd = smoothstep(0.2, 0.75, state.melt ?? 0)); // 0 a person, 1 a puppet
    for (const name of new Set([act, ...Object.keys(this.#shares)])) this.#shares[name] = damp(this.#shares[name] ?? (this.#lastSpot ? 0 : name === act), name === act ? 1 : 0, response, dt);

    const pose = blank();
    for (const [form, share] of [['man', (1 - giant) * (1 - odd)], ['hiker', (1 - giant) * odd], ['true', giant]]) {
      add(pose, LIBRARY[form].base, share);
      for (const [name, amount] of Object.entries(this.#shares)) add(pose, LIBRARY[form][name] ?? LIBRARY[form].stand, share * amount);
    }
    const fours = this.fours;
    if (fours) {
      const run = blank();
      add(run, LIBRARY.true.base, 1);
      add(run, LIBRARY.true.fours, 1);
      Object.assign(pose, blend(pose, run, fours));
    }
    const { low } = this.#aimThrough(state);
    const [, peek] = this.#pressed();
    if (peek) Object.assign(pose, blend(pose, mirrored(LIBRARY.true.peek, this.#way.side), peek));
    if (low) Object.assign(pose, blend(pose, mirrored(LIBRARY.true.through, this.#way.side), low));
    const change = changePose(u);
    const hold = change.hold;
    if (hold) Object.assign(pose, blend(pose, { ...change, apart: pose.apart + 0.15, hold: 0 }, hold));
    // His mouth follows the recording, as far as anybody has written down how.
    this.#voice = damp(this.#voice, state.voice ?? (state.speaking ? 0.7 : 0), 26, dt);
    pose.lips = Math.max(pose.lips, this.#voice * lerp(0.72, 1.05, odd));
    this.pose = pose;

    this.#body(dt, state, pose, giant, hold);
    this.#legs(giant);
    this.#arms(dt, state, pose, giant, hold);
    this.#hands(pose, giant);

    const { rig } = this;
    const world = (out, x, y, z, bone, hiker) => out.set(...hiker).lerp(X_TRUE.set(x, y, z), clamp(rig.grow[bone], 0, 1)).applyQuaternion(rig.facing[bone]).add(rig.at[bone]).applyQuaternion(this.#heading).add(state.position);
    world(this.eye, ...EYES, rig.index.head, [0, 0.057, -0.083]);
    world(this.mouth, 0, -0.06, -0.55, rig.index.head, [0, -0.02, -0.095]);
    this.#lastSpot = (this.#lastSpot ?? new THREE.Vector3()).copy(state.position);
  }

  // With somebody behind a wall, it squares up to the nearest way in. It looks in
  // while it listens, and reaches in with one arm. Returns the state with the
  // turned body.
  #enter(dt, state) {
    const { ready, push, back, stoop } = this.config.reach.through;
    const { position, act, lookAt } = state;
    const there = lookAt && state.unfold >= 1 && state.speed < 0.3;
    const wants = there && (act === 'reach' || act === 'catch');
    const peeks = there && (act === 'listen' || act === 'look');
    if ((wants || peeks) && (!this.#way || this.#entry + this.#peek < 0.05)) {
      const near = (o) => Math.hypot(o.outX - position.x, o.outZ - position.z);
      const opening = this.openings.filter((o) => near(o) < 0.9 && (lookAt.x - o.x) * (o.x - o.outX) + (lookAt.z - o.z) * (o.z - o.outZ) > 0).sort((a, b) => near(a) - near(b))[0];
      if (opening) {
        const yaw = Math.atan2(opening.outX - opening.x, opening.outZ - opening.z);
        // Across its body: the left arm for somebody to its right.
        const right = (lookAt.x - opening.x) * Math.cos(yaw) - (lookAt.z - opening.z) * Math.sin(yaw);
        this.#way = { opening, side: right > 0 ? 1 : 0, yaw };
      }
    }
    if (!this.#way) {
      this.yaw = state.yaw;
      return state;
    }
    const step = !wants ? -dt * 2 / back : dt / (this.#entry < 1 ? ready : push);
    this.#entry = clamp(this.#entry + step, 0, 2);
    this.#peek = clamp(this.#peek + (peeks ? dt : -dt) / stoop, 0, 1);
    if (!wants && !peeks && this.#entry + this.#peek === 0) this.#way = null;
    const turn = this.#way ? Math.atan2(Math.sin(this.#way.yaw - state.yaw), Math.cos(this.#way.yaw - state.yaw)) : 0;
    this.yaw = state.yaw + turn * Math.max(...this.#pressed());
    return { ...state, yaw: this.yaw };
  }

  // How much of its pose belongs to the arm in the wall, and to its face there.
  #pressed() {
    if (!this.#way) return [0, 0];
    const arm = smoothstep(0, 1, this.#entry);
    return [arm, smoothstep(0, 1, this.#peek) * (1 - arm)];
  }

  // Works out the line its arm takes: from the point it wants, through the hole in
  // the wall, to where the shoulder has to be. Far in, the arm is one straight line
  // and it squats to bring the shoulder to the hole. Only a hand's breadth in, the
  // elbow stays outside and it stands.
  #aimThrough(state) {
    const t = this.#thread;
    t.low = 0;
    if (!this.#way) return t;
    const { opening, side } = this.#way;
    const s = side ? -1 : 1;
    const { shoulder: [least, most], margin } = this.config.reach.through;
    const { rig } = this;
    const upper = rig.offset[rig.index.fore_r].length();
    const fore = rig.offset[rig.index.hand_r].length();
    if (state.lookAt) this.#reachAt.copy(state.lookAt);
    const target = this.#local(this.#reachAt, t.wrist);
    const hole = this.#local(t.hole.set(opening.x, state.position.y, opening.z), t.hole);
    const floor = state.position.y;
    hole.x += s * Math.min(0.2, opening.width / 2 - margin);
    hole.y = clamp(target.y, opening.low - floor + margin, opening.high - floor - margin);
    // Down into the room, never up, and not too far to the side.
    target.y = Math.min(target.y, hole.y) - 0.12;
    const out = t.out.subVectors(hole, target);
    out.z = Math.max(out.z, 0.2);
    out.x = clamp(out.x, -out.z * 1.2, out.z * 1.2);
    const far = Math.max(0.25, out.length() - 0.95); // its fingertips stop at the eyes
    out.normalize();
    const pushed = smoothstep(1, 2, this.#entry);
    t.deep = lerp(-0.45, Math.min(far, upper + fore - least), pushed);
    t.wrist.copy(hole).addScaledVector(out, -t.deep);
    t.elbow.copy(t.wrist).addScaledVector(out, fore);
    // Straight on from the elbow, or upwards when the elbow is outside.
    const up = smoothstep(0.95, 0.2, t.deep);
    const on = POLE.copy(out).lerp(FROM.set(s * 0.3, 0.9, 0.12), up).normalize();
    t.shoulder.copy(t.elbow).addScaledVector(on, upper * 0.985);
    if (t.shoulder.z - hole.z > most && up < 1) t.shoulder.z = lerp(hole.z + most, t.shoulder.z, up);
    t.low = clamp((2.75 - t.shoulder.y) / 0.6, 0, 1.4) * this.#pressed()[0];
    return t;
  }

  // Each part swells in its own time, in jerks, and goes a little too far.
  #grow(u) {
    const { rig, config } = this;
    const g = config.grow;
    rig.names.forEach((name, i) => {
      const side = name.endsWith('_r') ? 'right' : name.endsWith('_l') ? 'left' : null;
      const part = !side ? (name === 'hips' ? 'hips' : name.startsWith('spine') ? 'spine' : name === 'jaw' ? 'jaw' : ['neck', 'head', 'lips'].includes(name) ? 'head' : 'chest')
        : /^(thigh|shin|foot|toes)/.test(name) ? `${side} leg` : `${side} arm`;
      let [from, to] = g[part];
      if (name.startsWith('clav')) [from, to] = [lerp(g.chest[0], from, 0.5), lerp(g.chest[1], to, 0.5)];
      if (/^(finger|thumb|hand)/.test(name)) [from, to] = [from + 0.08, to + 0.05];
      if (name.startsWith('foot') || name.startsWith('toes')) [from, to] = [from + 0.04, to + 0.04];
      const t = clamp((u - from) / (to - from), 0, 1);
      const jerky = clamp(t + (Math.sin(t * Math.PI * 2 * g.jerks) / (Math.PI * 2 * g.jerks)) * 0.75, 0, 1);
      const s = jerky - 1;
      rig.grow[i] = u >= 1 ? 1 : 1 + (g.overshoot + 1) * s * s * s + g.overshoot * s * s;
    });
    // The small head rides up on the swelling chest before it swells itself.
    rig.reach.set(rig.grow);
    for (const i of [rig.index.neck, rig.index.head]) rig.reach[i] = Math.max(rig.grow[i], rig.grow[rig.index.chest]);
    rig.setGrowth();
  }

  // Speed, heading and the length of a step, from where it has been.
  #follow(dt, { position, yaw, speed, stride, unfold }) {
    this.#heading.setFromAxisAngle(UP, yaw);
    this.#unheading.copy(this.#heading).invert();
    const jump = this.#lastSpot && Math.hypot(position.x - this.#lastSpot.x, position.z - this.#lastSpot.z);
    if (jump === null || jump > 1.5) {
      this.reset({ position, yaw });
      this.#lastStride = stride;
      this.#speed = speed;
    } else if (dt > 0 && jump > 1e-5) {
      const way = X_WAY.set(position.x - this.#lastSpot.x, 0, position.z - this.#lastSpot.z).normalize();
      this.#ahead.lerp(way, 1 - Math.exp(-10 * dt)).normalize();
      const steps = stride - this.#lastStride;
      if (steps > 1e-5) this.#step = clamp(damp(this.#step, jump / steps, 12, dt), 0.15, 3.5);
    }
    this.#lastStride = stride;
    this.stride = stride;
    this.#speed = damp(this.#speed, speed, 8, dt);
    // Down on its hands above one speed, up again only below a lower one, and
    // never twice in quick succession.
    const { from, to, settle } = this.config.allFours;
    this.#sinceDrop += dt;
    const down = unfold >= 1 && speed > (this.#down ? from : to);
    if (down !== this.#down && (this.#sinceDrop > settle || unfold < 1)) {
      this.#down = down;
      this.#sinceDrop = 0;
    }
    this.fours = damp(this.fours, this.#down ? 1 : 0, 5, dt);
    if (this.fours < 0.002) this.fours = 0;
    this.#steps(dt, position, yaw);
  }

  // Forget where it was: the next update starts from a finished pose.
  settle() {
    this.#lastSpot = null;
    this.#shares = {};
    this.#reach = [0, 0];
    this.#look = { yaw: 0, pitch: 0 };
    this.fours = 0;
    this.#down = false;
    this.#way = null;
    this.#entry = this.#peek = this.#voice = 0;
  }

  // Puts every foot under the body at once.
  reset({ position, yaw }) {
    this.#heading.setFromAxisAngle(UP, yaw);
    this.#ahead.copy(FORWARD).applyQuaternion(this.#heading);
    for (const limb of this.limbs) {
      this.#home(limb, position, limb.planted);
      limb.now.copy(limb.planted);
      limb.yaw = yaw;
      limb.t = -1;
      limb.lift = 0;
    }
  }

  // Where this foot or hand belongs when it stands still, in the world.
  #home(limb, position, out) {
    const { rig } = this;
    if (limb.hand) out.set(limb.side * (this.#way ? 1.0 : 0.62), 0, this.#way ? -0.6 : -1.02);
    else {
      const { foot_r: foot } = rig.index;
      const x = (rig.offset[rig.index.thigh_r].x + rig.offset[rig.index.shin_r].x + rig.offset[foot].x) * (this.pose.apart || 1);
      out.set(limb.side * x, 0, 0.02 * this.unfold);
      if (limb.side < 0) out.z -= x * 0.22; // never quite square
    }
    if (this.#way) out.z += this.config.reach.through.stepBack * Math.max(...this.#pressed()); // room to bend down
    out.applyQuaternion(this.#heading);
    out.x += position.x;
    out.z += position.z;
    out.y = this.heightAt(out.x, out.z);
    return out;
  }

  #steps(dt, position, yaw) {
    const { config, unfold, fours } = this;
    const moving = smoothstep(0.03, 0.12, this.#speed);
    const own = unfold > 0.5 ? config.true : config.hiker;
    const duty = lerp(own.stance, config.allFours.stance, fours);
    const height = lerp(lerp(config.hiker.stepHeight, config.true.stepHeight, unfold), config.allFours.stepHeight, fours);
    const reach = this.rig.offset[this.rig.index.shin_r].length() * 2; // length of a leg
    for (const limb of this.limbs) {
      const home = this.#home(limb, position, HOME);
      if (limb.hand && fours < 0.02) {
        limb.planted.copy(home);
        limb.now.copy(home);
        limb.t = -1;
        continue;
      }
      // 0 just landed, 1 about to land again.
      const cycle = ((((this.stride + 2 - lerp(limb.walk, limb.run, fours)) / 2) % 1) + 1) % 1;
      const swing = (cycle - duty) / (1 - duty);
      const stray = Math.hypot(limb.planted.x - home.x, limb.planted.z - home.z);
      const twist = Math.abs(Math.atan2(Math.sin(yaw - limb.yaw), Math.cos(yaw - limb.yaw)));
      if (limb.t < 0) {
        const othersUp = this.limbs.some((l) => l !== limb && l.t >= 0 && !!l.hand === !!limb.hand);
        const due = moving > 0.5 ? swing > 0 && swing < 0.6 : (stray > reach * 0.16 || twist > degrees(own.turnToFeet)) && !othersUp;
        if (due || stray > reach * 1.15) {
          limb.t = 0;
          limb.from.copy(limb.planted);
          limb.fromYaw = limb.yaw;
        }
      }
      if (limb.t < 0) {
        limb.now.copy(limb.planted);
        limb.lift = 0;
        continue;
      }
      limb.t = moving > 0.5 ? Math.max(limb.t + dt * 0.4, swing > 0 ? swing : 1) : limb.t + dt / lerp(0.42, 0.62, unfold);
      // Land ahead of the body by half of what it will travel over this foot.
      const target = LAND.copy(home);
      if (moving > 0.5) {
        const left = (1 - clamp(limb.t, 0, 1)) * (1 - duty) * 2 + duty;
        target.addScaledVector(this.#ahead, clamp(left * this.#step, 0, reach * 1.6));
      }
      target.y = this.heightAt(target.x, target.z);
      if (limb.t >= 1) {
        limb.planted.copy(target);
        limb.now.copy(target);
        limb.yaw = yaw;
        limb.t = -1;
        limb.lift = 0;
        continue;
      }
      const t = limb.t;
      const across = t * t * (3 - 2 * t);
      limb.now.lerpVectors(limb.from, target, across);
      limb.lift = Math.sin(Math.PI * t ** 0.85) * height * clamp(0.35 + stray / reach, 0.35, 1);
      limb.now.y += limb.lift;
      limb.yaw = limb.fromYaw + Math.atan2(Math.sin(yaw - limb.fromYaw), Math.cos(yaw - limb.fromYaw)) * across;
    }
  }

  #body(dt, state, pose, giant, hold) {
    const { rig, config, fours } = this;
    const i = rig.index;
    const speed = this.#speed;
    const walk = clamp(speed / lerp(1.2, 1.8, giant), 0, 1.2) * (1 - fours) * (1 - hold);
    const beat = this.stride * Math.PI; // one whole step for every half turn
    // It trembles as it grows, and a little when it can hardly keep up the act.
    const { odd } = this;
    const man = (1 - giant) * (1 - odd);
    const shake = hold * config.grow.shake + (1 - giant) * (1 - hold) * config.hiker.tremble * ((state.strain ?? 0) ** 2 + 0.5 * odd * (state.melt ?? 0));
    const t = this.#time;

    // The man breathes as anybody does. Coming apart he forgets to.
    const { perMinute, runPerMinute, chest: heave } = config.true.breath;
    this.#breath += (dt * lerp(perMinute, runPerMinute, smoothstep(1, 6, speed)) * Math.PI * 2) / 60;
    const breath = Math.sin(this.#breath + 0.5 * Math.sin(this.#breath)) * Math.max(giant * (1 - fours), man * config.hiker.breath);

    // Look: the head goes first, then the neck and chest. The hiker's goes too far.
    const { look: puppet, person } = config.hiker;
    const own = giant > 0.5 ? config.true.look : Object.fromEntries(Object.keys(puppet).map((k) => [k, lerp(person[k], puppet[k], odd)]));
    let yaw = 0;
    let pitch = 0;
    if (state.lookAt) {
      const way = X_WAY.copy(state.lookAt).sub(this.eye.lengthSq() ? this.eye : state.position).applyQuaternion(this.#unheading);
      yaw = Math.atan2(-way.x, -way.z);
      // Somebody behind its back it watches over one shoulder, and does not swing round to the other.
      if (Math.abs(yaw) < OVER) this.#shoulder = 0;
      else this.#shoulder ||= Math.sign(yaw);
      if (yaw * this.#shoulder < 0) yaw = this.#shoulder * Math.PI;
      yaw = clamp(yaw, -degrees(own.yaw), degrees(own.yaw));
      pitch = clamp(Math.atan2(way.y, Math.hypot(way.x, way.z)), -degrees(own.down), degrees(own.up));
    } else if (state.act === 'look') yaw = drift(t * 0.7, 2) * degrees(own.yaw) * lerp(0.35, 0.8, giant);
    const inside = this.#pressed()[0]; // with its arm in the wall there is no room to look round
    this.#look.yaw = damp(this.#look.yaw, yaw * (1 - hold) * (1 - inside), own.response, dt);
    this.#look.pitch = damp(this.#look.pitch, (state.lookAt ? pitch + degrees(lerp(8 * odd, 12, giant)) : 0) * (1 - hold) * (1 - inside), own.response, dt);
    const lookYaw = (this.#look.yaw * 180) / Math.PI;
    const lookPitch = (this.#look.pitch * 180) / Math.PI;

    // Hips: sink, bob with each step, shift over the standing foot.
    const size = lerp(1, 1.9, giant);
    const gallop = Math.cos(beat) * fours;
    const reaching = this.#way ? 0 : Math.max(...this.#reach);
    const low = reaching * giant * clamp(config.reach.crouchBelow - (this.#reachAt.y - state.position.y), 0, 1.2) * 0.42;
    const hips = rig.at[i.hips];
    hips.copy(rig.offset[i.hips]);
    hips.y -= pose.drop + low + Math.abs(Math.cos(beat)) * 0.028 * size * walk - Math.sin(beat - 0.5) * 0.11 * fours - breath * 0.012;
    hips.z += -pose.ahead - reaching * giant * config.reach.lean * 0.35;
    hips.x += Math.sin(beat + Math.PI / 2) * lerp(0.010 + 0.012 * man, 0.07, giant) * walk;
    hips.x += drift(t * 0.33, 5) * 0.022 * man * (1 - Math.min(1, walk)); // from one leg to the other
    // Keep level with the ground under the feet, not the point between them.
    const under = (this.limbs[0].planted.y + this.limbs[1].planted.y) / 2 - state.position.y;
    hips.y += clamp(under, -0.5, 0.5) * 0.7;

    const sway = Math.cos(beat) * walk * lerp(0.5, 1, giant);
    const jitter = (seed) => (Math.sin(t * 31 + seed * 5) + Math.sin(t * 47.3 + seed * 9)) * 0.5 * shake;
    rig.turn[i.hips].copy(this.#turn([-reaching * giant * 12 - fours * 9 + gallop * 9, sway * 7, sway * lerp(1, 3.5, giant)]));
    rig.place(i.hips);
    const bone = (name, x, y, z) => {
      rig.turn[i[name]].copy(this.#turn([x, y, z]));
      rig.place(i[name]);
    };
    const [sx, sy, sz] = pose.spine;
    const [cx, cy, cz] = pose.chest;
    const bent = reaching * giant * 10 + low * 26;
    bone('spine1', sx * 0.5 - gallop * 7, sy * 0.5 - sway * 4, sz * 0.5 - sway * 1.5);
    bone('spine2', sx * 0.5 - bent * 0.5 - gallop * 7, sy * 0.5 - sway * 4 + lookYaw * 0.06, sz * 0.5 - sway * 1.5 + jitter(1) * 0.4);
    bone('chest', cx - bent + breath * heave * 0.6 - gallop * 5 + jitter(2) * 0.5, cy - sway * lerp(1 + 3 * man, 5, giant) + lookYaw * lerp(0.05 + 0.10 * man, 0.14, giant), cz + sway * -1.5 + jitter(3) * 0.5);
    const [nx, ny, nz] = pose.neck;
    bone('neck', nx + lookPitch * 0.25, ny + lookYaw * lerp(0.35, 0.3, giant), nz + jitter(4) * 0.6);

    // The head is steered against the creature as a whole, so it stays level.
    const [hx, hy, hz] = pose.head;
    const nod = walk * Math.sin(beat * 2) * lerp(1.2, 2.2, giant) + gallop * 5;
    const lean = lerp(0, -8, fours);
    const alive = man * (state.speaking ? 1.8 : 1); // no living head is ever quite still
    rig.face(i.head, this.#turn([hx + lookPitch + nod + lean + breath * 1.2 + jitter(5) + drift(t * 0.9, 3) * 1.7 * alive, hy + lookYaw + jitter(6) * 0.6 + drift(t * 0.6, 8) * 2.2 * alive, hz + jitter(7) + drift(t * 0.5, 13) * 1.6 * alive]).clone());
    const chatter = hold > 0.3 ? Math.sin(t * 38) * 0.05 * hold : 0;
    bone('jaw', -clamp(pose.jaw + chatter * pose.jaw + breath * 0.02, 0, 1.1) * 36, 0, 0);
    bone('lips', -clamp(pose.lips + chatter, 0, 1.2) * 15, 0, 0);
    for (const s of [1, -1]) {
      const name = s > 0 ? 'clav_r' : 'clav_l';
      const lift = this.#reach[s > 0 ? 0 : 1] * 10 + breath * 1.6;
      rig.turn[i[name]].copy(this.#turn([0, 0, lift], s));
      rig.place(i[name]);
    }
    if (this.#way) this.#toTheHole();
  }

  // Moves the whole upper body, so that the shoulder or the face comes to the hole.
  #toTheHole() {
    const { rig } = this;
    const i = rig.index;
    const { opening, side } = this.#way;
    const [arm, peek] = this.#pressed();
    const upper = i[side ? 'upper_l' : 'upper_r'];
    rig.place(upper);
    const move = FROM.subVectors(this.#thread.shoulder, rig.at[upper]).multiplyScalar(arm);
    if (peek) {
      const { face } = this.config.reach.through;
      const eyes = X_TRUE.set(...EYES).applyQuaternion(rig.facing[i.head]).add(rig.at[i.head]);
      const at = X_WAY.set(opening.x, this.position.y, opening.z);
      this.#local(at, at);
      at.y = Math.min(opening.high - 0.3, (opening.low + opening.high) / 2 + 0.1) - this.position.y;
      at.z += face;
      move.addScaledVector(at.sub(eyes), peek);
    }
    const hips = rig.at[i.hips];
    hips.x = clamp(hips.x + move.x, -0.6, 0.6);
    hips.y = clamp(hips.y + move.y, 0.74, rig.offset[i.hips].y);
    hips.z = clamp(hips.z + move.z, -0.3, 1.0);
    for (const name of ['spine1', 'spine2', 'chest', 'neck', 'head', 'jaw', 'lips', 'clav_r', 'clav_l']) rig.place(i[name]);
    if (!arm) return;
    // Its skull is too long for the space between its shoulder and the wall. It lays it along
    // the wall, so that one eye is at the hole.
    const along = this.#turn([6, side ? -84 : 84, 0]).clone();
    rig.face(i.head, rig.facing[i.head].clone().slerp(along, smoothstep(0.1, 0.6, arm)));
    for (const name of ['jaw', 'lips']) rig.place(i[name]);
  }

  #legs(giant) {
    const { rig } = this;
    const i = rig.index;
    for (const limb of this.limbs) {
      if (limb.hand) continue;
      const s = limb.side > 0 ? '_r' : '_l';
      const [thigh, shin, foot, toes] = [`thigh${s}`, `shin${s}`, `foot${s}`, `toes${s}`].map((n) => i[n]);
      rig.turn[thigh].identity();
      rig.place(thigh);
      const ankle = rig.offset[i.hips].y + rig.offset[thigh].y + rig.offset[shin].y + rig.offset[foot].y; // height of the ankle at rest
      const target = this.#local(limb.now, FOOT);
      const roll = limb.t >= 0 ? Math.sin(Math.PI * clamp(limb.t * 1.25, 0, 1)) * Math.min(1, limb.lift * 6 + 0.2) : 0;
      target.y += ankle + roll * ankle * 0.5;
      const yaw = limb.yaw - this.#yawNow();
      const knee = POLE.set(limb.side * lerp(0.10, 0.34, giant), 0, -1).applyAxisAngle(UP, yaw * 0.6);
      rig.bend(thigh, shin, foot, target, knee, FORWARD);
      // Flat on the ground, heel up as it leaves, toes up before it lands.
      const heel = limb.t >= 0 ? lerp(-34, 12, clamp(limb.t, 0, 1)) * Math.min(1, limb.lift * 5 + 0.15) : 0;
      this.#e.set(degrees(heel), yaw - limb.side * degrees(lerp(5, 9, giant)), 0, 'YXZ');
      rig.face(foot, this.#q.setFromEuler(this.#e).clone());
      rig.turn[toes].copy(this.#turn([Math.max(0, -heel) * 0.6, 0, 0]));
      rig.place(toes);
    }
  }

  #yawNow() {
    return 2 * Math.atan2(this.#heading.y, this.#heading.w);
  }

  // From the world to the creature's own space.
  #local(point, out) {
    return out.copy(point).sub(this.position).applyQuaternion(this.#unheading);
  }

  #arms(dt, state, pose, giant, hold) {
    const { rig, config, fours } = this;
    const i = rig.index;
    const beat = this.stride * Math.PI;
    const walk = clamp(this.#speed / lerp(1.2, 1.8, giant), 0, 1.2) * (1 - fours) * (1 - hold);
    const grabbing = state.act === 'catch' && state.lookAt;
    const reaching = state.hand ?? (state.act === 'reach' ? state.lookAt : null);
    if (grabbing || reaching) this.#reachAt.copy(grabbing || reaching);
    // It uses the arm on the side the point is on.
    const side = this.#way ? this.#way.side : this.#local(this.#reachAt, FOOT).x >= -0.1 ? 0 : 1;
    this.#reach = this.#reach.map((now, k) => {
      if (this.#way) return k === side ? smoothstep(0, 1, this.#entry) : damp(now, 0, 6, dt);
      return damp(now, grabbing || (reaching && k === side) ? 1 : 0, config.reach.response, dt);
    });

    for (const [k, s] of [[0, 1], [1, -1]]) {
      const tag = s > 0 ? '_r' : '_l';
      const [upper, fore, hand] = [`upper${tag}`, `fore${tag}`, `hand${tag}`].map((n) => i[n]);
      const turn = s > 0 ? pose.arm : pose.armL;
      const elbow = s > 0 ? pose.elbow : pose.elbowL;
      // A puppet's arms hardly swing. The giant's swing late and heavy.
      const man = (1 - giant) * (1 - this.odd);
      const swing = -s * Math.cos(beat - lerp(0, 0.5, giant)) * walk * lerp(lerp(4, 19, man), 17, giant);
      const hang = Math.max(giant, man * 0.8) * (1 - hold) * drift(this.#time * 0.5, s + 2) * 1.6;
      rig.face(upper, this.#turn([turn[0] + swing + hang, turn[1], turn[2]], s).clone());
      rig.turn[fore].copy(this.#turn([Math.max(0, elbow + Math.max(0, swing) * 0.7), 0, 0], s));
      rig.place(fore);
      rig.turn[hand].copy(this.#turn([lerp(0, 5, giant), 0, 0], s));
      rig.place(hand);

      // Knuckles on the ground when it runs, and when it squats at a window.
      const [inside, peek] = this.#pressed();
      const weight = Math.max(fours, peek, k === side ? 0 : inside);
      if (weight > 0) {
        const limb = this.limbs[k + 2];
        const target = this.#local(limb.now, FOOT);
        target.y += 0.60;
        rig.bend(upper, fore, hand, target, POLE.set(s * 0.65, 0, 1), BACK, smoothstep(0.1, 0.8, weight));
        const flat = this.#e.set(degrees(-6 + (limb.t >= 0 ? 40 : 0) * Math.min(1, limb.lift * 3)), 0, degrees(-33) * s, 'YXZ');
        rig.face(hand, rig.facing[hand].clone().slerp(this.#q.setFromEuler(flat), weight * 0.9));
      }
      // Reaching for something: open hand, groping.
      const share = this.#reach[k];
      if (this.#way && k === side) {
        this.#armThrough(upper, fore, hand, s, share, grabbing);
      } else if (share > 0.002) {
        const target = this.#local(this.#reachAt, FOOT);
        const grope = config.reach.grope * lerp(0.25 * this.odd, 1, giant) * (grabbing ? 0.15 : 1);
        const t = this.#time * 1.9;
        // Grabbing, the hands close in from both sides, so its face stays in view.
        target.x += drift(t, 1 + k) * grope + (grabbing ? s * lerp(0.13, 0.42, giant) : 0);
        target.y += drift(t * 0.8, 4 + k) * grope - (grabbing ? 0.22 * giant : 0);
        target.z += drift(t * 0.6, 8 + k) * grope;
        // The wrist stops short, so the fingers close on the point itself.
        const wrist = FROM.subVectors(rig.at[upper], target).normalize().multiplyScalar(lerp(0.15, 0.72, giant)).add(target);
        rig.bend(upper, fore, hand, wrist, POLE.set(s * 0.75, -0.75, 0.2), BACK, share);
        // Palm down when it reaches, palms facing each other when it grabs.
        if (state.act === 'wave') rig.aim(hand, FROM.copy(target).setY(target.y + 0.5), rig.offset[hand], POLE.set(-s, 0, 0), BACK, share * 0.95);
        else rig.aim(hand, target, rig.offset[hand], grabbing ? POLE.set(0, 1, 0.2) : POLE.set(s, 0.2, 0), BACK, share * 0.9);
      }
    }
  }

  // One arm through a window or a door.
  #armThrough(upper, fore, hand, s, share, grabbing) {
    const { rig, config } = this;
    const { wrist, elbow, out, deep } = this.#thread;
    const t = this.#time * 1.9;
    const grope = config.reach.grope * (grabbing ? 0.2 : 1) * smoothstep(0.3, 1.2, deep);
    const to = LAND.copy(wrist);
    to.x += drift(t, 1) * grope;
    to.y += drift(t * 0.8, 4) * grope;
    // The elbow keeps to the line through the hole.
    const pole = POLE.copy(elbow).sub(FROM.addVectors(rig.at[upper], to).multiplyScalar(0.5));
    if (pole.lengthSq() < 0.004) pole.set(s * 0.3, 0.9, 0.2);
    rig.bend(upper, fore, hand, to, pole, BACK, share);
    // Outside, the hand hangs down in front of the hole. Then it feels its way in.
    const inward = smoothstep(-0.4, 0.1, deep);
    const point = FROM.set(0, -1, 0.05).lerp(X_WAY.copy(out).negate(), inward);
    point.y += drift(t * 1.2, 9) * 0.25 * inward;
    point.x += drift(t, 6) * 0.3 * inward;
    rig.aim(hand, point.normalize().add(rig.at[hand]), rig.offset[hand], POLE.set(s, 0.2, 0), BACK, share);
  }

  #hands(pose, giant) {
    const { rig } = this;
    const t = this.#time;
    for (const s of [1, -1]) {
      const tag = s > 0 ? '_r' : '_l';
      const reach = this.#reach[s > 0 ? 0 : 1];
      // A fist until it is through the hole, which is no wider than its open hand.
      const fist = this.#way && this.#way.side === (s > 0 ? 0 : 1) ? reach * smoothstep(0.75, 0.2, this.#thread.deep) : 0;
      for (const [q, name] of ['finger0', 'finger1', 'finger2', 'thumb'].entries()) {
        const twitch = giant * drift(t * 1.3, q + s * 3) * 0.05 + reach * drift(t * 3.1, q * 2 + s) * 0.22;
        const curl = lerp(clamp(pose.curl + twitch - reach * 0.25, -0.35, 1.1), 1.1, fist);
        for (const [part, most] of [['a', 62], ['b', 82]]) {
          const i = rig.index[`${name}${part}${tag}`];
          const bend = curl * most * (name === 'thumb' ? 0.55 : 1);
          rig.turn[i].copy(this.#turn([0, 0, -bend], s));
          rig.place(i);
        }
      }
    }
  }

}

const UP = new THREE.Vector3(0, 1, 0);
const X_TRUE = new THREE.Vector3();
const X_WAY = new THREE.Vector3();
const HOME = new THREE.Vector3();
const LAND = new THREE.Vector3();
const FOOT = new THREE.Vector3();
const POLE = new THREE.Vector3();
const FROM = new THREE.Vector3();
