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

export const CONTROL_MODES = {
  ON_FOOT: 'ON_FOOT',
  DRIVING_BIKE: 'DRIVING_BIKE',
  DRIVING_CAR: 'DRIVING_CAR',
  SAILING: 'SAILING',
};

export const MODE_LABELS = {
  ON_FOOT: 'ON FOOT',
  DRIVING_BIKE: 'ON BIKE',
  DRIVING_CAR: 'SNOW CAR',
  SAILING: 'SAILING',
};

export const SHORE_X0 = riverCenterX(0) + riverHalfWidth(0);
export const DOCK_Z = 0;
export const DOCK_HALF_W = 2.0;
export const DOCK_MIN_X = SHORE_X0 - 1.15;
export const DOCK_MAX_X = SHORE_X0 + 2.3;
export const DOCK_Y = 0.74;

export const SNOW_OUTPOST_ZS = [-245, -980];

export const BRIDGE_Z = -92;
export const BRIDGE_HALF_W = 2.35;
export const BRIDGE_CX = riverCenterX(BRIDGE_Z);
export const BRIDGE_HW = riverHalfWidth(BRIDGE_Z);
export const BRIDGE_SPAN_HALF = BRIDGE_HW + 10.5;
export const BRIDGE_DECK_Y = 7.6;

export function isOnBridge(x, z) {
  return (
    Math.abs(x - BRIDGE_CX) <= BRIDGE_SPAN_HALF &&
    Math.abs(z - BRIDGE_Z) <= BRIDGE_HALF_W
  );
}

export function getBridgeSurfaceY(x) {
  const distFromCenter = Math.abs(x - BRIDGE_CX);
  if (distFromCenter <= BRIDGE_HW + 1.0) {
    return BRIDGE_DECK_Y;
  }
  const t = Math.max(0, Math.min(1, (distFromCenter - (BRIDGE_HW + 1.0)) / 9.5));
  const endX = BRIDGE_CX + (x >= BRIDGE_CX ? 1 : -1) * BRIDGE_SPAN_HALF;
  const endGround = terrainHeight(endX, BRIDGE_Z);
  return BRIDGE_DECK_Y * (1 - t) + endGround * t;
}

export function getSnowFactor(z) {
  if (z > -140) return 0;
  const cycle = ((-z - 140) % 740 + 740) % 740;
  if (cycle < 90) return smoothstep(0, 90, cycle);
  if (cycle < 410) return 1.0;
  if (cycle < 500) return 1.0 - smoothstep(410, 500, cycle);
  return 0;
}

export const CAR_SPAWNS = [
  { z: -7.4, bankOffset: 5.4 },
  { z: -245, bankOffset: 5.5 },
  { z: -980, bankOffset: 5.5 },
].map(({ z, bankOffset }) => {
  const x = riverCenterX(z) + riverHalfWidth(z) + bankOffset;
  return {
    x,
    y: terrainHeight(x, z),
    z,
    yaw: riverTangentAngle(z),
  };
});

export function isOnDock(x, z) {
  return (
    x >= DOCK_MIN_X &&
    x <= DOCK_MAX_X &&
    Math.abs(z - DOCK_Z) <= DOCK_HALF_W
  );
}

export function getGroundHeight(x, z) {
  let th = terrainHeight(x, z);
  if (isOnDock(x, z)) {
    th = Math.max(th, DOCK_Y);
  }
  if (isOnBridge(x, z)) {
    th = Math.max(th, getBridgeSurfaceY(x));
  }
  for (let i = 0; i < SNOW_OUTPOST_ZS.length; i++) {
    const oz = SNOW_OUTPOST_ZS[i];
    const ox = riverCenterX(oz) + riverHalfWidth(oz) + 3.2;
    if (Math.abs(x - ox) <= 3.5 && Math.abs(z - oz) <= 3.2) {
      const oy = terrainHeight(ox, oz) + 0.19;
      if (oy > th) th = oy;
    }
  }
  return th;
}

