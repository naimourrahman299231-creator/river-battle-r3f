import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CONTROL_MODES,
  getControlAxes,
  resolveLandCollisions,
  riverCenterX,
  riverHalfWidth,
  riverTangentAngle,
  terrainHeight,
} from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const EXHAUST_MAX = 96;
const WHEEL_RADIUS = 0.36;

export const BIKE_SPAWN_Z = 4.6;
export const BIKE_SPAWN_X = riverCenterX(BIKE_SPAWN_Z) + riverHalfWidth(BIKE_SPAWN_Z) + 4.4;

function WheelMesh({ wheelRef, mats }) {
  return (
    <group ref={wheelRef}>
      {/* Knobby Tire */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={mats.tire} castShadow>
        <torusGeometry args={[0.27, 0.095, 10, 20]} />
      </mesh>
      {/* Rim */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={mats.rim}>
        <torusGeometry args={[0.19, 0.025, 6, 16]} />
      </mesh>
      {/* Hub */}
      <mesh rotation={[0, 0, Math.PI / 2]} material={mats.chrome}>
        <cylinderGeometry args={[0.06, 0.06, 0.14, 10]} />
      </mesh>
      {/* Spokes */}
      {[0, 1, 2, 3].map((idx) => (
        <mesh key={idx} rotation={[(idx * Math.PI) / 4, 0, 0]} material={mats.chrome}>
          <boxGeometry args={[0.02, 0.38, 0.02]} />
        </mesh>
      ))}
    </group>
  );
}

export default function Bike({ simRef }) {
  const bikeRef = useRef();
  const steerGroupRef = useRef();
  const frontWheelRef = useRef();
  const rearWheelRef = useRef();
  const exhaustTipRef = useRef();
  const headlightRef = useRef();

  const exhaustTimerRef = useRef(0);
  const exhaustCursorRef = useRef(0);
  const tmpExhaustPos = useMemo(() => new THREE.Vector3(), []);

  const assets = useMemo(() => {
    const softTex = createSoftParticleTexture();
    const pos = new Float32Array(EXHAUST_MAX * 3);
    const col = new Float32Array(EXHAUST_MAX * 3);
    const vel = Array.from({ length: EXHAUST_MAX }, () => new THREE.Vector3());
    const life = new Float32Array(EXHAUST_MAX);
    const maxLife = new Float32Array(EXHAUST_MAX);
    for (let i = 0; i < EXHAUST_MAX; i++) pos[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      map: softTex,
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    const mats = {
      frame: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.4 }),
      body: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.18 }),
      accent: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.15 }),
      seat: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2 }),
      engine: new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.35 }),
      spring: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.4, roughness: 0.35 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    };

    return { pos, col, vel, life, maxLife, geo, mat, mats };
  }, []);

  useEffect(() => {
    simRef.current.bikeRef = bikeRef;
  }, [simRef]);

  const emitExhaust = (x, y, z, vx, vy, vz, r, g, b, maxL) => {
    const idx = exhaustCursorRef.current;
    exhaustCursorRef.current = (idx + 1) % EXHAUST_MAX;
    assets.pos[idx * 3] = x;
    assets.pos[idx * 3 + 1] = y;
    assets.pos[idx * 3 + 2] = z;
    assets.col[idx * 3] = r;
    assets.col[idx * 3 + 1] = g;
    assets.col[idx * 3 + 2] = b;
    assets.vel[idx].set(vx, vy, vz);
    assets.life[idx] = maxL;
    assets.maxLife[idx] = maxL;
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;
    const bk = sim.bike;
    const grp = bikeRef.current;
    if (!grp) return;

    const isDriving = sim.controlMode === CONTROL_MODES.DRIVING_BIKE;
    const canControl = sim.started && isDriving && !sim.stats.isGameOver && !sim.stats.isDying;

    let throttle = 0;
    let steerInput = 0;
    let boosting = false;

    if (canControl) {
      const axes = getControlAxes(sim);
      throttle = axes.forward;
      steerInput = axes.steerLeft;
      boosting = axes.sprint && throttle > 0.05;
    }

    // Acceleration, braking & coasting physics
    const maxFwd = boosting ? 36.0 : 22.5 * Math.max(0.35, Math.abs(throttle));
    const maxRev = -8.0;
    if (throttle > 0.05) {
      const accel = (boosting ? 32.0 : 20.0) * throttle;
      bk.speed = Math.min(maxFwd, bk.speed + accel * dt);
      if (!boosting && bk.speed > maxFwd) {
        bk.speed = THREE.MathUtils.lerp(bk.speed, maxFwd, 1 - Math.exp(-dt * 4));
      }
    } else if (throttle < -0.05) {
      const decel = (bk.speed > 0.5 ? 36.0 : 14.0) * -throttle;
      bk.speed = Math.max(maxRev, bk.speed - decel * dt);
    } else {
      const drag = isDriving ? 1.85 : 5.2;
      bk.speed *= Math.exp(-dt * drag);
      if (Math.abs(bk.speed) < 0.05) bk.speed = 0;
    }

    // Steering & lean physics
    const targetSteer = isDriving ? steerInput * 0.52 : 0.22;
    bk.steerAngle = THREE.MathUtils.lerp(bk.steerAngle, targetSteer, 1 - Math.exp(-dt * 11));

    const speedRatio = THREE.MathUtils.clamp(Math.abs(bk.speed) / 14.0, 0, 1);
    if (Math.abs(bk.speed) > 0.25 && isDriving) {
      const revSign = bk.speed >= 0 ? 1 : -1;
      const turnRate = steerInput * (1.55 + speedRatio * 1.15) * (0.35 + speedRatio * 0.65) * revSign;
      bk.yaw += turnRate * dt;
    }

    // Advance position with riverbank water clamping
    const fwdX = -Math.sin(bk.yaw);
    const fwdZ = -Math.cos(bk.yaw);
    let nextX = bk.x + fwdX * bk.speed * dt;
    let nextZ = bk.z + fwdZ * bk.speed * dt;

    const rCenter = riverCenterX(nextZ);
    const rHalf = riverHalfWidth(nextZ);
    const offset = nextX - rCenter;
    const absOffset = Math.abs(offset);
    const minLandOffset = rHalf + 0.85;
    const maxLandOffset = 178.0;

    if (absOffset < minLandOffset) {
      const sign = offset >= 0 ? 1 : -1;
      nextX = rCenter + sign * minLandOffset;
      bk.speed *= 0.86;
      // Gently deflect along riverbank so bike slides smoothly instead of sticking
      const bankHeading = riverTangentAngle(nextZ);
      const fwdDot = Math.cos(bk.yaw - bankHeading);
      const targetBankYaw = fwdDot >= 0 ? bankHeading : bankHeading + Math.PI;
      let diff = ((targetBankYaw - bk.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      bk.yaw += diff * Math.min(1, dt * 6.5);
    } else if (absOffset > maxLandOffset) {
      nextX = rCenter + Math.sign(offset) * maxLandOffset;
      bk.speed *= 0.82;
    }

    // Collide against trees, rocks, dock railings, and parked vehicles
    const [colX, colZ] = resolveLandCollisions(nextX, nextZ, 0.72, sim, {
      ignoreBike: true,
      playerY: bk.y,
    });
    if (Math.hypot(colX - nextX, colZ - nextZ) > 0.02) {
      nextX = colX;
      nextZ = colZ;
      bk.speed *= 0.75;
    }

    if (isDriving && bk.speed > 0.2) {
      sim.stats.distance += bk.speed * dt;
    }

    bk.x = nextX;
    bk.z = nextZ;

    // Terrain-following height, pitch & lateral slope
    const updFwdX = -Math.sin(bk.yaw);
    const updFwdZ = -Math.cos(bk.yaw);
    const rightX = Math.cos(bk.yaw);
    const rightZ = -Math.sin(bk.yaw);

    const hCenter = terrainHeight(bk.x, bk.z);
    const hFront = terrainHeight(bk.x + updFwdX * 0.85, bk.z + updFwdZ * 0.85);
    const hRear = terrainHeight(bk.x - updFwdX * 0.85, bk.z - updFwdZ * 0.85);
    const hLeft = terrainHeight(bk.x - rightX * 0.45, bk.z - rightZ * 0.45);
    const hRight = terrainHeight(bk.x + rightX * 0.45, bk.z + rightZ * 0.45);

    const targetY = Math.max(0.14, (hCenter + (hFront + hRear) * 0.5) * 0.5);
    bk.y = THREE.MathUtils.lerp(bk.y, targetY, 1 - Math.exp(-dt * 22));

    const targetPitch = Math.atan2(hFront - hRear, 1.7) + (throttle > 0 && boosting ? 0.04 : 0);
    const slopeRoll = Math.atan2(hLeft - hRight, 0.9) * 0.35;
    const turnLean = isDriving
      ? steerInput * THREE.MathUtils.clamp(Math.abs(bk.speed) / 18, 0, 1) * 0.44
      : 0.11; // kickstand lean when parked

    bk.pitch = THREE.MathUtils.lerp(bk.pitch, targetPitch, 1 - Math.exp(-dt * 14));
    bk.roll = THREE.MathUtils.lerp(bk.roll, slopeRoll + turnLean, 1 - Math.exp(-dt * 10));
    bk.boosting = boosting;

    grp.position.set(bk.x, bk.y, bk.z);
    grp.rotation.order = 'YXZ';
    grp.rotation.y = bk.yaw;
    grp.rotation.x = bk.pitch;
    grp.rotation.z = bk.roll;

    // Spin wheels & turn handlebars
    bk.wheelSpin -= (bk.speed / WHEEL_RADIUS) * dt;
    if (frontWheelRef.current) frontWheelRef.current.rotation.x = bk.wheelSpin;
    if (rearWheelRef.current) rearWheelRef.current.rotation.x = bk.wheelSpin;
    if (steerGroupRef.current) steerGroupRef.current.rotation.y = bk.steerAngle * 0.72;

    // Headlight brightness
    if (headlightRef.current) {
      headlightRef.current.intensity = isDriving ? (boosting ? 3.2 : 2.1) : 0.45;
    }

    // Exhaust & dirt trail
    exhaustTimerRef.current += dt;
    const emitInterval = boosting ? 0.018 : Math.abs(bk.speed) > 1 ? 0.04 : 0.16;
    if (isDriving && exhaustTipRef.current && exhaustTimerRef.current >= emitInterval) {
      exhaustTimerRef.current = 0;
      exhaustTipRef.current.getWorldPosition(tmpExhaustPos);
      if (boosting) {
        emitExhaust(
          tmpExhaustPos.x,
          tmpExhaustPos.y,
          tmpExhaustPos.z,
          -updFwdX * 3.5 + (Math.random() - 0.5) * 0.9,
          0.4 + Math.random() * 0.8,
          -updFwdZ * 3.5 + (Math.random() - 0.5) * 0.9,
          1.0,
          0.55,
          0.12,
          0.32
        );
      } else {
        emitExhaust(
          tmpExhaustPos.x,
          tmpExhaustPos.y,
          tmpExhaustPos.z,
          -updFwdX * 1.4 + (Math.random() - 0.5) * 0.5,
          0.65 + Math.random() * 0.6,
          -updFwdZ * 1.4 + (Math.random() - 0.5) * 0.5,
          0.78,
          0.82,
          0.86,
          0.48
        );
      }

      // Kick up dirt dust behind rear tire when moving fast
      if (Math.abs(bk.speed) > 5) {
        emitExhaust(
          bk.x - updFwdX * 0.82 + (Math.random() - 0.5) * 0.25,
          bk.y + 0.12,
          bk.z - updFwdZ * 0.82 + (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 1.4,
          0.8 + Math.random() * 1.1,
          (Math.random() - 0.5) * 1.4,
          0.62,
          0.54,
          0.38,
          0.42
        );
      }
    }

    // Update exhaust particle pool
    for (let i = 0; i < EXHAUST_MAX; i++) {
      if (assets.life[i] > 0) {
        assets.life[i] -= dt;
        assets.pos[i * 3] += assets.vel[i].x * dt;
        assets.pos[i * 3 + 1] += assets.vel[i].y * dt;
        assets.pos[i * 3 + 2] += assets.vel[i].z * dt;
        assets.vel[i].y += 0.35 * dt;
        if (assets.life[i] <= 0) assets.pos[i * 3 + 1] = -999;
      }
    }
    assets.geo.attributes.position.needsUpdate = true;
    assets.geo.attributes.color.needsUpdate = true;

    // Bike Engine Audio
    soundEngine.updateBikeEngine(isDriving, THREE.MathUtils.clamp(Math.abs(bk.speed) / 28, 0, 1), boosting);
  });

  return (
    <>
      <group
        ref={bikeRef}
        position={[BIKE_SPAWN_X, terrainHeight(BIKE_SPAWN_X, BIKE_SPAWN_Z), BIKE_SPAWN_Z]}
        rotation={[0, riverTangentAngle(BIKE_SPAWN_Z), 0.11]}
      >
        {/* Rear Wheel */}
        <group position={[0, WHEEL_RADIUS, 0.72]}>
          <WheelMesh wheelRef={rearWheelRef} mats={assets.mats} />
        </group>

        {/* Rear Swingarm & Mono-Shock */}
        <mesh position={[-0.12, 0.4, 0.42]} rotation={[0.14, 0, 0]} material={assets.frame} castShadow>
          <boxGeometry args={[0.05, 0.07, 0.65]} />
        </mesh>
        <mesh position={[0.12, 0.4, 0.42]} rotation={[0.14, 0, 0]} material={assets.frame} castShadow>
          <boxGeometry args={[0.05, 0.07, 0.65]} />
        </mesh>
        <mesh position={[0, 0.56, 0.38]} rotation={[0.45, 0, 0]} material={assets.spring}>
          <cylinderGeometry args={[0.045, 0.045, 0.32, 8]} />
        </mesh>

        {/* Engine Block & Frame */}
        <mesh position={[0, 0.48, 0.02]} material={assets.engine} castShadow>
          <boxGeometry args={[0.28, 0.32, 0.44]} />
        </mesh>
        <mesh position={[0, 0.62, -0.05]} rotation={[-0.45, 0, 0]} material={assets.frame} castShadow>
          <boxGeometry args={[0.18, 0.12, 0.78]} />
        </mesh>

        {/* Fuel Tank & Radiator Shrouds */}
        <mesh position={[0, 0.84, -0.22]} rotation={[0.18, 0, 0]} material={assets.body} castShadow>
          <boxGeometry args={[0.3, 0.22, 0.46]} />
        </mesh>
        <mesh position={[0, 0.78, -0.26]} material={assets.accent}>
          <boxGeometry args={[0.34, 0.12, 0.26]} />
        </mesh>

        {/* Saddle & Rear Fender */}
        <mesh position={[0, 0.78, 0.22]} rotation={[-0.08, 0, 0]} material={assets.seat} castShadow>
          <boxGeometry args={[0.24, 0.12, 0.56]} />
        </mesh>
        <mesh position={[0, 0.78, 0.72]} rotation={[-0.25, 0, 0]} material={assets.body} castShadow>
          <boxGeometry args={[0.2, 0.06, 0.55]} />
        </mesh>

        {/* Exhaust Pipe & Muffler */}
        <mesh position={[0.16, 0.54, 0.42]} rotation={[0.28, 0, 0]} material={assets.chrome}>
          <cylinderGeometry args={[0.032, 0.032, 0.62, 8]} />
        </mesh>
        <mesh position={[0.17, 0.66, 0.78]} rotation={[Math.PI * 0.42, 0, 0]} material={assets.chrome} castShadow>
          <cylinderGeometry args={[0.052, 0.045, 0.44, 10]} />
        </mesh>
        <object3D ref={exhaustTipRef} position={[0.17, 0.71, 1.0]} />

        {/* Steerable Front Fork, Handlebars, Headlight & Front Wheel */}
        <group ref={steerGroupRef} position={[0, 0.86, -0.48]}>
          {/* Fork Assembly tilted forward by caster angle */}
          <group rotation={[0.34, 0, 0]}>
            {/* Fork tubes */}
            <mesh position={[-0.11, -0.24, 0]} material={assets.chrome} castShadow>
              <cylinderGeometry args={[0.03, 0.03, 0.76, 8]} />
            </mesh>
            <mesh position={[0.11, -0.24, 0]} material={assets.chrome} castShadow>
              <cylinderGeometry args={[0.03, 0.03, 0.76, 8]} />
            </mesh>
            {/* Upper fork guards */}
            <mesh position={[-0.11, 0.0, 0]} material={assets.accent}>
              <cylinderGeometry args={[0.042, 0.042, 0.24, 8]} />
            </mesh>
            <mesh position={[0.11, 0.0, 0]} material={assets.accent}>
              <cylinderGeometry args={[0.042, 0.042, 0.24, 8]} />
            </mesh>
            {/* High Front Dirt Fender */}
            <mesh position={[0, -0.14, -0.16]} rotation={[0.2, 0, 0]} material={assets.body} castShadow>
              <boxGeometry args={[0.18, 0.05, 0.48]} />
            </mesh>
            {/* Front Wheel */}
            <group position={[0, -0.56, 0]}>
              <WheelMesh wheelRef={frontWheelRef} mats={assets.mats} />
            </group>
            {/* Handlebars & Grips */}
            <mesh position={[0, 0.22, 0.02]} rotation={[0, 0, Math.PI / 2]} material={assets.chrome}>
              <cylinderGeometry args={[0.022, 0.022, 0.74, 8]} />
            </mesh>
            <mesh position={[-0.32, 0.22, 0.04]} rotation={[0, 0, Math.PI / 2]} material={assets.seat}>
              <cylinderGeometry args={[0.032, 0.032, 0.16, 8]} />
            </mesh>
            <mesh position={[0.32, 0.22, 0.04]} rotation={[0, 0, Math.PI / 2]} material={assets.seat}>
              <cylinderGeometry args={[0.032, 0.032, 0.16, 8]} />
            </mesh>
            {/* Headlight Cowl & Beam */}
            <mesh position={[0, 0.08, -0.11]} material={assets.body} castShadow>
              <boxGeometry args={[0.22, 0.18, 0.14]} />
            </mesh>
            <mesh position={[0, 0.08, -0.185]} material={assets.headlight}>
              <boxGeometry args={[0.15, 0.11, 0.03]} />
            </mesh>
            <pointLight
              ref={headlightRef}
              position={[0, 0.1, -0.45]}
              color={0xfff3c4}
              intensity={0.45}
              distance={22}
              decay={1.8}
            />
          </group>
        </group>
      </group>

      <points geometry={assets.geo} material={assets.mat} frustumCulled={false} />
    </>
  );
}
