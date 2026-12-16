import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CONTROL_MODES,
  DOCK_Y,
  SHORE_X0,
  getGroundHeight,
  riverTangentAngle,
} from '../utils/worldMath.js';

function preventTerrainClip(pivotX, pivotY, pivotZ, camX, camY, camZ, clearance = 0.6) {
  let safeY = camY;
  const steps = [0.35, 0.6, 0.82, 1.0];
  for (let i = 0; i < steps.length; i++) {
    const t = steps[i];
    const sx = THREE.MathUtils.lerp(pivotX, camX, t);
    const sy = THREE.MathUtils.lerp(pivotY, safeY, t);
    const sz = THREE.MathUtils.lerp(pivotZ, camZ, t);
    const minY = Math.max(0.1, getGroundHeight(sx, sz)) + clearance;
    if (sy < minY) {
      safeY += (minY - sy) / t;
    }
  }
  return safeY;
}

export default function CameraController({ simRef }) {
  const { camera } = useThree();

  const initYaw = riverTangentAngle(0) + 0.5;
  const camPosSmooth = useMemo(
    () =>
      new THREE.Vector3(
        SHORE_X0 + 0.3 - Math.sin(initYaw + 0.65) * 2.85,
        DOCK_Y + 1.5,
        0.15 - Math.cos(initYaw + 0.65) * 2.85
      ),
    [initYaw]
  );
  const camLookSmooth = useMemo(() => new THREE.Vector3(SHORE_X0 + 0.5, DOCK_Y + 1.15, 0.35), []);
  const desiredCamPos = useMemo(() => new THREE.Vector3(), []);
  const desiredLookAt = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    const mode = sim.controlMode;
    const stats = sim.stats;
    const lockedDragon = sim.getLockedDragon ? sim.getLockedDragon() : null;
    const orbiting = sim.isDragging || sim.isPointerLocked;

    if (mode === CONTROL_MODES.SAILING) {
      const b = sim.boat;
      const fwdX = -Math.sin(b.yaw);
      const fwdZ = -Math.cos(b.yaw);

      if (!orbiting && sim.camMode === 0) sim.orbitYaw *= Math.exp(-dt * 1.4);

      if (sim.camMode === 0) {
        const totalYaw = b.yaw + 0.18 + sim.orbitYaw;
        const dist = sim.orbitZoom + 2.5;
        const pitch = THREE.MathUtils.clamp(sim.orbitPitch, -0.1, 1.05);
        const cx = b.x + Math.sin(totalYaw) * Math.cos(pitch) * dist;
        const cz = b.z + Math.cos(totalYaw) * Math.cos(pitch) * dist;
        const height = 2.6 + Math.sin(pitch) * dist * 0.48;
        desiredCamPos.set(cx, Math.max(1.6, height), cz);
        desiredLookAt.set(b.x + fwdX * 18.0, 2.4, b.z + fwdZ * 18.0);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 58 + Math.max(0, b.speed) * 16, 0.08);
      } else if (sim.camMode === 1) {
        const dist = sim.orbitZoom + 1.5;
        desiredCamPos.set(
          b.x - fwdX * dist + Math.cos(b.yaw) * 3.8,
          4.4,
          b.z - fwdZ * dist - Math.sin(b.yaw) * 3.8
        );
        if (lockedDragon && sim.boatRef?.current) {
          desiredLookAt.copy(lockedDragon.group.position).lerp(sim.boatRef.current.position, 0.32);
        } else {
          desiredLookAt.set(b.x + fwdX * 26, 6.0, b.z + fwdZ * 26);
        }
        camera.fov = THREE.MathUtils.lerp(camera.fov, 54, 0.08);
      } else {
        const boatY = sim.boatRef?.current ? sim.boatRef.current.position.y : 0.1;
        desiredCamPos.set(b.x - fwdX * 0.85, boatY + 2.0, b.z - fwdZ * 0.85);
        desiredLookAt.set(b.x + fwdX * 24, boatY + 3.0, b.z + fwdZ * 24);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 68, 0.08);
      }
    } else if (mode === CONTROL_MODES.DRIVING_BIKE) {
      const bk = sim.bike;
      const fwdX = -Math.sin(bk.yaw);
      const fwdZ = -Math.cos(bk.yaw);
      const speedNorm = THREE.MathUtils.clamp(Math.abs(bk.speed) / 36, 0, 1);

      if (!orbiting && Math.abs(bk.speed) > 1.5) {
        sim.orbitYaw *= Math.exp(-dt * 2.2);
      }

      if (sim.camMode === 2) {
        desiredCamPos.set(bk.x + fwdX * 0.15, bk.y + 1.48, bk.z + fwdZ * 0.15);
        desiredLookAt.set(bk.x + fwdX * 16.0, bk.y + 1.35 + bk.pitch * 8.0, bk.z + fwdZ * 16.0);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 66 + speedNorm * 14, 0.1);
      } else {
        const totalYaw = bk.yaw + sim.orbitYaw;
        const dist = THREE.MathUtils.clamp(sim.orbitZoom * 0.56, 4.8, 12.0) + speedNorm * 1.4;
        const pitch = THREE.MathUtils.clamp(sim.orbitPitch, -0.25, 1.05);
        const cosP = Math.cos(pitch);
        const cx = bk.x + Math.sin(totalYaw) * cosP * dist;
        const cz = bk.z + Math.cos(totalYaw) * cosP * dist;
        const rawY = bk.y + 1.7 + Math.sin(pitch) * dist * 0.65;
        const safeY = preventTerrainClip(bk.x, bk.y + 1.2, bk.z, cx, rawY, cz, 0.72);
        desiredCamPos.set(cx, safeY, cz);
        desiredLookAt.set(
          bk.x + fwdX * (5.5 + speedNorm * 4.5),
          bk.y + 1.25,
          bk.z + fwdZ * (5.5 + speedNorm * 4.5)
        );
        camera.fov = THREE.MathUtils.lerp(camera.fov, 58 + speedNorm * 15, 0.09);
      }
    } else if (mode === CONTROL_MODES.DRIVING_CAR) {
      const car = sim.cars?.[sim.activeCarIndex] || sim.cars?.[0];
      if (car) {
        const fwdX = -Math.sin(car.yaw);
        const fwdZ = -Math.cos(car.yaw);
        const speedNorm = THREE.MathUtils.clamp(Math.abs(car.speed) / 41, 0, 1);

        if (!orbiting && Math.abs(car.speed) > 1.5) {
          sim.orbitYaw *= Math.exp(-dt * 2.2);
        }

        if (sim.camMode === 2) {
          desiredCamPos.set(car.x + fwdX * 0.2, car.y + 1.58, car.z + fwdZ * 0.2);
          desiredLookAt.set(car.x + fwdX * 18.0, car.y + 1.45 + car.pitch * 9.0, car.z + fwdZ * 18.0);
          camera.fov = THREE.MathUtils.lerp(camera.fov, 68 + speedNorm * 12, 0.1);
        } else {
          const totalYaw = car.yaw + sim.orbitYaw;
          const dist = THREE.MathUtils.clamp(sim.orbitZoom * 0.64, 6.0, 14.5) + speedNorm * 1.8;
          const pitch = THREE.MathUtils.clamp(sim.orbitPitch, -0.25, 1.05);
          const cosP = Math.cos(pitch);
          const cx = car.x + Math.sin(totalYaw) * cosP * dist;
          const cz = car.z + Math.cos(totalYaw) * cosP * dist;
          const rawY = car.y + 2.0 + Math.sin(pitch) * dist * 0.62;
          const safeY = preventTerrainClip(car.x, car.y + 1.35, car.z, cx, rawY, cz, 0.85);
          desiredCamPos.set(cx, safeY, cz);
          desiredLookAt.set(
            car.x + fwdX * (6.5 + speedNorm * 5.0),
            car.y + 1.35,
            car.z + fwdZ * (6.5 + speedNorm * 5.0)
          );
          camera.fov = THREE.MathUtils.lerp(camera.fov, 58 + speedNorm * 16, 0.09);
        }
      }
    } else {
      // ON_FOOT — GTA V 360° World-Space Orbit Follow Camera
      const p = sim.player;
      const fwdX = -Math.sin(p.yaw);
      const fwdZ = -Math.cos(p.yaw);

      if (!sim.hasMovedSinceStart && sim.camMode === 0 && !orbiting) {
        // Cinematic angled medium/close-up shot on the dock showing idle smoking
        const angle = p.yaw + 0.65;
        const dist = 2.85;
        desiredCamPos.set(
          p.x - Math.sin(angle) * dist,
          p.y + 1.5,
          p.z - Math.cos(angle) * dist
        );
        desiredLookAt.set(p.x + 0.2, p.y + 1.15, p.z + 0.2);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 50, 0.08);
      } else if (sim.camMode === 2) {
        desiredCamPos.set(p.x + fwdX * 0.14, p.y + 1.55, p.z + fwdZ * 0.14);
        desiredLookAt.set(p.x + fwdX * 14.0, p.y + 1.45, p.z + fwdZ * 14.0);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 64, 0.1);
      } else {
        // Gentle GTA-style auto-follow behind moving player when not actively orbiting
        if (!orbiting && p.isMoving && Math.abs(sim.keys?.KeyA ? 1 : 0) === 0 && Math.abs(sim.keys?.KeyD ? 1 : 0) === 0) {
          let yawDiff = ((p.yaw - sim.orbitYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          sim.orbitYaw += yawDiff * (1 - Math.exp(-dt * 1.15));
        }

        const camYaw = sim.orbitYaw;
        const camFwdX = -Math.sin(camYaw);
        const camFwdZ = -Math.cos(camYaw);
        const camRightX = Math.cos(camYaw);
        const camRightZ = -Math.sin(camYaw);
        const pitch = THREE.MathUtils.clamp(sim.orbitPitch, -0.32, 1.12);
        const isAiming = p.bowShootTimer > 0.02 || p.rifleShootTimer > 0.02;
        const baseDist = THREE.MathUtils.clamp(sim.orbitZoom * 0.4, 3.2, 9.6);
        const dist = isAiming ? baseDist * 0.82 : baseDist;
        const shoulderOffset = isAiming ? 0.44 : 0.32;
        const cosP = Math.cos(pitch);

        const cx = p.x + Math.sin(camYaw) * cosP * dist + camRightX * shoulderOffset;
        const cz = p.z + Math.cos(camYaw) * cosP * dist + camRightZ * shoulderOffset;
        const pivotY = p.y + 1.42;
        const rawY = pivotY + 0.28 + Math.sin(pitch) * dist * 0.7;
        const safeY = preventTerrainClip(p.x, pivotY, p.z, cx, rawY, cz, 0.58);

        desiredCamPos.set(cx, safeY, cz);
        desiredLookAt.set(
          p.x + camFwdX * 2.2 + camRightX * shoulderOffset * 0.85,
          p.y + 1.38,
          p.z + camFwdZ * 2.2 + camRightZ * shoulderOffset * 0.85
        );
        const targetFov = isAiming ? 51 : p.isSprinting ? 63 : 57;
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.1);
      }
    }

    camera.updateProjectionMatrix();

    let followRate = 7.2;
    if (mode === CONTROL_MODES.DRIVING_BIKE) {
      followRate = 9.5 + THREE.MathUtils.clamp(Math.abs(sim.bike.speed) / 36, 0, 1) * 5.5;
    } else if (mode === CONTROL_MODES.DRIVING_CAR) {
      const car = sim.cars?.[sim.activeCarIndex] || sim.cars?.[0];
      const sp = car ? Math.abs(car.speed) : 0;
      followRate = 9.0 + THREE.MathUtils.clamp(sp / 41, 0, 1) * 6.0;
    } else if (mode === CONTROL_MODES.ON_FOOT) {
      followRate = !sim.hasMovedSinceStart ? 4.5 : orbiting ? 18.0 : 10.5;
    }
    const camSmooth = sim.camMode === 2 ? 0.38 : 1 - Math.exp(-dt * followRate);
    camPosSmooth.lerp(desiredCamPos, camSmooth);
    camLookSmooth.lerp(desiredLookAt, camSmooth);

    const shakeX = (Math.random() - 0.5) * stats.shakeIntensity * 0.9;
    const shakeY = (Math.random() - 0.5) * stats.shakeIntensity * 0.9;
    camera.position.set(camPosSmooth.x + shakeX, camPosSmooth.y + shakeY, camPosSmooth.z);
    camera.lookAt(camLookSmooth);
  });

  return null;
}