export function isWalkable(x, z) {
  if (isOnDock(x, z) || isOnBridge(x, z)) return true;
  const cx = riverCenterX(z);
  const hw = riverHalfWidth(z);
  const d = Math.abs(x - cx) - hw;
  return d >= 0.35 && Math.abs(x - cx) <= 185;
}

export function pushOutCircle(px, pz, radius, cx, cz, cRadius) {
  const dx = px - cx;
  const dz = pz - cz;
  const minDist = radius + cRadius;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minDist * minDist) return [px, pz];
  if (dSq < 1e-6) return [px + minDist, pz];
  const d = Math.sqrt(dSq);
  const push = minDist - d;
  return [px + (dx / d) * push, pz + (dz / d) * push];
}

function pushOutSegment(px, pz, radius, ax, az, bx, bz, halfThick) {
  const abx = bx - ax;
  const abz = bz - az;
  const abLenSq = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / abLenSq));
  const closestX = ax + abx * t;
  const closestZ = az + abz * t;
  return pushOutCircle(px, pz, radius, closestX, closestZ, halfThick);
}

export function pushOutOBB(px, pz, radius, cx, cz, yaw, halfW, halfD) {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const dx = px - cx;
  const dz = pz - cz;
  // Local coordinates of box aligned with yaw
  const lx = dx * cosY - dz * sinY;
  const lz = dx * sinY + dz * cosY;

  const clx = Math.max(-halfW, Math.min(halfW, lx));
  const clz = Math.max(-halfD, Math.min(halfD, lz));

  let diffX = lx - clx;
  let diffZ = lz - clz;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) return [px, pz];

  let pushLX = 0;
  let pushLZ = 0;
  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    pushLX = (diffX / dist) * push;
    pushLZ = (diffZ / dist) * push;
  } else {
    // Center is inside box: push out along nearest face
    const penX = halfW - Math.abs(lx);
    const penZ = halfD - Math.abs(lz);
    if (penX < penZ) {
      pushLX = (lx >= 0 ? 1 : -1) * (penX + radius);
    } else {
      pushLZ = (lz >= 0 ? 1 : -1) * (penZ + radius);
    }
  }

  const worldPushX = pushLX * cosY + pushLZ * sinY;
  const worldPushZ = -pushLX * sinY + pushLZ * cosY;
  return [px + worldPushX, pz + worldPushZ];
}

