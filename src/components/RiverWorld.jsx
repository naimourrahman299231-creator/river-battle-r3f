import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DOCK_HALF_W,
  DOCK_MAX_X,
  DOCK_MIN_X,
  DOCK_Y,
  DOCK_Z,
  SNOW_OUTPOST_ZS,
  TOD_PRESETS,
  getActiveTarget,
  getSnowFactor,
  mulberry32,
  riverCenterX,
  riverHalfWidth,
  terrainHeight,
} from '../utils/worldMath.js';
import {
  createBarkTexture,
  createFoliageTexture,
  createSoftParticleTexture,
  createStoneTexture,
  createTerrainTextures,
  createWoodTextures,
} from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const CHUNK_COUNT = 10;
const CHUNK_LEN = 60;
const TERRAIN_W = 420;
const SEG_X = 88;
const SEG_Z = 22;

const TREES_PER_CHUNK = 175;
const TOTAL_TREES = CHUNK_COUNT * TREES_PER_CHUNK;
const REEDS_PER_CHUNK = 100;
const TOTAL_REEDS = CHUNK_COUNT * REEDS_PER_CHUNK;
const ROCKS_PER_CHUNK = 14;
const TOTAL_ROCKS = CHUNK_COUNT * ROCKS_PER_CHUNK;
const CRYSTALS_PER_CHUNK = 18;
const TOTAL_CRYSTALS = CHUNK_COUNT * CRYSTALS_PER_CHUNK;
const FLOES_PER_CHUNK = 10;
const TOTAL_FLOES = CHUNK_COUNT * FLOES_PER_CHUNK;
const SNOW_COUNT = 420;

const PINE_BASE_PALETTE = [0x1b4332, 0x14532d, 0x1e4d3b, 0x2d6a4f];
const SNOW_CAP_PALETTE = [0xf8fafc, 0xe2e8f0, 0xf1f5f9, 0xe0f2fe];
const SNOW_REED_PALETTE = [0xcbd5e1, 0xe2e8f0, 0x93c5fd, 0xbae6fd];

const WATER_W = 700;
const WATER_L = 700;
const WATER_SEG_X = 160;
const WATER_SEG_Z = 200;
const MAX_RIPPLES = 10;
const MOTE_COUNT = 200;

const TREE_PALETTE = [
  0x2d6a4f, 0x40916c, 0x52b788, 0x1b4332,
  0x74c69d, 0x606c38, 0x84a98c,
  0xf48fb1, 0xf06292,
  0xf59e0b, 0xea580c,
  0xa78bfa,
];
const REED_PALETTE = [0x4d7c0f, 0x65a30d, 0xfacc15, 0xf472b6, 0x38bdf8, 0xfb923c];

function ruffleGeometry(geo, amount, seed) {
  const p = geo.attributes.position;
  const r = mulberry32(seed);
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i);
    const vy = p.getY(i);
    const vz = p.getZ(i);
    const n =
      (Math.sin(vx * 2.7 + vy * 2.1) * Math.cos(vz * 2.5) + (r() - 0.5) * 0.6) *
      amount;
    p.setXYZ(i, vx * (1 + n), vy * (1 + n * 0.65), vz * (1 + n));
  }
  geo.computeVertexNormals();
  return geo;
}

function applyWindShader(mat, windUniforms, swayAmount, heightBias) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader =
      `uniform float uTime;\nuniform float uWindStrength;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 instOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif
        float leafFactor = smoothstep(${heightBias.toFixed(2)}, ${(heightBias + 1.8).toFixed(2)}, position.y + 1.0);
        float phase = instOrigin.x * 0.14 + instOrigin.z * 0.11 + position.y * 0.4;
        float gust = sin(uTime * 1.45 + phase) + 0.45 * cos(uTime * 2.8 + phase * 1.7);
        transformed.x += gust * ${swayAmount.toFixed(3)} * leafFactor * uWindStrength;
        transformed.z += cos(uTime * 1.2 + phase * 0.9) * ${(swayAmount * 0.55).toFixed(3)} * leafFactor * uWindStrength;
        `
      );
  };
  return mat;
}

