// Renderer.js
// @version 0.8.0
// Draws the scene, then runs one full-screen "lens" pass over it: tone, film
// grain, vignette and edge blur. There is no HUD, so anything the player should
// feel (exhaustion now, the monster later) arrives here as a "screen:effect".
//
// It also copies how eyes work: bright light makes them close down at once, and
// after it goes out they need several seconds to see in the dark again. In
// near-total darkness they open a little wider still.

import * as THREE from 'three';
import { MOVING } from './layers.js';
import { clamp, damp } from './math.js';

const MAX_CANVAS_PIXELS = 3_700_000; // about 2560 x 1440
const START_SCENE_PIXELS = 2_100_000; // about 1920 x 1080

const LENS_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const LENS_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tGlow;
uniform sampler2D tEyes;
uniform vec2 uGlowTexel;
uniform float uGlow;
uniform vec2 uSize;
uniform float uTime;
uniform float uExposure;
uniform vec3 uSquint; // from this much light, this quickly, at most this strongly
uniform vec2 uGlare; // much brighter light: from here on, this much more for each step
uniform vec2 uWide; // darkness: below this much light, this much more is seen
uniform float uVignette;
uniform float uBlur;
uniform float uDrain;
uniform float uSway;
uniform float uNight;
uniform float uLids; // the eyelids: 0 open, 1 shut
uniform float uBlack;
varying vec2 vUv;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec3 film(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 fromCentre = vUv - 0.5;
  float aspect = uSize.x / uSize.y;
  float edge = length(fromCentre * vec2(mix(1.0, aspect, 0.55), 1.0)) * 1.42;

  // Fear makes the view swim, slowly, and most at the edges.
  vec2 swim = vec2(sin(vUv.y * 5.0 + uTime * 1.9) + 0.6 * sin(vUv.y * 11.0 - uTime * 2.7), sin(vUv.x * 4.0 - uTime * 1.6) + 0.6 * sin(vUv.x * 9.0 + uTime * 2.3));
  vec2 at = vUv - fromCentre * 0.03 * uSway + swim * uSway * 0.0062 * smoothstep(0.05, 0.9, edge);
  vec3 colour = texture2D(tScene, at).rgb;
  if (uBlur > 0.004) {
    // Tunnel vision: smear outwards from the centre, only near the edges.
    float reach = uBlur * smoothstep(0.28, 1.05, edge) * 0.075;
    float jitter = hash(gl_FragCoord.xy + uTime) - 0.5;
    float total = 1.0;
    for (int i = 1; i <= 6; i++) {
      float t = (float(i) + jitter) / 6.0;
      colour += texture2D(tScene, at - fromCentre * reach * t).rgb;
      total += 1.0;
    }
    colour /= total;
  }

  if (uGlow > 0.0) {
    // Light in the fog, smoothed over a few of its large pixels.
    vec3 glow = texture2D(tGlow, at + uGlowTexel * vec2(-0.9, -0.4)).rgb + texture2D(tGlow, at + uGlowTexel * vec2(0.4, -0.9)).rgb
              + texture2D(tGlow, at + uGlowTexel * vec2(0.9, 0.4)).rgb + texture2D(tGlow, at + uGlowTexel * vec2(-0.4, 0.9)).rgb;
    colour += glow * 0.25;
  }

  float seen = texture2D(tEyes, vec2(0.5)).r;
  float squint = 1.0 + uSquint.z * (1.0 - exp(-max(seen - uSquint.x, 0.0) * uSquint.y));
  float glare = 1.0 + max(seen - uGlare.x, 0.0) * uGlare.y;
  float wide = 1.0 + uWide.y * (1.0 - smoothstep(0.0, uWide.x, seen));
  colour *= uExposure * wide / (squint * glare);
  // Eyes lose colour in the dark: dim light turns blue-grey, bright light keeps its hue.
  float grey = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  float dimly = 1.0 - smoothstep(0.004, 0.16, grey);
  colour = mix(colour, dot(colour, vec3(0.10, 0.55, 0.35)) * vec3(0.66, 0.92, 1.28), dimly * uNight);
  colour = mix(colour, vec3(grey), uDrain);
  colour *= 1.0 - smoothstep(0.35, 1.3, edge) * 0.55;
  colour *= 1.0 - smoothstep(0.95 - uVignette * 0.75, 1.25 - uVignette * 0.35, edge) * min(1.0, uVignette * 1.35);

  if (uLids > 0.0) {
    // Two soft, curved edges that meet a little below the middle.
    float corner = fromCentre.x * fromCentre.x * 1.5;
    float gap = (1.0 - uLids) * 0.72 * (1.0 - corner);
    float soft = 0.05 + 0.1 * uLids;
    colour *= smoothstep(gap + soft, gap - soft, abs(fromCentre.y + 0.05 * uLids)) * (1.0 - smoothstep(0.8, 1.0, uLids));
  }

  vec3 screen = toSrgb(film(colour * (1.0 - uBlack)));
  float grain = hash(gl_FragCoord.xy + fract(uTime) * 611.0) - 0.5;
  float light = dot(screen, vec3(0.333));
  screen += grain * mix(0.022, 0.034, smoothstep(0.0, 0.3, light));
  gl_FragColor = vec4(screen, 1.0);
}`;

// Sums the picture up in one pixel, and moves there slowly from the last one.
// Squares count bright spots for more than dim areas, as eyes do.
const EYES_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform highp sampler2D tDepth;
uniform sampler2D tBefore;
uniform vec2 uSpeed; // towards bright, towards dark
uniform float uShut; // closed eyes see nothing, and get used to the dark
void main() {
  float sum = 0.0;
  float total = 0.0;
  for (int y = 0; y < 9; y++) {
    for (int x = 0; x < 13; x++) {
      vec2 at = (vec2(x, y) + 0.5) / vec2(13.0, 9.0);
      float light = min(dot(texture2D(tScene, at).rgb, vec3(0.2126, 0.7152, 0.0722)), 3.0);
      if (texture2D(tDepth, at).r >= 1.0) light = 0.0; // a single star must not count
      float weight = 1.15 - length(at - 0.5);
      sum += light * light * weight;
      total += weight;
    }
  }
  float before = texture2D(tBefore, vec2(0.5)).r;
  float now = sqrt(sum / total) * (1.0 - uShut);
  if (!(now >= 0.0)) now = before;
  gl_FragColor = vec4(mix(before, now, now > before ? uSpeed.x : uSpeed.y));
}`;

