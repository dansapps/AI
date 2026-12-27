import * as THREE from 'three'
import { GLSL_NOISE } from './TextureLab.ts'
import { U } from './Shading.ts'

/** Storm sky with a warm break at the horizon. Shared by the dome, the sea and the probe captures. */
export const SKY_FN = /* glsl */`
  uniform vec3 uWarmDir; uniform float uTime;
  ${GLSL_NOISE}
  float skyFbm( vec2 p ) { float a = 0.5, s = 0.0; mat2 m = mat2( 1.6, 1.2, -1.2, 1.6 ); for ( int i = 0; i < 5; i ++ ) { s += a * vn( p, 4096.0 ); p = m * p; a *= 0.5; } return s; }
  vec3 skyBase( vec3 d ) {
    float y = max( d.y, 0.0 );
    float az = max( 0.0, dot( normalize( vec3( d.x, 0.0, d.z ) + 1e-5 ), uWarmDir ) * 0.5 + 0.5 );
    float w = pow( az, 5.0 );
    vec3 zen = vec3( 0.018, 0.034, 0.062 ), mid = vec3( 0.075, 0.115, 0.165 ), hor = vec3( 0.13, 0.17, 0.215 );
    vec3 c = mix( hor, mid, smoothstep( 0.0, 0.16, y ) ); c = mix( c, zen, smoothstep( 0.12, 0.75, y ) );
    vec3 warm = mix( vec3( 1.9, 0.82, 0.3 ), vec3( 0.75, 0.24, 0.12 ), smoothstep( 0.0, 0.13, y ) );
    c += warm * w * exp( - y * 15.0 );
    return c;
  }
  vec3 skyColor( vec3 d ) {
    vec3 c = skyBase( d );
    if ( d.y > 0.004 ) {
      vec2 p = d.xz / ( d.y + 0.09 );
      float n = skyFbm( p * 0.85 + vec2( uTime * 0.006, 0.0 ) ), n2 = skyFbm( p * 2.1 + n * 1.7 + 7.0 );
      float cover = smoothstep( 0.34, 0.68, n * 0.72 + n2 * 0.32 );
      float az = pow( max( 0.0, dot( normalize( vec3( d.x, 0.0, d.z ) + 1e-4 ), uWarmDir ) * 0.5 + 0.5 ), 4.0 );
      vec3 under = mix( vec3( 0.022, 0.034, 0.052 ), vec3( 0.42, 0.17, 0.085 ), az * exp( - d.y * 5.0 ) * smoothstep( 0.3, 0.75, n2 ) );
      under += vec3( 0.045, 0.062, 0.085 ) * smoothstep( 0.45, 0.8, n2 );
      c = mix( c, under, cover * smoothstep( 0.0, 0.07, d.y ) * 0.93 );
    }
    return c;
  }
`
export function makeSky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uWarmDir: U.uWarmDir, uTime: U.uTime },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 1000.0, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: `precision highp float; varying vec3 vD; ${SKY_FN} void main() { gl_FragColor = vec4( skyColor( normalize( vD ) ), 1.0 ); }`,
  })
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m)
  s.frustumCulled = false; s.renderOrder = -100; s.name = 'sky'
  return s
}

export function makeSea(waves: THREE.Texture): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    uniforms: { uWarmDir: U.uWarmDir, uTime: U.uTime, uWaves: { value: waves }, uFogCool: U.uFogCool, uFogWarm: U.uFogWarm, uFogAmber: U.uFogAmber, uFog: U.uFog, uCamSky: U.uCamSky },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `precision highp float; varying vec3 vW; uniform sampler2D uWaves; ${SKY_FN}
      uniform vec3 uFogCool, uFogWarm, uFogAmber, uFog; uniform float uCamSky;
      void main() {
        vec3 V = vW - cameraPosition; float dist = length( V ); V /= dist;
        vec2 p = vW.xz; float t = uTime;
        vec3 a = texture2D( uWaves, p * 0.0105 + vec2( t * 0.006, t * 0.004 ) ).xyz * 2.0 - 1.0, b = texture2D( uWaves, p.yx * 0.031 + vec2( - t * 0.011, t * 0.008 ) ).xyz * 2.0 - 1.0, c = texture2D( uWaves, p * 0.0023 + t * 0.0012 ).xyz * 2.0 - 1.0;
        float far = exp( - dist * 0.0016 );
        vec3 n = normalize( vec3( ( a.xy * 0.42 + b.xy * 0.3 * far + c.xy * 0.4 ) * mix( 0.32, 1.0, far ), 1.6 ) ).xzy;
        vec3 R = reflect( V, n ); R.y = abs( R.y );
        float F = 0.02 + 0.98 * pow( 1.0 - max( dot( - V, n ), 0.0 ), 5.0 );
        vec3 sky = skyBase( normalize( R + vec3( 0.0, 0.03, 0.0 ) ) );
        vec3 col = mix( vec3( 0.006, 0.016, 0.022 ), sky, F * 0.85 );
        float foam = smoothstep( 0.83, 0.98, texture2D( uWaves, p * 0.02 + a.xy * 0.03 ).a ) * far; col += vec3( 0.05, 0.065, 0.075 ) * foam;
        float glint = pow( max( dot( R, normalize( uWarmDir + vec3( 0.0, 0.07, 0.0 ) ) ), 0.0 ), 90.0 ); col += vec3( 2.1, 0.95, 0.38 ) * glint * 0.8;
        float w = pow( clamp( dot( normalize( vec3( V.x, 0.0, V.z ) ), uWarmDir ) * 0.5 + 0.5, 0.0, 1.0 ), 5.0 );
        vec3 fc = mix( uFogCool, uFogWarm * 0.62 + uFogCool * 0.4, w * 0.72 );
        col = mix( col, fc, 1.0 - exp( - pow( dist * uFog.x * 0.62, 1.35 ) ) );
        gl_FragColor = vec4( col, 1.0 );
      }`,
  })
  const g = new THREE.PlaneGeometry(14000, 14000, 1, 1); g.rotateX(-Math.PI / 2)
  const s = new THREE.Mesh(g, m); s.name = 'sea'; s.position.y = 0
  return s
}
