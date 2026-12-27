// interaction.test.js
// @version 0.4.0
// The door and the two use keys, without a browser: how far it turns, how loud
// it is, what it does to somebody in the way, and what counts as a tap.

import { beforeEach, describe, expect, it } from 'vitest';
import interactionConfig from '../src/config/interaction.json';
import { EventBus } from '../src/core/EventBus.js';
import { degrees } from '../src/core/math.js';
import { Door } from '../src/interaction/Door.js';
import { Doors } from '../src/interaction/Doors.js';
import { Interactor } from '../src/interaction/Interactor.js';
import { Colliders } from '../src/world/Colliders.js';
import { config, run } from './helpers.js';

const settings = interactionConfig.door;
const kinds = (events) => events.map((e) => e.type).filter((t) => t !== 'moved');

describe('Door', () => {
  let door;
  let events;
  const go = (seconds, act = () => {}, room, fps = 60) => run(seconds, fps, (dt) => {
    act(dt);
    events.push(...door.update(dt, room));
  });
  beforeEach(() => {
    door = new Door(settings);
    events = [];
  });

  it('eases open slowly and stays where you leave it', () => {
    go(0.7, (dt) => door.ease(1, dt));
    expect(door.angle).toBeGreaterThan(12);
    expect(door.angle).toBeLessThan(22);
    const left = door.angle;
    go(2);
    expect(door.angle - left).toBeLessThan(3);
    expect(kinds(events)).toEqual(['started', 'stopped']);
    expect(events.at(-1)).toMatchObject({ reason: 'let go', manner: 'ease' });
  });

  it('eases half as fast with a careful hand', () => {
    go(1, (dt) => door.ease(1, dt));
    const usual = door.angle;
    door = new Door(settings);
    go(1, (dt) => door.ease(1, dt, true));
    expect(door.angle).toBeCloseTo(usual / 2, 0);
  });

  it('is thrown wide open in about a third of a second, and only settles after that', () => {
    door.throw(1);
    go(0.4);
    expect(events.find((e) => e.type === 'stopped')).toMatchObject({ reason: 'open', manner: 'throw' });
    expect(events.find((e) => e.type === 'stopped').force).toBeGreaterThan(0.6);
    go(2);
    expect(door.angle).toBeGreaterThan(settings.widest - 15);
    expect(kinds(events)).toEqual(['started', 'stopped']);
  });

  it('slams from any angle, harder from further open', () => {
    const force = (from) => {
      door = new Door(settings);
      door.angle = from;
      events = [];
      door.throw(-1);
      go(1);
      expect(door.angle).toBe(0);
      return events.at(-1).force;
    };
    expect(force(105)).toBeGreaterThan(0.7);
    expect(force(3)).toBeLessThan(force(60));
  });

  it('turns the same at 30 and 144 frames a second', () => {
    const at = [30, 144].map((fps) => {
      door = new Door(settings);
      go(1.2, (dt) => door.ease(1, dt), undefined, fps);
      return door.angle;
    });
    expect(Math.abs(at[0] - at[1])).toBeLessThan(1);
  });

  it('stops against somebody with their back to a wall and moves on when they leave', () => {
    let there = true;
    const room = (angle) => (there && angle > 40 ? 'blocked' : 'free');
    door.throw(1);
    go(1, undefined, room);
    expect(door.angle).toBeLessThanOrEqual(40);
    expect(events.at(-1)).toMatchObject({ reason: 'blocked' });
    there = false;
    go(1, (dt) => door.ease(1, dt), room);
    expect(door.angle).toBeGreaterThan(60);
  });

  it('announces a new direction', () => {
    door.throw(1);
    go(0.12);
    door.throw(-1);
    go(1);
    expect(events.filter((e) => e.type === 'started').map((e) => e.opening)).toEqual([true, false]);
    expect(events.at(-1)).toMatchObject({ reason: 'shut' });
  });
});

// One door in an open field: shut it reaches along +x from 0,0, and opens towards -z.
function field({ turn = 0 } = {}) {
  const bus = new EventBus();
  const colliders = new Colliders(500);
  const held = new Set();
  const input = { held: (key) => held.has(key) };
  const interactor = new Interactor(bus, input, interactionConfig.use);
  const doors = new Doors(bus, interactionConfig, config.body);
  const player = { position: { x: 0.5, y: 0, z: -3 }, eye: { x: 0.5, y: 1.66, z: -3 }, yaw: Math.PI, pitch: -0.2, velocity: { x: 0, z: 0 }, stance: 'stand' };
  const heard = [];
  const said = [];
  bus.on('noise:made', (n) => heard.push(n));
  bus.on('use:focus', (f) => said.push(f));
  bus.emit('world:ready', {
    colliders,
    doors: [{ id: 'test', name: 'door', leaf: { rotation: { y: 0 } }, hinge: { x: 0, y: 0, z: 0 }, angle: degrees(turn), width: 1, height: 2, thick: 0.05 }],
  });
  const put = (x, z, more = {}) => Object.assign(player, { position: { x, y: 0, z }, eye: { x, y: 1.66, z }, ...more });
  const go = (seconds, act) => run(seconds, 60, (dt) => {
    act?.(dt);
    bus.emit('player:moved', player);
    interactor.update(dt, { state: 'playing' });
    doors.update(dt);
  });
  const press = (key) => { held.add(key); bus.emit('input:action', { action: key }); };
  const lift = (key) => held.delete(key);
  return { bus, colliders, doors, interactor, player, heard, said, put, go, press, lift, door: doors.list[0] };
}