export default function RiverWorld({ simRef, syncHud, notify }) {
  const { scene, gl } = useThree();
  const worldGroupRef = useRef();
  const skyDomeRef = useRef();
  const waterMeshRef = useRef();
  const sunLightRef = useRef();
  const hemiLightRef = useRef();

  const resources = useMemo(() => {
    const terrainTex = createTerrainTextures();
    const woodTex = createWoodTextures();
    const barkTex = createBarkTexture();
    const stoneTex = createStoneTexture();
    const foliageTex = createFoliageTexture();
    const softTex = createSoftParticleTexture();

    const p0 = TOD_PRESETS[0];
    const currentAtmo = {
      sunDir: p0.sunDir.clone(),
      sunColor: p0.sunColor.clone(),
      sunIntensity: p0.sunIntensity,
      hemiSky: p0.hemiSky.clone(),
      hemiGround: p0.hemiGround.clone(),
      hemiIntensity: p0.hemiIntensity,
      skyZenith: p0.skyZenith.clone(),
      skyHorizon: p0.skyHorizon.clone(),
      sunGlow: p0.sunGlow.clone(),
      fogColor: p0.fogColor.clone(),
      fogDensity: p0.fogDensity,
      waterDeep: p0.waterDeep.clone(),
      waterShallow: p0.waterShallow.clone(),
      lanternIntensity: p0.lanternIntensity,
      fireflyAlpha: p0.fireflyAlpha,
      exposure: p0.exposure,
      nightFactor: p0.nightFactor,
    };

    const rippleUniformData = Array.from(
      { length: MAX_RIPPLES },
      () => new THREE.Vector4(0, 0, -999, 0)
    );

    const skyUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: currentAtmo.sunDir },
      uZenith: { value: currentAtmo.skyZenith },
      uHorizon: { value: currentAtmo.skyHorizon },
      uSunGlow: { value: currentAtmo.sunGlow },
      uNightFactor: { value: 0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        uniform float uNightFactor;
        varying vec3 vWorldDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.05; a *= 0.5; }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uZenith, pow(h, 0.52));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          sky += uSunGlow * pow(sunDot, 7.0) * 0.42;
          sky += uSunGlow * pow(sunDot, 120.0) * 0.9;
          sky += uSunGlow * smoothstep(0.9991, 0.9996, sunDot) * 2.2;

          if (dir.y > 0.02) {
            vec2 uv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.012, uTime * 0.007);
            float cloudMask = smoothstep(0.48, 0.78, fbm(uv)) * smoothstep(0.02, 0.22, dir.y);
            vec3 cloudCol = mix(uHorizon * 1.06, vec3(1.0, 0.98, 0.95), 0.55 - uNightFactor * 0.42);
            cloudCol += uSunGlow * pow(sunDot, 4.0) * 0.35;
            sky = mix(sky, cloudCol, cloudMask * 0.65);
          }

          if (uNightFactor > 0.05 && dir.y > 0.06) {
            vec2 starUV = floor(dir.xz / (dir.y + 0.35) * 140.0);
            float s = hash(starUV);
            if (s > 0.992) {
              float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + s * 90.0);
              sky += vec3(0.85, 0.92, 1.0) * twinkle * uNightFactor * smoothstep(0.06, 0.3, dir.y);
            }
          }
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    const waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: currentAtmo.sunDir },
      uSunColor: { value: currentAtmo.sunColor },
      uSkyHorizon: { value: currentAtmo.skyHorizon },
      uSkyZenith: { value: currentAtmo.skyZenith },
      uWaterDeep: { value: currentAtmo.waterDeep },
      uWaterShallow: { value: currentAtmo.waterShallow },
      uFogColor: { value: currentAtmo.fogColor },
      uFogDensity: { value: currentAtmo.fogDensity },
      uBoatPos: { value: new THREE.Vector3(0, 0, 0) },
      uBoatForward: { value: new THREE.Vector2(0, -1) },
      uBoatSpeed: { value: 0.25 },
      uRipples: { value: rippleUniformData },
    };

    const waterMat = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      vertexShader: `
        uniform float uTime;
        uniform vec3 uBoatPos;
        uniform vec2 uBoatForward;
        uniform float uBoatSpeed;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        varying vec3 vWorldPos;

        float waveHeight(vec2 p, float t) {
          float w = 0.0;
          w += sin(p.x * 0.28 + t * 1.65 + p.y * 0.12) * 0.09;
          w += cos(p.y * 0.34 - t * 1.35 + p.x * 0.16) * 0.075;
          w += sin((p.x + p.y) * 0.65 + t * 2.4) * 0.032;
          w += cos((p.x - p.y) * 1.15 - t * 3.1) * 0.016;
          return w;
        }

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float h = waveHeight(wp.xz, uTime);

          vec2 toBoat = wp.xz - uBoatPos.xz;
          float along = dot(toBoat, -uBoatForward);
          vec2 perpVec = vec2(-uBoatForward.y, uBoatForward.x);
          float across = abs(dot(toBoat, perpVec));
          if (along > 0.0 && along < 28.0) {
            float wakeCone = abs(across - along * 0.38);
            float wakeEnv = exp(-wakeCone * 0.85) * exp(-along * 0.085) * clamp(uBoatSpeed * 1.4, 0.15, 1.2);
            h += sin(along * 2.4 - uTime * 8.0) * 0.13 * wakeEnv;
          }

          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            float age = uTime - rp.z;
            if (age > 0.0 && age < 4.5) {
              float d = length(wp.xz - rp.xy);
              float ringR = age * 4.2;
              float ring = exp(-abs(d - ringR) * 0.75) * exp(-age * 0.75) * rp.w;
              h += sin((d - ringR) * 3.8) * 0.11 * ring;
            }
          }

          wp.y += h;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSkyZenith;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec3 uBoatPos;
        uniform vec2 uBoatForward;
        uniform float uBoatSpeed;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        varying vec3 vWorldPos;

        float riverCenterX(float z) {
          return sin(z * 0.011) * 26.0 + sin(z * 0.0043 + 1.2) * 34.0 + cos(z * 0.023) * 8.0;
        }
        float riverHalfWidth(float z) {
          return 13.0 + sin(z * 0.017 + 0.5) * 3.4 + cos(z * 0.007) * 2.2;
        }
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float waveDetail(vec2 p, float t) {
          float h = 0.0;
          h += sin(p.x * 0.28 + t * 1.65 + p.y * 0.12) * 0.09;
          h += cos(p.y * 0.34 - t * 1.35 + p.x * 0.16) * 0.075;
          h += sin((p.x + p.y) * 0.65 + t * 2.4) * 0.032;
          h += sin(p.x * 2.1 - t * 2.9 + sin(p.y * 1.4)) * 0.014;
          h += cos(p.y * 2.6 + t * 3.3 + cos(p.x * 1.7)) * 0.012;
          return h;
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float eps = 0.14;
          float hc = waveDetail(p, uTime);
          float hx = waveDetail(p + vec2(eps, 0.0), uTime);
          float hz = waveDetail(p + vec2(0.0, eps), uTime);

          float rippleBump = 0.0, rippleFoam = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 rp = uRipples[i];
            float age = uTime - rp.z;
            if (age > 0.0 && age < 4.5) {
              float d = length(p - rp.xy);
              float ringR = age * 4.2;
              float env = exp(-abs(d - ringR) * 0.72) * exp(-age * 0.72) * rp.w;
              float phase = (d - ringR) * 4.5;
              rippleBump += sin(phase) * env * 0.16;
              rippleFoam += max(0.0, cos(phase)) * env * 0.38;
            }
          }

          vec2 toBoat = p - uBoatPos.xz;
          float along = dot(toBoat, -uBoatForward);
          vec2 perpVec = vec2(-uBoatForward.y, uBoatForward.x);
          float across = abs(dot(toBoat, perpVec));
          float wakeFoam = 0.0;
          if (along > -1.8 && along < 26.0) {
            float wakeWidth = 0.65 + max(0.0, along) * 0.36;
            float ridge = exp(-abs(across - wakeWidth) * 1.4) + exp(-across * 1.1) * 0.45;
            float trailFade = exp(-max(0.0, along) * 0.11);
            float frothy = 0.55 + 0.45 * sin(p.x * 3.5 + p.y * 3.5 - uTime * 6.5);
            wakeFoam = ridge * trailFade * frothy * clamp(uBoatSpeed * 1.6, 0.18, 1.15);
          }

          vec3 normal = normalize(vec3((hc - hx) / eps + rippleBump * 0.6, 1.0, (hc - hz) / eps + rippleBump * 0.6));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 sunDir = normalize(uSunDir);

          float bankDist = riverHalfWidth(p.y) - abs(p.x - riverCenterX(p.y));
          float shallowFactor = 1.0 - smoothstep(0.0, 5.8, max(bankDist, 0.0));
          vec3 baseWater = mix(uWaterDeep, uWaterShallow, shallowFactor * 0.85);

          float fresnel = clamp(0.06 + pow(1.0 - max(dot(viewDir, normal), 0.0), 3.6) * 0.88, 0.0, 0.94);
          vec3 reflDir = reflect(-viewDir, normal);
          vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(clamp(reflDir.y, 0.0, 1.0), 0.55));
          skyRefl = mix(skyRefl, vec3(0.08, 0.25, 0.18), shallowFactor * 0.35);

          vec3 color = mix(baseWater, skyRefl, fresnel);
          vec3 halfVec = normalize(sunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 220.0);
          float broadSpec = pow(max(dot(normal, halfVec), 0.0), 28.0);
          color += uSunColor * (spec * 2.4 + broadSpec * 0.24);

          vec2 glintUV = p * 7.5 + vec2(normal.x, normal.z) * 11.0;
          vec2 glintCell = floor(glintUV);
          vec2 cellF = fract(glintUV) - 0.5;
          float dotMask = smoothstep(0.32, 0.02, length(cellF));
          float cellRnd = hash21(glintCell);
          float sparklePulse = pow(max(0.0, sin(uTime * 6.0 + cellRnd * 62.83)), 12.0);
          float sunAlign = pow(max(dot(reflDir, sunDir), 0.0), 3.0);
          color += uSunColor * (step(0.84, cellRnd) * dotMask * sparklePulse * (0.4 + sunAlign * 3.2)) * 2.8;

          float shoreWave = sin(p.y * 0.9 + uTime * 2.8 + p.x * 0.5) * 0.35;
          float shoreFoam = (1.0 - smoothstep(0.0, 1.35 + shoreWave, max(bankDist, 0.0))) * 0.72;
          float totalFoam = clamp(shoreFoam + wakeFoam * 0.85 + rippleFoam * 0.72, 0.0, 0.95);
          color = mix(color, vec3(0.94, 0.98, 1.0), totalFoam);

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

          float alpha = max(mix(0.92, 0.74, shallowFactor * 0.65), totalFoam * 0.95);
          alpha = mix(alpha, 1.0, smoothstep(0.5, 0.95, fogFactor));
          alpha *= 1.0 - smoothstep(300.0, 345.0, dist);
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });

    const waterGeo = new THREE.PlaneGeometry(WATER_W, WATER_L, WATER_SEG_X, WATER_SEG_Z);
    waterGeo.rotateX(-Math.PI / 2);

    const terrainMat = new THREE.MeshStandardMaterial({
      map: terrainTex.map,
      bumpMap: terrainTex.bump,
      bumpScale: 0.25,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });

    const windUniforms = { uTime: { value: 0 }, uWindStrength: { value: 1.0 } };

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.36, 3.8, 8);
    trunkGeo.translate(0, 1.9, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.92,
      color: 0xffffff,
    });

    const canopyMat = applyWindShader(
      new THREE.MeshStandardMaterial({
        map: foliageTex,
        bumpMap: foliageTex,
        bumpScale: 0.14,
        color: 0xffffff,
        roughness: 0.78,
      }),
      windUniforms,
      0.24,
      2.2
    );

    const canopyBaseGeo = ruffleGeometry(new THREE.SphereGeometry(2.05, 11, 8), 0.18, 301);
    canopyBaseGeo.scale(1.15, 0.85, 1.1);
    canopyBaseGeo.translate(0, 4.15, 0);

    const canopyTopGeo = ruffleGeometry(new THREE.ConeGeometry(1.55, 3.1, 10, 3), 0.14, 409);
    canopyTopGeo.translate(0.15, 5.75, -0.1);

    const reedGeo = new THREE.ConeGeometry(0.08, 1.35, 5);
    reedGeo.translate(0, 0.65, 0);
    const reedMat = applyWindShader(
      new THREE.MeshStandardMaterial({ map: foliageTex, color: 0xffffff, roughness: 0.72 }),
      windUniforms,
      0.32,
      0.0
    );

    const rockGeo = new THREE.DodecahedronGeometry(1.35, 1);
    const rockMat = new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: 0.85,
      flatShading: true,
      color: 0xffffff,
    });

    const orbGeo = new THREE.OctahedronGeometry(0.72, 1);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.2,
    });
    const orbHaloGeo = new THREE.TorusGeometry(1.12, 0.055, 8, 28);
    const orbHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.78,
    });

    const motePos = new Float32Array(MOTE_COUNT * 3);
    const moteSeeds = Array.from({ length: MOTE_COUNT }, () => ({
      dx: (Math.random() - 0.5) * 90,
      y: 0.8 + Math.random() * 11,
      dz: (Math.random() - 0.5) * 140,
      phase: Math.random() * 6.28,
    }));
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      map: softTex,
      color: 0xfef08a,
      size: 0.95,
      transparent: true,
      opacity: currentAtmo.fireflyAlpha,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const crystalGeo = new THREE.ConeGeometry(0.45, 2.4, 6);
    crystalGeo.translate(0, 1.0, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.25,
      flatShading: true,
      transparent: true,
      opacity: 0.88,
    });

    const floeGeo = new THREE.DodecahedronGeometry(1.15, 0);
    const floeMat = new THREE.MeshStandardMaterial({
      color: 0xeef6ff,
      roughness: 0.32,
      metalness: 0.08,
      flatShading: true,
    });

    const snowPos = new Float32Array(SNOW_COUNT * 3);
    const snowSeeds = Array.from({ length: SNOW_COUNT }, () => ({
      dx: (Math.random() - 0.5) * 95,
      y: Math.random() * 24,
      dz: (Math.random() - 0.5) * 110,
      speed: 2.4 + Math.random() * 2.2,
      phase: Math.random() * 6.28,
    }));
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      map: softTex,
      color: 0xf8fafc,
      size: 0.48,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const dockWoodMat = new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bump,
      bumpScale: 0.06,
      roughness: 0.62,
      color: 0xb88456,
    });
    const dockPostMat = new THREE.MeshStandardMaterial({
      map: woodTex.map,
      color: 0x6b3e21,
      roughness: 0.78,
    });
    const dockBrassMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      metalness: 0.85,
      roughness: 0.25,
    });

    return {
      currentAtmo,
      rippleUniformData,
      skyUniforms,
      skyMat,
      waterUniforms,
      waterMat,
      waterGeo,
      terrainMat,
      windUniforms,
      trunkGeo,
      trunkMat,
      canopyMat,
      canopyBaseGeo,
      canopyTopGeo,
      reedGeo,
      reedMat,
      rockGeo,
      rockMat,
      orbGeo,
      orbMat,
      orbHaloGeo,
      orbHaloMat,
      moteGeo,
      moteMat,
      moteSeeds,
      crystalGeo,
      crystalMat,
      floeGeo,
      floeMat,
      snowGeo,
      snowMat,
      snowSeeds,
      dockWoodMat,
      dockPostMat,
      dockBrassMat,
    };
  }, []);

  // Build InstancedMeshes & Chunk Pools Imperatively Once
  const worldState = useMemo(() => {
    const trunkInst = new THREE.InstancedMesh(resources.trunkGeo, resources.trunkMat, TOTAL_TREES);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;
    trunkInst.frustumCulled = false;

    const canopyBaseInst = new THREE.InstancedMesh(resources.canopyBaseGeo, resources.canopyMat, TOTAL_TREES);
    canopyBaseInst.castShadow = true;
    canopyBaseInst.receiveShadow = true;
    canopyBaseInst.frustumCulled = false;

    const canopyTopInst = new THREE.InstancedMesh(resources.canopyTopGeo, resources.canopyMat, TOTAL_TREES);
    canopyTopInst.castShadow = true;
    canopyTopInst.receiveShadow = true;
    canopyTopInst.frustumCulled = false;

    const reedInst = new THREE.InstancedMesh(resources.reedGeo, resources.reedMat, TOTAL_REEDS);
    reedInst.receiveShadow = true;
    reedInst.frustumCulled = false;

    const rockInst = new THREE.InstancedMesh(resources.rockGeo, resources.rockMat, TOTAL_ROCKS);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    rockInst.frustumCulled = false;

    const crystalInst = new THREE.InstancedMesh(resources.crystalGeo, resources.crystalMat, TOTAL_CRYSTALS);
    crystalInst.castShadow = true;
    crystalInst.frustumCulled = false;

    const floeInst = new THREE.InstancedMesh(resources.floeGeo, resources.floeMat, TOTAL_FLOES);
    floeInst.receiveShadow = true;
    floeInst.frustumCulled = false;

    const chunks = [];
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const geo = new THREE.PlaneGeometry(TERRAIN_W, CHUNK_LEN, SEG_X, SEG_Z);
      geo.rotateX(-Math.PI / 2);
      const count = geo.attributes.position.count;
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const mesh = new THREE.Mesh(geo, resources.terrainMat);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      chunks.push({ slotIndex: i, chunkIdx: 0, mesh });
    }

    return {
      trunkInst,
      canopyBaseInst,
      canopyTopInst,
      reedInst,
      rockInst,
      crystalInst,
      floeInst,
      chunks,
      activeOrbs: [],
      frontChunkIdx: CHUNK_COUNT - 2,
      rippleWriteIdx: 0,
    };
  }, [resources]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  function populateChunk(chunk, chunkIdx) {
    const wg = worldGroupRef.current;
    chunk.chunkIdx = chunkIdx;
    const zCenter = -chunkIdx * CHUNK_LEN;
    const zStart = zCenter + CHUNK_LEN * 0.5;
    const xOffset = riverCenterX(zCenter);
    chunk.mesh.position.set(xOffset, 0, zCenter);

    const pos = chunk.mesh.geometry.attributes.position;
    const col = chunk.mesh.geometry.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + xOffset;
      const wz = pos.getZ(i) + zCenter;
      const h = terrainHeight(wx, wz);
      pos.setY(i, h);

      const distBank = Math.abs(wx - riverCenterX(wz)) - riverHalfWidth(wz);
      const snow = getSnowFactor(wz);

      let jr, jg, jb;
      if (distBank < 0.8) {
        jr = 0.76; jg = 0.71; jb = 0.56;
      } else if (distBank < 4.5) {
        jr = 0.28; jg = 0.55; jb = 0.25;
      } else if (h < 10.5) {
        jr = 0.2; jg = 0.44; jb = 0.2;
      } else {
        jr = 0.32; jg = 0.46; jb = 0.26;
      }

      if (snow > 0.001) {
        let sr, sg, sb;
        if (distBank < 0.7) {
          sr = 0.78; sg = 0.85; sb = 0.92;
        } else if (h < 9.5) {
          sr = 0.93; sg = 0.96; sb = 1.0;
        } else {
          sr = 0.82; sg = 0.91; sb = 0.99;
        }
        col.setXYZ(
          i,
          THREE.MathUtils.lerp(jr, sr, snow),
          THREE.MathUtils.lerp(jg, sg, snow),
          THREE.MathUtils.lerp(jb, sb, snow)
        );
      } else {
        col.setXYZ(i, jr, jg, jb);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    chunk.mesh.geometry.computeVertexNormals();
    chunk.mesh.geometry.computeBoundingSphere();

    const rand = mulberry32(chunkIdx * 7919 + 17);
    if (!simRef.current.landColliders) simRef.current.landColliders = [];
    const landColliders = simRef.current.landColliders;
    for (let i = landColliders.length - 1; i >= 0; i--) {
      if (landColliders[i].chunkSlot === chunk.slotIndex) landColliders.splice(i, 1);
    }

    const isNearClearedZone = (side, wz, dist) => {
      if (side !== 1 || dist >= 11.5) return false;
      if (Math.abs(wz) < 14) return true;
      for (let oi = 0; oi < SNOW_OUTPOST_ZS.length; oi++) {
        if (Math.abs(wz - SNOW_OUTPOST_ZS[oi]) < 11) return true;
      }
      return false;
    };

    // Trees
    const treeBaseIdx = chunk.slotIndex * TREES_PER_CHUNK;
    for (let t = 0; t < TREES_PER_CHUNK; t++) {
      const instIdx = treeBaseIdx + t;
      const side = rand() > 0.5 ? 1 : -1;
      const wz = zStart - rand() * CHUNK_LEN;
      const hw = riverHalfWidth(wz);
      let distFromBank = 3.4 + Math.pow(rand(), 0.72) * 105.0;
      if (isNearClearedZone(side, wz, distFromBank)) {
        distFromBank = 12.0 + rand() * 85.0;
      }
      const wx = riverCenterX(wz) + side * (hw + distFromBank);
      const wy = terrainHeight(wx, wz) - 0.15;
      const scale = 0.85 + rand() * 1.15;

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
      dummy.scale.set(scale, scale * (0.9 + rand() * 0.45), scale);
      dummy.updateMatrix();

      landColliders.push({
        x: wx,
        z: wz,
        radius: 0.38 * scale,
        chunkSlot: chunk.slotIndex,
      });

      worldState.trunkInst.setMatrixAt(instIdx, dummy.matrix);
      worldState.canopyBaseInst.setMatrixAt(instIdx, dummy.matrix);
      worldState.canopyTopInst.setMatrixAt(instIdx, dummy.matrix);

      const snow = getSnowFactor(wz);
      if (rand() < snow) {
        tmpColor.setHex(PINE_BASE_PALETTE[Math.floor(rand() * PINE_BASE_PALETTE.length)]);
        worldState.canopyBaseInst.setColorAt(instIdx, tmpColor);
        tmpColor.setHex(SNOW_CAP_PALETTE[Math.floor(rand() * SNOW_CAP_PALETTE.length)]);
        worldState.canopyTopInst.setColorAt(instIdx, tmpColor);
      } else {
        const roll = rand();
        let hex;
        if (distFromBank < 26 && roll < 0.26) hex = TREE_PALETTE[7 + Math.floor(rand() * 5)];
        else if (roll < 0.12) hex = TREE_PALETTE[7 + Math.floor(rand() * 5)];
        else hex = TREE_PALETTE[Math.floor(rand() * 7)];
        tmpColor.setHex(hex);
        worldState.canopyBaseInst.setColorAt(instIdx, tmpColor);
        tmpColor.offsetHSL(0, 0.02, 0.06);
        worldState.canopyTopInst.setColorAt(instIdx, tmpColor);
      }
    }

    // Reeds / Bushes
    const reedBaseIdx = chunk.slotIndex * REEDS_PER_CHUNK;
    for (let r = 0; r < REEDS_PER_CHUNK; r++) {
      const instIdx = reedBaseIdx + r;
      const side = rand() > 0.5 ? 1 : -1;
      const wz = zStart - rand() * CHUNK_LEN;
      const hw = riverHalfWidth(wz);
      let bankOff = -0.3 + rand() * 8.5;
      if (isNearClearedZone(side, wz, bankOff)) {
        bankOff = 9.5 + rand() * 5.0;
      }
      const wx = riverCenterX(wz) + side * (hw + bankOff);
      const wy = Math.max(-0.2, terrainHeight(wx, wz) - 0.1);
      const s = 0.75 + rand() * 0.85;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set((rand() - 0.5) * 0.15, rand() * Math.PI * 2, (rand() - 0.5) * 0.15);
      dummy.scale.set(s, s * (0.8 + rand() * 0.9), s);
      dummy.updateMatrix();
      worldState.reedInst.setMatrixAt(instIdx, dummy.matrix);

      const snow = getSnowFactor(wz);
      if (rand() < snow) {
        tmpColor.setHex(SNOW_REED_PALETTE[Math.floor(rand() * SNOW_REED_PALETTE.length)]);
      } else {
        tmpColor.setHex(
          rand() < 0.65
            ? REED_PALETTE[Math.floor(rand() * 2)]
            : REED_PALETTE[2 + Math.floor(rand() * 4)]
        );
      }
      worldState.reedInst.setColorAt(instIdx, tmpColor);
    }

    // Rocks
    const rocks = simRef.current.activeRocks;
    for (let i = rocks.length - 1; i >= 0; i--) {
      if (rocks[i].chunkSlot === chunk.slotIndex) rocks.splice(i, 1);
    }
    const rockBaseIdx = chunk.slotIndex * ROCKS_PER_CHUNK;
    for (let k = 0; k < ROCKS_PER_CHUNK; k++) {
      const instIdx = rockBaseIdx + k;
      const wz = zStart - (0.1 + rand() * 0.8) * CHUNK_LEN;
      const cx = riverCenterX(wz);
      const hw = riverHalfWidth(wz);
      let wx, wy, sx, sy, sz;
      if (k < 2 && chunkIdx > 0) {
        const side = rand() > 0.5 ? 1 : -1;
        wx = cx + side * (2.2 + rand() * (hw - 5.2));
        wy = 0.05;
        sx = 0.95 + rand() * 0.5;
        sy = 0.7 + rand() * 0.45;
        sz = 0.95 + rand() * 0.5;
        rocks.push({
          x: wx,
          z: wz,
          radius: 1.45 * Math.max(sx, sz),
          chunkSlot: chunk.slotIndex,
        });
      } else {
        const side = rand() > 0.5 ? 1 : -1;
        let bankR = 0.5 + rand() * 18.0;
        if (isNearClearedZone(side, wz, bankR)) {
          bankR = 11.5 + rand() * 14.0;
        }
        wx = cx + side * (hw + bankR);
        wy = terrainHeight(wx, wz) - 0.25;
        sx = 0.8 + rand() * 1.4;
        sy = 0.55 + rand() * 0.9;
        sz = 0.8 + rand() * 1.4;
        landColliders.push({
          x: wx,
          z: wz,
          radius: 1.15 * Math.max(sx, sz),
          chunkSlot: chunk.slotIndex,
        });
      }
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      worldState.rockInst.setMatrixAt(instIdx, dummy.matrix);

      const snow = getSnowFactor(wz);
      if (rand() < snow) {
        tmpColor.setHex(rand() < 0.5 ? 0xe2e8f0 : 0xcbd5e1);
      } else {
        tmpColor.setHex(0xffffff);
      }
      worldState.rockInst.setColorAt(instIdx, tmpColor);
    }

    // Ice Crystals (Snow Biome)
    const crystalBaseIdx = chunk.slotIndex * CRYSTALS_PER_CHUNK;
    for (let c = 0; c < CRYSTALS_PER_CHUNK; c++) {
      const instIdx = crystalBaseIdx + c;
      const side = rand() > 0.5 ? 1 : -1;
      const wz = zStart - rand() * CHUNK_LEN;
      const snow = getSnowFactor(wz);
      if (snow < 0.2) {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        worldState.crystalInst.setMatrixAt(instIdx, dummy.matrix);
        continue;
      }
      const hw = riverHalfWidth(wz);
      let bankDist = 1.8 + rand() * 26.0;
      if (isNearClearedZone(side, wz, bankDist)) bankDist = 12.0 + rand() * 18.0;
      const wx = riverCenterX(wz) + side * (hw + bankDist);
      const wy = terrainHeight(wx, wz) - 0.15;
      const s = (0.7 + rand() * 1.2) * snow;
      landColliders.push({
        x: wx,
        z: wz,
        radius: 0.42 * s,
        chunkSlot: chunk.slotIndex,
      });
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set((rand() - 0.5) * 0.28, rand() * Math.PI * 2, (rand() - 0.5) * 0.28);
      dummy.scale.set(s, s * (0.9 + rand() * 0.8), s);
      dummy.updateMatrix();
      worldState.crystalInst.setMatrixAt(instIdx, dummy.matrix);
    }

    // Floating Ice Chunks near shore (Snow Biome)
    const floeBaseIdx = chunk.slotIndex * FLOES_PER_CHUNK;
    for (let f = 0; f < FLOES_PER_CHUNK; f++) {
      const instIdx = floeBaseIdx + f;
      const side = rand() > 0.5 ? 1 : -1;
      const wz = zStart - rand() * CHUNK_LEN;
      const snow = getSnowFactor(wz);
      if (snow < 0.25) {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        worldState.floeInst.setMatrixAt(instIdx, dummy.matrix);
        continue;
      }
      const hw = riverHalfWidth(wz);
      const wx = riverCenterX(wz) + side * (hw - 0.7 - rand() * 3.4);
      const sx = (0.9 + rand() * 1.5) * snow;
      const sz = (0.9 + rand() * 1.4) * snow;
      dummy.position.set(wx, 0.04, wz);
      dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
      dummy.scale.set(sx, 0.22 * snow, sz);
      dummy.updateMatrix();
      worldState.floeInst.setMatrixAt(instIdx, dummy.matrix);
    }

    // Spirit Orbs
    for (let i = worldState.activeOrbs.length - 1; i >= 0; i--) {
      if (worldState.activeOrbs[i].chunkSlot === chunk.slotIndex) {
        wg?.remove(worldState.activeOrbs[i].group);
        worldState.activeOrbs.splice(i, 1);
      }
    }
    if (chunkIdx >= 1 && wg) {
      const orbCount = 2 + (chunkIdx % 2);
      for (let o = 0; o < orbCount; o++) {
        const wz = zStart - (0.2 + rand() * 0.65) * CHUNK_LEN;
        const hw = riverHalfWidth(wz);
        const wx = riverCenterX(wz) + (rand() - 0.5) * (hw * 1.15);
        const grp = new THREE.Group();
        grp.add(
          new THREE.Mesh(resources.orbGeo, resources.orbMat),
          new THREE.Mesh(resources.orbHaloGeo, resources.orbHaloMat)
        );
        grp.position.set(wx, 1.5, wz);
        wg.add(grp);
        worldState.activeOrbs.push({
          group: grp,
          halo: grp.children[1],
          baseY: 1.5,
          phase: rand() * 6.28,
          chunkSlot: chunk.slotIndex,
        });
      }
    }

    worldState.trunkInst.instanceMatrix.needsUpdate = true;
    worldState.canopyBaseInst.instanceMatrix.needsUpdate = true;
    worldState.canopyTopInst.instanceMatrix.needsUpdate = true;
    if (worldState.canopyBaseInst.instanceColor) worldState.canopyBaseInst.instanceColor.needsUpdate = true;
    if (worldState.canopyTopInst.instanceColor) worldState.canopyTopInst.instanceColor.needsUpdate = true;
    worldState.reedInst.instanceMatrix.needsUpdate = true;
    if (worldState.reedInst.instanceColor) worldState.reedInst.instanceColor.needsUpdate = true;
    worldState.rockInst.instanceMatrix.needsUpdate = true;
    if (worldState.rockInst.instanceColor) worldState.rockInst.instanceColor.needsUpdate = true;
    worldState.crystalInst.instanceMatrix.needsUpdate = true;
    worldState.floeInst.instanceMatrix.needsUpdate = true;
  }

  useEffect(() => {
    const wg = worldGroupRef.current;
    scene.fog = new THREE.FogExp2(resources.currentAtmo.fogColor.getHex(), resources.currentAtmo.fogDensity);

    wg.add(
      worldState.trunkInst,
      worldState.canopyBaseInst,
      worldState.canopyTopInst,
      worldState.reedInst,
      worldState.rockInst,
      worldState.crystalInst,
      worldState.floeInst
    );
    worldState.chunks.forEach((c) => wg.add(c.mesh));

    for (let i = 0; i < CHUNK_COUNT; i++) {
      populateChunk(worldState.chunks[i], i - 1);
    }
    worldState.frontChunkIdx = CHUNK_COUNT - 2;

    simRef.current.spawnRipple = (x, z, strength) => {
      const idx = worldState.rippleWriteIdx;
      resources.rippleUniformData[idx].set(x, z, simRef.current.totalTime, strength);
      worldState.rippleWriteIdx = (idx + 1) % MAX_RIPPLES;
    };

    simRef.current.resetWorld = () => {
      for (let i = 0; i < CHUNK_COUNT; i++) {
        populateChunk(worldState.chunks[i], i - 1);
      }
      worldState.frontChunkIdx = CHUNK_COUNT - 2;
    };

    return () => {
      for (const orb of worldState.activeOrbs) wg?.remove(orb.group);
      worldState.activeOrbs.length = 0;
    };
  }, [scene, resources, worldState, simRef]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    const t = sim.totalTime;
    const atmo = resources.currentAtmo;
    const targetP = TOD_PRESETS[sim.todIndex];
    const lerpRate = 1.0 - Math.exp(-dt * 2.4);

    atmo.sunDir.lerp(targetP.sunDir, lerpRate).normalize();
    atmo.sunColor.lerp(targetP.sunColor, lerpRate);
    atmo.sunIntensity = THREE.MathUtils.lerp(atmo.sunIntensity, targetP.sunIntensity, lerpRate);
    atmo.hemiSky.lerp(targetP.hemiSky, lerpRate);
    atmo.hemiGround.lerp(targetP.hemiGround, lerpRate);
    atmo.hemiIntensity = THREE.MathUtils.lerp(atmo.hemiIntensity, targetP.hemiIntensity, lerpRate);
    atmo.skyZenith.lerp(targetP.skyZenith, lerpRate);
    atmo.skyHorizon.lerp(targetP.skyHorizon, lerpRate);
    atmo.sunGlow.lerp(targetP.sunGlow, lerpRate);
    atmo.fogColor.lerp(targetP.fogColor, lerpRate);
    atmo.fogDensity = THREE.MathUtils.lerp(atmo.fogDensity, targetP.fogDensity, lerpRate);
    atmo.waterDeep.lerp(targetP.waterDeep, lerpRate);
    atmo.waterShallow.lerp(targetP.waterShallow, lerpRate);
    atmo.lanternIntensity = THREE.MathUtils.lerp(atmo.lanternIntensity, targetP.lanternIntensity, lerpRate);
    atmo.fireflyAlpha = THREE.MathUtils.lerp(atmo.fireflyAlpha, targetP.fireflyAlpha, lerpRate);
    atmo.exposure = THREE.MathUtils.lerp(atmo.exposure, targetP.exposure, lerpRate);
    atmo.nightFactor = THREE.MathUtils.lerp(atmo.nightFactor, targetP.nightFactor, lerpRate);

    sim.lanternIntensity = atmo.lanternIntensity;
    gl.toneMappingExposure = atmo.exposure;
    if (scene.fog) {
      scene.fog.color.copy(atmo.fogColor);
      scene.fog.density = atmo.fogDensity;
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(atmo.hemiSky);
      hemiLightRef.current.groundColor.copy(atmo.hemiGround);
      hemiLightRef.current.intensity = atmo.hemiIntensity;
    }
    const activeTarget = getActiveTarget(sim);

    if (sunLightRef.current) {
      sunLightRef.current.color.copy(atmo.sunColor);
      sunLightRef.current.intensity = atmo.sunIntensity;
      sunLightRef.current.position.set(
        activeTarget.x + atmo.sunDir.x * 110,
        atmo.sunDir.y * 110,
        activeTarget.z + atmo.sunDir.z * 110
      );
      sunLightRef.current.target.position.set(activeTarget.x, 0, activeTarget.z - 12);
      sunLightRef.current.target.updateMatrixWorld();
    }

    resources.skyUniforms.uTime.value = t;
    resources.skyUniforms.uNightFactor.value = atmo.nightFactor;
    resources.waterUniforms.uTime.value = t;
    resources.waterUniforms.uBoatPos.value.set(sim.boat.x, 0, sim.boat.z);
    resources.waterUniforms.uBoatForward.value.set(
      -Math.sin(sim.boat.yaw),
      -Math.cos(sim.boat.yaw)
    );
    resources.waterUniforms.uBoatSpeed.value = Math.abs(sim.boat.speed);
    resources.windUniforms.uTime.value = t;
    resources.moteMat.opacity = atmo.fireflyAlpha;

    if (skyDomeRef.current) skyDomeRef.current.position.set(activeTarget.x, 0, activeTarget.z);
    if (waterMeshRef.current) {
      const gx = WATER_W / WATER_SEG_X;
      const gz = WATER_L / WATER_SEG_Z;
      waterMeshRef.current.position.x = Math.round(activeTarget.x / gx) * gx;
      waterMeshRef.current.position.z = Math.round((activeTarget.z - 60) / gz) * gz;
    }

    // Stream chunks bidirectionally around active target
    const activeChunkIdx = Math.floor(-activeTarget.z / CHUNK_LEN);
    const minChunk = activeChunkIdx - 2;
    const maxChunk = minChunk + CHUNK_COUNT - 1;
    const present = new Set();
    const stale = [];
    for (let i = 0; i < worldState.chunks.length; i++) {
      const c = worldState.chunks[i];
      if (c.chunkIdx >= minChunk && c.chunkIdx <= maxChunk) {
        present.add(c.chunkIdx);
      } else {
        stale.push(c);
      }
    }
    if (stale.length > 0) {
      let sIdx = 0;
      for (let idx = minChunk; idx <= maxChunk && sIdx < stale.length; idx++) {
        if (!present.has(idx)) {
          populateChunk(stale[sIdx++], idx);
        }
      }
      worldState.frontChunkIdx = maxChunk;
    }

    // Fireflies / sun motes
    const mAttr = resources.moteGeo.attributes.position;
    for (let i = 0; i < MOTE_COUNT; i++) {
      const ms = resources.moteSeeds[i];
      const mz = activeTarget.z + ms.dz;
      mAttr.setXYZ(
        i,
        riverCenterX(mz) + ms.dx + Math.sin(t * 0.7 + ms.phase) * 1.8,
        ms.y + Math.sin(t * 1.3 + ms.phase) * 0.65,
        mz
      );
    }
    mAttr.needsUpdate = true;

    // Falling Snow Particles in Snow Biome
    const snowFactor = getSnowFactor(activeTarget.z);
    resources.snowMat.opacity = snowFactor * 0.72;
    if (snowFactor > 0.02) {
      const sAttr = resources.snowGeo.attributes.position;
      for (let i = 0; i < SNOW_COUNT; i++) {
        const ss = resources.snowSeeds[i];
        ss.y -= ss.speed * dt;
        if (ss.y < 0) ss.y = 24;
        sAttr.setXYZ(
          i,
          activeTarget.x + ss.dx + Math.sin(t * 1.1 + ss.phase) * 2.2,
          (activeTarget.y || 0) - 4 + ss.y,
          activeTarget.z + ss.dz + Math.cos(t * 0.9 + ss.phase) * 1.8
        );
      }
      sAttr.needsUpdate = true;
    }

    // Collect Spirit Orbs
    for (let i = worldState.activeOrbs.length - 1; i >= 0; i--) {
      const o = worldState.activeOrbs[i];
      o.group.position.y = o.baseY + Math.sin(t * 2.8 + o.phase) * 0.32;
      o.group.rotation.y += dt * 1.8;
      o.halo.rotation.x += dt * 2.2;
      const dx = o.group.position.x - activeTarget.x;
      const dz = o.group.position.z - activeTarget.z;
      if (!sim.stats.isDying && !sim.stats.isGameOver && dx * dx + dz * dz < 9.5) {
        sim.stats.orbs += 1;
        sim.stats.hp = Math.min(sim.stats.maxHp, sim.stats.hp + 20);
        sim.stats.ammo = Math.min(sim.stats.maxAmmo, sim.stats.ammo + 3);
        sim.boat.windEnergy = Math.min(1.0, sim.boat.windEnergy + 0.35);
        sim.stats.score += 100;
        sim.spawnRipple(o.group.position.x, o.group.position.z, 1.5);
        for (let p = 0; p < 18; p++) {
          sim.emitParticle(
            o.group.position.x,
            o.group.position.y,
            o.group.position.z,
            (Math.random() - 0.5) * 6,
            Math.random() * 5,
            (Math.random() - 0.5) * 6,
            0.4,
            0.85,
            1.0,
            0.55,
            2.0
          );
        }
        soundEngine.playChime(587.33);
        notify('Spirit Orb! +20 Hull & +3 Missiles');
        worldGroupRef.current?.remove(o.group);
        worldState.activeOrbs.splice(i, 1);
        syncHud();
      }
    }
  });

  return (
    <group ref={worldGroupRef}>
      <hemisphereLight ref={hemiLightRef} args={[0x9be0ff, 0x3a5a40, 0.92]} />
      <directionalLight
        ref={sunLightRef}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={5}
        shadow-camera-far={260}
        shadow-camera-left={-85}
        shadow-camera-right={85}
        shadow-camera-top={85}
        shadow-camera-bottom={-85}
        shadow-bias={-0.0005}
      />
      <mesh ref={skyDomeRef} material={resources.skyMat}>
        <sphereGeometry args={[520, 32, 24]} />
      </mesh>
      <mesh ref={waterMeshRef} geometry={resources.waterGeo} material={resources.waterMat} />
      <points geometry={resources.moteGeo} material={resources.moteMat} frustumCulled={false} />
      <points geometry={resources.snowGeo} material={resources.snowMat} frustumCulled={false} />

      {/* Snowy Riverbank Outpost Docks */}
      {SNOW_OUTPOST_ZS.map((oz, idx) => {
        const ox = riverCenterX(oz) + riverHalfWidth(oz) + 3.2;
        const oy = terrainHeight(ox, oz);
        return (
          <group key={`outpost-${idx}`} position={[ox, oy, oz]}>
            <mesh position={[0, 0.08, 0]} material={resources.dockPostMat} receiveShadow castShadow>
              <boxGeometry args={[7.0, 0.22, 6.4]} />
            </mesh>
            <mesh position={[-3.2, 1.35, -2.8]} material={resources.dockPostMat} castShadow>
              <cylinderGeometry args={[0.07, 0.09, 2.6, 8]} />
            </mesh>
            <mesh position={[-3.2, 2.7, -2.8]}>
              <sphereGeometry args={[0.2, 10, 10]} />
              <meshBasicMaterial color={0x7dd3fc} />
            </mesh>
            <pointLight position={[-3.2, 2.7, -2.8]} color={0x38bdf8} intensity={1.8} distance={22} decay={1.8} />
          </group>
        );
      })}

      {/* Wooden Mooring Dock on Right Riverbank (z = 0) */}
      <group position={[(DOCK_MIN_X + DOCK_MAX_X) * 0.5, 0, DOCK_Z]}>
        {/* Main planked deck */}
        {Array.from({ length: 10 }).map((_, idx) => {
          const width = DOCK_MAX_X - DOCK_MIN_X;
          const pz = -DOCK_HALF_W + 0.2 + idx * ((DOCK_HALF_W * 2 - 0.4) / 9);
          return (
            <mesh
              key={idx}
              position={[0, DOCK_Y - 0.06, pz]}
              material={resources.dockWoodMat}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[width, 0.12, 0.36]} />
            </mesh>
          );
        })}
        {/* Stringers underneath */}
        {[-1.5, 0, 1.5].map((sz, idx) => (
          <mesh
            key={`str-${idx}`}
            position={[0, DOCK_Y - 0.18, sz]}
            material={resources.dockPostMat}
            castShadow
          >
            <boxGeometry args={[DOCK_MAX_X - DOCK_MIN_X - 0.1, 0.14, 0.16]} />
          </mesh>
        ))}
        {/* Pilings & Mooring Bollards */}
        {[
          [-(DOCK_MAX_X - DOCK_MIN_X) * 0.45, -DOCK_HALF_W + 0.22],
          [-(DOCK_MAX_X - DOCK_MIN_X) * 0.45, DOCK_HALF_W - 0.22],
          [0, -DOCK_HALF_W + 0.22],
          [0, DOCK_HALF_W - 0.22],
          [(DOCK_MAX_X - DOCK_MIN_X) * 0.42, -DOCK_HALF_W + 0.22],
          [(DOCK_MAX_X - DOCK_MIN_X) * 0.42, DOCK_HALF_W - 0.22],
        ].map(([px, pz], idx) => (
          <group key={`pil-${idx}`} position={[px, 0, pz]}>
            <mesh position={[0, -0.1, 0]} material={resources.dockPostMat} castShadow>
              <cylinderGeometry args={[0.13, 0.15, 2.5, 8]} />
            </mesh>
            {idx < 2 && (
              <mesh position={[0, DOCK_Y + 0.45, 0]} material={resources.dockBrassMat}>
                <cylinderGeometry args={[0.15, 0.13, 0.08, 8]} />
              </mesh>
            )}
          </group>
        ))}
        {/* Dock Side Railings */}
        {[-DOCK_HALF_W + 0.14, DOCK_HALF_W - 0.14].map((rz, rIdx) => {
          const dockLen = DOCK_MAX_X - DOCK_MIN_X;
          return (
            <group key={`rail-${rIdx}`} position={[0, DOCK_Y, rz]}>
              {/* Top & Mid horizontal rails */}
              <mesh position={[0, 0.72, 0]} material={resources.dockWoodMat} castShadow>
                <boxGeometry args={[dockLen - 0.2, 0.08, 0.08]} />
              </mesh>
              <mesh position={[0, 0.38, 0]} material={resources.dockPostMat} castShadow>
                <boxGeometry args={[dockLen - 0.2, 0.06, 0.06]} />
              </mesh>
              {/* Railing vertical posts */}
              {[-dockLen * 0.45, 0, dockLen * 0.42].map((px, pIdx) => (
                <mesh key={`rp-${pIdx}`} position={[px, 0.38, 0]} material={resources.dockPostMat} castShadow>
                  <boxGeometry args={[0.09, 0.76, 0.09]} />
                </mesh>
              ))}
            </group>
          );
        })}
        {/* Dock Lantern Post */}
        <group position={[-(DOCK_MAX_X - DOCK_MIN_X) * 0.45, DOCK_Y, -DOCK_HALF_W + 0.22]}>
          <mesh position={[0, 1.3, 0]} material={resources.dockPostMat} castShadow>
            <cylinderGeometry args={[0.05, 0.07, 1.8, 8]} />
          </mesh>
          <mesh position={[0, 2.22, 0]}>
            <cylinderGeometry args={[0.12, 0.1, 0.22, 8]} />
            <meshBasicMaterial color={0xffe082} />
          </mesh>
          <mesh position={[0, 2.36, 0]} material={resources.dockBrassMat}>
            <coneGeometry args={[0.17, 0.14, 8]} />
          </mesh>
          <pointLight position={[0, 2.2, 0]} color={0xffb84d} intensity={1.1} distance={18} decay={1.8} />
        </group>
      </group>
    </group>
  );
}
