import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CONTROL_MODES,
  getActiveTarget,
  getGroundHeight,
  getSnowFactor,
  isOnDock,
  isWalkable,
  mulberry32,
  resolveLandCollisions,
  riverCenterX,
  riverHalfWidth,
  terrainHeight,
} from '../utils/worldMath.js';
import { createTigerTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const BEAST_SLOTS = 18;

function shortestAngleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function buildBeastMesh(isTiger, mats) {
  const grp = new THREE.Group();
  const bodyMat = (isTiger ? mats.tigerBody : mats.lionBody).clone();

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.68, 1.75), bodyMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  grp.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.54, 0.62), bodyMat);
  head.position.set(0, 1.15, 1.05);
  head.castShadow = true;
  grp.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.26), mats.snout);
  snout.position.set(0, 1.04, 1.4);
  grp.add(snout);

  const earGeo = new THREE.ConeGeometry(0.11, 0.2, 4);
  const earL = new THREE.Mesh(earGeo, bodyMat);
  earL.position.set(-0.2, 1.48, 1.0);
  const earR = new THREE.Mesh(earGeo, bodyMat);
  earR.position.set(0.2, 1.48, 1.0);
  grp.add(earL, earR);

  if (!isTiger) {
    const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), mats.lionMane);
    mane.position.set(0, 1.18, 0.82);
    mane.scale.set(1.05, 1.12, 0.85);
    mane.castShadow = true;
    grp.add(mane);
  }

  const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
  legGeo.translate(0, -0.34, 0);
  const legOffsets = [
    [-0.26, 0.68, 0.62],
    [0.26, 0.68, 0.62],
    [-0.26, 0.68, -0.62],
    [0.26, 0.68, -0.62],
  ];
  const legs = legOffsets.map(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    grp.add(leg);
    return leg;
  });

  const tail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 1.0, 6),
    isTiger ? mats.tigerDark : mats.lionMane
  );
  tail.position.set(0, 1.02, -1.15);
  tail.rotation.x = -0.7;
  grp.add(tail);

  return { group: grp, legs, tail, bodyMat };
}

