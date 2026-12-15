import { createRef, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CAR_SPAWNS,
  CONTROL_MODES,
  getControlAxes,
  getSnowFactor,
  resolveLandCollisions,
  riverCenterX,
  riverHalfWidth,
  riverTangentAngle,
  terrainHeight,
} from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const DUST_MAX = 140;
const WHEEL_RADIUS = 0.54;

function BuggyWheel({ wheelRef, mats }) {
  return (
    <group ref={wheelRef}>
      {/* Oversized Rugged Tire */}
      <mesh rotation={[0, Math.PI / 2, 0]} material={mats.tire} castShadow>
        <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.42, 16]} />
      </mesh>
      {/* Tread Lug Rings */}
      {[-0.14, 0, 0.14].map((xOff, i) => (
        <mesh key={i} position={[xOff, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.tire}>
          <torusGeometry args={[WHEEL_RADIUS - 0.01, 0.038, 6, 16]} />
        </mesh>
      ))}
      {/* Beadlock Rim & Hub */}
      <mesh rotation={[0, 0, Math.PI / 2]} material={mats.rim}>
        <cylinderGeometry args={[0.31, 0.31, 0.44, 12]} />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[0.2, 0, 0]} material={mats.accent}>
        <torusGeometry args={[0.27, 0.032, 6, 12]} />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[-0.2, 0, 0]} material={mats.accent}>
        <torusGeometry args={[0.27, 0.032, 6, 12]} />
      </mesh>
    </group>
  );
}

