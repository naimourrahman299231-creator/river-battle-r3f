import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  riverCenterX,
  riverHalfWidth,
  sampleWaterHeight,
} from '../utils/worldMath.js';
import {
  createSailTexture,
  createSoftParticleTexture,
  createWoodTextures,
} from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const SPRAY_COUNT = 160;

function createWoodenHullGeometry() {
  const lengthSegs = 24;
  const ringSegs = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const z = THREE.MathUtils.lerp(2.75, -3.25, t);
    const beam = Math.sin(Math.pow(t, 0.58) * Math.PI) * 1.18 + (1 - t) * 0.62;
    const sheerY = 0.58 + Math.pow(t, 2.2) * 0.42 + (1 - t) * 0.12;
    const keelY = -0.35 + Math.pow(t, 3.0) * 0.48;
    for (let j = 0; j <= ringSegs; j++) {
      const s = (j / ringSegs) * 2 - 1;
      const absS = Math.abs(s);
      const x = s * beam * (0.45 + 0.55 * Math.sqrt(absS));
      const y = THREE.MathUtils.lerp(keelY, sheerY, Math.pow(absS, 1.35));
      positions.push(x, y, z);
      uvs.push(t * 2.5, (s + 1) * 0.5);
    }
  }

  const stride = ringSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export default function Boat({ simRef, damageBoat, syncHud }) {
  const { camera } = useThree();
  const boatRef = useRef();
  const rudderRef = useRef();
  const turretRef = useRef();
  const sailRef = useRef();
  const flagRef = useRef();
  const lanternRef = useRef();

  const camPosSmooth = useMemo(() => new THREE.Vector3(riverCenterX(0), 6, 15), []);
  const camLookSmooth = useMemo(() => new THREE.Vector3(riverCenterX(0), 2, -16), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(), []);
  const desiredLookAt = useMemo(() => new THREE.Vector3(), []);

  const assets = useMemo(() => {
    const wood = createWoodTextures();
    const sailTex = createSailTexture();
    const softTex = createSoftParticleTexture();

    const hullGeo = createWoodenHullGeometry();
    const hullMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bump,
      bumpScale: 0.08,
      roughness: 0.48,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const darkOakMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      color: 0x7c4a2d,
      roughness: 0.55,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      metalness: 0.85,
      roughness: 0.24,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.78,
      roughness: 0.35,
    });

    const sailGeo = new THREE.PlaneGeometry(3.2, 3.1, 14, 14);
    const sailBasePos = new Float32Array(sailGeo.attributes.position.array);
    const sailMat = new THREE.MeshStandardMaterial({
      map: sailTex,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });

    const flagGeo = new THREE.PlaneGeometry(0.95, 0.34, 8, 2);
    flagGeo.translate(0.47, 0, 0);
    const flagBasePos = new Float32Array(flagGeo.attributes.position.array);

    const sprayPos = new Float32Array(SPRAY_COUNT * 3);
    const sprayVel = Array.from({ length: SPRAY_COUNT }, () => new THREE.Vector3());
    const sprayLife = new Float32Array(SPRAY_COUNT);
    for (let i = 0; i < SPRAY_COUNT; i++) {
      sprayLife[i] = Math.random();
      sprayPos[i * 3 + 1] = -99;
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
    const sprayMat = new THREE.PointsMaterial({
      map: softTex,
      color: 0xe0f7ff,
      size: 0.75,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    const ropes = [
      [[0, 5.2, -0.35], [-1.15, 0.65, 0.25]],
      [[0, 5.2, -0.35], [1.15, 0.65, 0.25]],
      [[0, 5.2, -0.35], [0, 1.15, -3.55]],
      [[0, 4.75, -0.35], [0, 0.72, 2.65]],
    ].map(([a, b]) => {
      const p1 = new THREE.Vector3(...a);
      const p2 = new THREE.Vector3(...b);
      const pos = p1.clone().add(p2).multiplyScalar(0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p2.clone().sub(p1).normalize()
      );
      return { pos, quat, len: p1.distanceTo(p2) };
    });

    return {
      hullGeo,
      hullMat,
      darkOakMat,
      brassMat,
      ironMat,
      sailGeo,
      sailBasePos,
      sailMat,
      flagGeo,
      flagBasePos,
      sprayGeo,
      sprayMat,
      sprayVel,
      sprayLife,
      ropes,
    };
  }, []);

  useEffect(() => {
    simRef.current.boatRef = boatRef;
    simRef.current.turretRef = turretRef;
  }, [simRef]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    sim.totalTime += dt;
    const t = sim.totalTime;
    const b = sim.boat;
    const stats = sim.stats;
    const keys = sim.keys;

    if (stats.invulnTimer > 0) stats.invulnTimer -= dt;
    if (stats.damageFlash > 0) stats.damageFlash = Math.max(0, stats.damageFlash - dt * 2.6);
    stats.shakeIntensity = Math.max(0, stats.shakeIntensity - dt * 2.8);

    const forwardX = -Math.sin(b.yaw);
    const forwardZ = -Math.cos(b.yaw);

    if (!stats.isDying && !stats.isGameOver && boatRef.current) {
      let steerInput = 0;
      if (keys.KeyA || keys.ArrowLeft) steerInput += 1;
      if (keys.KeyD || keys.ArrowRight) steerInput -= 1;

      const boostHeld = keys.Space || keys.ShiftLeft || keys.ShiftRight;
      let targetSpeed = 0.22;
      if (keys.KeyW || keys.ArrowUp) targetSpeed = 0.44;
      if (keys.KeyS || keys.ArrowDown) targetSpeed = -0.09;

      if (boostHeld && b.windEnergy > 0.05) {
        targetSpeed = 0.68;
        b.windEnergy = Math.max(0, b.windEnergy - dt * 0.34);
      } else {
        b.windEnergy = Math.min(1.0, b.windEnergy + dt * 0.16);
      }

      b.speed += (targetSpeed - b.speed) * (1 - Math.exp(-dt * 4.5));
      b.steerVel += (steerInput * 1.4 - b.steerVel) * (1 - Math.exp(-dt * 7.5));
      b.yaw += b.steerVel * dt * (0.55 + Math.abs(b.speed) * 1.2);

      const step = b.speed * dt * 60;
      b.x += -Math.sin(b.yaw) * step;
      b.z += -Math.cos(b.yaw) * step;
      if (step > 0) {
        stats.distance += step * 0.65;
        stats.score += step * 0.15;
      }

      // Riverbank gentle bounce
      const rCenter = riverCenterX(b.z);
      const rHalf = riverHalfWidth(b.z) - 2.1;
      const offset = b.x - rCenter;
      if (Math.abs(offset) > rHalf) {
        const sign = Math.sign(offset);
        b.x = rCenter + sign * rHalf;
        b.yaw += sign * 0.05;
        b.speed *= 0.94;
      }

      // Boulder collisions
      for (let i = 0; i < sim.activeRocks.length; i++) {
        const rk = sim.activeRocks[i];
        const dx = b.x - rk.x;
        const dz = b.z - rk.z;
        const distSq = dx * dx + dz * dz;
        const minDist = rk.radius + 1.25;
        if (distSq < minDist * minDist && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          b.x += (dx / dist) * (minDist - dist + 0.35);
          b.z += (dz / dist) * (minDist - dist + 0.35);
          b.speed *= 0.45;
          sim.spawnRipple(b.x, b.z, 1.5);
          damageBoat(18, 'Boulder Impact');
        }
      }

      const hBow = sampleWaterHeight(b.x + forwardX * 2.2, b.z + forwardZ * 2.2, t);
      const hStern = sampleWaterHeight(b.x - forwardX * 2.2, b.z - forwardZ * 2.2, t);
      const hMid = (hBow + hStern) * 0.5;
      boatRef.current.position.set(b.x, hMid + 0.08, b.z);
      boatRef.current.rotation.order = 'YXZ';
      boatRef.current.rotation.y = b.yaw;
      boatRef.current.rotation.x = Math.atan2(hBow - hStern, 4.4) - b.speed * 0.06;
      boatRef.current.rotation.z = -b.steerVel * 0.13 + Math.sin(t * 2.1) * 0.03;
      if (rudderRef.current) rudderRef.current.rotation.y = -b.steerVel * 0.45;
    } else if (stats.isDying && boatRef.current) {
      stats.deathTimer -= dt;
      boatRef.current.position.y -= dt * 1.45;
      boatRef.current.rotation.z += dt * 0.55;
      boatRef.current.rotation.x += dt * 0.35;
      if (Math.random() < 0.45) {
        sim.emitParticle(
          boatRef.current.position.x + (Math.random() - 0.5) * 2.5,
          Math.max(0.2, boatRef.current.position.y + 0.8),
          boatRef.current.position.z + (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 2,
          3.5 + Math.random() * 2,
          (Math.random() - 0.5) * 2,
          1.0,
          0.42,
          0.1,
          0.75,
          1.5
        );
      }
      if (stats.deathTimer <= 0) {
        stats.isDying = false;
        stats.isGameOver = true;
        syncHud();
      }
    }

    // Aim twin missile turret toward locked dragon
    const lockedDragon = sim.getLockedDragon ? sim.getLockedDragon() : null;
    if (turretRef.current && boatRef.current) {
      if (lockedDragon) {
        const localTarget = boatRef.current.worldToLocal(lockedDragon.group.position.clone());
        const yawAim = Math.atan2(-localTarget.x, -localTarget.z);
        turretRef.current.rotation.y = THREE.MathUtils.lerp(
          turretRef.current.rotation.y,
          THREE.MathUtils.clamp(yawAim, -0.9, 0.9),
          0.14
        );
        const pitchAim = Math.atan2(
          localTarget.y - 0.9,
          Math.hypot(localTarget.x, localTarget.z)
        );
        turretRef.current.rotation.x = THREE.MathUtils.lerp(
          turretRef.current.rotation.x,
          THREE.MathUtils.clamp(pitchAim, -0.1, 0.75),
          0.14
        );
      } else {
        turretRef.current.rotation.y = THREE.MathUtils.lerp(turretRef.current.rotation.y, 0, 0.1);
        turretRef.current.rotation.x = THREE.MathUtils.lerp(turretRef.current.rotation.x, 0.12, 0.1);
      }
    }

    if (lanternRef.current) {
      lanternRef.current.intensity = sim.lanternIntensity + Math.sin(t * 9.0) * 0.08;
    }

    // Sail & Pennant Wind Animation
    if (sailRef.current) {
      const sPos = assets.sailGeo.attributes.position;
      const sailBillow = 0.25 + Math.max(0, b.speed) * 0.85;
      for (let i = 0; i < sPos.count; i++) {
        const bx = assets.sailBasePos[i * 3];
        const by = assets.sailBasePos[i * 3 + 1];
        const nx = bx / 1.6;
        const ny = by / 1.55;
        const belly = Math.max(0, (1 - nx * nx * 0.8) * (1 - ny * ny * 0.85));
        const flutter = Math.sin(t * 5.2 + bx * 2.4 + by * 1.5) * 0.055;
        sPos.setZ(i, -belly * sailBillow + flutter * (0.4 + Math.abs(nx)));
      }
      sPos.needsUpdate = true;
      assets.sailGeo.computeVertexNormals();
    }

    if (flagRef.current) {
      const fPos = assets.flagGeo.attributes.position;
      for (let i = 0; i < fPos.count; i++) {
        const fx = assets.flagBasePos[i * 3];
        fPos.setZ(i, Math.sin(t * 9.5 - fx * 6.5) * 0.12 * fx);
      }
      fPos.needsUpdate = true;
    }

    // Periodic hull ripples
    b.rippleTimer += dt;
    if (b.rippleTimer >= Math.max(0.22, 0.65 - Math.abs(b.speed) * 0.7)) {
      b.rippleTimer = 0;
      sim.spawnRipple(b.x - forwardX * 2.1, b.z - forwardZ * 2.1, 0.55 + Math.abs(b.speed) * 0.9);
    }

    // Bow & Stern Spray Particles
    const spAttr = assets.sprayGeo.attributes.position;
    for (let i = 0; i < SPRAY_COUNT; i++) {
      assets.sprayLife[i] -= dt * (1.25 + Math.abs(b.speed));
      if (assets.sprayLife[i] <= 0 && !stats.isDying && !stats.isGameOver) {
        assets.sprayLife[i] = 0.6 + Math.random() * 0.5;
        const atBow = Math.random() < 0.45;
        const side = (Math.random() > 0.5 ? 1 : -1) * (atBow ? 0.55 : 0.85);
        const rightX = Math.cos(b.yaw);
        const rightZ = -Math.sin(b.yaw);
        const along = atBow ? 2.4 : -2.5;
        spAttr.setXYZ(i, b.x + forwardX * along + rightX * side, 0.15, b.z + forwardZ * along + rightZ * side);
        assets.sprayVel[i].set(
          rightX * side * (0.7 + Math.random() * 1.1) - forwardX * 0.8,
          0.7 + Math.random() * (0.9 + Math.abs(b.speed) * 2.0),
          rightZ * side * (0.7 + Math.random() * 1.1) - forwardZ * 0.8
        );
      } else {
        spAttr.setXYZ(
          i,
          spAttr.getX(i) + assets.sprayVel[i].x * dt,
          spAttr.getY(i) + assets.sprayVel[i].y * dt,
          spAttr.getZ(i) + assets.sprayVel[i].z * dt
        );
        assets.sprayVel[i].y -= 4.2 * dt;
      }
    }
    spAttr.needsUpdate = true;

    // Camera Modes & Screen Shake
    if (!sim.isDragging && sim.camMode === 0) sim.orbitYaw *= Math.exp(-dt * 1.6);

    if (sim.camMode === 0) {
      const totalYaw = b.yaw + 0.18 + sim.orbitYaw;
      const dist = sim.orbitZoom + 2.5;
      const height = 2.6 + Math.sin(sim.orbitPitch) * dist * 0.36;
      desiredCamPos.set(b.x + Math.sin(totalYaw) * dist, Math.max(1.8, height), b.z + Math.cos(totalYaw) * dist);
      desiredLookAt.set(b.x + forwardX * 18.0, 2.4, b.z + forwardZ * 18.0);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 58 + Math.max(0, b.speed) * 16, 0.08);
    } else if (sim.camMode === 1) {
      const dist = sim.orbitZoom + 1.5;
      desiredCamPos.set(
        b.x - forwardX * dist + Math.cos(b.yaw) * 3.8,
        4.4,
        b.z - forwardZ * dist - Math.sin(b.yaw) * 3.8
      );
      if (lockedDragon && boatRef.current) {
        desiredLookAt.copy(lockedDragon.group.position).lerp(boatRef.current.position, 0.32);
      } else {
        desiredLookAt.set(b.x + forwardX * 26, 6.0, b.z + forwardZ * 26);
      }
      camera.fov = THREE.MathUtils.lerp(camera.fov, 54, 0.08);
    } else {
      const boatY = boatRef.current ? boatRef.current.position.y : 0.1;
      desiredCamPos.set(b.x - forwardX * 0.85, boatY + 2.0, b.z - forwardZ * 0.85);
      desiredLookAt.set(b.x + forwardX * 24, boatY + 3.0, b.z + forwardZ * 24);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 68, 0.08);
    }

    camera.updateProjectionMatrix();
    const camSmooth = sim.camMode === 2 ? 0.34 : 1 - Math.exp(-dt * 6.8);
    camPosSmooth.lerp(desiredCamPos, camSmooth);
    camLookSmooth.lerp(desiredLookAt, camSmooth);

    const shakeX = (Math.random() - 0.5) * stats.shakeIntensity * 0.9;
    const shakeY = (Math.random() - 0.5) * stats.shakeIntensity * 0.9;
    camera.position.set(camPosSmooth.x + shakeX, camPosSmooth.y + shakeY, camPosSmooth.z);
    camera.lookAt(camLookSmooth);

    // Ambient River Audio
    const spdNorm = THREE.MathUtils.clamp(Math.abs(b.speed) / 0.68, 0.1, 1.0);
    soundEngine.updateWater(spdNorm);
  });

  return (
    <>
      <group ref={boatRef} position={[riverCenterX(0), 0.1, 0]}>
        <mesh geometry={assets.hullGeo} material={assets.hullMat} castShadow receiveShadow />
        <mesh position={[0, 0.25, 0.55]} material={assets.hullMat} receiveShadow>
          <boxGeometry args={[1.36, 0.12, 3.25]} />
        </mesh>
        <mesh position={[0, 0.56, 1.55]} material={assets.darkOakMat} castShadow>
          <boxGeometry args={[1.65, 0.12, 0.45]} />
        </mesh>
        <mesh position={[0, 0.56, -0.65]} material={assets.darkOakMat} castShadow>
          <boxGeometry args={[1.85, 0.12, 0.45]} />
        </mesh>
        <mesh position={[0, 0.34, 2.75]} material={assets.darkOakMat} castShadow>
          <boxGeometry args={[1.22, 0.68, 0.16]} />
        </mesh>

        {/* Rudder & Tiller */}
        <group ref={rudderRef} position={[0, 0.15, 2.86]}>
          <mesh position={[0, -0.25, 0.25]} material={assets.darkOakMat}>
            <boxGeometry args={[0.1, 0.85, 0.65]} />
          </mesh>
          <mesh position={[0, 0.48, -0.35]} rotation={[Math.PI / 2, 0, 0]} material={assets.brassMat}>
            <cylinderGeometry args={[0.04, 0.05, 1.15, 8]} />
          </mesh>
        </group>

        {/* Twin Bow-Mounted Homing Missile Launcher */}
        <mesh position={[0, 0.72, -2.32]} material={assets.ironMat}>
          <cylinderGeometry args={[0.42, 0.5, 0.24, 12]} />
        </mesh>
        <group ref={turretRef} position={[0, 0.92, -2.32]}>
          <mesh material={assets.brassMat}>
            <boxGeometry args={[0.68, 0.26, 0.55]} />
          </mesh>
          <mesh position={[-0.24, 0.06, -0.35]} rotation={[Math.PI / 2, 0, 0]} material={assets.ironMat}>
            <cylinderGeometry args={[0.11, 0.12, 0.95, 10]} />
          </mesh>
          <mesh position={[0.24, 0.06, -0.35]} rotation={[Math.PI / 2, 0, 0]} material={assets.ironMat}>
            <cylinderGeometry args={[0.11, 0.12, 0.95, 10]} />
          </mesh>
          <mesh position={[-0.24, 0.06, -0.84]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.085, 0.24, 8]} />
            <meshStandardMaterial color={0xf97316} emissive={0xea580c} emissiveIntensity={0.9} />
          </mesh>
          <mesh position={[0.24, 0.06, -0.84]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.085, 0.24, 8]} />
            <meshStandardMaterial color={0xf97316} emissive={0xea580c} emissiveIntensity={0.9} />
          </mesh>
        </group>

        {/* Bowsprit & Prow Lantern */}
        <mesh position={[0, 1.12, -3.55]} rotation={[Math.PI * 0.42, 0, 0]} material={assets.darkOakMat} castShadow>
          <cylinderGeometry args={[0.05, 0.09, 1.75, 8]} />
        </mesh>
        <mesh position={[0, 1.06, -4.18]} material={assets.brassMat}>
          <cylinderGeometry args={[0.025, 0.025, 0.32, 6]} />
        </mesh>
        <mesh position={[0, 0.88, -4.18]}>
          <cylinderGeometry args={[0.14, 0.11, 0.28, 8]} />
          <meshBasicMaterial color={0xffdf7a} />
        </mesh>
        <mesh position={[0, 1.05, -4.18]} material={assets.brassMat}>
          <coneGeometry args={[0.19, 0.15, 8]} />
        </mesh>
        <pointLight ref={lanternRef} position={[0, 0.95, -4.15]} color={0xffb84d} intensity={0.5} distance={32} decay={1.7} />

        {/* Mast, Yardarm, Sail & Rigging */}
        <mesh position={[0, 2.85, -0.35]} material={assets.darkOakMat} castShadow>
          <cylinderGeometry args={[0.08, 0.13, 5.4, 10]} />
        </mesh>
        <mesh position={[0, 4.75, -0.32]} rotation={[0, 0, Math.PI / 2]} material={assets.darkOakMat} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 3.55, 8]} />
        </mesh>
        <mesh position={[0, 1.55, -0.32]} rotation={[0, 0, Math.PI / 2]} material={assets.darkOakMat}>
          <cylinderGeometry args={[0.04, 0.04, 3.3, 8]} />
        </mesh>
        <mesh ref={sailRef} position={[0, 3.15, -0.45]} geometry={assets.sailGeo} material={assets.sailMat} castShadow />
        <mesh ref={flagRef} position={[0, 5.45, -0.35]} rotation={[0, Math.PI * 0.5, 0]} geometry={assets.flagGeo}>
          <meshStandardMaterial color={0xe11d48} side={THREE.DoubleSide} roughness={0.65} />
        </mesh>

        {assets.ropes.map((r, idx) => (
          <mesh key={idx} position={r.pos} quaternion={r.quat}>
            <cylinderGeometry args={[0.015, 0.015, r.len, 5]} />
            <meshStandardMaterial color={0xd6c3a5} roughness={0.9} />
          </mesh>
        ))}
      </group>

      <points geometry={assets.sprayGeo} material={assets.sprayMat} frustumCulled={false} />
    </>
  );
}