// Draws one shader over a whole picture.
class FullScreen {
  constructor() {
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    triangle.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.mesh = new THREE.Mesh(triangle);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  draw(webgl, material, target) {
    this.mesh.material = material;
    webgl.setRenderTarget(target);
    webgl.render(this.scene, this.camera);
  }
}

export class Renderer {
  #effects = new Map();
  #slow = 0;
  #calm = 0;
  #ceiling = 1;
  #ceilingUntil = 0;

  // Sharpness of the 3D picture, 0.45 to 1. Falls by itself on slower machines.
  sceneScale = 1;
  adaptive = true;
  exposure = 1; // set by the world
  eyes = { squintAbove: 0, squintQuickness: 0, squintMost: 0, glareAbove: 1, glare: 0, wideBelow: 1, wideMost: 0, toBright: 5, toDark: 0.5 }; // set by the world
  glow = null; // something with draw(), such as FogBeam
  brightness = 1; // set by the player

  constructor(canvas, bus) {
    this.canvas = canvas;
    this.webgl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFShadowMap;
    this.webgl.setPixelRatio(1);
    this.webgl.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 260);
    this.camera.layers.enable(MOVING);
    this.camera.rotation.order = 'YXZ';

    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.screen = new FullScreen();

    const pixel = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.pupils = [pixel(), pixel()];
    this.pupil = new THREE.ShaderMaterial({
      vertexShader: LENS_VERTEX,
      fragmentShader: EYES_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: { tScene: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, tBefore: { value: null }, uSpeed: { value: new THREE.Vector2() }, uShut: { value: 0 } },
    });

