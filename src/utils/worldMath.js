import * as THREE from 'three';

export function riverCenterX(z) {
  return (
    Math.sin(z * 0.011) * 26.0 +
    Math.sin(z * 0.0043 + 1.2) * 34.0 +
    Math.cos(z * 0.023) * 8.0
  );
}

export function riverHalfWidth(z) {
  return 13.0 + Math.sin(z * 0.017 + 0.5) * 3.4 + Math.cos(z * 0.007) * 2.2;
}

export function riverTangentAngle(z) {
  const eps = 0.5;
  const dx = riverCenterX(z - eps) - riverCenterX(z + eps);
  return Math.atan2(dx, -2.0 * eps);
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x, z) {
  const cx = riverCenterX(z);
  const hw = riverHalfWidth(z);
  const d = Math.abs(x - cx) - hw;
  if (d < 0.0) {
    return Math.max(-3.6, d * 0.42);
  }
  const bankRise = smoothstep(0.0, 5.5, d) * 2.1;
  const hillMask = smoothstep(4.0, 48.0, d);
  const fbm =
    Math.sin(x * 0.038 + z * 0.027) * 4.2 +
    Math.cos(x * 0.021 - z * 0.034 + 1.1) * 5.0 +
    Math.sin(x * 0.085 + z * 0.072) * 1.4 +
    Math.cos(x * 0.14 - z * 0.11) * 0.55;
  const distantMountains =
    smoothstep(55.0, 135.0, d) *
    (13.0 + Math.sin(z * 0.025 + x * 0.02) * 8.0);
  return bankRise + hillMask * (6.2 + fbm) + distantMountains;
}

export function sampleWaterHeight(x, z, t) {
  return (
    Math.sin(x * 0.28 + t * 1.65 + z * 0.12) * 0.09 +
    Math.cos(z * 0.34 - t * 1.35 + x * 0.16) * 0.075 +
    Math.sin((x + z) * 0.65 + t * 2.4) * 0.032
  );
}

export function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CAM_MODES = ['Adventure Chase', 'Dragon Lock-On', 'Deck View'];
export const CAM_SHORT = ['Chase', 'Dragon Cam', 'Deck'];

export const TOD_PRESETS = [
  {
    name: 'Sunlit',
    sunDir: new THREE.Vector3(0.38, 0.3, -0.87).normalize(),
    sunColor: new THREE.Color(0xfff1d4),
    sunIntensity: 2.45,
    hemiSky: new THREE.Color(0x9be0ff),
    hemiGround: new THREE.Color(0x3a5a40),
    hemiIntensity: 0.92,
    skyZenith: new THREE.Color(0x1f6feb),
    skyHorizon: new THREE.Color(0xbce8ff),
    sunGlow: new THREE.Color(0xffe6a3),
    fogColor: new THREE.Color(0xa6dcf7),
    fogDensity: 0.0046,
    waterDeep: new THREE.Color(0x04395e),
    waterShallow: new THREE.Color(0x14b8a6),
    lanternIntensity: 0.5,
    fireflyAlpha: 0.16,
    exposure: 1.14,
    nightFactor: 0.0,
  },
  {
    name: 'Sunset',
    sunDir: new THREE.Vector3(-0.55, 0.2, -0.81).normalize(),
    sunColor: new THREE.Color(0xff9442),
    sunIntensity: 2.65,
    hemiSky: new THREE.Color(0xffbe88),
    hemiGround: new THREE.Color(0x432b24),
    hemiIntensity: 0.86,
    skyZenith: new THREE.Color(0x2d336b),
    skyHorizon: new THREE.Color(0xff9b6a),
    sunGlow: new THREE.Color(0xffd07b),
    fogColor: new THREE.Color(0xf4a17a),
    fogDensity: 0.0048,
    waterDeep: new THREE.Color(0x0f2b46),
    waterShallow: new THREE.Color(0x287b88),
    lanternIntensity: 1.8,
    fireflyAlpha: 0.55,
    exposure: 1.18,
    nightFactor: 0.15,
  },
  {
    name: 'Night',
    sunDir: new THREE.Vector3(-0.32, 0.52, -0.79).normalize(),
    sunColor: new THREE.Color(0x9ec5ff),
    sunIntensity: 1.05,
    hemiSky: new THREE.Color(0x28406b),
    hemiGround: new THREE.Color(0x0c1922),
    hemiIntensity: 0.65,
    skyZenith: new THREE.Color(0x050b1a),
    skyHorizon: new THREE.Color(0x1b3358),
    sunGlow: new THREE.Color(0xcfe4ff),
    fogColor: new THREE.Color(0x11223d),
    fogDensity: 0.0044,
    waterDeep: new THREE.Color(0x021224),
    waterShallow: new THREE.Color(0x0d4f6b),
    lanternIntensity: 3.6,
    fireflyAlpha: 1.0,
    exposure: 1.12,
    nightFactor: 1.0,
  },
];
