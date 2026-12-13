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
} from '../utils/worldMath.js';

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

  const tmpCamDir = useMemo(() => new THREE.Vector3(), []);
  const tmpRight = useMemo(() => new THREE.Vector3(), []);
  const tmpLocal = useMemo(() => new THREE.Vector3(), []);
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const walkPhaseRef = useRef(0);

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
    }),
    []
  );

  useEffect(() => {
    simRef.current.playerRef = rootRef;
  }, [simRef]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    const p = sim.player;
    const keys = sim.keys;
    const root = rootRef.current;
    if (!root) return;

    const mode = sim.controlMode;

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

        // Gentle separation from parked bike & moored boat hull
        const bx = p.x - sim.bike.x;
        const bz = p.z - sim.bike.z;
        const bDist = Math.hypot(bx, bz);
        if (bDist < 1.05 && bDist > 0.001) {
          p.x += (bx / bDist) * (1.05 - bDist);
          p.z += (bz / bDist) * (1.05 - bDist);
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

      // Walking / idle animation
      if (p.speed > 0.35) {
        walkPhaseRef.current += dt * (p.isSprinting ? 13.5 : 8.8);
        const swingAmp = THREE.MathUtils.clamp(p.speed / 8.5, 0.2, 0.95);
        const swing = Math.sin(walkPhaseRef.current) * swingAmp;
        if (legLRef.current) {
          legLRef.current.rotation.set(swing, 0, 0);
        }
        if (legRRef.current) {
          legRRef.current.rotation.set(-swing, 0, 0);
        }
        if (armLRef.current) {
          armLRef.current.rotation.set(-swing * 0.85, 0, 0.06);
        }
        if (armRRef.current) {
          armRRef.current.rotation.set(swing * 0.85, 0, -0.06);
        }
        if (bodyRef.current) {
          bodyRef.current.position.y = Math.abs(Math.sin(walkPhaseRef.current)) * 0.055;
          bodyRef.current.rotation.set(p.isSprinting ? -0.14 : -0.05, 0, 0);
        }
      } else {
        const relax = 1 - Math.exp(-dt * 12);
        if (legLRef.current) legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, 0, relax);
        if (legRRef.current) legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, 0, relax);
        if (legLRef.current) legLRef.current.rotation.z = THREE.MathUtils.lerp(legLRef.current.rotation.z, 0, relax);
        if (legRRef.current) legRRef.current.rotation.z = THREE.MathUtils.lerp(legRRef.current.rotation.z, 0, relax);
        if (armLRef.current) {
          armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, 0, relax);
          armLRef.current.rotation.z = THREE.MathUtils.lerp(armLRef.current.rotation.z, 0.07, relax);
        }
        if (armRRef.current) {
          armRRef.current.rotation.x = THREE.MathUtils.lerp(armRRef.current.rotation.x, 0, relax);
          armRRef.current.rotation.z = THREE.MathUtils.lerp(armRRef.current.rotation.z, -0.07, relax);
        }
        if (bodyRef.current) {
          bodyRef.current.position.y = Math.sin(sim.totalTime * 2.2) * 0.015;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0, relax);
        }
      }
    } else if (mode === CONTROL_MODES.SAILING && sim.boatRef?.current) {
      // Stand on aft deck holding the ship's helm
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
      if (bodyRef.current) {
        bodyRef.current.position.y = 0;
        bodyRef.current.rotation.set(-0.08, 0, -sim.boat.steerVel * 0.06);
      }
    } else if (mode === CONTROL_MODES.DRIVING_BIKE && sim.bikeRef?.current) {
      // Sit on the dirt bike saddle gripping handlebars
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
      if (bodyRef.current) {
        bodyRef.current.position.y = 0;
        bodyRef.current.rotation.set(-0.28, 0, 0);
      }
    }
  });

  return (
    <group ref={rootRef} position={[SHORE_X0 + 0.3, DOCK_Y, 0.15]} rotation={[0, riverTangentAngle(0) + 0.5, 0]}>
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

        {/* Right Arm */}
        <group ref={armRRef} position={[0.27, 1.19, 0]}>
          <mesh position={[0, -0.2, 0]} material={mats.jacket} castShadow>
            <boxGeometry args={[0.12, 0.38, 0.13]} />
          </mesh>
          <mesh position={[0, -0.43, 0]} material={mats.skin} castShadow>
            <boxGeometry args={[0.1, 0.1, 0.1]} />
          </mesh>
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
  );
}
