// flashlight.test.js
// @version 0.3.0
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import flashlightConfig from '../src/config/flashlight.json';
import { EventBus } from '../src/core/EventBus.js';
import { createRandom, degrees } from '../src/core/math.js';
import { Battery } from '../src/player/Battery.js';
import { Flashlight } from '../src/player/Flashlight.js';
import { run } from './helpers.js';

const c = flashlightConfig.battery;
const lit = (level = 1, random = () => 0.999) => {
  const battery = new Battery(c, random);
  battery.level = level;
  battery.toggle();
  run(0.5, 60, (dt) => battery.update(dt));
  return battery;
};

describe('battery', () => {
  it('drains only while the light is on, and lasts as long as the config says', () => {
    const battery = new Battery(c);
    run(60, 30, (dt) => battery.update(dt));
    expect(battery.level).toBe(1);
    battery.toggle();
    let seconds = 0;
    while (!battery.empty) {
      battery.update(1 / 30);
      seconds += 1 / 30;
    }
    expect(seconds).toBeCloseTo(c.lifeSeconds, 0);
  });

  it('lights up within a few frames, not instantly, and goes dark again', () => {
    const battery = new Battery(c, () => 0.999);
    battery.toggle();
    battery.update(1 / 60);
    expect(battery.light).toBeGreaterThan(0.2);
    expect(battery.light).toBeLessThan(0.9);
    run(0.3, 60, (dt) => battery.update(dt));
    expect(battery.light).toBeCloseTo(1, 2);
    battery.toggle();
    run(0.4, 60, (dt) => battery.update(dt));
    expect(battery.light).toBe(0);
  });

  it('holds full brightness for most of its life, then dims', () => {
    expect(lit(0.6).light).toBeCloseTo(1, 1);
    expect(lit(0.2).light).toBeLessThan(0.8);
    expect(lit(0.05).light).toBeLessThan(lit(0.2).light);
  });

  it('flickers when low and never when well charged', () => {
    const dips = (level) => {
      const battery = lit(level, createRandom(3).next);
      let count = 0;
      let below = false;
      run(30, 60, (dt) => {
        battery.level = level;
        battery.update(dt);
        const dark = battery.light < battery.steady * 0.65;
        if (dark && !below) count++;
        below = dark;
      });
      return count;
    };
    expect(dips(0.8)).toBe(0);
    expect(dips(0.2)).toBeGreaterThan(0);
    expect(dips(0.03)).toBeGreaterThan(dips(0.2));
  });

  it('dies with a last stutter, and then only glows for a moment when switched', () => {
    const battery = lit(0.001);
    let died = 0;
    run(c.dyingSeconds + 1, 60, (dt) => battery.update(dt) && died++);
    expect(died).toBe(1);
    expect(battery.on).toBe(false);
    expect(battery.light).toBe(0);
    expect(battery.toggle()).toBe(false);
    run(0.2, 60, (dt) => battery.update(dt));
    expect(battery.light).toBeGreaterThan(0.05);
    expect(battery.light).toBeLessThan(0.15);
    run(1, 60, (dt) => battery.update(dt));
    expect(battery.light).toBe(0);
  });
});

describe('beam', () => {
  const player = { position: { x: 0, y: 0, z: 0 }, eye: { x: 0, y: 1.66, z: 0 }, yaw: 0, pitch: 0, speed: 0, effort: 0, stride: 0, chest: 0.5 };
  const setUp = () => {
    const bus = new EventBus();
    const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 100);
    camera.rotation.order = 'YXZ';
    camera.position.set(0, 1.66, 0);
    const flashlight = new Flashlight(bus, new THREE.Scene(), camera, flashlightConfig);
    const heard = { beam: null, switched: [] };
    bus.on('flashlight:beam', (b) => (heard.beam = b));
    bus.on('flashlight:switched', (s) => heard.switched.push(s));
    const go = (seconds, change = {}) => run(seconds, 60, (dt) => {
      Object.assign(player, { yaw: 0, pitch: 0, speed: 0, effort: 0 }, change);
      camera.rotation.set(player.pitch, player.yaw, 0);
      bus.emit('player:moved', player);
      flashlight.update(dt);
    });
    const press = () => bus.emit('input:action', { action: 'flashlight' });
    const offCentre = () => {
      // How far the beam passes from the point in the middle of the view.
      const middle = new THREE.Vector3(0, 0, -flashlightConfig.aim.convergeAt).applyQuaternion(camera.quaternion).add(camera.position);
      return new THREE.Ray(heard.beam.position, heard.beam.direction).distanceToPoint(middle);
    };
    return { flashlight, heard, go, press, offCentre };
  };

  it('switches with F and tells everyone', () => {
    const { heard, go, press } = setUp();
    go(0.2);
    expect(heard.beam.brightness).toBe(0);
    press();
    go(0.5);
    expect(heard.beam.on).toBe(true);
    expect(heard.beam.brightness).toBeGreaterThan(0.95);
    press();
    go(0.5);
    expect(heard.beam.brightness).toBe(0);
    expect(heard.switched).toEqual([{ on: true, reason: 'switch' }, { on: false, reason: 'switch' }]);
  });

  it('meets the middle of the view, trails a quick turn and catches up', () => {
    const { go, offCentre } = setUp();
    go(1);
    expect(offCentre()).toBeLessThan(0.1);
    go(0.05, { yaw: degrees(6) });
    expect(offCentre()).toBeGreaterThan(0.4);
    go(1.2, { yaw: degrees(6) });
    expect(offCentre()).toBeLessThan(0.1);
  });

  it('never trails further than the config allows', () => {
    const { go, heard } = setUp();
    go(0.5);
    go(1 / 60, { yaw: degrees(120) });
    const angle = Math.atan2(-heard.beam.direction.x, -heard.beam.direction.z) * (180 / Math.PI);
    expect(angle).toBeGreaterThan(120 - flashlightConfig.aim.maxLag - 3);
  });

  it('shakes when the player is out of breath', () => {
    const wobble = (effort) => {
      const { go, heard } = setUp();
      go(1, { effort });
      let last = null;
      let sum = 0;
      for (let i = 0; i < 60; i++) {
        go(1 / 60, { effort });
        if (last) sum += heard.beam.direction.angleTo(last);
        last = heard.beam.direction.clone();
      }
      return sum;
    };
    expect(wobble(1)).toBeGreaterThan(wobble(0) * 5);
  });

  it('dims as the battery runs down, and turns orange', () => {
    const { flashlight, go, heard, press } = setUp();
    press();
    go(0.5);
    const fresh = heard.beam.color.clone();
    flashlight.battery.random = () => 0.999;
    flashlight.setBattery(0.08);
    go(0.5);
    expect(heard.beam.color.r).toBeLessThan(fresh.r * 0.6);
    expect(heard.beam.color.b / heard.beam.color.r).toBeLessThan((fresh.b / fresh.r) * 0.6);
  });
});
