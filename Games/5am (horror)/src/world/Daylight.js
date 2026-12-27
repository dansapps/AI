// Daylight.js
// @version 0.7.0
// What the hour does to the light: the last sun between the trunks, blue dusk,
// and the night. `set(night)` runs from 0, sunset, to 1, the dead of night.

import * as THREE from 'three';
import { clamp, degrees, lerp } from '../core/math.js';

const colour = (text) => new THREE.Color(text);

export function skyDirection({ azimuth, elevation }) {
  const [a, e] = [degrees(azimuth), degrees(elevation)];
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

export class Daylight {
  night = -1;

  constructor({ night, evening }, atmosphere, { light, skyLight }) {
    this.atmosphere = atmosphere;
    this.light = light;
    this.skyLight = skyLight;
    this.moon = { color: colour(night.moon.color), strength: night.moon.strength, direction: skyDirection(night.moon) };
    this.sun = { color: colour(evening.sunset.color), direction: skyDirection(evening.sunset) };
    const { uniforms } = atmosphere;
    const last = {
      at: 1, sun: 0, moon: 1, stars: 1, sky: night.sky, high: uniforms.uSkyHigh.value.clone(), cloud: uniforms.uCloudLight.value.clone(),
      fog: { color: night.fog.color, glow: night.fog.moonGlow, density: night.fog.density },
    };
    this.steps = [...evening.steps, last].map((s) => ({
      ...s, high: colour(s.high), cloud: colour(s.cloud), sky: { color: colour(s.sky.color), ground: colour(s.sky.ground), strength: s.sky.strength },
      fog: { color: colour(s.fog.color), glow: colour(s.fog.glow), density: s.fog.density },
    }));
    // The sun hands over to the moon at the step where neither shines.
    this.handover = this.steps.find((s) => !s.sun && !s.moon).at;
  }

  // Returns true when the shadows have to be drawn again.
  set(night) {
    if (night === this.night) return false;
    const { steps, atmosphere, light, skyLight, moon, sun } = this;
    const before = this.night;
    this.night = night;
    const i = clamp(steps.findIndex((s) => s.at >= night), 1, steps.length - 1);
    const [a, b] = [steps[i - 1], steps[i]];
    const t = clamp((night - a.at) / (b.at - a.at), 0, 1);
    const u = atmosphere.uniforms;
    skyLight.color.lerpColors(a.sky.color, b.sky.color, t);
    skyLight.groundColor.lerpColors(a.sky.ground, b.sky.ground, t);
    skyLight.intensity = lerp(a.sky.strength, b.sky.strength, t);
    u.uFogColor.value.lerpColors(a.fog.color, b.fog.color, t);
    u.uFogMoon.value.lerpColors(a.fog.glow, b.fog.glow, t);
    u.uFogDensity.value = lerp(a.fog.density, b.fog.density, t);
    u.uSkyHigh.value.lerpColors(a.high, b.high, t);
    u.uCloudLight.value.lerpColors(a.cloud, b.cloud, t);
    u.uStars.value = lerp(a.stars, b.stars, t);
    u.uMoonShow.value = lerp(a.moon, b.moon, t);

    const late = night >= this.handover;
    const from = late ? moon : sun;
    light.color.copy(from.color);
    light.intensity = late ? moon.strength * lerp(a.moon, b.moon, t) : lerp(a.sun, b.sun, t);
    if (before >= 0 && late === before >= this.handover) return false;
    atmosphere.moonDirection.copy(from.direction);
    return true;
  }
}