describe('Using the door', () => {
  it('needs you close, facing it, with nothing in between', () => {
    const f = field();
    f.go(0.1);
    expect(f.interactor.focus).toBeNull();
    f.put(0.5, -1.2);
    f.go(0.1);
    expect(f.said.at(-1)).toMatchObject({ name: 'door', use: { tap: 'throw it open' } });
    expect(f.said.at(-1).undo).toBeUndefined();
    f.player.yaw = 0; // looking away
    f.go(0.1);
    expect(f.said.at(-1)).toEqual({ name: null });
    f.player.yaw = Math.PI;
    f.colliders.addBox({ x: 0.5, z: -0.6, halfX: 1, halfZ: 0.05, top: 2 });
    f.go(0.1);
    expect(f.interactor.focus).toBeNull();
  });

  it('a tap throws it open loudly, a hold eases it open quietly', () => {
    const tap = field();
    tap.put(1.35, -0.7, { yaw: degrees(140) });
    tap.press('use');
    tap.go(0.1);
    expect(tap.door.body.angle).toBe(0); // it can still become a hold
    tap.lift('use');
    tap.go(1);
    expect(tap.door.body.open).toBeGreaterThan(0.85);
    expect(Math.max(...tap.heard.map((n) => n.noise))).toBeGreaterThanOrEqual(settings.noise.throw);

    const hold = field();
    hold.put(1.35, -0.7, { yaw: degrees(140) });
    hold.press('use');
    hold.go(0.9);
    hold.lift('use');
    hold.go(1);
    expect(hold.door.body.angle).toBeGreaterThan(12);
    expect(hold.door.body.angle).toBeLessThan(30);
    expect(Math.max(...hold.heard.map((n) => n.noise))).toBeLessThanOrEqual(settings.noise.ease[1]);
  });

  it('is quieter still while you crouch', () => {
    const f = field();
    f.put(1.35, -0.7, { yaw: degrees(140), stance: 'crouch' });
    f.press('use');
    f.go(4);
    expect(f.heard.length).toBeGreaterThan(2);
    expect(Math.max(...f.heard.slice(1).map((n) => n.noise))).toBeLessThanOrEqual(settings.noise.slowly[1]);
  });

  it('slams shut from the doorway without looking at the leaf, and is heard far away', () => {
    const f = field();
    f.doors.set('test', 100);
    f.put(0.5, -1.4);
    f.go(0.1);
    expect(f.said.at(-1)).toMatchObject({ plain: true, undo: { tap: 'slam it' } });
    f.press('undo');
    f.lift('undo');
    f.go(1);
    expect(f.door.body.angle).toBe(0);
    expect(Math.max(...f.heard.map((n) => n.noise))).toBeGreaterThan(settings.noise.slam * 0.6);
  });

  it('blocks the way and the view while it is shut, not while it is open', () => {
    for (const turn of [0, 37]) {
      const f = field({ turn });
      f.go(0.1);
      const sin = Math.sin(degrees(turn));
      const cos = Math.cos(degrees(turn));
      const at = (x, z) => ({ x: x * cos + z * sin, y: 1.2, z: -x * sin + z * cos });
      const seen = () => f.colliders.firstHit(at(0.5, 2), at(0.5, -2));
      expect(seen()).toBeLessThan(1);
      f.door.body.throw(1);
      f.put(at(0.5, 5).x, at(0.5, 5).z);
      f.go(2);
      expect(seen()).toBe(1);
    }
  });

  it('walking into it when it stands ajar pushes it open or shut', () => {
    for (const [from, way, check] of [[0.9, -1, (d) => d > 50], [-0.9, 1, (d) => d < 8]]) {
      const f = field();
      f.doors.set('test', 30);
      let z = from;
      f.put(0.62, z, { velocity: { x: 0, z: 1.5 * way }, yaw: way > 0 ? Math.PI : 0 });
      f.go(1.1, (dt) => {
        const hit = f.colliders.resolve(0.62, z + 1.5 * way * dt, config.body.radius, 1.8);
        z = hit.z;
        f.put(0.62, z);
      });
      expect(check(f.door.body.angle), `from ${from} it ends at ${f.door.body.angle.toFixed(0)} degrees`).toBe(true);
      expect(Math.max(...f.heard.map((n) => n.noise))).toBeGreaterThanOrEqual(settings.noise.shove[0]);
    }
  });

  it('gives way to nobody inside a wall: it stops when you have no room to step back', () => {
    const f = field();
    f.colliders.addBox({ x: 0.6, z: -1.05, halfX: 2, halfZ: 0.05, top: 2 });
    f.put(0.6, -0.69);
    f.press('use');
    f.lift('use');
    f.go(1);
    expect(f.door.body.angle).toBeLessThan(35);
    expect(f.colliders.fits(0.6, -0.69, config.body.radius, 1.8, 0.03)).toBe(true);
  });
});