export default function SnowCar({ simRef }) {
  const carGroupRefs = useMemo(() => CAR_SPAWNS.map(() => createRef()), []);
  const bodyTiltRefs = useMemo(() => CAR_SPAWNS.map(() => createRef()), []);
  const flSteerRefs = useMemo(() => CAR_SPAWNS.map(() => createRef()), []);
  const frSteerRefs = useMemo(() => CAR_SPAWNS.map(() => createRef()), []);
  const wheelRefs = useMemo(
    () => CAR_SPAWNS.map(() => [createRef(), createRef(), createRef(), createRef()]),
    []
  );
  const lightRefs = useMemo(() => CAR_SPAWNS.map(() => createRef()), []);

  const dustTimerRef = useRef(0);
  const dustCursorRef = useRef(0);

  const assets = useMemo(() => {
    const softTex = createSoftParticleTexture();
    const pos = new Float32Array(DUST_MAX * 3);
    const col = new Float32Array(DUST_MAX * 3);
    const vel = Array.from({ length: DUST_MAX }, () => new THREE.Vector3());
    const life = new Float32Array(DUST_MAX);
    for (let i = 0; i < DUST_MAX; i++) pos[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      map: softTex,
      size: 1.05,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    const mats = {
      chassis: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.5 }),
      body: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.18 }),
      glacier: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.22 }),
      accent: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.2 }),
      cage: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.8 }),
      seat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    };

    return { pos, col, vel, life, geo, mat, mats };
  }, []);

  useEffect(() => {
    simRef.current.carRefs = carGroupRefs;
  }, [simRef, carGroupRefs]);

  const emitDust = (x, y, z, vx, vy, vz, r, g, b, lifeSec) => {
    const idx = dustCursorRef.current;
    dustCursorRef.current = (idx + 1) % DUST_MAX;
    assets.pos[idx * 3] = x;
    assets.pos[idx * 3 + 1] = y;
    assets.pos[idx * 3 + 2] = z;
    assets.col[idx * 3] = r;
    assets.col[idx * 3 + 1] = g;
    assets.col[idx * 3 + 2] = b;
    assets.vel[idx].set(vx, vy, vz);
    assets.life[idx] = lifeSec;
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;
    const isDrivingCar = sim.controlMode === CONTROL_MODES.DRIVING_CAR;

    let activeSpeedNorm = 0;
    let activeBoosting = false;

    for (let idx = 0; idx < sim.cars.length; idx++) {
      const car = sim.cars[idx];
      const grp = carGroupRefs[idx]?.current;
      if (!grp) continue;

      const isActive = isDrivingCar && idx === sim.activeCarIndex;
      const canControl = isActive && sim.started && !sim.stats.isGameOver && !sim.stats.isDying;

      let throttle = 0;
      let steerInput = 0;
      let boosting = false;

      if (canControl) {
        const axes = getControlAxes(sim);
        throttle = axes.forward;
        steerInput = axes.steerLeft;
        boosting = axes.sprint && throttle > 0.05;
      }

      const maxFwd = boosting ? 41.0 : 25.5 * Math.max(0.35, Math.abs(throttle));
      const maxRev = -10.5;
      if (throttle > 0.05) {
        const accel = (boosting ? 34.0 : 21.0) * throttle;
        car.speed = Math.min(maxFwd, car.speed + accel * dt);
        if (!boosting && car.speed > maxFwd) {
          car.speed = THREE.MathUtils.lerp(car.speed, maxFwd, 1 - Math.exp(-dt * 4));
        }
      } else if (throttle < -0.05) {
        const decel = (car.speed > 0.5 ? 38.0 : 16.0) * -throttle;
        car.speed = Math.max(maxRev, car.speed - decel * dt);
      } else {
        car.speed *= Math.exp(-dt * (isActive ? 2.1 : 5.5));
        if (Math.abs(car.speed) < 0.05) car.speed = 0;
      }

      const targetSteer = isActive ? steerInput * 0.48 : 0;
      car.steerAngle = THREE.MathUtils.lerp(car.steerAngle, targetSteer, 1 - Math.exp(-dt * 10));

      const speedRatio = THREE.MathUtils.clamp(Math.abs(car.speed) / 16.0, 0, 1);
      if (isActive && Math.abs(car.speed) > 0.25) {
        const revSign = car.speed >= 0 ? 1 : -1;
        const turnRate = steerInput * (1.35 + speedRatio * 0.95) * (0.35 + speedRatio * 0.65) * revSign;
        car.yaw += turnRate * dt;
      }

      const fwdX = -Math.sin(car.yaw);
      const fwdZ = -Math.cos(car.yaw);
      let nextX = car.x + fwdX * car.speed * dt;
      let nextZ = car.z + fwdZ * car.speed * dt;

      // Water-edge collision & world bounds
      const rCenter = riverCenterX(nextZ);
      const rHalf = riverHalfWidth(nextZ);
      const offset = nextX - rCenter;
      const absOffset = Math.abs(offset);
      const minLandOffset = rHalf + 1.35;
      const maxLandOffset = 178.0;

      if (absOffset < minLandOffset) {
        const sign = offset >= 0 ? 1 : -1;
        nextX = rCenter + sign * minLandOffset;
        car.speed *= 0.85;
        const bankHeading = riverTangentAngle(nextZ);
        const fwdDot = Math.cos(car.yaw - bankHeading);
        const targetBankYaw = fwdDot >= 0 ? bankHeading : bankHeading + Math.PI;
        let diff = ((targetBankYaw - car.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        car.yaw += diff * Math.min(1, dt * 6.0);
      } else if (absOffset > maxLandOffset) {
        nextX = rCenter + Math.sign(offset) * maxLandOffset;
        car.speed *= 0.82;
      }

      if (isActive) {
        const [colX, colZ] = resolveLandCollisions(nextX, nextZ, 1.35, sim, {
          ignoreCarIdx: idx,
          playerY: car.y,
        });
        if (Math.hypot(colX - nextX, colZ - nextZ) > 0.02) {
          nextX = colX;
          nextZ = colZ;
          car.speed *= 0.72;
        }
      }

      if (isActive && car.speed > 0.2) {
        sim.stats.distance += car.speed * dt;
      }

      car.x = nextX;
      car.z = nextZ;

      // 4-wheel terrain sampling for height, pitch & lateral slope
      const updFwdX = -Math.sin(car.yaw);
      const updFwdZ = -Math.cos(car.yaw);
      const rightX = Math.cos(car.yaw);
      const rightZ = -Math.sin(car.yaw);

      const hFL = terrainHeight(car.x + updFwdX * 1.25 - rightX * 0.9, car.z + updFwdZ * 1.25 - rightZ * 0.9);
      const hFR = terrainHeight(car.x + updFwdX * 1.25 + rightX * 0.9, car.z + updFwdZ * 1.25 + rightZ * 0.9);
      const hRL = terrainHeight(car.x - updFwdX * 1.25 - rightX * 0.9, car.z - updFwdZ * 1.25 - rightZ * 0.9);
      const hRR = terrainHeight(car.x - updFwdX * 1.25 + rightX * 0.9, car.z - updFwdZ * 1.25 + rightZ * 0.9);

      const avgY = Math.max(0.16, (hFL + hFR + hRL + hRR) * 0.25);
      car.y = THREE.MathUtils.lerp(car.y, avgY, 1 - Math.exp(-dt * 20));

      const terrainPitch = Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, 2.5);
      const terrainRoll = Math.atan2((hFL + hRL) * 0.5 - (hFR + hRR) * 0.5, 1.8);

      car.pitch = THREE.MathUtils.lerp(car.pitch, terrainPitch, 1 - Math.exp(-dt * 12));
      car.roll = THREE.MathUtils.lerp(car.roll, terrainRoll, 1 - Math.exp(-dt * 12));
      car.boosting = boosting;

      grp.position.set(car.x, car.y, car.z);
      grp.rotation.order = 'YXZ';
      grp.rotation.y = car.yaw;
      grp.rotation.x = car.pitch;
      grp.rotation.z = car.roll;

      // Suspension body tilt on cornering, throttle & brake
      const bodyTilt = bodyTiltRefs[idx]?.current;
      if (bodyTilt) {
        const suspRoll = isActive ? -steerInput * speedRatio * 0.13 : 0;
        const suspPitch = isActive ? (throttle > 0 ? 0.045 : throttle < 0 ? -0.055 : 0) : 0;
        bodyTilt.rotation.z = THREE.MathUtils.lerp(bodyTilt.rotation.z, suspRoll, 1 - Math.exp(-dt * 9));
        bodyTilt.rotation.x = THREE.MathUtils.lerp(bodyTilt.rotation.x, suspPitch, 1 - Math.exp(-dt * 9));
      }

      // Spin all 4 wheels & turn front wheels
      car.wheelSpin -= (car.speed / WHEEL_RADIUS) * dt;
      const wArr = wheelRefs[idx];
      for (let w = 0; w < 4; w++) {
        if (wArr[w]?.current) wArr[w].current.rotation.x = car.wheelSpin;
      }
      if (flSteerRefs[idx]?.current) flSteerRefs[idx].current.rotation.y = car.steerAngle;
      if (frSteerRefs[idx]?.current) frSteerRefs[idx].current.rotation.y = car.steerAngle;

      if (lightRefs[idx]?.current) {
        lightRefs[idx].current.intensity = isActive ? (boosting ? 4.2 : 2.6) : 0.45;
      }

      // Snow-dust / dirt-dust trail when driving
      if (isActive) {
        activeSpeedNorm = THREE.MathUtils.clamp(Math.abs(car.speed) / 34, 0, 1);
        activeBoosting = boosting;

        dustTimerRef.current += dt;
        const interval = boosting ? 0.016 : 0.035;
        if (Math.abs(car.speed) > 2.2 && dustTimerRef.current >= interval) {
          dustTimerRef.current = 0;
          const snow = getSnowFactor(car.z);
          const dr = THREE.MathUtils.lerp(0.68, 0.94, snow);
          const dg = THREE.MathUtils.lerp(0.6, 0.97, snow);
          const db = THREE.MathUtils.lerp(0.45, 1.0, snow);

          [-0.95, 0.95].forEach((sideX) => {
            const wx = car.x - updFwdX * 1.25 + rightX * sideX;
            const wz = car.z - updFwdZ * 1.25 + rightZ * sideX;
            emitDust(
              wx + (Math.random() - 0.5) * 0.3,
              car.y + 0.25,
              wz + (Math.random() - 0.5) * 0.3,
              -updFwdX * 1.8 + (Math.random() - 0.5) * 2.2,
              1.1 + Math.random() * 1.8,
              -updFwdZ * 1.8 + (Math.random() - 0.5) * 2.2,
              boosting && Math.random() < 0.35 ? 0.45 : dr,
              boosting && Math.random() < 0.35 ? 0.85 : dg,
              boosting && Math.random() < 0.35 ? 1.0 : db,
              0.55 + Math.random() * 0.35
            );
          });
        }
      }
    }

    if (isDrivingCar) {
      soundEngine.updateBikeEngine(true, activeSpeedNorm * 0.72, activeBoosting);
    } else if (sim.controlMode !== CONTROL_MODES.DRIVING_BIKE) {
      soundEngine.updateBikeEngine(false, 0, false);
    }

    // Update dust particles
    for (let i = 0; i < DUST_MAX; i++) {
      if (assets.life[i] > 0) {
        assets.life[i] -= dt;
        assets.pos[i * 3] += assets.vel[i].x * dt;
        assets.pos[i * 3 + 1] += assets.vel[i].y * dt;
        assets.pos[i * 3 + 2] += assets.vel[i].z * dt;
        assets.vel[i].y -= 2.2 * dt;
        if (assets.life[i] <= 0) assets.pos[i * 3 + 1] = -999;
      }
    }
    assets.geo.attributes.position.needsUpdate = true;
    assets.geo.attributes.color.needsUpdate = true;
  });

  return (
    <>
      {CAR_SPAWNS.map((sp, idx) => (
        <group
          key={`snowcar-${idx}`}
          ref={carGroupRefs[idx]}
          position={[sp.x, sp.y, sp.z]}
          rotation={[0, sp.yaw, 0]}
        >
          {/* Suspension Body Group */}
          <group ref={bodyTiltRefs[idx]}>
            {/* Lower Skid Chassis */}
            <mesh position={[0, 0.56, 0]} material={assets.chassis} castShadow>
              <boxGeometry args={[1.45, 0.24, 2.95]} />
            </mesh>
            {/* Armored Buggy Body */}
            <mesh position={[0, 0.84, 0.08]} material={assets.body} castShadow>
              <boxGeometry args={[1.52, 0.42, 2.55]} />
            </mesh>
            {/* Glacier Hood & Side Trim */}
            <mesh position={[0, 0.94, -0.88]} rotation={[0.16, 0, 0]} material={assets.glacier} castShadow>
              <boxGeometry args={[1.38, 0.22, 0.85]} />
            </mesh>
            <mesh position={[0, 0.86, 0.1]} material={assets.accent}>
              <boxGeometry args={[1.56, 0.12, 1.4]} />
            </mesh>

            {/* Open Cabin Floor & Seats */}
            <mesh position={[-0.28, 0.92, 0.18]} material={assets.seat}>
              <boxGeometry args={[0.48, 0.26, 0.48]} />
            </mesh>
            <mesh position={[0.28, 0.92, 0.18]} material={assets.seat}>
              <boxGeometry args={[0.48, 0.26, 0.48]} />
            </mesh>
            {/* Steering Wheel */}
            <mesh position={[-0.26, 1.16, -0.25]} rotation={[0.45, 0, 0]} material={assets.chassis}>
              <torusGeometry args={[0.16, 0.025, 6, 12]} />
            </mesh>

            {/* Tubular Roll Cage */}
            {[
              [-0.68, 1.38, -0.45],
              [0.68, 1.38, -0.45],
              [-0.68, 1.38, 0.65],
              [0.68, 1.38, 0.65],
            ].map(([px, py, pz], pi) => (
              <mesh key={`pillar-${pi}`} position={[px, py, pz]} material={assets.cage} castShadow>
                <cylinderGeometry args={[0.04, 0.04, 0.78, 8]} />
              </mesh>
            ))}
            {/* Roof Frame & Roof Light Bar */}
            <mesh position={[0, 1.76, 0.1]} material={assets.glacier} castShadow>
              <boxGeometry args={[1.44, 0.08, 1.2]} />
            </mesh>
            <mesh position={[0, 1.85, -0.38]} material={assets.chassis}>
              <boxGeometry args={[1.25, 0.12, 0.14]} />
            </mesh>
            {[-0.44, -0.15, 0.15, 0.44].map((lx, li) => (
              <mesh key={`roof-lamp-${li}`} position={[lx, 1.85, -0.46]} material={assets.headlight}>
                <boxGeometry args={[0.18, 0.1, 0.04]} />
              </mesh>
            ))}

            {/* Front Bull Bar & Headlights */}
            <mesh position={[0, 0.68, -1.52]} material={assets.accent} castShadow>
              <boxGeometry args={[1.48, 0.22, 0.18]} />
            </mesh>
            <mesh position={[-0.48, 0.84, -1.42]} material={assets.headlight}>
              <boxGeometry args={[0.24, 0.14, 0.06]} />
            </mesh>
            <mesh position={[0.48, 0.84, -1.42]} material={assets.headlight}>
              <boxGeometry args={[0.24, 0.14, 0.06]} />
            </mesh>

            {/* Rear Cargo Rack & Spare Tire */}
            <mesh position={[0, 1.14, 1.12]} rotation={[0.45, 0, 0]} material={assets.tire} castShadow>
              <cylinderGeometry args={[0.38, 0.38, 0.24, 14]} />
            </mesh>
            <pointLight
              ref={lightRefs[idx]}
              position={[0, 1.5, -1.8]}
              color={0xfef9c3}
              intensity={0.45}
              distance={30}
              decay={1.7}
            />
          </group>

          {/* Suspension Arms */}
          {[
            [-0.65, 0.54, -1.18, 0.25],
            [0.65, 0.54, -1.18, -0.25],
            [-0.65, 0.54, 1.18, 0.25],
            [0.65, 0.54, 1.18, -0.25],
          ].map(([ax, ay, az, rz], ai) => (
            <mesh key={`arm-${ai}`} position={[ax, ay, az]} rotation={[0, 0, rz]} material={assets.accent}>
              <boxGeometry args={[0.68, 0.08, 0.14]} />
            </mesh>
          ))}

          {/* Front Left Steerable Wheel */}
          <group ref={flSteerRefs[idx]} position={[-0.96, WHEEL_RADIUS, -1.18]}>
            <BuggyWheel wheelRef={wheelRefs[idx][0]} mats={assets.mats} />
          </group>
          {/* Front Right Steerable Wheel */}
          <group ref={frSteerRefs[idx]} position={[0.96, WHEEL_RADIUS, -1.18]}>
            <BuggyWheel wheelRef={wheelRefs[idx][1]} mats={assets.mats} />
          </group>
          {/* Rear Left Wheel */}
          <group position={[-0.96, WHEEL_RADIUS, 1.18]}>
            <BuggyWheel wheelRef={wheelRefs[idx][2]} mats={assets.mats} />
          </group>
          {/* Rear Right Wheel */}
          <group position={[0.96, WHEEL_RADIUS, 1.18]}>
            <BuggyWheel wheelRef={wheelRefs[idx][3]} mats={assets.mats} />
          </group>
        </group>
      ))}

      <points geometry={assets.geo} material={assets.mat} frustumCulled={false} />
    </>
  );
}