export function resolveLandCollisions(x, z, radius, sim, options = {}) {
  let rx = x;
  let rz = z;
  const {
    ignoreBike = false,
    ignoreCarIdx = -1,
    ignoreDockRailings = false,
    playerY = 0,
  } = options;

  // 1. Trees, land rocks, and ice crystals from active chunks
  const onBridgeDeck = isOnBridge(rx, rz) && playerY >= terrainHeight(rx, rz) + 0.6;
  const colliders = sim?.landColliders;
  if (colliders && !onBridgeDeck) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (Math.abs(rx - c.x) > 4.5 || Math.abs(rz - c.z) > 4.5) continue;
      [rx, rz] = pushOutCircle(rx, rz, radius, c.x, c.z, c.radius);
    }
  }

  // 1b. Village buildings, market stalls, gate towers & camp props
  const buildings = sim?.buildingColliders;
  if (buildings && !onBridgeDeck) {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (Math.abs(rx - b.x) > 8.5 || Math.abs(rz - b.z) > 8.5) continue;
      if (b.shape === 'circle') {
        [rx, rz] = pushOutCircle(rx, rz, radius, b.x, b.z, b.radius);
      } else {
        [rx, rz] = pushOutOBB(rx, rz, radius, b.x, b.z, b.yaw || 0, b.halfW, b.halfD);
      }
    }
  }

  // 1c. Grand Bridge side railings (keep walkers safely on deck over water)
  if (onBridgeDeck) {
    const railTop = BRIDGE_Z - BRIDGE_HALF_W + 0.16;
    const railBot = BRIDGE_Z + BRIDGE_HALF_W - 0.16;
    [rx, rz] = pushOutSegment(rx, rz, radius, BRIDGE_CX - BRIDGE_SPAN_HALF, railTop, BRIDGE_CX + BRIDGE_SPAN_HALF, railTop, 0.14);
    [rx, rz] = pushOutSegment(rx, rz, radius, BRIDGE_CX - BRIDGE_SPAN_HALF, railBot, BRIDGE_CX + BRIDGE_SPAN_HALF, railBot, 0.14);
  }

  // 2. Wooden dock railings & lantern post (allow jumping over railings if high enough)
  if (!ignoreDockRailings && playerY < DOCK_Y + 0.92) {
    const railZTop = DOCK_Z - DOCK_HALF_W + 0.14;
    const railZBot = DOCK_Z + DOCK_HALF_W - 0.14;
    [rx, rz] = pushOutSegment(rx, rz, radius, DOCK_MIN_X + 0.12, railZTop, DOCK_MAX_X - 0.12, railZTop, 0.12);
    [rx, rz] = pushOutSegment(rx, rz, radius, DOCK_MIN_X + 0.12, railZBot, DOCK_MAX_X - 0.12, railZBot, 0.12);
    // Lantern post at front-left corner of dock
    const lanternX = DOCK_MIN_X + (DOCK_MAX_X - DOCK_MIN_X) * 0.05;
    [rx, rz] = pushOutCircle(rx, rz, radius, lanternX, railZTop, 0.18);
  }

  // 3. Snow outpost lantern posts
  for (let i = 0; i < SNOW_OUTPOST_ZS.length; i++) {
    const oz = SNOW_OUTPOST_ZS[i];
    const ox = riverCenterX(oz) + riverHalfWidth(oz) + 3.2;
    if (Math.abs(rz - oz) < 8) {
      [rx, rz] = pushOutCircle(rx, rz, radius, ox - 3.2, oz - 2.8, 0.22);
    }
  }

  // 4. Parked Motorbike
  if (!ignoreBike && sim?.bike) {
    [rx, rz] = pushOutOBB(rx, rz, radius, sim.bike.x, sim.bike.z, sim.bike.yaw, 0.42, 0.98);
  }

  // 5. Parked 4x4 Snow Cars
  if (sim?.cars) {
    for (let i = 0; i < sim.cars.length; i++) {
      if (i === ignoreCarIdx) continue;
      const car = sim.cars[i];
      if (Math.abs(rx - car.x) > 5.5 || Math.abs(rz - car.z) > 5.5) continue;
      [rx, rz] = pushOutOBB(rx, rz, radius, car.x, car.z, car.yaw, 1.08, 1.9);
    }
  }

  // 6. Moored Warship hull (when on foot / vehicles)
  if (sim?.boat) {
    const b = sim.boat;
    if (Math.abs(rx - b.x) < 6.5 && Math.abs(rz - b.z) < 6.5) {
      [rx, rz] = pushOutOBB(rx, rz, radius, b.x, b.z, b.yaw, 1.25, 2.85);
    }
  }

  return [rx, rz];
}

export function getActiveTarget(sim) {
  if (sim.controlMode === CONTROL_MODES.DRIVING_BIKE) return sim.bike;
  if (sim.controlMode === CONTROL_MODES.DRIVING_CAR) {
    return sim.cars[sim.activeCarIndex] || sim.cars[0];
  }
  if (sim.controlMode === CONTROL_MODES.SAILING) return sim.boat;
  return sim.player;
}

