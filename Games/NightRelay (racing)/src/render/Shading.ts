import * as THREE from 'three'

/** Uniforms shared by every patched material. Values are written once per frame by the view. */
export const U = {
  uTime: { value: 0 },
  uEnvTunnel: { value: null as THREE.CubeTexture | null },
  uEnvBridge: { value: null as THREE.CubeTexture | null },
  uFogCool: { value: new THREE.Color(0.055, 0.085, 0.125) },
  uFogWarm: { value: new THREE.Color(0.5, 0.27, 0.13) },
  uFogAmber: { value: new THREE.Color(0.2, 0.095, 0.02) },
  uWarmDir: { value: new THREE.Vector3(0.86, 0, -0.5).normalize() },
  /** density outside, density in tunnel, tunnel start and end handled through sky visibility */
  uFog: { value: new THREE.Vector3(0.0021, 0.0034, 0) },
  uCamSky: { value: 1 },
  uRain: { value: 0.8 },
  uHeadPos: { value: new THREE.Vector3() }, uHeadDir: { value: new THREE.Vector3(0, 0, -1) }, uHeadRight: { value: new THREE.Vector3(1, 0, 0) }, uHeadUp: { value: new THREE.Vector3(0, 1, 0) },
  uHeadPower: { value: 1 },
  uRefl: { value: null as THREE.Texture | null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }, uReflPlane: { value: new THREE.Vector4(0, 1, 0, 0) },
  uCarPos: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 0)) },
  uCarDir: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, 0)) },
  uWetGain: { value: 1 },
}
export type SharedUniforms = typeof U

/** Lamps near a dynamic object. One small pool per object group so every car receives its own passing lights. */
export interface DynLight {
  uSkyVis: { value: number }; uBridge: { value: number }
  uLampPos: { value: THREE.Vector4[] }; uLampCol: { value: THREE.Color[] }
  /** Tunnel frame: tangent, right, up in world space and (lat, height, phase) of the object. */
  uEnvRot: { value: THREE.Matrix3 }
  uTunT: { value: THREE.Vector3 }; uTunR: { value: THREE.Vector3 }; uTunP: { value: THREE.Vector3 }
}
export const LAMPS = 4
export const newDynLight = (): DynLight => ({
  uSkyVis: { value: 1 }, uBridge: { value: 0 }, uEnvRot: { value: new THREE.Matrix3() },
  uLampPos: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -999, 0, 1)) }, uLampCol: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
  uTunT: { value: new THREE.Vector3(0, 0, -1) }, uTunR: { value: new THREE.Vector3(1, 0, 0) }, uTunP: { value: new THREE.Vector3(0, 1, 0) },
})
export const TUNNEL_BOX = { half: 7.4, height: 6.1, spacing: 24, probe: 1.4 }

// ---- Global chunk edits: probe blending, sun visibility and authored fog replace the stock versions once. ----
let installed = false
export function installChunks(): void {
  if (installed) return
  installed = true
  const C = THREE.ShaderChunk as unknown as Record<string, string>
  C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment
    .replace('vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );', `#ifdef NR
      vec4 envMapColor = vec4( nrProbe( worldNormal, ENVMAP_MAX_LOD ) * nrOcc, 1.0 );
    #else
      vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
    #endif`)
    .replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `#ifdef NR
      vec4 envMapColor = vec4( nrProbe( reflectVec, roughnessToMip( roughness ) ) * mix( nrOcc, 1.0, 0.25 ), 1.0 );
    #else
      vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
    #endif`)
    .replace('#ifdef USE_ENVMAP', `#if defined( NR ) && defined( USE_ENVMAP )
      vec3 nrProbe( vec3 d, float lod ) {
        vec3 c = vec3( 0.0 ), wd = d;
        #ifdef NR_DYN
          wd = uEnvRot * d;
        #endif
        float sky = nrSky;
        if ( sky > 0.003 ) {
          c += textureLod( envMap, envMapRotation * wd, lod ).rgb * sky * ( 1.0 - nrBridge );
          if ( nrBridge > 0.003 ) c += textureLod( uEnvBridge, envMapRotation * wd, lod ).rgb * sky * nrBridge;
        }
        if ( sky < 0.997 ) {
          vec3 q = d;
          #ifdef NR_DYN
            // Periodic box projection slides the captured fixtures over moving paint and trim.
            vec3 up = cross( uTunR, uTunT );
            vec3 l = vec3( dot( d, uTunR ), dot( d, up ), dot( d, uTunT ) );
            vec3 inv = 1.0 / ( abs( l ) + 1e-4 );
            float tx = ( ${TUNNEL_BOX.half.toFixed(1)} - uTunP.x * sign( l.x ) ) * inv.x;
            float ty = ( l.y > 0.0 ? ${TUNNEL_BOX.height.toFixed(1)} - uTunP.y : uTunP.y ) * inv.y;
            float t = clamp( min( tx, ty ), 0.5, 60.0 );
            vec3 h = vec3( uTunP.x, uTunP.y - ${TUNNEL_BOX.probe.toFixed(1)}, uTunP.z ) + l * t;
            q = normalize( uTunR * h.x + up * h.y + uTunT * h.z );
            q = vec3( dot( q, uTunR ), dot( q, up ), - dot( q, uTunT ) );
          #endif
          c += textureLod( uEnvTunnel, envMapRotation * q, lod ).rgb * ( 1.0 - sky );
        }
        return c;
      }
    #endif
    #ifdef USE_ENVMAP`)
  C.lights_pars_begin = C.lights_pars_begin.replace('light.color = directionalLight.color;', `light.color = directionalLight.color;
    #ifdef NR
      light.color *= smoothstep( 0.35, 0.95, nrSky );
    #endif`)
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif'
  C.fog_vertex = `#ifdef USE_FOG
    { vec4 fw = vec4( transformed, 1.0 );
    #ifdef USE_BATCHING
      fw = batchingMatrix * fw;
    #endif
    #ifdef USE_INSTANCING
      fw = instanceMatrix * fw;
    #endif
    vFogW = ( modelMatrix * fw ).xyz; }
  #endif`
  C.fog_pars_fragment = `#ifdef USE_FOG
    varying vec3 vFogW;
    ${FOG_FN}
  #endif`
  C.fog_fragment = `#ifdef USE_FOG
    #ifdef NR
      gl_FragColor.rgb = nrFog( gl_FragColor.rgb, vFogW, nrSky );
    #else
      gl_FragColor.rgb = nrFog( gl_FragColor.rgb, vFogW, uCamSky );
    #endif
  #endif`
}

