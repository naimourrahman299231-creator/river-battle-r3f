import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CONTROL_MODES,
  DOCK_Y,
  SHORE_X0,
  getGroundHeight,
  isWalkable,
  riverTangentAngle,
  smoothstep,
} from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';

const SMOKE_MAX = 72;

function shortestAngleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export default function Player({ simRef }) {
  const { camera } = useThree();
  const rootRef = useRef();
  const bodyRef = useRef();
  const headRef = useRef();
  const armLRef = useRef();
  const armRRef = useRef();
  const legLRef = useRef();
  const legRRef = useRef();
  const biriGroupRef = useRef();
  const emberTipRef = useRef();
  const emberMatRef = useRef();
  const emberLightRef = useRef();

  const tmpCamDir = useMemo(() => new THREE.Vector3(), []);
  const tmpRight = useMemo(() => new THREE.Vector3(), []);
  const tmpLocal = useMemo(() => new THREE.Vector3(), []);
  const tmpWorld = useMemo(() => new THREE.Vector3(), []);
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  const walkPhaseRef = useRef(0);
  const idleSmokeTimerRef = useRef(1.35); // start near first puff!
  const tipSmokeAccRef = useRef(0);
  const exhaleAccRef = useRef(0);
  const smokeCursorRef = useRef(0);

  const smokeAssets = useMemo(() => {
    const softTex = createSoftParticleTexture();
    const pos = new Float32Array(SMOKE_MAX * 3);
    const col = new Float32Array(SMOKE_MAX * 3);
    const vel = Array.from({ length: SMOKE_MAX }, () => new THREE.Vector3());
    const life = new Float32Array(SMOKE_MAX);
    const maxLife = new Float32Array(SMOKE_MAX);
    for (let i = 0; i < SMOKE_MAX; i++) pos[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      map: softTex,
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    return { pos, col, vel, life, maxLife, geo, mat };
  }, []);

  const mats = useMemo(
    () => ({
      skin: new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 }),
      jacket: new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.65 }),
      collar: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }),
      pants: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 }),
      boots: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.3 }),
      capWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
      capVisor: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x0f172a }),
      biriPaper: new THREE.MeshStandardMaterial({ color: 0xd6bfa0, roughness: 0.9 }),
      biriBand: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }),
    }),
    []
  );

  useEffect(() => {
    simRef.current.playerRef = rootRef;
  }, [simRef]);

  const emitSmoke = (x, y, z, vx, vy, vz, brightness, lifeSec) => {
    const idx = smokeCursorRef.current;
    smokeCursorRef.current = (idx + 1) % SMOKE_MAX;
    smokeAssets.pos[idx * 3] = x;
    smokeAssets.pos[idx * 3 + 1] = y;
    smokeAssets.pos[idx * 3 + 2] = z;
    smokeAssets.col[idx * 3] = brightness * 0.92;
    smokeAssets.col[idx * 3 + 1] = brightness * 0.94;
    smokeAssets.col[idx * 3 + 2] = brightness * 0.98;
    smokeAssets.vel[idx].set(vx, vy, vz);
    smokeAssets.life[idx] = lifeSec;
    smokeAssets.maxLife[idx] = lifeSec;
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    const p = sim.player;
    const keys = sim.keys;
    const root = rootRef.current;
    if (!root) return;

    const mode = sim.controlMode;
    if (biriGroupRef.current) {
      biriGroupRef.current.visible = mode === CONTROL_MODES.ON_FOOT;
    }

    if (mode === CONTROL_MODES.ON_FOOT) {
      let inF = 0;
      let inR = 0;
      if (keys.KeyW || keys.ArrowUp) inF += 1;
      if (keys.KeyS || keys.ArrowDown) inF -= 1;
      if (keys.KeyD || keys.ArrowRight) inR += 1;
      if (keys.KeyA || keys.ArrowLeft) inR -= 1;

      const sprinting = !!(keys.ShiftLeft || keys.ShiftRight);
      const hasInput =
        sim.started && !sim.stats.isGameOver && !sim.stats.isDying && (inF !== 0 || inR !== 0);

      if (hasInput) {
        sim.hasMovedSinceStart = true;

        camera.getWorldDirection(tmpCamDir);
        tmpCamDir.y = 0;
        if (tmpCamDir.lengthSq() < 0.0001) {
          tmpCamDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
        } else {
          tmpCamDir.normalize();
        }
        tmpRight.crossVectors(tmpCamDir, upVec).normalize();

        const moveX = tmpCamDir.x * inF + tmpRight.x * inR;
        const moveZ = tmpCamDir.z * inF + tmpRight.z * inR;
        const moveLen = Math.hypot(moveX, moveZ) || 1;
        const dirX = moveX / moveLen;
        const dirZ = moveZ / moveLen;

        const targetSpeed = sprinting ? 10.6 : 6.0;
        p.speed = THREE.MathUtils.lerp(p.speed, targetSpeed, 1 - Math.exp(-dt * 12));

        const nx = p.x + dirX * p.speed * dt;
        const nz = p.z + dirZ * p.speed * dt;

        if (isWalkable(nx, nz)) {
          p.x = nx;
          p.z = nz;
        } else if (isWalkable(nx, p.z)) {
          p.x = nx;
        } else if (isWalkable(p.x, nz)) {
          p.z = nz;
        }

        // Gentle separation from parked bike & snow cars
        const bx = p.x - sim.bike.x;
        const bz = p.z - sim.bike.z;
        const bDist = Math.hypot(bx, bz);
        if (bDist < 1.05 && bDist > 0.001) {
          p.x += (bx / bDist) * (1.05 - bDist);
          p.z += (bz / bDist) * (1.05 - bDist);
        }
        if (sim.cars) {
          for (let c = 0; c < sim.cars.length; c++) {
            const cx = p.x - sim.cars[c].x;
            const cz = p.z - sim.cars[c].z;
            const cDist = Math.hypot(cx, cz);
            if (cDist < 1.85 && cDist > 0.001) {
              p.x += (cx / cDist) * (1.85 - cDist);
              p.z += (cz / cDist) * (1.85 - cDist);
            }
          }
        }

        const targetYaw = Math.atan2(-dirX, -dirZ);
        p.yaw += shortestAngleDiff(p.yaw, targetYaw) * (1 - Math.exp(-dt * 13));
        p.isMoving = true;
        p.isSprinting = sprinting;
      } else {
        p.speed = THREE.MathUtils.lerp(p.speed, 0, 1 - Math.exp(-dt * 14));
        if (p.speed < 0.05) p.speed = 0;
        p.isMoving = false;
        p.isSprinting = false;
      }

      const groundY = getGroundHeight(p.x, p.z);
      p.y = THREE.MathUtils.lerp(p.y, groundY, 1 - Math.exp(-dt * 20));

      root.position.set(p.x, p.y, p.z);
      root.rotation.set(0, p.yaw, 0);

      // Walking vs Idle Smoking animation
      if (p.speed > 0.35) {
        idleSmokeTimerRef.current = 0.4;
        walkPhaseRef.current += dt * (p.isSprinting ? 13.5 : 8.8);
        const swingAmp = THREE.MathUtils.clamp(p.speed / 8.5, 0.2, 0.95);
        const swing = Math.sin(walkPhaseRef.current) * swingAmp;
        if (legLRef.current) legLRef.current.rotation.set(swing, 0, 0);
        if (legRRef.current) legRRef.current.rotation.set(-swing, 0, 0);
        if (armLRef.current) armLRef.current.rotation.set(-swing * 0.85, 0, 0.06);
        if (armRRef.current) armRRef.current.rotation.set(swing * 0.85, 0, -0.06);
        if (headRef.current) headRef.current.rotation.set(0, 0, 0);
        if (bodyRef.current) {
          bodyRef.current.position.y = Math.abs(Math.sin(walkPhaseRef.current)) * 0.055;
          bodyRef.current.rotation.set(p.isSprinting ? -0.14 : -0.05, 0, 0);
        }
        if (emberMatRef.current) emberMatRef.current.emissiveIntensity = 1.1;
        if (emberLightRef.current) emberLightRef.current.intensity = 0.12;
      } else {
        // Idle Smoking Cycle (5.2s loop)
        const CYCLE = 5.2;
        idleSmokeTimerRef.current = (idleSmokeTimerRef.current + dt) % CYCLE;
        const ph = idleSmokeTimerRef.current;

        const raise = smoothstep(1.6, 2.35, ph) * (1 - smoothstep(3.15, 3.85, ph));
        const puffPulse = smoothstep(2.3, 2.65, ph) * (1 - smoothstep(2.95, 3.3, ph));
        const exhaleActive = ph >= 3.35 && ph <= 4.55;

        const relax = 1 - Math.exp(-dt * 10);
        if (legLRef.current) {
          legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, 0, relax);
          legLRef.current.rotation.z = THREE.MathUtils.lerp(legLRef.current.rotation.z, -0.04, relax);
        }
        if (legRRef.current) {
          legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, 0, relax);
          legRRef.current.rotation.z = THREE.MathUtils.lerp(legRRef.current.rotation.z, 0.04, relax);
        }
        if (armLRef.current) {
          armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, 0.06, relax);
          armLRef.current.rotation.z = THREE.MathUtils.lerp(armLRef.current.rotation.z, 0.1, relax);
        }

        // Right arm raises biri smoothly to mouth, pauses for puff, lowers
        const targetArmRX = THREE.MathUtils.lerp(0.42, 1.95, raise);
        const targetArmRY = THREE.MathUtils.lerp(0.05, 0.52, raise);
        const targetArmRZ = THREE.MathUtils.lerp(-0.14, 0.0, raise);
        if (armRRef.current) {
          armRRef.current.rotation.x = THREE.MathUtils.lerp(armRRef.current.rotation.x, targetArmRX, relax);
          armRRef.current.rotation.y = THREE.MathUtils.lerp(armRRef.current.rotation.y, targetArmRY, relax);
          armRRef.current.rotation.z = THREE.MathUtils.lerp(armRRef.current.rotation.z, targetArmRZ, relax);
        }
        if (headRef.current) {
          const headNod = raise * -0.1 + (exhaleActive ? 0.14 : 0);
          headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, headNod, relax);
          headRef.current.rotation.y = THREE.MathUtils.lerp(
            headRef.current.rotation.y,
            Math.sin(sim.totalTime * 0.7) * 0.08,
            relax
          );
        }
        if (bodyRef.current) {
          bodyRef.current.position.y = Math.sin(sim.totalTime * 2.1) * 0.015;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(
            bodyRef.current.rotation.x,
            puffPulse * 0.04,
            relax
          );
        }

        // Brighten ember on puff
        const emberGlow = 1.2 + puffPulse * 2.6 + Math.sin(sim.totalTime * 9) * 0.15;
        if (emberMatRef.current) emberMatRef.current.emissiveIntensity = emberGlow;
        if (emberLightRef.current) emberLightRef.current.intensity = 0.12 + puffPulse * 0.55;

        // Faint wisp from biri tip
        tipSmokeAccRef.current += dt;
        if (emberTipRef.current && tipSmokeAccRef.current >= 0.15) {
          tipSmokeAccRef.current = 0;
          emberTipRef.current.getWorldPosition(tmpWorld);
          emitSmoke(
            tmpWorld.x,
            tmpWorld.y + 0.02,
            tmpWorld.z,
            (Math.random() - 0.5) * 0.18 + 0.08,
            0.38 + Math.random() * 0.25,
            (Math.random() - 0.5) * 0.18,
            0.82,
            1.4
          );
        }

        // Exhaled smoke wisps from mouth
        if (exhaleActive && headRef.current) {
          exhaleAccRef.current += dt;
          if (exhaleAccRef.current >= 0.055) {
            exhaleAccRef.current = 0;
            const fwdX = -Math.sin(p.yaw);
            const fwdZ = -Math.cos(p.yaw);
            headRef.current.getWorldPosition(tmpWorld);
            const mouthX = tmpWorld.x + fwdX * 0.17;
            const mouthY = tmpWorld.y - 0.03;
            const mouthZ = tmpWorld.z + fwdZ * 0.17;
            for (let k = 0; k < 2; k++) {
              emitSmoke(
                mouthX + (Math.random() - 0.5) * 0.05,
                mouthY + (Math.random() - 0.5) * 0.03,
                mouthZ + (Math.random() - 0.5) * 0.05,
                fwdX * (0.55 + Math.random() * 0.35) + (Math.random() - 0.5) * 0.22,
                0.55 + Math.random() * 0.45,
                fwdZ * (0.55 + Math.random() * 0.35) + (Math.random() - 0.5) * 0.22,
                0.92,
                1.85 + Math.random() * 0.45
              );
            }
          }
        }
      }
    } else if (mode === CONTROL_MODES.SAILING && sim.boatRef?.current) {
      const boatObj = sim.boatRef.current;
      tmpLocal.set(0, 0.31, 2.38);
      boatObj.localToWorld(tmpLocal);
      root.position.copy(tmpLocal);
      root.quaternion.copy(boatObj.quaternion);

      p.x = tmpLocal.x;
      p.y = tmpLocal.y;
      p.z = tmpLocal.z;
      p.yaw = sim.boat.yaw;
      p.speed = 0;

      const steerShift = sim.boat.steerVel * 0.14;
      if (legLRef.current) legLRef.current.rotation.set(0.04, 0, -0.06);
      if (legRRef.current) legRRef.current.rotation.set(-0.04, 0, 0.06);
      if (armLRef.current) armLRef.current.rotation.set(1.05 + steerShift, 0, -0.18);
      if (armRRef.current) armRRef.current.rotation.set(1.05 - steerShift, 0, 0.18);
      if (headRef.current) headRef.current.rotation.set(0, 0, 0);
      if (bodyRef.current) {
        bodyRef.current.position.y = 0;
        bodyRef.current.rotation.set(-0.08, 0, -sim.boat.steerVel * 0.06);
      }
    } else if (mode === CONTROL_MODES.DRIVING_BIKE && sim.bikeRef?.current) {
      const bikeObj = sim.bikeRef.current;
      tmpLocal.set(0, 0.44, 0.2);
      bikeObj.localToWorld(tmpLocal);
      root.position.copy(tmpLocal);
      root.quaternion.copy(bikeObj.quaternion);

      p.x = tmpLocal.x;
      p.y = tmpLocal.y;
      p.z = tmpLocal.z;
      p.yaw = sim.bike.yaw;
      p.speed = 0;

      const steer = sim.bike.steerAngle || 0;
      if (legLRef.current) legLRef.current.rotation.set(0.72, 0.18, -0.26);
      if (legRRef.current) legRRef.current.rotation.set(0.72, -0.18, 0.26);
      if (armLRef.current) armLRef.current.rotation.set(1.18 + steer * 0.25, 0, -0.16);
      if (armRRef.current) armRRef.current.rotation.set(1.18 - steer * 0.25, 0, 0.16);
      if (headRef.current) headRef.current.rotation.set(0, 0, 0);
      if (bodyRef.current) {
        bodyRef.current.position.y = 0;
        bodyRef.current.rotation.set(-0.28, 0, 0);
      }
    } else if (mode === CONTROL_MODES.DRIVING_CAR) {
      const carObj = sim.carRefs?.[sim.activeCarIndex]?.current;
      const carState = sim.cars?.[sim.activeCarIndex];
      if (carObj && carState) {
        tmpLocal.set(-0.24, 0.48, 0.18);
        carObj.localToWorld(tmpLocal);
        root.position.copy(tmpLocal);
        root.quaternion.copy(carObj.quaternion);

        p.x = tmpLocal.x;
        p.y = tmpLocal.y;
        p.z = tmpLocal.z;
        p.yaw = carState.yaw;
        p.speed = 0;

        const steer = carState.steerAngle || 0;
        if (legLRef.current) legLRef.current.rotation.set(0.95, 0, -0.08);
        if (legRRef.current) legRRef.current.rotation.set(0.95, 0, 0.08);
        if (armLRef.current) armLRef.current.rotation.set(1.1 + steer * 0.22, 0, -0.12);
        if (armRRef.current) armRRef.current.rotation.set(1.1 - steer * 0.22, 0, 0.12);
        if (headRef.current) headRef.current.rotation.set(0, 0, 0);
        if (bodyRef.current) {
          bodyRef.current.position.y = 0;
          bodyRef.current.rotation.set(-0.1, 0, 0);
        }
      }
    }

    // Update smoke wisps
    for (let i = 0; i < SMOKE_MAX; i++) {
      if (smokeAssets.life[i] > 0) {
        smokeAssets.life[i] -= dt;
        const frac = Math.max(0, smokeAssets.life[i] / smokeAssets.maxLife[i]);
        smokeAssets.pos[i * 3] += smokeAssets.vel[i].x * dt;
        smokeAssets.pos[i * 3 + 1] += smokeAssets.vel[i].y * dt;
        smokeAssets.pos[i * 3 + 2] += smokeAssets.vel[i].z * dt;
        smokeAssets.vel[i].x += (Math.sin(sim.totalTime * 1.8 + i) * 0.18 - smokeAssets.vel[i].x * 0.45) * dt;
        smokeAssets.vel[i].z += (Math.cos(sim.totalTime * 1.4 + i) * 0.14 - smokeAssets.vel[i].z * 0.45) * dt;
        smokeAssets.vel[i].y = THREE.MathUtils.lerp(smokeAssets.vel[i].y, 0.42, dt * 1.5);
        smokeAssets.col[i * 3] = 0.85 * frac;
        smokeAssets.col[i * 3 + 1] = 0.88 * frac;
        smokeAssets.col[i * 3 + 2] = 0.92 * frac;
        if (smokeAssets.life[i] <= 0) smokeAssets.pos[i * 3 + 1] = -999;
      }
    }
    smokeAssets.geo.attributes.position.needsUpdate = true;
    smokeAssets.geo.attributes.color.needsUpdate = true;
  });

  return (
    <>
      <group
        ref={rootRef}
        position={[SHORE_X0 + 0.3, DOCK_Y, 0.15]}
        rotation={[0, riverTangentAngle(0) + 0.5, 0]}
      >
        <group ref={bodyRef}>
          {/* Torso / Sailor Jacket */}
          <mesh position={[0, 0.98, 0]} material={mats.jacket} castShadow>
            <boxGeometry args={[0.42, 0.52, 0.24]} />
          </mesh>
          {/* White Sailor Collar Trim */}
          <mesh position={[0, 1.18, -0.02]} material={mats.collar} castShadow>
            <boxGeometry args={[0.45, 0.12, 0.26]} />
          </mesh>
          {/* Belt & Gold Buckle */}
          <mesh position={[0, 0.74, 0]} material={mats.boots}>
            <boxGeometry args={[0.43, 0.07, 0.25]} />
          </mesh>
          <mesh position={[0, 0.74, -0.13]} material={mats.gold}>
            <boxGeometry args={[0.09, 0.08, 0.03]} />
          </mesh>

          {/* Head & Sailor Cap */}
          <group ref={headRef} position={[0, 1.4, 0]}>
            <mesh material={mats.skin} castShadow>
              <boxGeometry args={[0.27, 0.27, 0.27]} />
            </mesh>
            {/* Eyes */}
            <mesh position={[-0.065, 0.02, -0.138]} material={mats.eye}>
              <boxGeometry args={[0.038, 0.045, 0.02]} />
            </mesh>
            <mesh position={[0.065, 0.02, -0.138]} material={mats.eye}>
              <boxGeometry args={[0.038, 0.045, 0.02]} />
            </mesh>
            {/* Captain / Sailor Cap */}
            <mesh position={[0, 0.14, 0.01]} material={mats.capWhite} castShadow>
              <cylinderGeometry args={[0.19, 0.16, 0.11, 12]} />
            </mesh>
            <mesh position={[0, 0.095, 0.01]} material={mats.jacket}>
              <cylinderGeometry args={[0.165, 0.165, 0.035, 12]} />
            </mesh>
            <mesh position={[0, 0.08, -0.14]} material={mats.capVisor}>
              <boxGeometry args={[0.24, 0.025, 0.14]} />
            </mesh>
            <mesh position={[0, 0.135, -0.165]} material={mats.gold}>
              <boxGeometry args={[0.05, 0.04, 0.02]} />
            </mesh>
          </group>

          {/* Left Arm */}
          <group ref={armLRef} position={[-0.27, 1.19, 0]}>
            <mesh position={[0, -0.2, 0]} material={mats.jacket} castShadow>
              <boxGeometry args={[0.12, 0.38, 0.13]} />
            </mesh>
            <mesh position={[0, -0.43, 0]} material={mats.skin} castShadow>
              <boxGeometry args={[0.1, 0.1, 0.1]} />
            </mesh>
          </group>

          {/* Right Arm + Rolled Biri */}
          <group ref={armRRef} position={[0.27, 1.19, 0]}>
            <mesh position={[0, -0.2, 0]} material={mats.jacket} castShadow>
              <boxGeometry args={[0.12, 0.38, 0.13]} />
            </mesh>
            <mesh position={[0, -0.43, 0]} material={mats.skin} castShadow>
              <boxGeometry args={[0.1, 0.1, 0.1]} />
            </mesh>

            {/* Rolled Biri / Cigarette */}
            <group ref={biriGroupRef} position={[-0.03, -0.45, -0.07]} rotation={[Math.PI * 0.44, 0, -0.22]}>
              <mesh material={mats.biriPaper} castShadow>
                <cylinderGeometry args={[0.011, 0.015, 0.12, 8]} />
              </mesh>
              <mesh position={[0, -0.045, 0]} material={mats.biriBand}>
                <cylinderGeometry args={[0.0155, 0.0155, 0.012, 8]} />
              </mesh>
              <mesh ref={emberTipRef} position={[0, 0.062, 0]}>
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshStandardMaterial
                  ref={emberMatRef}
                  color={0xff5722}
                  emissive={0xff3d00}
                  emissiveIntensity={1.3}
                />
              </mesh>
              <pointLight
                ref={emberLightRef}
                position={[0, 0.07, 0]}
                color={0xff6b2b}
                intensity={0.15}
                distance={2.2}
                decay={2}
              />
            </group>
          </group>

          {/* Left Leg */}
          <group ref={legLRef} position={[-0.11, 0.72, 0]}>
            <mesh position={[0, -0.29, 0]} material={mats.pants} castShadow>
              <boxGeometry args={[0.15, 0.56, 0.16]} />
            </mesh>
            <mesh position={[0, -0.63, -0.03]} material={mats.boots} castShadow>
              <boxGeometry args={[0.16, 0.14, 0.22]} />
            </mesh>
          </group>

          {/* Right Leg */}
          <group ref={legRRef} position={[0.11, 0.72, 0]}>
            <mesh position={[0, -0.29, 0]} material={mats.pants} castShadow>
              <boxGeometry args={[0.15, 0.56, 0.16]} />
            </mesh>
            <mesh position={[0, -0.63, -0.03]} material={mats.boots} castShadow>
              <boxGeometry args={[0.16, 0.14, 0.22]} />
            </mesh>
          </group>
        </group>
      </group>

      <points geometry={smokeAssets.geo} material={smokeAssets.mat} frustumCulled={false} />
    </>
  );
}