export function getControlAxes(sim) {
  const k = sim.keys || {};
  const t = sim.touch || {};

  const kbForward = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
  const kbRight = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);

  let touchForward = t.joyY || 0;
  if (t.gas) touchForward = Math.max(touchForward, 1);
  if (t.brake) touchForward = Math.min(touchForward, -1);

  let touchRight = t.joyX || 0;
  if (t.right) touchRight = Math.max(touchRight, 1);
  if (t.left) touchRight = Math.min(touchRight, -1);

  const forward = THREE.MathUtils.clamp(kbForward + touchForward, -1, 1);
  const right = THREE.MathUtils.clamp(kbRight + touchRight, -1, 1);
  const steerLeft = -right;
  const boost = !!(k.Space || k.ShiftLeft || k.ShiftRight || t.boost);
  const sprint = !!(k.ShiftLeft || k.ShiftRight || t.boost);
  const jump = !!(k.Space || t.jump);

  return { forward, right, steerLeft, boost, sprint, jump };
}

export function getInteractionPrompt(sim) {
  const mode = sim.controlMode;
  if (mode === CONTROL_MODES.ON_FOOT) {
    const distBoat = Math.hypot(sim.player.x - sim.boat.x, sim.player.z - sim.boat.z);
    const distBike = Math.hypot(sim.player.x - sim.bike.x, sim.player.z - sim.bike.z);

    let nearestCarIdx = -1;
    let distCar = Infinity;
    if (sim.cars) {
      for (let i = 0; i < sim.cars.length; i++) {
        const d = Math.hypot(sim.player.x - sim.cars[i].x, sim.player.z - sim.cars[i].z);
        if (d < distCar) {
          distCar = d;
          nearestCarIdx = i;
        }
      }
    }

    let nearestMerchant = null;
    let distMerchant = Infinity;
    if (sim.npcs) {
      for (let i = 0; i < sim.npcs.length; i++) {
        const n = sim.npcs[i];
        if (n.role !== 'merchant' || !n.alive) continue;
        const d = Math.hypot(sim.player.x - n.x, sim.player.z - n.z);
        if (d < distMerchant) {
          distMerchant = d;
          nearestMerchant = n;
        }
      }
    }

    const candidates = [];
    if (nearestMerchant && distMerchant <= 3.8) {
      const isNight = (TOD_PRESETS[sim.todIndex]?.nightFactor || 0) > 0.6;
      candidates.push({
        dist: distMerchant,
        merchantId: nearestMerchant.id,
        action: 'TRADE_MERCHANT',
        prompt: isNight
          ? `Press [E] ${nearestMerchant.name} (Shop Closed at Night)`
          : `Press [E] Trade with ${nearestMerchant.name}`,
      });
    }
    if (distBoat <= 4.0) {
      candidates.push({ dist: distBoat, action: 'BOARD_SHIP', prompt: 'Press [E] to Board Ship' });
    }
    if (distBike <= 3.5) {
      candidates.push({ dist: distBike, action: 'RIDE_BIKE', prompt: 'Press [E] to Ride Bike' });
    }
    if (distCar <= 4.2 && nearestCarIdx >= 0) {
      candidates.push({
        dist: distCar,
        carIndex: nearestCarIdx,
        action: 'DRIVE_CAR',
        prompt: 'Press [E] to Drive Snow Car',
      });
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      return candidates[0];
    }
    return { action: null, prompt: '' };
  }

  if (mode === CONTROL_MODES.DRIVING_BIKE) {
    return { action: 'DISMOUNT_BIKE', prompt: 'Press [E] to Dismount Bike' };
  }

  if (mode === CONTROL_MODES.DRIVING_CAR) {
    return { action: 'EXIT_CAR', prompt: 'Press [E] to Exit Car' };
  }

  if (mode === CONTROL_MODES.SAILING) {
    const cx = riverCenterX(sim.boat.z);
    const hw = riverHalfWidth(sim.boat.z);
    const distToLand = hw - Math.abs(sim.boat.x - cx);
    const distToDock = Math.hypot(sim.boat.x - (DOCK_MIN_X + 0.4), sim.boat.z - DOCK_Z);
    if (distToLand <= 5.0 || distToDock <= 4.5) {
      return { action: 'DISEMBARK', prompt: 'Press [E] to Disembark' };
    }
  }
  return { action: null, prompt: '' };
}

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
