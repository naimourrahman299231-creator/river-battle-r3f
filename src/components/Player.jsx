import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CONTROL_MODES,
  DOCK_Y,
  SHORE_X0,
  getControlAxes,
  getGroundHeight,
  isOnDock,
  isWalkable,
  resolveLandCollisions,
  riverCenterX,
  riverHalfWidth,
  riverTangentAngle,
} from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';
import CharacterModel from './CharacterModel.jsx';
import { usePlayerAnimation } from '../hooks/usePlayerAnimation.js';

const SMOKE_MAX = 72;

function shortestAngleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export default function Player({ simRef }) {
  const { camera } = useThree();
  const rootRef = useRef();

  // Articulated Character Rig Refs
  const bodyRef = useRef();
  const hipsRef = useRef();
  const torsoRef = useRef();
  const chestRef = useRef();
  const headRef = useRef();
  const armLRef = useRef();
  const forearmLRef = useRef();
  const armRRef = useRef();
  const forearmRRef = useRef();
  const legLRef = useRef();
  const shinLRef = useRef();
  const footLRef = useRef();
  const legRRef = useRef();
  const shinRRef = useRef();
  const footRRef = useRef();

  // Weapon & Prop Refs
  const quiverRef = useRef();
  const bowRef = useRef();
  const bowArrowRef = useRef();
  const swordRef = useRef();
  const rifleRef = useRef();
  const muzzleFlashRef = useRef();
  const biriGroupRef = useRef();
  const emberTipRef = useRef();
  const emberMatRef = useRef();
  const emberLightRef = useRef();

  const charRefs = useMemo(
    () => ({
      body: bodyRef,
      hips: hipsRef,
      torso: torsoRef,
      chest: chestRef,
      head: headRef,
      armL: armLRef,
      forearmL: forearmLRef,
      armR: armRRef,
      forearmR: forearmRRef,
      legL: legLRef,
      shinL: shinLRef,
      footL: footLRef,
      legR: legRRef,
      shinR: shinRRef,
      footR: footRRef,
      quiver: quiverRef,
      bow: bowRef,
      bowArrow: bowArrowRef,
      sword: swordRef,
      rifle: rifleRef,
      muzzleFlash: muzzleFlashRef,
      biriGroup: biriGroupRef,
      emberTip: emberTipRef,
      emberMat: emberMatRef,
      emberLight: emberLightRef,
    }),
    []
  );

  const [outfitSync, setOutfitSync] = useState(() => simRef.current.outfit);

  const { triggerLanding, triggerRecoil, updateAnimation } = usePlayerAnimation();

  const tmpCamDir = useMemo(() => new THREE.Vector3(), []);
  const tmpRight = useMemo(() => new THREE.Vector3(), []);
  const tmpLocal = useMemo(() => new THREE.Vector3(), []);
  const tmpWorld = useMemo(() => new THREE.Vector3(), []);
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  const tipSmokeAccRef = useRef(0);
  const exhaleAccRef = useRef(0);
  const smokeCursorRef = useRef(0);
  const coyoteRef = useRef(0);
  const prevJumpRef = useRef(false);
  const prevYawRef = useRef(riverTangentAngle(0) + 0.5);
  const lastOutfitIdRef = useRef('');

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

  useEffect(() => {
    const sim = simRef.current;
    sim.playerRef = rootRef;
    if (!sim.player.weaponMode) sim.player.weaponMode = 'bow';
    if (sim.player.swordSwingTimer === undefined) sim.player.swordSwingTimer = 0;
    if (sim.player.rifleShootTimer === undefined) sim.player.rifleShootTimer = 0;

    // Sword Melee Attack Handler
    sim.swingSword = () => {
      if (sim.controlMode !== CONTROL_MODES.ON_FOOT) return;
      if (!sim.started || sim.stats.isGameOver || sim.stats.isDying) return;
      if (sim.player.swordSwingTimer > 0.05) return;

      sim.hasMovedSinceStart = true;
      sim.player.swordSwingTimer = 0.32;
      soundEngine.playSwordSlash();

      const p = sim.player;
      camera.getWorldDirection(tmpCamDir);
      tmpCamDir.y = 0;
      if (tmpCamDir.lengthSq() > 0.001) {
        tmpCamDir.normalize();
        p.yaw = Math.atan2(-tmpCamDir.x, -tmpCamDir.z);
      }
      const fwdX = -Math.sin(p.yaw);
      const fwdZ = -Math.cos(p.yaw);

      const beasts = sim.beasts || [];
      for (let i = 0; i < beasts.length; i++) {
        const b = beasts[i];
        if (!b.alive) continue;
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d <= 3.1 && (dx * fwdX + dz * fwdZ) / (d || 1) > 0.15) {
          sim.damageBeast?.(b, 2);
        }
      }

      const npcs = sim.npcs || [];
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.role !== 'hunter' || !n.alive || n.dormant) continue;
        const dx = n.x - p.x;
        const dz = n.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d <= 3.0 && (dx * fwdX + dz * fwdZ) / (d || 1) > 0.15) {
          sim.damageNPC?.(n, 45, 'player');
        }
      }
    };

    // Firearm / Tactical Carbine Shot Handler
    sim.fireRifle = () => {
      if (sim.controlMode !== CONTROL_MODES.ON_FOOT) return;
      if (!sim.started || sim.stats.isGameOver || sim.stats.isDying) return;
      if (sim.player.rifleShootTimer > 0.04) return;

      sim.hasMovedSinceStart = true;
      sim.player.rifleShootTimer = 0.16;
      triggerRecoil(0.95);
      soundEngine.playExplosion(false);

      const p = sim.player;
      camera.getWorldDirection(tmpCamDir);
      tmpCamDir.y = 0;
      if (tmpCamDir.lengthSq() > 0.001) {
        tmpCamDir.normalize();
        p.yaw = Math.atan2(-tmpCamDir.x, -tmpCamDir.z);
      }
      const fwdX = -Math.sin(p.yaw);
      const fwdZ = -Math.cos(p.yaw);

      let bestEntity = null;
      let bestType = null;
      let bestDist = 48.0;

      const beasts = sim.beasts || [];
      for (let i = 0; i < beasts.length; i++) {
        const b = beasts[i];
        if (!b.alive) continue;
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > bestDist || dist < 0.4) continue;
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.88) {
          bestDist = dist;
          bestEntity = b;
          bestType = 'beast';
        }
      }

      const npcs = sim.npcs || [];
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.role !== 'hunter' || !n.alive || n.dormant) continue;
        const dx = n.x - p.x;
        const dz = n.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > bestDist || dist < 0.4) continue;
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        if (dot > 0.9) {
          bestDist = dist;
          bestEntity = n;
          bestType = 'hunter';
        }
      }

      // Muzzle tracer particles
      const mx = p.x + fwdX * 0.7;
      const my = p.y + 1.38;
      const mz = p.z + fwdZ * 0.7;
      for (let k = 1; k <= 5; k++) {
        const step = (bestEntity ? bestDist : 16) * (k / 5);
        sim.emitParticle?.(
          mx + fwdX * step,
          my,
          mz + fwdZ * step,
          0,
          0.15,
          0,
          1.0,
          0.88,
          0.45,
          0.16,
          0
        );
      }

      if (bestEntity) {
        if (bestType === 'beast') sim.damageBeast?.(bestEntity, 2);
        else sim.damageNPC?.(bestEntity, 40, 'player');
      }
    };
  }, [simRef, camera, tmpCamDir, triggerRecoil]);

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
    const root = rootRef.current;
    if (!root) return;

    // Live Outfit Sync
    if (sim.outfit && sim.outfit.id !== lastOutfitIdRef.current) {
      lastOutfitIdRef.current = sim.outfit.id;
      setOutfitSync(sim.outfit);
    }

    if (sim.paused) return;

    if (p.bowShootTimer > 0) p.bowShootTimer = Math.max(0, p.bowShootTimer - dt);
    if (p.swordSwingTimer > 0) p.swordSwingTimer = Math.max(0, p.swordSwingTimer - dt);
    if (p.rifleShootTimer > 0) p.rifleShootTimer = Math.max(0, p.rifleShootTimer - dt);

    const mode = sim.controlMode;
    const onFoot = mode === CONTROL_MODES.ON_FOOT;
    const weaponMode = p.weaponMode || 'bow';

    // Toggle Weapon / Prop Visibility Imperatively (zero React re-renders)
    if (quiverRef.current) quiverRef.current.visible = onFoot && weaponMode === 'bow';
    if (bowRef.current) bowRef.current.visible = onFoot && weaponMode === 'bow';
    if (bowArrowRef.current) bowArrowRef.current.visible = onFoot && weaponMode === 'bow' && p.bowShootTimer > 0.16;
    if (swordRef.current) swordRef.current.visible = onFoot && weaponMode === 'sword';
    if (rifleRef.current) rifleRef.current.visible = onFoot && weaponMode === 'rifle';
    if (muzzleFlashRef.current) muzzleFlashRef.current.visible = onFoot && weaponMode === 'rifle' && p.rifleShootTimer > 0.09;
    if (biriGroupRef.current) {
      biriGroupRef.current.visible = onFoot && weaponMode === 'bow' && p.bowShootTimer <= 0.01 && p.speed < 0.4;
    }

    let turnRate = 0;

    if (onFoot) {
      const { forward: inF, right: inR, sprint: sprinting, jump: jumpPressed } = getControlAxes(sim);
      const keys = sim.keys || {};
      const slowWalk = !!(keys.AltLeft || keys.AltRight || keys.KeyV);
      const canAct = sim.started && !sim.stats.isGameOver && !sim.stats.isDying;
      const inputMag = Math.min(1, Math.hypot(inF, inR));
      const hasInput = canAct && inputMag > 0.05;

      if (p.vy === undefined) p.vy = 0;
      if (p.isGrounded === undefined) p.isGrounded = true;

      const justPressedJump = jumpPressed && !prevJumpRef.current;
      prevJumpRef.current = jumpPressed;

      if (p.isGrounded) {
        coyoteRef.current = 0.12;
      } else {
        coyoteRef.current = Math.max(0, coyoteRef.current - dt);
      }

      if (canAct && justPressedJump && coyoteRef.current > 0) {
        p.vy = 8.5;
        p.isGrounded = false;
        coyoteRef.current = 0;
        sim.hasMovedSinceStart = true;
        soundEngine.playChime?.(320);
      }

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

        // Distinct Walk / Run / Sprint speeds for smooth 3-tier animation blending
        const sprintSpeed = sim.stats.equipment?.boots ? 12.6 : 10.8;
        const baseSpeed = sprinting ? sprintSpeed : slowWalk || inputMag < 0.45 ? 3.2 : 6.3;
        const targetSpeed = baseSpeed * (slowWalk ? 1 : inputMag);
        p.speed = THREE.MathUtils.lerp(p.speed, targetSpeed, 1 - Math.exp(-dt * 11));

        let nx = p.x + dirX * p.speed * dt;
        let nz = p.z + dirZ * p.speed * dt;

        [nx, nz] = resolveLandCollisions(nx, nz, 0.38, sim, { playerY: p.y });

        // Soft separation from living NPCs
        const npcs = sim.npcs;
        if (npcs) {
          for (let ni = 0; ni < npcs.length; ni++) {
            const npc = npcs[ni];
            if (!npc.alive || npc.dormant) continue;
            const ndx = nx - npc.x;
            const ndz = nz - npc.z;
            const dSq = ndx * ndx + ndz * ndz;
            if (dSq < 0.72 * 0.72 && dSq > 0.0001) {
              const nd = Math.sqrt(dSq);
              const push = 0.72 - nd;
              nx += (ndx / nd) * push;
              nz += (ndz / nd) * push;
            }
          }
        }

        if (isWalkable(nx, nz)) {
          p.x = nx;
          p.z = nz;
        } else if (isWalkable(nx, p.z)) {
          p.x = nx;
        } else if (isWalkable(p.x, nz)) {
          p.z = nz;
        } else if (!isOnDock(p.x, p.z)) {
          const cx = riverCenterX(p.z);
          const hw = riverHalfWidth(p.z);
          const side = p.x >= cx ? 1 : -1;
          p.x = cx + side * (hw + 0.42);
        }

        const isAimingWeapon =
          p.bowShootTimer > 0.01 || p.swordSwingTimer > 0.01 || p.rifleShootTimer > 0.01;
        if (!isAimingWeapon) {
          const targetYaw = Math.atan2(-dirX, -dirZ);
          p.yaw += shortestAngleDiff(p.yaw, targetYaw) * (1 - Math.exp(-dt * 12));
        }
        p.isMoving = true;
        p.isSprinting = sprinting && !slowWalk;
      } else {
        p.speed = THREE.MathUtils.lerp(p.speed, 0, 1 - Math.exp(-dt * 13));
        if (p.speed < 0.05) p.speed = 0;
        p.isMoving = false;
        p.isSprinting = false;
        const [rx, rz] = resolveLandCollisions(p.x, p.z, 0.38, sim, { playerY: p.y });
        if (isWalkable(rx, rz)) {
          p.x = rx;
          p.z = rz;
        }
      }

      turnRate = shortestAngleDiff(prevYawRef.current, p.yaw) / Math.max(dt, 0.001);
      prevYawRef.current = p.yaw;

      const groundY = getGroundHeight(p.x, p.z);
      if (p.isGrounded) {
        const diff = groundY - p.y;
        if (diff < -0.45) {
          p.isGrounded = false;
        } else {
          p.y = THREE.MathUtils.lerp(p.y, groundY, 1 - Math.exp(-dt * 22));
          p.vy = 0;
        }
      }

      if (!p.isGrounded) {
        p.vy -= 22.0 * dt;
        p.y += p.vy * dt;
        if (p.y <= groundY && p.vy <= 0) {
          const impactVy = p.vy;
          p.y = groundY;
          p.vy = 0;
          p.isGrounded = true;
          if (impactVy < -3.2) {
            triggerLanding(impactVy);
            soundEngine.playFootstep?.(0.09, false);
          }
        }
      }

      root.position.set(p.x, p.y, p.z);
      root.rotation.set(0, p.yaw, 0);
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
      p.vy = 0;
      p.isGrounded = true;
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
      p.vy = 0;
      p.isGrounded = true;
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
        p.vy = 0;
        p.isGrounded = true;
      }
    } else if (sim.activeVehicleRef?.current) {
      // Generic attachment hook for future vehicles
      const vehObj = sim.activeVehicleRef.current;
      tmpLocal.set(0, 0.45, 0.15);
      vehObj.localToWorld(tmpLocal);
      root.position.copy(tmpLocal);
      root.quaternion.copy(vehObj.quaternion);
      p.x = tmpLocal.x;
      p.y = tmpLocal.y;
      p.z = tmpLocal.z;
      p.speed = 0;
      p.vy = 0;
      p.isGrounded = true;
    }

    // Drive Blended Character Animation
    const activeCar = sim.cars?.[sim.activeCarIndex];
    const animOut = updateAnimation(
      {
        body: bodyRef.current,
        hips: hipsRef.current,
        torso: torsoRef.current,
        chest: chestRef.current,
        head: headRef.current,
        armL: armLRef.current,
        forearmL: forearmLRef.current,
        armR: armRRef.current,
        forearmR: forearmRRef.current,
        legL: legLRef.current,
        shinL: shinLRef.current,
        footL: footLRef.current,
        legR: legRRef.current,
        shinR: shinRRef.current,
        footR: footRRef.current,
      },
      {
        mode,
        speed: p.speed,
        isGrounded: p.isGrounded,
        vy: p.vy,
        turnRate,
        weaponMode,
        bowTimer: p.bowShootTimer,
        swordTimer: p.swordSwingTimer,
        rifleTimer: p.rifleShootTimer,
        totalTime: sim.totalTime,
        steerAngle: mode === CONTROL_MODES.DRIVING_BIKE ? sim.bike.steerAngle : activeCar?.steerAngle,
        steerVel: sim.boat.steerVel,
      },
      dt
    );

    // Idle smoking particle emission when standing on foot
    if (onFoot && weaponMode === 'bow' && p.speed < 0.4 && p.bowShootTimer <= 0.01) {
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

      if (animOut.exhaleActive && headRef.current) {
        exhaleAccRef.current += dt;
        if (exhaleAccRef.current >= 0.055) {
          exhaleAccRef.current = 0;
          const fwdX = -Math.sin(p.yaw);
          const fwdZ = -Math.cos(p.yaw);
          headRef.current.getWorldPosition(tmpWorld);
          const mouthX = tmpWorld.x + fwdX * 0.16;
          const mouthY = tmpWorld.y - 0.04;
          const mouthZ = tmpWorld.z + fwdZ * 0.16;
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

      const emberGlow = 1.2 + animOut.puffPulse * 2.6 + Math.sin(sim.totalTime * 9) * 0.15;
      if (emberMatRef.current) emberMatRef.current.emissiveIntensity = emberGlow;
      if (emberLightRef.current) emberLightRef.current.intensity = 0.12 + animOut.puffPulse * 0.55;
    } else {
      if (emberMatRef.current) emberMatRef.current.emissiveIntensity = 1.0;
      if (emberLightRef.current) emberLightRef.current.intensity = 0.08;
    }

    // Update smoke particles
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
        <CharacterModel refs={charRefs} outfit={outfitSync} />
      </group>

      <points geometry={smokeAssets.geo} material={smokeAssets.mat} frustumCulled={false} />
    </>
  );
}