    this.lens = new THREE.ShaderMaterial({
      vertexShader: LENS_VERTEX,
      fragmentShader: LENS_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: this.target.texture },
        tGlow: { value: null },
        tEyes: { value: null },
        uGlow: { value: 0 },
        uGlowTexel: { value: new THREE.Vector2() },
        uSquint: { value: new THREE.Vector3() },
        uGlare: { value: new THREE.Vector2() },
        uWide: { value: new THREE.Vector2() },
        uSize: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uExposure: { value: 1 },
        uVignette: { value: 0 },
        uBlur: { value: 0 },
        uDrain: { value: 0 },
        uSway: { value: 0 },
        uNight: { value: 0.72 },
        uLids: { value: 0 },
        uBlack: { value: 0 },
      },
    });

    bus.on('screen:effect', ({ source, ...strengths }) => this.#effects.set(source, strengths));
    bus.on('settings:changed', ({ brightness }) => (this.brightness = brightness));
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const width = Math.max(1, innerWidth);
    const height = Math.max(1, innerHeight);
    const native = Math.min(devicePixelRatio || 1, 2);
    const ratio = Math.min(native, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
    this.webgl.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const pixels = this.canvas.width * this.canvas.height;
    this.sceneScale = Math.min(this.sceneScale, Math.sqrt(START_SCENE_PIXELS / pixels), 1);
    this.lens.uniforms.uSize.value.set(this.canvas.width, this.canvas.height);
    this.#sizeTarget();
  }

  #sizeTarget() {
    const w = Math.max(2, Math.round(this.canvas.width * this.sceneScale));
    const h = Math.max(2, Math.round(this.canvas.height * this.sceneScale));
    this.target.setSize(w, h);
  }

  // Drops the 3D resolution when frames come late, and tries a little more
  // again after a long smooth stretch.
  measure(frameSeconds, now) {
    if (!this.adaptive) return;
    // One long frame is only a hiccup, so it counts for no more than a quarter second.
    this.#slow = damp(this.#slow, frameSeconds > 1 / 48 ? 1 : 0, 2.2, Math.min(frameSeconds, 0.25));
    this.#calm = this.#slow < 0.06 ? this.#calm + frameSeconds : 0;
    if (this.#slow > 0.55 && this.sceneScale > 0.45) {
      this.#ceiling = this.sceneScale * 0.97;
      this.#ceilingUntil = now + 45;
      this.sceneScale = Math.max(0.45, this.sceneScale * 0.84);
      this.#slow = 0;
      this.#sizeTarget();
    } else if (this.#calm > 7) {
      const top = now < this.#ceilingUntil ? this.#ceiling : 1;
      const next = Math.min(top, this.sceneScale * 1.1);
      this.#calm = 0;
      if (next > this.sceneScale * 1.02) {
        this.sceneScale = next;
        this.#sizeTarget();
      }
    }
  }

  // Prepares every material before play starts, so the first step has no hitch.
  async warmUp() {
    this.webgl.setRenderTarget(this.target);
    await this.webgl.compileAsync(this.scene, this.camera);
    this.render(0, 0);
  }

  // How much light the eyes are used to at the moment. For tests; it is slow.
  seen() {
    const pixel = new Uint16Array(4);
    this.webgl.readRenderTargetPixels(this.pupils[0], 0, 0, 1, 1, pixel);
    return THREE.DataUtils.fromHalfFloat(pixel[0]);
  }

  render(dt, now) {
    const u = this.lens.uniforms;
    const sum = { vignette: 0, blur: 0, drain: 0, sway: 0, lids: 0, black: 0 };
    for (const effect of this.#effects.values()) {
      // Two half-strength effects add up, but never past full strength.
      for (const key in sum) sum[key] = 1 - (1 - sum[key]) * (1 - clamp(effect[key] ?? 0, 0, 1));
    }
    u.uVignette.value = damp(u.uVignette.value, sum.vignette, 9, dt);
    u.uBlur.value = damp(u.uBlur.value, sum.blur, 6, dt);
    u.uDrain.value = damp(u.uDrain.value, sum.drain, 3, dt);
    u.uLids.value = sum.lids;
    u.uBlack.value = sum.black;
    this.pupil.uniforms.uShut.value = Math.max(sum.lids, sum.black) > 0.9 ? 1 : 0;
    u.uSway.value = damp(u.uSway.value, sum.sway, 3, dt);
    u.uTime.value = now % 1000;
    u.uExposure.value = this.exposure * this.brightness;

    const { webgl, screen, target, pupils, pupil, eyes } = this;
    webgl.info.reset();
    webgl.setRenderTarget(target);
    webgl.render(this.scene, this.camera);

    pupil.uniforms.tBefore.value = pupils[0].texture;
    pupil.uniforms.uSpeed.value.set(1 - Math.exp(-eyes.toBright * dt), 1 - Math.exp(-eyes.toDark * dt));
    screen.draw(webgl, pupil, pupils[1]);
    pupils.reverse();
    u.tEyes.value = pupils[0].texture;
    u.uSquint.value.set(eyes.squintAbove, eyes.squintQuickness, eyes.squintMost);
    u.uGlare.value.set(eyes.glareAbove, eyes.glare);
    u.uWide.value.set(eyes.wideBelow, eyes.wideMost);

    const glow = this.glow?.draw({ webgl, screen, scene: target, camera: this.camera }) ?? null;
    u.uGlow.value = glow ? 1 : 0;
    u.tGlow.value = glow;
    if (glow) u.uGlowTexel.value.set(1 / glow.image.width, 1 / glow.image.height);
    screen.draw(webgl, this.lens, null);
  }
}