export default function Beasts({ simRef, damagePlayer, syncHud, notify }) {
  const groupRef = useRef();

  const mats = useMemo(() => {
    const tigerTex = createTigerTexture();
    return {
      tigerBody: new THREE.MeshStandardMaterial({ map: tigerTex, roughness: 0.7 }),
      tigerDark: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 }),
      lionBody: new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.75 }),
      lionMane: new THREE.MeshStandardMaterial({ color: 0x6b3a17, roughness: 0.88 }),
      snout: new THREE.MeshStandardMaterial({ color: 0xf3d49b, roughness: 0.7 }),
    };
  }, []);

  const poolRef = useRef([]);

  useEffect(() => {
    const parent = groupRef.current;
    const pool = [];
    for (let i = 0; i < BEAST_SLOTS; i++) {
      const isTiger = i % 2 === 0;
      const side = i % 2 === 0 ? -1 : 1;
      const rand = mulberry32(i * 911 + 31);
      const meshData = buildBeastMesh(isTiger, mats);
      parent?.add(meshData.group);

      const baseZ = -18 - i * 26;
      const bankOffset = 3.0 + rand() * 5.0;
      const initX = riverCenterX(baseZ) + side * (riverHalfWidth(baseZ) + bankOffset);
      const maxHp = isTiger ? 2 : 3;

      pool.push({
        ...meshData,
        isTiger,
        label: isTiger ? 'Tiger' : 'Lion',
        side,
        baseZ,
        bankOffset,
        walkPhase: rand() * 6.28,
        dir: rand() > 0.5 ? 1 : -1,
        speed: 1.9 + rand() * 1.1,
        paceRange: 10 + rand() * 8,
        zLocal: 0,
        x: initX,
        y: terrainHeight(initX, baseZ),
        z: baseZ,
        yaw: 0,
        hp: maxHp,
        maxHp,
        hitFlash: 0,
        state: 'PATROL',
        attackCooldown: 0,
        roarCooldown: 0,
        alive: true,
      });
    }
    poolRef.current = pool;
    simRef.current.beasts = pool;

    simRef.current.damageBeast = (beast, dmg = 1) => {
      if (!beast || !beast.alive) return;
      const sim = simRef.current;
      beast.hp -= dmg;
      beast.hitFlash = 0.22;
      beast.state = 'CHASE';
      soundEngine.playArrowHit();

      sim.emitExplosion?.(beast.x, beast.y + 0.95, beast.z, 18, 0.45);

      if (beast.hp <= 0) {
        sim.emitExplosion?.(beast.x, beast.y + 1.0, beast.z, 42, 0.85);
        soundEngine.playExplosion(false);
        sim.stats.score += 150;
        sim.stats.gold = (sim.stats.gold || 0) + 20;
        sim.stats.beastsHunted = (sim.stats.beastsHunted || 0) + 1;
        notify?.(`${beast.label} Defeated! +150 Score · +20 Gold`);
        syncHud?.();

        // Respawn further ahead on a jungle bank
        const active = getActiveTarget(sim);
        beast.baseZ = active.z - 115 - Math.random() * 160;
        beast.zLocal = 0;
        beast.hp = beast.maxHp;
        beast.state = 'PATROL';
        beast.x = riverCenterX(beast.baseZ) + beast.side * (riverHalfWidth(beast.baseZ) + beast.bankOffset);
        beast.z = beast.baseZ;
        beast.y = terrainHeight(beast.x, beast.z);
      }
    };

    simRef.current.resetBeasts = () => {
      pool.forEach((b, idx) => {
        b.baseZ = -18 - idx * 26;
        b.zLocal = 0;
        b.hp = b.maxHp;
        b.hitFlash = 0;
        b.state = 'PATROL';
        b.attackCooldown = 0;
        b.roarCooldown = 0;
        b.x = riverCenterX(b.baseZ) + b.side * (riverHalfWidth(b.baseZ) + b.bankOffset);
        b.z = b.baseZ;
        b.y = terrainHeight(b.x, b.z);
      });
    };

    return () => {
      for (const b of pool) parent?.remove(b.group);
    };
  }, [mats, simRef, syncHud, notify]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;
    const t = sim.totalTime;
    const pool = poolRef.current;
    const active = getActiveTarget(sim);

    const playerVulnerable =
      sim.started &&
      sim.controlMode === CONTROL_MODES.ON_FOOT &&
      !sim.stats.isGameOver &&
      !sim.stats.isDying &&
      !isOnDock(sim.player.x, sim.player.z);

    for (let i = 0; i < pool.length; i++) {
      const an = pool[i];
      if (an.attackCooldown > 0) an.attackCooldown -= dt;
      if (an.roarCooldown > 0) an.roarCooldown -= dt;

      if (an.hitFlash > 0) {
        an.hitFlash = Math.max(0, an.hitFlash - dt);
        an.bodyMat.emissive.setHex(0xff4422);
        an.bodyMat.emissiveIntensity = an.hitFlash * 4.5;
      } else if (an.bodyMat.emissiveIntensity > 0) {
        an.bodyMat.emissiveIntensity = 0;
      }

      if (an.state === 'PATROL') {
        if (an.baseZ > active.z + 55) {
          an.baseZ -= BEAST_SLOTS * 26;
        } else if (an.baseZ < active.z - BEAST_SLOTS * 26 + 30) {
          an.baseZ += BEAST_SLOTS * 26;
        }
      }

      const snowAtBase = getSnowFactor(an.baseZ);
      if (snowAtBase > 0.72 && an.state === 'PATROL') {
        an.group.visible = false;
        an.alive = false;
        continue;
      }
      an.group.visible = true;
      an.alive = true;

      const distToPlayer = Math.hypot(sim.player.x - an.x, sim.player.z - an.z);

      if (playerVulnerable) {
        if (an.state === 'PATROL' && distToPlayer <= 25.0) {
          an.state = 'CHASE';
          if (an.roarCooldown <= 0) {
            an.roarCooldown = 4.5;
            soundEngine.playDragonRoar();
            notify?.(`A wild ${an.label} is charging!`);
          }
        } else if (an.state === 'CHASE' && distToPlayer > 36.0) {
          an.state = 'PATROL';
        }
      } else {
        an.state = 'PATROL';
      }

      if (an.state === 'CHASE') {
        const dx = sim.player.x - an.x;
        const dz = sim.player.z - an.z;
        const dist = Math.hypot(dx, dz) || 1;
        const chaseSpeed = an.isTiger ? 8.1 : 7.6;

        if (dist > 1.45) {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          let nx = an.x + dirX * chaseSpeed * dt;
          let nz = an.z + dirZ * chaseSpeed * dt;

          // Keep predator on riverbank (not deep river or safe dock)
          const rCenter = riverCenterX(nz);
          const rHalf = riverHalfWidth(nz);
          const offset = nx - rCenter;
          if (Math.abs(offset) < rHalf + 0.5) {
            nx = rCenter + Math.sign(offset || an.side) * (rHalf + 0.5);
          }
          if (!isOnDock(nx, nz)) {
            an.x = nx;
            an.z = nz;
          }
        }

        an.y = terrainHeight(an.x, an.z);
        const targetYaw = Math.atan2(dx, dz);
        an.yaw += shortestAngleDiff(an.yaw, targetYaw) * (1 - Math.exp(-dt * 12));
        an.walkPhase += dt * 13.5;

        // Melee Attack
        if (dist <= 1.9 && an.attackCooldown <= 0) {
          an.attackCooldown = 1.15;
          soundEngine.playDragonRoar();
          damagePlayer?.(an.isTiger ? 16 : 20, `${an.label} Attack`);

          // Brief knockback away from predator (with collision safety)
          const [kx, kz] = resolveLandCollisions(
            sim.player.x + (dx / dist) * 2.2,
            sim.player.z + (dz / dist) * 2.2,
            0.38,
            sim,
            { playerY: sim.player.y }
          );
          if (isWalkable(kx, kz)) {
            sim.player.x = kx;
            sim.player.z = kz;
            sim.player.y = getGroundHeight(kx, kz);
          }
        }
      } else {
        // Patrol along riverbank
        an.zLocal += an.dir * an.speed * dt;
        if (Math.abs(an.zLocal) > an.paceRange) {
          an.zLocal = Math.sign(an.zLocal) * an.paceRange;
          an.dir *= -1;
        }
        const wz = an.baseZ + an.zLocal;
        const wx = riverCenterX(wz) + an.side * (riverHalfWidth(wz) + an.bankOffset);
        const wy = terrainHeight(wx, wz);

        an.x = THREE.MathUtils.lerp(an.x, wx, 1 - Math.exp(-dt * 4));
        an.z = THREE.MathUtils.lerp(an.z, wz, 1 - Math.exp(-dt * 4));
        an.y = wy;
        const targetYaw = an.dir > 0 ? 0 : Math.PI;
        an.yaw += shortestAngleDiff(an.yaw, targetYaw) * (1 - Math.exp(-dt * 8));
        an.walkPhase += dt * 7.5;
      }

      an.group.position.set(an.x, an.y, an.z);
      an.group.rotation.y = an.yaw;

      const swingAmp = an.state === 'CHASE' ? 0.68 : 0.45;
      const swing = Math.sin(an.walkPhase) * swingAmp;
      an.legs[0].rotation.x = swing;
      an.legs[1].rotation.x = -swing;
      an.legs[2].rotation.x = -swing;
      an.legs[3].rotation.x = swing;
      an.tail.rotation.z = Math.sin(t * (an.state === 'CHASE' ? 7.5 : 4.0) + i) * 0.28;
    }
  });

  return <group ref={groupRef} />;
}
