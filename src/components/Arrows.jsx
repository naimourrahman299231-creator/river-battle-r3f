import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONTROL_MODES, getGroundHeight } from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const TRAIL_MAX = 140;

export default function Arrows({ simRef }) {
  const { camera } = useThree();
  const groupRef = useRef();
  const arrowsRef = useRef([]);
  const cooldownRef = useRef(0);
  const trailCursorRef = useRef(0);
  const tmpCamDir = useMemo(() => new THREE.Vector3(), []);

  const assets = useMemo(() => {
    const softTex = createSoftParticleTexture();
    const trailPos = new Float32Array(TRAIL_MAX * 3);
    const trailCol = new Float32Array(TRAIL_MAX * 3);
    const trailLife = new Float32Array(TRAIL_MAX);
    for (let i = 0; i < TRAIL_MAX; i++) trailPos[i * 3 + 1] = -999;

    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    const trailMat = new THREE.PointsMaterial({
      map: softTex,
      size: 0.36,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    const shaftGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6);
    shaftGeo.rotateX(Math.PI / 2);
    const headGeo = new THREE.ConeGeometry(0.045, 0.16, 6);
    headGeo.rotateX(Math.PI / 2);
    const fletchGeo = new THREE.BoxGeometry(0.11, 0.01, 0.18);

    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 });
    const fletchMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.3,
      roughness: 0.7,
    });

    return {
      trailPos,
      trailCol,
      trailLife,
      trailGeo,
      trailMat,
      shaftGeo,
      headGeo,
      fletchGeo,
      shaftMat,
      headMat,
      fletchMat,
    };
  }, []);

  const emitTrail = (x, y, z) => {
    const idx = trailCursorRef.current;
    trailCursorRef.current = (idx + 1) % TRAIL_MAX;
    assets.trailPos[idx * 3] = x;
    assets.trailPos[idx * 3 + 1] = y;
    assets.trailPos[idx * 3 + 2] = z;
    assets.trailCol[idx * 3] = 1.0;
    assets.trailCol[idx * 3 + 1] = 0.92;
    assets.trailCol[idx * 3 + 2] = 0.7;
    assets.trailLife[idx] = 0.28;
  };

  useEffect(() => {
    const parent = groupRef.current;

    const fireArrow = () => {
      const sim = simRef.current;
      if (sim.controlMode !== CONTROL_MODES.ON_FOOT) return;
      if (!sim.started || sim.stats.isGameOver || sim.stats.isDying) return;
      if (cooldownRef.current > 0) return;

      cooldownRef.current = sim.stats.equipment?.bow ? 0.22 : 0.28;
      if ((sim.stats.quiverArrows ?? 30) <= 0) {
        cooldownRef.current = 0.85;
        sim.notify?.('No arrows in quiver — firing improvised arrow! Buy more from Merchants.');
      } else {
        sim.stats.quiverArrows -= 1;
      }
      sim.hasMovedSinceStart = true;
      sim.player.bowShootTimer = 0.34;

      const p = sim.player;
      let fwdX = -Math.sin(p.yaw);
      let fwdZ = -Math.cos(p.yaw);
      if (sim.hasMovedSinceStart) {
        camera.getWorldDirection(tmpCamDir);
        tmpCamDir.y = 0;
        if (tmpCamDir.lengthSq() > 0.001) {
          tmpCamDir.normalize();
          fwdX = tmpCamDir.x;
          fwdZ = tmpCamDir.z;
        }
      }

      const spawnPos = new THREE.Vector3(
        p.x + fwdX * 0.42,
        p.y + 1.24,
        p.z + fwdZ * 0.42
      );

      // Soft auto-aim assist toward nearby predators & hostile hunters in forward cone
      let bestTarget = null;
      let bestScore = Infinity;
      const beasts = sim.beasts || [];
      for (let i = 0; i < beasts.length; i++) {
        const b = beasts[i];
        if (!b.alive) continue;
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 34 || dist < 0.5) continue;
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.46 || dist < 7.5) {
          const score = dist * (1.2 - Math.max(0, dot));
          if (score < bestScore) {
            bestScore = score;
            bestTarget = b;
          }
        }
      }
      const npcs = sim.npcs || [];
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.role !== 'hunter' || !n.alive || n.dormant) continue;
        const dx = n.x - p.x;
        const dz = n.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 36 || dist < 0.5) continue;
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.46 || dist < 8.5) {
          const score = dist * (1.2 - Math.max(0, dot));
          if (score < bestScore) {
            bestScore = score;
            bestTarget = n;
          }
        }
      }

      const dir = new THREE.Vector3(fwdX, 0.08, fwdZ).normalize();
      if (bestTarget) {
        const dx = bestTarget.x - spawnPos.x;
        const dz = bestTarget.z - spawnPos.z;
        const dist = Math.hypot(dx, dz);
        const dy = bestTarget.y + 0.92 - spawnPos.y + dist * 0.015;
        dir.set(dx, dy, dz).normalize();
        p.yaw = Math.atan2(-dx, -dz);
      } else {
        p.yaw = Math.atan2(-fwdX, -fwdZ);
      }

      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(assets.shaftGeo, assets.shaftMat);
      const head = new THREE.Mesh(assets.headGeo, assets.headMat);
      head.position.z = 0.46;
      const f1 = new THREE.Mesh(assets.fletchGeo, assets.fletchMat);
      f1.position.z = -0.34;
      const f2 = new THREE.Mesh(assets.fletchGeo, assets.fletchMat);
      f2.position.z = -0.34;
      f2.rotation.z = Math.PI / 2;
      grp.add(shaft, head, f1, f2);

      grp.position.copy(spawnPos);
      grp.lookAt(spawnPos.clone().add(dir));
      parent?.add(grp);

      arrowsRef.current.push({
        group: grp,
        vel: dir.multiplyScalar(38),
        life: 2.6,
      });

      soundEngine.playBowShoot();
    };

    simRef.current.fireArrow = fireArrow;
    simRef.current.resetArrows = () => {
      for (const a of arrowsRef.current) parent?.remove(a.group);
      arrowsRef.current.length = 0;
    };

    return () => {
      for (const a of arrowsRef.current) parent?.remove(a.group);
      arrowsRef.current.length = 0;
    };
  }, [assets, simRef, camera, tmpCamDir]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;
    if (cooldownRef.current > 0) cooldownRef.current -= dt;
    const parent = groupRef.current;
    const arrows = arrowsRef.current;
    const beasts = sim.beasts || [];

    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i];
      a.life -= dt;
      a.vel.y -= 11.5 * dt;
      a.group.position.addScaledVector(a.vel, dt);
      a.group.lookAt(a.group.position.clone().add(a.vel));

      emitTrail(a.group.position.x, a.group.position.y, a.group.position.z);

      let remove = false;
      const beastDmg = 1 + (sim.stats.equipment?.bow ? 1 : 0);
      const hunterDmg = 28 + (sim.stats.equipment?.bow ? 15 : 0) + ((sim.stats.arrowBonusDmg || 0) > 0 ? 10 : 0);
      if ((sim.stats.arrowBonusDmg || 0) > 0 && a.life > 2.55) {
        // consume bonus charge lightly per shot only if needed
      }

      for (let j = 0; j < beasts.length; j++) {
        const b = beasts[j];
        if (!b.alive) continue;
        const dx = a.group.position.x - b.x;
        const dy = a.group.position.y - (b.y + 0.9);
        const dz = a.group.position.z - b.z;
        if (dx * dx + dy * dy + dz * dz < 1.55 * 1.55) {
          sim.damageBeast?.(b, beastDmg);
          remove = true;
          break;
        }
      }

      if (!remove) {
        const npcs = sim.npcs || [];
        for (let j = 0; j < npcs.length; j++) {
          const n = npcs[j];
          if (n.role !== 'hunter' || !n.alive || n.dormant) continue;
          const dx = a.group.position.x - n.x;
          const dy = a.group.position.y - (n.y + 1.0);
          const dz = a.group.position.z - n.z;
          if (dx * dx + dy * dy + dz * dz < 0.92 * 0.92) {
            sim.damageNPC?.(n, hunterDmg, 'player');
            remove = true;
            break;
          }
        }
      }

      const groundY = getGroundHeight(a.group.position.x, a.group.position.z);
      if (!remove && (a.group.position.y <= Math.max(0.05, groundY) || a.life <= 0)) {
        sim.emitParticle?.(
          a.group.position.x,
          Math.max(0.15, a.group.position.y),
          a.group.position.z,
          (Math.random() - 0.5) * 2,
          1.5,
          (Math.random() - 0.5) * 2,
          0.85,
          0.8,
          0.65,
          0.35,
          4.0
        );
        remove = true;
      }

      if (remove) {
        parent?.remove(a.group);
        arrows.splice(i, 1);
      }
    }

    // Update trail particles
    for (let i = 0; i < TRAIL_MAX; i++) {
      if (assets.trailLife[i] > 0) {
        assets.trailLife[i] -= dt;
        const frac = Math.max(0, assets.trailLife[i] / 0.28);
        assets.trailCol[i * 3] = frac;
        assets.trailCol[i * 3 + 1] = 0.92 * frac;
        assets.trailCol[i * 3 + 2] = 0.7 * frac;
        if (assets.trailLife[i] <= 0) assets.trailPos[i * 3 + 1] = -999;
      }
    }
    assets.trailGeo.attributes.position.needsUpdate = true;
    assets.trailGeo.attributes.color.needsUpdate = true;
  });

  return (
    <group ref={groupRef}>
      <points geometry={assets.trailGeo} material={assets.trailMat} frustumCulled={false} />
    </group>
  );
}