export const FOG_FN = /* glsl */`
  uniform vec3 uFogCool, uFogWarm, uFogAmber, uWarmDir, uFog;
  uniform float uCamSky;
  vec3 nrFogColor( vec3 dir, float sky ) {
    float w = pow( clamp( dot( normalize( vec3( dir.x, 0.0, dir.z ) + 1e-5 ), uWarmDir ) * 0.5 + 0.5, 0.0, 1.0 ), 5.0 );
    vec3 open = mix( uFogCool, uFogWarm * 0.62 + uFogCool * 0.4, w * 0.72 );
    return mix( uFogAmber, open, sky );
  }
  vec3 nrFog( vec3 c, vec3 p, float sky ) {
    vec3 d = p - cameraPosition; float l = length( d );
    float s = min( sky, 1.0 );
    float dens = mix( uFog.y, uFog.x, s * mix( 0.5, 1.0, uCamSky ) );
    float hf = exp( - max( 0.0, p.y - 20.0 ) * 0.006 );
    float f = 1.0 - exp( - pow( l * dens * hf, 1.35 ) );
    return mix( c, nrFogColor( d / max( l, 1e-3 ), s ), f );
  }
`
export const fogUniforms = () => ({ uFogCool: U.uFogCool, uFogWarm: U.uFogWarm, uFogAmber: U.uFogAmber, uWarmDir: U.uWarmDir, uFog: U.uFog, uCamSky: U.uCamSky })

export interface PatchOptions {
  /** Static geometry carries `aBake` (rgb lamp irradiance, a sky visibility). Dynamic geometry uses a light pool. */
  baked?: boolean; dyn?: DynLight
  /** Packed detail: normal.xy, roughness, albedo variation. */
  pack?: THREE.Texture; packScale?: number; packMode?: 'uv' | 'world' | 'object'
  packNormal?: number; packRough?: number; packAlbedo?: number
  /** Surface gets wet where the sky is visible. */
  wet?: number
  /** Extra GLSL. `pre` runs before lighting and may edit diffuseColor, nrRough, normal, nrOcc. `post` edits outgoing color. */
  pars?: string; pre?: string; post?: string; vertPars?: string; vert?: string
  uniforms?: Record<string, THREE.IUniform>
  /** Writes 0 to alpha so the motion blur pass leaves the pixel alone. */
  noBlur?: boolean
  headlights?: boolean
  ao?: boolean
  key?: string
}

