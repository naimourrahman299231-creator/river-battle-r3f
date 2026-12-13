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

    if (mode === CONTROL_MODES.SAILING) {
      const b = sim.boat;
      const fwdX = -Math.sin(b.yaw);
      const fwdZ = -Math.cos(b.yaw);

      if (!sim.isDragging && sim.camMode === 0) sim.orbitYaw *= Math.exp(-dt * 1.6);

      if (sim.camMode === 0) {
        const totalYaw = b.yaw + 0.18 + sim.orbitYaw;
        const dist = sim.orbitZoom + 2.5;
        const height = 2.6 + Math.sin(sim.orbitPitch) * dist * 0.36;
        desiredCamPos.set(
          b.x + Math.sin(totalYaw) * dist,
          Math.max(1.8, height),
          b.z + Math.cos(totalYaw) * dist
        );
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

      if (!sim.isDragging && Math.abs(bk.speed) > 1.5) {
        sim.orbitYaw *= Math.exp(-dt * 2.4);
      }

      if (sim.camMode === 2) {
        desiredCamPos.set(bk.x + fwdX * 0.15, bk.y + 1.48, bk.z + fwdZ * 0.15);
        desiredLookAt.set(bk.x + fwdX * 16.0, bk.y + 1.35 + bk.pitch * 8.0, bk.z + fwdZ * 16.0);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 66 + speedNorm * 14, 0.1);
      } else {
        const totalYaw = bk.yaw + sim.orbitYaw;
        const dist = THREE.MathUtils.clamp(sim.orbitZoom * 0.56, 4.8, 12.0) + speedNorm * 1.4;
        const height = 2.0 + Math.sin(sim.orbitPitch) * dist * 0.45;
        const cx = bk.x + Math.sin(totalYaw) * dist;
        const cz = bk.z + Math.cos(totalYaw) * dist;
        const minGroundY = getGroundHeight(cx, cz) + 0.75;
        desiredCamPos.set(cx, Math.max(minGroundY, bk.y + height), cz);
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

        if (!sim.isDragging && Math.abs(car.speed) > 1.5) {
          sim.orbitYaw *= Math.exp(-dt * 2.4);
        }

        if (sim.camMode === 2) {
          desiredCamPos.set(car.x + fwdX * 0.2, car.y + 1.58, car.z + fwdZ * 0.2);
          desiredLookAt.set(car.x + fwdX * 18.0, car.y + 1.45 + car.pitch * 9.0, car.z + fwdZ * 18.0);
          camera.fov = THREE.MathUtils.lerp(camera.fov, 68 + speedNorm * 12, 0.1);
        } else {
          const totalYaw = car.yaw + sim.orbitYaw;
          const dist = THREE.MathUtils.clamp(sim.orbitZoom * 0.64, 6.0, 14.5) + speedNorm * 1.8;
          const height = 2.4 + Math.sin(sim.orbitPitch) * dist * 0.42;
          const cx = car.x + Math.sin(totalYaw) * dist;
          const cz = car.z + Math.cos(totalYaw) * dist;
          const minGroundY = getGroundHeight(cx, cz) + 0.85;
          desiredCamPos.set(cx, Math.max(minGroundY, car.y + height), cz);
          desiredLookAt.set(
            car.x + fwdX * (6.5 + speedNorm * 5.0),
            car.y + 1.35,
            car.z + fwdZ * (6.5 + speedNorm * 5.0)
          );
          camera.fov = THREE.MathUtils.lerp(camera.fov, 58 + speedNorm * 16, 0.09);
        }
      }
    } else {
      // ON_FOOT
      const p = sim.player;
      const fwdX = -Math.sin(p.yaw);
      const fwdZ = -Math.cos(p.yaw);

      if (!sim.hasMovedSinceStart && sim.camMode === 0 && !sim.isDragging) {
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
        desiredCamPos.set(p.x + fwdX * 0.12, p.y + 1.55, p.z + fwdZ * 0.12);
        desiredLookAt.set(p.x + fwdX * 14.0, p.y + 1.45, p.z + fwdZ * 14.0);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 64, 0.1);
      } else {
        const totalYaw = p.yaw + sim.orbitYaw;
        const dist = THREE.MathUtils.clamp(sim.orbitZoom * 0.48, 3.8, 10.5);
        const height = 1.85 + Math.sin(sim.orbitPitch) * dist * 0.45;
        const cx = p.x + Math.sin(totalYaw) * dist;
        const cz = p.z + Math.cos(totalYaw) * dist;
        const minGroundY = getGroundHeight(cx, cz) + 0.65;
        desiredCamPos.set(cx, Math.max(minGroundY, p.y + height), cz);
        desiredLookAt.set(p.x + fwdX * 2.2, p.y + 1.25, p.z + fwdZ * 2.2);
        camera.fov = THREE.MathUtils.lerp(camera.fov, p.isSprinting ? 62 : 58, 0.09);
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
      followRate = !sim.hasMovedSinceStart ? 4.5 : 8.5;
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
