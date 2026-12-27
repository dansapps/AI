// Senses.js
// @version 0.9.0
// What the mimic hears and sees. It gets no other knowledge of the player, apart
// from a rough area to roam in (see Patrol.js).
//
//   hear(noise)       a sound carried this far; gives a place that is a bit wrong
//   update(dt, ...)   sight: fills `awareness` from 0 to 1, faster when the player
//                     is close, lit, upright or moving. At 1 it is sure.
//
// Pure numbers with no drawing, so it can be tested on its own.

import { clamp, degrees, lerp } from '../core/math.js';
import { turnBetween, yawTo } from './Mover.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Senses {
  constructor(config, { terrain, colliders }, random) {
    this.config = config;
    this.terrain = terrain;
    this.colliders = colliders;
    this.random = random;
    this.reset();
  }

  reset() {
    this.awareness = 0;
    this.exposure = 0; // how much of the player it sees right now
    this.sinceSeen = Infinity;
    this.lastSeen = null; // { x, z, vx, vz }
    this.lit = 0; // how strongly the beam is on it
    this.watched = false;
    this.spotIn = 0;
  }

  get sees() {
    return this.exposure > 0;
  }

  // It knows where the player is right now.
  get tracks() {
    return this.exposure > 0 && this.awareness >= this.config.sight.keepsTrack;
  }

  // It lost them, and has to make them out all over again.
  loseTrack() {
    this.awareness = Math.min(this.awareness, this.config.sight.startsOver);
  }

  // How much of the line between two points is free: 1 for all of it.
  sightline(from, to) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const pieces = Math.ceil(length / 2);
    let free = 1;
    // groundAt, because floors are thin and a line through a window passes over one.
    for (let i = 1; i < pieces; i++) {
      const t = i / pieces;
      if (from.y + (to.y - from.y) * t < this.terrain.groundAt(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)) {
        free = t;
        break;
      }
    }
    const end = free < 1 ? { x: from.x + (to.x - from.x) * free, y: from.y + (to.y - from.y) * free, z: from.z + (to.z - from.z) * free } : to;
    return this.colliders.firstHit(from, end) * free;
  }

  free(from, to) {
    return this.sightline(from, to) >= 1;
  }

  // Can it make something out, or is there too much greenery in between? Only its
  // own sight asks this. Whether it is being watched errs towards yes.
  makesOut(from, to) {
    return this.free(from, to) && this.colliders.thicketBetween(from, to) < this.config.sight.throughBrush;
  }

  // Returns { kind: 'noise', strength, position }, or null if it is too faint.
  hear({ position, noise, source }, me) {
    const { hearing } = this.config;
    const carries = noise * (me.speed > 0.4 ? hearing.moving : hearing.sharp);
    const away = flat(position, me.position);
    const strength = carries > 0 ? 1 - away / carries : 0;
    if (strength < hearing.ignoreBelow) return null;
    // The fainter the sound, the further off the guess.
    const off = away * hearing.miss * (1 - strength) * Math.sqrt(this.random.next());
    const turn = this.random.range(0, Math.PI * 2);
    return { kind: 'noise', source, strength, position: { x: position.x + Math.cos(turn) * off, z: position.z + Math.sin(turn) * off } };
  }

  // me: { position, eye, yaw, points }  player: the "player:moved" state
  // Returns a light it noticed, or null.
  update(dt, me, player, beam, hidden) {
    this.#look(dt, me, player, beam, hidden);
    this.watched = this.#isWatched(me, player, beam);
    this.lit = this.#litBy(me, beam);
    return this.#noticeSpot(dt, me, beam);
  }

  #look(dt, me, player, beam, hidden) {
    const { sight } = this.config;
    const away = flat(player.position, me.position);
    this.exposure = 0;
    this.sinceSeen += dt;

    // How far off it could make the player out.
    const { still, walk, sprint, crouch } = sight.dark;
    let range = player.stance === 'crouch' ? crouch : player.speed < 0.3 ? still : player.speed < 2.5 ? walk : sprint;
    range *= 1 - (player.brush ?? 0) * sight.brushCover;
    if (beam?.on) {
      const towards = this.#beamAngle(me.eye, beam) < 80;
      range = Math.max(range, (towards ? sight.lamp.towards : sight.lamp.away) * clamp(beam.brightness * 1.6, 0, 1));
    }

    if (!hidden && away < range) {
      const side = Math.abs(turnBetween(me.yaw, yawTo(me.position, player.position)));
      const turn = away < sight.feels || side < degrees(sight.straight) ? 1 : side < degrees(sight.edge) ? sight.edgeShare : 0;
      if (turn) {
        const seen = this.playerPoints(player).filter((p) => this.makesOut(me.eye, p)).length / 4;
        this.exposure = seen * turn;
      }
    }

    if (this.exposure > 0) {
      const [quick, slow] = sight.secondsToNotice;
      this.awareness = Math.min(1, this.awareness + (dt * this.exposure) / lerp(quick, slow, away / range));
      this.sinceSeen = 0;
      this.lastSeen = { x: player.position.x, z: player.position.z, vx: this.#speedOf(player, 'x', dt), vz: this.#speedOf(player, 'z', dt) };
    } else this.awareness = Math.max(0, this.awareness - dt * sight.forgets);
    this.before = { x: player.position.x, z: player.position.z };
  }

  #speedOf(player, axis, dt) {
    return this.before ? clamp((player.position[axis] - this.before[axis]) / dt, -6, 6) : 0;
  }

  // Head, chest from the left and right, and legs.
  playerPoints({ position, eye }) {
    const tall = eye.y - position.y;
    return [
      eye,
      { x: eye.x + 0.2, y: position.y + tall * 0.72, z: eye.z },
      { x: eye.x - 0.2, y: position.y + tall * 0.72, z: eye.z },
      { x: eye.x, y: position.y + tall * 0.35, z: eye.z },
    ];
  }

  // Could the player see any of it on screen? Errs towards yes, so it is never caught moving.
  #isWatched(me, player, beam) {
    const { watched } = this.config;
    const dx = me.position.x - player.eye.x;
    const dz = me.position.z - player.eye.z;
    const away = Math.hypot(dx, dz);
    if (away > (this.#litBy(me, beam) > 0 ? watched.lit : watched.dark)) return false;
    if (away < 0.5) return true;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const ahead = -dx * sin - dz * cos;
    const right = dx * cos - dz * sin;
    const wide = degrees(watched.across) + Math.atan(0.6 / away);
    if (Math.abs(Math.atan2(right, ahead)) > wide) return false;
    const inView = (p) => Math.abs(Math.atan2(p.y - player.eye.y, away) - player.pitch) < degrees(watched.up);
    return me.points.some((p) => inView(p) && this.free(player.eye, p));
  }

  #beamAngle(point, beam) {
    const { position: from, direction: d } = beam;
    const v = { x: point.x - from.x, y: point.y - from.y, z: point.z - from.z };
    const length = Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.acos(clamp((v.x * d.x + v.y * d.y + v.z * d.z) / length, -1, 1)) * 180) / Math.PI;
  }

  // 0 in the dark, 1 in the middle of a strong beam close by.
  #litBy(me, beam) {
    if (!beam?.on || beam.brightness < 0.05) return 0;
    let most = 0;
    for (const p of me.points) {
      const away = Math.hypot(p.x - beam.position.x, p.y - beam.position.y, p.z - beam.position.z);
      const off = this.#beamAngle(p, beam) / beam.halfAngle;
      if (away > beam.reach || off > 0.8 || !this.free(beam.position, p)) continue;
      most = Math.max(most, beam.brightness * (1 - away / beam.reach) * (1 - off * 0.6));
    }
    return most;
  }

  // The patch of light on the ground or a trunk gives the player away from
  // further than their own shape does.
  #noticeSpot(dt, me, beam) {
    const { light } = this.config;
    this.spotIn -= dt;
    if (!beam?.on || beam.brightness < 0.1 || this.spotIn > 0) return null;
    this.spotIn = light.every;
    const { position: from, direction: d, reach } = beam;
    const end = { x: from.x + d.x * reach, y: from.y + d.y * reach, z: from.z + d.z * reach };
    const t = Math.max(0, this.sightline(from, end) - 0.012);
    const spot = { x: from.x + (end.x - from.x) * t, y: from.y + (end.y - from.y) * t, z: from.z + (end.z - from.z) * t };
    const away = flat(spot, me.position);
    if (t >= 0.98 || away > light.seesSpot || !this.free(me.eye, spot)) return null;
    // It looks along the light towards whoever holds it.
    const off = flat(from, me.position) * light.missesBy * this.random.next();
    const turn = this.random.range(0, Math.PI * 2);
    return {
      kind: 'light', source: 'flashlight', strength: beam.brightness * (1 - away / light.seesSpot),
      position: { x: from.x + Math.cos(turn) * off, z: from.z + Math.sin(turn) * off },
    };
  }
}