export function patch<T extends THREE.MeshStandardMaterial>(m: T, o: PatchOptions): T {
  installChunks()
  const defs = (m.defines ??= {}) as Record<string, string | number>
  defs.NR = 1
  if (o.baked) defs.NR_BAKED = 1
  if (o.dyn) defs.NR_DYN = 1
  if (o.pack) { defs.NR_PACK = 1; defs[o.packMode === 'uv' ? 'NR_PUV' : o.packMode === 'world' ? 'NR_PWORLD' : 'NR_POBJ'] = 1 }
  if (o.headlights !== false) defs.NR_HEAD = 1
  if (o.ao) defs.NR_AO = 1
  if (o.noBlur) defs.NR_NOBLUR = 1
  const pk = new THREE.Vector4(o.packScale ?? 1, o.packNormal ?? 1, o.packRough ?? 1, o.packAlbedo ?? 1)
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.dyn ?? {}, o.uniforms ?? {}, { uPack: { value: o.pack ?? null }, uPackP: { value: pk }, uWetAmt: { value: o.wet ?? 0 } })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying vec3 vOP; varying vec3 vON;
        #ifdef NR_BAKED
          attribute vec4 aBake; varying vec4 vBake;
        #endif
        #ifdef NR_AO
          attribute float aAO; varying float vAO;
        #endif
        ${o.vertPars ?? ''}`)
      .replace('#include <project_vertex>', `
        vOP = transformed; vON = objectNormal;
        ${o.vert ?? ''}
        #include <project_vertex>
        { vec4 wp = vec4( transformed, 1.0 ); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; wn = mat3( instanceMatrix ) * wn;
        #endif
        vWP = ( modelMatrix * wp ).xyz; vWN = mat3( modelMatrix ) * wn; }
        #ifdef NR_BAKED
          vBake = aBake;
        #endif
        #ifdef NR_AO
          vAO = aAO;
        #endif`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying vec3 vOP; varying vec3 vON;
        uniform float uTime, uRain, uWetAmt, uWetGain; uniform vec4 uPackP; uniform sampler2D uPack;
        uniform samplerCube uEnvTunnel, uEnvBridge;
        float nrSky = 1.0; float nrBridge = 0.0; float nrOcc = 1.0; float nrRough = 1.0; vec3 nrPack = vec3( 0.0 ); float nrWet = 0.0;
        #ifdef NR_BAKED
          varying vec4 vBake;
        #endif
        #ifdef NR_AO
          varying float vAO;
        #endif
        #ifdef NR_DYN
          uniform mat3 uEnvRot; uniform float uSkyVis, uBridge; uniform vec4 uLampPos[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}]; uniform vec3 uTunT, uTunR, uTunP;
        #endif
        uniform vec3 uHeadPos, uHeadDir, uHeadRight, uHeadUp; uniform float uHeadPower;
        /** Two shaped beams with a stepped cutoff. Returns irradiance scale. */
        float nrHead( vec3 p ) {
          float e = 0.0;
          for ( int i = 0; i < 2; i ++ ) {
            vec3 d = p - ( uHeadPos + uHeadRight * ( i == 0 ? - 0.68 : 0.68 ) );
            float z = dot( d, uHeadDir ); if ( z < 0.2 ) continue;
            float x = dot( d, uHeadRight ) / z, y = dot( d, uHeadUp ) / z;
            float cut = - 0.012 + 0.034 * smoothstep( 0.0, 0.22, x );
            float v = ( 1.0 - smoothstep( cut - 0.012, cut + 0.012, y ) ) * exp( - max( 0.0, - y - 0.02 ) * 9.0 );
            float h = exp( - x * x * 5.5 ) + 0.35 * exp( - x * x * 60.0 );
            float hi = 0.05 * exp( - ( x * x * 14.0 + y * y * 40.0 ) );
            e += ( v * h + hi ) / ( 1.0 + z * z * 0.0021 ) * smoothstep( 0.2, 3.0, z );
          }
          return e * uHeadPower;
        }
        #ifdef NR_PACK
          #ifdef NR_POBJ
            uniform mat3 normalMatrix;
          #endif
        #endif
        ${o.pars ?? ''}`)
      .replace('void main() {', `void main() {
        #ifdef NR_BAKED
          nrSky = clamp( vBake.a, 0.0, 1.0 );
        #endif
        #ifdef NR_DYN
          nrSky = uSkyVis; nrBridge = uBridge;
        #endif
        #ifdef NR_AO
          nrOcc = vAO;
        #endif`)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        nrRough = roughnessFactor;`)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        #ifdef NR_PACK
        { vec3 bend = vec3( 0.0 ); vec4 t = vec4( 0.0 );
          #ifdef NR_PUV
            t = texture2D( uPack, vUv * uPackP.x );
            vec2 nm = ( t.xy * 2.0 - 1.0 ) * uPackP.y;
            vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vUv ), s1 = dFdy( vUv );
            vec3 N0 = normal, c0 = cross( q1, N0 ), c1 = cross( N0, q0 );
            vec3 T = c0 * s0.x + c1 * s1.x, B = c0 * s0.y + c1 * s1.y;
            float iv = inversesqrt( max( max( dot( T, T ), dot( B, B ) ), 1e-20 ) );
            normal = normalize( normal + ( T * nm.x + B * nm.y ) * iv );
          #else
            #ifdef NR_PWORLD
              vec3 pp = vWP, pn = normalize( vWN );
            #else
              vec3 pp = vOP, pn = normalize( vON );
            #endif
            vec3 w = pow( abs( pn ), vec3( 6.0 ) ); w /= ( w.x + w.y + w.z );
            vec4 tx = texture2D( uPack, pp.zy * uPackP.x ), ty = texture2D( uPack, pp.xz * uPackP.x ), tz = texture2D( uPack, pp.xy * uPackP.x );
            t = tx * w.x + ty * w.y + tz * w.z;
            vec2 ax = tx.xy * 2.0 - 1.0, ay = ty.xy * 2.0 - 1.0, az = tz.xy * 2.0 - 1.0;
            bend = ( vec3( 0.0, ax.y, ax.x ) * w.x + vec3( ay.x, 0.0, ay.y ) * w.y + vec3( az.x, az.y, 0.0 ) * w.z ) * uPackP.y;
            vec3 bn = normalize( pn + bend );
            #ifdef NR_PWORLD
              normal = normalize( ( viewMatrix * vec4( bn, 0.0 ) ).xyz ) * faceDirection;
            #else
              normal = normalize( normalMatrix * bn ) * faceDirection;
            #endif
          #endif
          nrPack = t.xyz; nrRough = clamp( nrRough + ( t.z - 0.5 ) * uPackP.z, 0.03, 1.0 );
          diffuseColor.rgb *= 1.0 + ( t.w - 0.5 ) * 2.0 * uPackP.w;
        }
        #endif
        { // Water film: darkens porous material and tightens the highlight where rain can reach it.
          float upness = clamp( normalize( vWN ).y, 0.0, 1.0 );
          nrWet = uWetAmt * uWetGain * smoothstep( 0.15, 0.85, nrSky );
          diffuseColor.rgb *= mix( 1.0, 0.62, nrWet );
          nrRough = mix( nrRough, max( 0.12, nrRough * 0.42 ), nrWet * ( 0.55 + 0.45 * upness ) );
        }
        ${o.pre ?? ''}
        roughnessFactor = nrRough;`)
      .replace('#include <lights_fragment_maps>', `
        #ifdef NR_BAKED
          irradiance += vBake.rgb * nrOcc * 2.7;
        #endif
        #ifdef NR_DYN
          for ( int i = 0; i < ${LAMPS}; i ++ ) {
            vec3 lv = uLampPos[ i ].xyz - vWP; float d2 = dot( lv, lv );
            IncidentLight L; L.visible = true; L.direction = normalize( ( viewMatrix * vec4( lv, 0.0 ) ).xyz );
            float down = clamp( lv.y / sqrt( d2 ) * 1.4, 0.0, 1.0 );
            L.color = uLampCol[ i ] * 2.2 * down / ( d2 + 2.0 ) * mix( 1.0, nrOcc, 0.7 );
            PhysicalMaterial wide = material; wide.roughness = max( material.roughness, 0.22 );
            #ifdef USE_CLEARCOAT
              wide.clearcoatRoughness = max( material.clearcoatRoughness, 0.16 );
            #endif
            RE_Direct( L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, wide, reflectedLight );
          }
        #endif
        #ifdef NR_HEAD
        { float e = nrHead( vWP );
          if ( e > 0.0004 ) {
            IncidentLight L; L.visible = true; L.direction = normalize( ( viewMatrix * vec4( uHeadPos - vWP, 0.0 ) ).xyz );
            L.color = vec3( 0.92, 0.96, 1.0 ) * e;
            PhysicalMaterial wide = material; wide.roughness = max( material.roughness, 0.3 );
            RE_Direct( L, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, wide, reflectedLight );
          } }
        #endif
        #include <lights_fragment_maps>`)
      .replace('#include <opaque_fragment>', `
        ${o.post ?? ''}
        #include <opaque_fragment>
        #ifdef NR_NOBLUR
          gl_FragColor.a = 0.0;
        #endif`)
    if (o.pack && o.packMode === 'uv') { // Ask for a raw uv varying without binding a stock map.
      sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\n#ifndef USE_UV\n varying vec2 vUv;\n#endif').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifndef USE_UV\n vUv = uv;\n#endif')
      sh.fragmentShader = sh.fragmentShader.replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\n#ifndef USE_UV\n varying vec2 vUv;\n#endif')
      if (!/attribute vec2 uv;/.test(sh.vertexShader)) { /* three declares uv in its prefix */ }
    }
  }
  const key = [o.key ?? '', o.pre?.length ?? 0, o.post?.length ?? 0, o.vert?.length ?? 0, o.pars?.length ?? 0].join('|')
  m.customProgramCacheKey = () => 'nr|' + key
  return m
}
