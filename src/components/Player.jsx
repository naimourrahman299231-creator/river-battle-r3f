import { useEffect, useMemo, useRef } from 'react';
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
  smoothstep,
} from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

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
  const torsoRef = useRef();
  const headRef = useRef();
  const armLRef = useRef();
  const forearmLRef = useRef();
  const armRRef = useRef();
  const forearmRRef = useRef();
  const legLRef = useRef();
  const shinLRef = useRef();
  const legRRef = useRef();
  const shinRRef = useRef();
  const bowGroupRef = useRef();
  const bowArrowRef = useRef();
  const quiverRef = useRef();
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
  const idleSmokeTimerRef = useRef(1.35);
  const tipSmokeAccRef = useRef(0);
  const exhaleAccRef = useRef(0);
  const smokeCursorRef = useRef(0);
  const coyoteRef = useRef(0);
  const prevJumpRef = useRef(false);
  const landSquashRef = useRef(0);
  const lastOutfitKeyRef = useRef('');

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
      skin: new THREE.MeshStandardMaterial({ color: 0xdfb186, roughness: 0.58, metalness: 0.04 }),
      jacket: new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.52, metalness: 0.08 }),
      jacketDark: new THREE.MeshStandardMaterial({ color: 0x13265c, roughness: 0.62, metalness: 0.08 }),
      shirt: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 }),
      jeans: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }),
      belt: new THREE.MeshStandardMaterial({ color: 0x29170b, roughness: 0.7 }),
      buckle: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.22 }),
      sneakerUpper: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }),
      sneakerAccent: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 }),
      sneakerSole: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.72, metalness: 0.06 }),
      glassesFrame: new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.88, roughness: 0.2 }),
      glassesLens: new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.85, roughness: 0.1 }),
      biriPaper: new THREE.MeshStandardMaterial({ color: 0xd6bfa0, roughness: 0.9 }),
      biriBand: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }),
      bowWood: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.62 }),
      bowString: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
      quiverLeather: new THREE.MeshStandardMaterial({ color: 0x5c2b0b, roughness: 0.78 }),
      fletching: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.68 }),
      arrowShaft: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 }),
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
    const root = rootRef.current;
    if (!root) return;

    // Live Outfit Color Sync from GameMenu
    const outfit = sim.outfit;
    if (outfit) {
      const key = `${outfit.jacket}-${outfit.pants}-${outfit.shirt}-${outfit.accent}`;
      if (key !== lastOutfitKeyRef.current) {
        lastOutfitKeyRef.current = key;
        mats.jacket.color.set(outfit.jacket);
        mats.jacketDark.color.set(outfit.jacket).multiplyScalar(0.72);
        mats.jeans.color.set(outfit.pants);
        mats.shirt.color.set(outfit.shirt || '#f1f5f9');
        mats.sneakerAccent.color.set(outfit.accent || outfit.jacket);
      }
    }

    if (sim.paused) return;

    if (p.bowShootTimer > 0) {
      p.bowShootTimer = Math.max(0, p.bowShootTimer - dt);
    }
    if (landSquashRef.current > 0) {
      landSquashRef.current = Math.max(0, landSquashRef.current - dt * 5.0);
    }

    const mode = sim.controlMode;
    const onFoot = mode === CONTROL_MODES.ON_FOOT;
    const isShooting = onFoot && p.bowShootTimer > 0.01;

    if (bowGroupRef.current) bowGroupRef.current.visible = onFoot;
    if (quiverRef.current) quiverRef.current.visible = onFoot;
    if (bowArrowRef.current) bowArrowRef.current.visible = onFoot && p.bowShootTimer > 0.16;
    if (biriGroupRef.current) biriGroupRef.current.visible = onFoot && !isShooting;

    if (onFoot) {
      const { forward: inF, right: inR, sprint: sprinting, jump: jumpPressed } = getControlAxes(sim);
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
        p.vy = 8.4;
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

        const sprintSpeed = sim.stats.equipment?.boots ? 12.5 : 10.6;
        const targetSpeed = (sprinting ? sprintSpeed : 6.0) * inputMag;
        p.speed = THREE.MathUtils.lerp(p.speed, targetSpeed, 1 - Math.exp(-dt * 12));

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

        if (!isShooting) {
          const targetYaw = Math.atan2(-dirX, -dirZ);
          p.yaw += shortestAngleDiff(p.yaw, targetYaw) * (1 - Math.exp(-dt * 13));
        }
        p.isMoving = true;
        p.isSprinting = sprinting;
      } else {
        p.speed = THREE.MathUtils.lerp(p.speed, 0, 1 - Math.exp(-dt * 14));
        if (p.speed < 0.05) p.speed = 0;
        p.isMoving = false;
        p.isSprinting = false;
        const [rx, rz] = resolveLandCollisions(p.x, p.z, 0.38, sim, { playerY: p.y });
        if (isWalkable(rx, rz)) {
          p.x = rx;
          p.z = rz;
        }
      }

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
          p.y = groundY;
          if (p.vy < -4.0) landSquashRef.current = 0.25;
          p.vy = 0;
          p.isGrounded = true;
        }
      }

      root.position.set(p.x, p.y, p.z);
      root.rotation.set(0, p.yaw, 0);

      const relax = 1 - Math.exp(-dt * 14);
      const squashOffset = -landSquashRef.current * 0.2;

      if (!p.isGrounded) {
        if (legLRef.current) {
          legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, 0.56, relax);
          legLRef.current.rotation.z = THREE.MathUtils.lerp(legLRef.current.rotation.z, -0.07, relax);
        }
        if (shinLRef.current) shinLRef.current.rotation.x = THREE.MathUtils.lerp(shinLRef.current.rotation.x, -0.85, relax);
        if (legRRef.current) {
          legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, -0.24, relax);
          legRRef.current.rotation.z = THREE.MathUtils.lerp(legRRef.current.rotation.z, 0.07, relax);
        }
        if (shinRRef.current) shinRRef.current.rotation.x = THREE.MathUtils.lerp(shinRRef.current.rotation.x, -0.45, relax);

        if (!isShooting) {
          if (armLRef.current) armLRef.current.rotation.set(0.45, 0, 0.36);
          if (forearmLRef.current) forearmLRef.current.rotation.set(0.35, 0, 0);
          if (armRRef.current) armRRef.current.rotation.set(0.45, 0, -0.36);
          if (forearmRRef.current) forearmRRef.current.rotation.set(0.35, 0, 0);
        }
        if (torsoRef.current) torsoRef.current.rotation.set(-0.08, 0, 0);
        if (bodyRef.current) bodyRef.current.position.y = 0;
      } else if (p.speed > 0.35) {
        idleSmokeTimerRef.current = 0.4;
        walkPhaseRef.current += dt * (p.isSprinting ? 13.5 : 8.8);
        const swingAmp = THREE.MathUtils.clamp(p.speed / 8.5, 0.22, 0.9);
        const sL = Math.sin(walkPhaseRef.current);
        const sR = Math.sin(walkPhaseRef.current + Math.PI);

        if (legLRef.current) legLRef.current.rotation.set(sL * swingAmp, 0, -0.02);
        if (shinLRef.current) shinLRef.current.rotation.x = -Math.max(0, -sL) * swingAmp * 0.95 - 0.08;
        if (legRRef.current) legRRef.current.rotation.set(sR * swingAmp, 0, 0.02);
        if (shinRRef.current) shinRRef.current.rotation.x = -Math.max(0, -sR) * swingAmp * 0.95 - 0.08;

        if (!isShooting) {
          if (armLRef.current) armLRef.current.rotation.set(-sL * swingAmp * 0.7, 0, 0.08);
          if (forearmLRef.current) forearmLRef.current.rotation.set(0.3 + Math.max(0, -sL) * 0.35, 0, 0);
          if (armRRef.current) armRRef.current.rotation.set(sL * swingAmp * 0.7, 0, -0.08);
          if (forearmRRef.current) forearmRRef.current.rotation.set(0.3 + Math.max(0, sL) * 0.35, 0, 0);
        }
        if (headRef.current && !isShooting) headRef.current.rotation.set(0, 0, 0);
        if (torsoRef.current && !isShooting) {
          torsoRef.current.rotation.set(p.isSprinting ? -0.17 : -0.06, sL * 0.06, 0);
        }
        if (bodyRef.current) {
          bodyRef.current.position.y = Math.abs(Math.sin(walkPhaseRef.current)) * 0.05 + squashOffset;
        }
        if (emberMatRef.current) emberMatRef.current.emissiveIntensity = 1.1;
        if (emberLightRef.current) emberLightRef.current.intensity = 0.12;
      } else {
        // Idle Breathing & Dock Smoking Cycle (5.2s loop)
        const CYCLE = 5.2;
        idleSmokeTimerRef.current = (idleSmokeTimerRef.current + dt) % CYCLE;
        const ph = idleSmokeTimerRef.current;

        const raise = smoothstep(1.6, 2.35, ph) * (1 - smoothstep(3.15, 3.85, ph));
        const puffPulse = smoothstep(2.3, 2.65, ph) * (1 - smoothstep(2.95, 3.3, ph));
        const exhaleActive = ph >= 3.35 && ph <= 4.55;

        const idleRelax = 1 - Math.exp(-dt * 10);
        if (legLRef.current) {
          legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, 0.03, idleRelax);
          legLRef.current.rotation.z = THREE.MathUtils.lerp(legLRef.current.rotation.z, -0.045, idleRelax);
        }
        if (shinLRef.current) shinLRef.current.rotation.x = THREE.MathUtils.lerp(shinLRef.current.rotation.x, -0.05, idleRelax);
        if (legRRef.current) {
          legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, -0.03, idleRelax);
          legRRef.current.rotation.z = THREE.MathUtils.lerp(legRRef.current.rotation.z, 0.045, idleRelax);
        }
        if (shinRRef.current) shinRRef.current.rotation.x = THREE.MathUtils.lerp(shinRRef.current.rotation.x, -0.04, idleRelax);

        if (!isShooting) {
          if (armLRef.current) {
            armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, 0.05, idleRelax);
            armLRef.current.rotation.y = THREE.MathUtils.lerp(armLRef.current.rotation.y, 0, idleRelax);
            armLRef.current.rotation.z = THREE.MathUtils.lerp(armLRef.current.rotation.z, 0.1, idleRelax);
          }
          if (forearmLRef.current) {
            forearmLRef.current.rotation.x = THREE.MathUtils.lerp(forearmLRef.current.rotation.x, 0.22, idleRelax);
          }

          const targetArmRX = THREE.MathUtils.lerp(0.22, 1.05, raise);
          const targetArmRY = THREE.MathUtils.lerp(0.05, 0.42, raise);
          const targetArmRZ = THREE.MathUtils.lerp(-0.1, 0.08, raise);
          const targetForearmRX = THREE.MathUtils.lerp(0.24, 1.38, raise);
          if (armRRef.current) {
            armRRef.current.rotation.x = THREE.MathUtils.lerp(armRRef.current.rotation.x, targetArmRX, idleRelax);
            armRRef.current.rotation.y = THREE.MathUtils.lerp(armRRef.current.rotation.y, targetArmRY, idleRelax);
            armRRef.current.rotation.z = THREE.MathUtils.lerp(armRRef.current.rotation.z, targetArmRZ, idleRelax);
          }
          if (forearmRRef.current) {
            forearmRRef.current.rotation.x = THREE.MathUtils.lerp(forearmRRef.current.rotation.x, targetForearmRX, idleRelax);
          }

          if (headRef.current) {
            const headNod = raise * -0.1 + (exhaleActive ? 0.14 : 0);
            headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, headNod, idleRelax);
            headRef.current.rotation.y = THREE.MathUtils.lerp(
              headRef.current.rotation.y,
              Math.sin(sim.totalTime * 0.7) * 0.08,
              idleRelax
            );
          }
          if (torsoRef.current) {
            torsoRef.current.rotation.x = THREE.MathUtils.lerp(
              torsoRef.current.rotation.x,
              puffPulse * 0.04,
              idleRelax
            );
            torsoRef.current.rotation.y = THREE.MathUtils.lerp(torsoRef.current.rotation.y, 0, idleRelax);
          }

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

          if (exhaleActive && headRef.current) {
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
        }

        if (bodyRef.current) {
          bodyRef.current.position.y = Math.sin(sim.totalTime * 2.1) * 0.012 + squashOffset;
        }
        const emberGlow = 1.2 + puffPulse * 2.6 + Math.sin(sim.totalTime * 9) * 0.15;
        if (emberMatRef.current) emberMatRef.current.emissiveIntensity = emberGlow;
        if (emberLightRef.current) emberLightRef.current.intensity = 0.12 + puffPulse * 0.55;
      }

      if (isShooting) {
        const aimSnap = 1 - Math.exp(-dt * 24);
        const drawWeight = THREE.MathUtils.clamp(p.bowShootTimer / 0.34, 0, 1);
        if (torsoRef.current) {
          torsoRef.current.rotation.y = THREE.MathUtils.lerp(torsoRef.current.rotation.y, 0.36, aimSnap);
          torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, -0.05, aimSnap);
        }
        if (headRef.current) {
          headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, -0.34, aimSnap);
          headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, 0.02, aimSnap);
        }
        if (armLRef.current) {
          armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, 1.52, aimSnap);
          armLRef.current.rotation.y = THREE.MathUtils.lerp(armLRef.current.rotation.y, -0.28, aimSnap);
          armLRef.current.rotation.z = THREE.MathUtils.lerp(armLRef.current.rotation.z, 0.04, aimSnap);
        }
        if (forearmLRef.current) {
          forearmLRef.current.rotation.x = THREE.MathUtils.lerp(forearmLRef.current.rotation.x, 0.08, aimSnap);
        }
        if (armRRef.current) {
          armRRef.current.rotation.x = THREE.MathUtils.lerp(armRRef.current.rotation.x, 1.42, aimSnap);
          armRRef.current.rotation.y = THREE.MathUtils.lerp(armRRef.current.rotation.y, 0.35 + drawWeight * 0.35, aimSnap);
          armRRef.current.rotation.z = THREE.MathUtils.lerp(armRRef.current.rotation.z, -0.25, aimSnap);
        }
        if (forearmRRef.current) {
          forearmRRef.current.rotation.x = THREE.MathUtils.lerp(forearmRRef.current.rotation.x, 1.15 + drawWeight * 0.45, aimSnap);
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
      p.vy = 0;
      p.isGrounded = true;

      const steerShift = sim.boat.steerVel * 0.14;
      if (legLRef.current) legLRef.current.rotation.set(0.04, 0, -0.06);
      if (shinLRef.current) shinLRef.current.rotation.x = -0.05;
      if (legRRef.current) legRRef.current.rotation.set(-0.04, 0, 0.06);
      if (shinRRef.current) shinRRef.current.rotation.x = -0.05;
      if (armLRef.current) armLRef.current.rotation.set(0.75 + steerShift, 0, -0.15);
      if (forearmLRef.current) forearmLRef.current.rotation.set(0.45, 0, 0);
      if (armRRef.current) armRRef.current.rotation.set(0.75 - steerShift, 0, 0.15);
      if (forearmRRef.current) forearmRRef.current.rotation.set(0.45, 0, 0);
      if (headRef.current) headRef.current.rotation.set(0, 0, 0);
      if (torsoRef.current) torsoRef.current.rotation.set(-0.08, 0, -sim.boat.steerVel * 0.06);
      if (bodyRef.current) bodyRef.current.position.y = 0;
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

      const steer = sim.bike.steerAngle || 0;
      if (legLRef.current) legLRef.current.rotation.set(0.92, 0.18, -0.26);
      if (shinLRef.current) shinLRef.current.rotation.x = -0.68;
      if (legRRef.current) legRRef.current.rotation.set(0.92, -0.18, 0.26);
      if (shinRRef.current) shinRRef.current.rotation.x = -0.68;
      if (armLRef.current) armLRef.current.rotation.set(0.85 + steer * 0.22, 0, -0.16);
      if (forearmLRef.current) forearmLRef.current.rotation.set(0.45, 0, 0);
      if (armRRef.current) armRRef.current.rotation.set(0.85 - steer * 0.22, 0, 0.16);
      if (forearmRRef.current) forearmRRef.current.rotation.set(0.45, 0, 0);
      if (headRef.current) headRef.current.rotation.set(0, 0, 0);
      if (torsoRef.current) torsoRef.current.rotation.set(-0.28, 0, 0);
      if (bodyRef.current) bodyRef.current.position.y = 0;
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

        const steer = carState.steerAngle || 0;
        if (legLRef.current) legLRef.current.rotation.set(1.22, 0, -0.08);
        if (shinLRef.current) shinLRef.current.rotation.x = -0.85;
        if (legRRef.current) legRRef.current.rotation.set(1.22, 0, 0.08);
        if (shinRRef.current) shinRRef.current.rotation.x = -0.85;
        if (armLRef.current) armLRef.current.rotation.set(0.75 + steer * 0.2, 0, -0.12);
        if (forearmLRef.current) forearmLRef.current.rotation.set(0.48, 0, 0);
        if (armRRef.current) armRRef.current.rotation.set(0.75 - steer * 0.2, 0, 0.12);
        if (forearmRRef.current) forearmRRef.current.rotation.set(0.48, 0, 0);
        if (headRef.current) headRef.current.rotation.set(0, 0, 0);
        if (torsoRef.current) torsoRef.current.rotation.set(-0.1, 0, 0);
        if (bodyRef.current) bodyRef.current.position.y = 0;
      }
    }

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
          {/* Smooth Pelvis / Hips */}
          <mesh position={[0, 0.83, 0]} scale={[1.18, 0.72, 0.82]} material={mats.jeans} castShadow>
            <sphereGeometry args={[0.145, 16, 12]} />
          </mesh>

          {/* Upper Body Pivot */}
          <group ref={torsoRef} position={[0, 0.88, 0]}>
            {/* Belt & Metallic Buckle */}
            <mesh position={[0, 0.02, 0]} scale={[1.16, 1, 0.82]} material={mats.belt}>
              <cylinderGeometry args={[0.138, 0.142, 0.055, 16]} />
            </mesh>
            <mesh position={[0, 0.02, -0.118]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.buckle}>
              <cylinderGeometry args={[0.028, 0.028, 0.02, 12]} />
            </mesh>

            {/* Tapered Athletic Inner T-Shirt / Torso */}
            <mesh position={[0, 0.25, 0]} scale={[1.18, 1, 0.78]} material={mats.shirt} castShadow>
              <cylinderGeometry args={[0.165, 0.128, 0.44, 16]} />
            </mesh>
            {/* Rounded Pectoral / Chest Volume */}
            <mesh position={[0, 0.36, -0.025]} scale={[1.22, 0.78, 0.86]} material={mats.shirt} castShadow>
              <sphereGeometry args={[0.145, 16, 12]} />
            </mesh>

            {/* Fitted Stylized Open Jacket (Left & Right Panels + Back + Collar) */}
            <mesh position={[0, 0.27, 0.028]} scale={[1.24, 1.0, 0.74]} material={mats.jacket} castShadow>
              <cylinderGeometry args={[0.175, 0.136, 0.46, 16, 1, false, -Math.PI * 0.78, Math.PI * 1.56]} />
            </mesh>
            {/* Jacket Lapels / Zip Trim */}
            <mesh position={[-0.088, 0.27, -0.085]} rotation={[0.04, 0.25, 0.04]} material={mats.jacketDark} castShadow>
              <capsuleGeometry args={[0.032, 0.38, 6, 10]} />
            </mesh>
            <mesh position={[0.088, 0.27, -0.085]} rotation={[0.04, -0.25, -0.04]} material={mats.jacketDark} castShadow>
              <capsuleGeometry args={[0.032, 0.38, 6, 10]} />
            </mesh>
            {/* Jacket Stand Collar */}
            <mesh position={[0, 0.48, 0.015]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.jacketDark}>
              <torusGeometry args={[0.095, 0.026, 10, 18, Math.PI * 1.45]} />
            </mesh>

            {/* Rounded Shoulders */}
            <mesh position={[-0.21, 0.44, 0]} scale={[1.05, 0.95, 0.95]} material={mats.jacket} castShadow>
              <sphereGeometry args={[0.074, 14, 12]} />
            </mesh>
            <mesh position={[0.21, 0.44, 0]} scale={[1.05, 0.95, 0.95]} material={mats.jacket} castShadow>
              <sphereGeometry args={[0.074, 14, 12]} />
            </mesh>

            {/* Smooth Neck */}
            <mesh position={[0, 0.54, 0]} material={mats.skin} castShadow>
              <cylinderGeometry args={[0.052, 0.064, 0.13, 14]} />
            </mesh>

            {/* Back Quiver & Arrows (on foot) */}
            <group ref={quiverRef} position={[-0.07, 0.31, 0.155]} rotation={[0.14, 0, -0.46]}>
              <mesh material={mats.quiverLeather} castShadow>
                <cylinderGeometry args={[0.048, 0.036, 0.42, 12]} />
              </mesh>
              <mesh position={[0, 0.18, 0]} material={mats.buckle}>
                <cylinderGeometry args={[0.051, 0.051, 0.028, 12]} />
              </mesh>
              {[-0.018, 0, 0.018].map((ox, idx) => (
                <group key={idx} position={[ox, 0.24, (idx - 1) * 0.014]}>
                  <mesh material={mats.arrowShaft}>
                    <cylinderGeometry args={[0.007, 0.007, 0.15, 6]} />
                  </mesh>
                  <mesh position={[0, 0.065, 0]} material={mats.fletching}>
                    <coneGeometry args={[0.022, 0.055, 4]} />
                  </mesh>
                </group>
              ))}
            </group>

            {/* Smooth Sculpted Human Head + Hair + Aviator Sunglasses */}
            <group ref={headRef} position={[0, 0.69, 0]}>
              {/* Cranium */}
              <mesh scale={[0.92, 1.08, 0.98]} material={mats.skin} castShadow>
                <sphereGeometry args={[0.118, 20, 16]} />
              </mesh>
              {/* Jaw & Chin */}
              <mesh position={[0, -0.045, -0.028]} scale={[0.82, 0.85, 0.88]} material={mats.skin} castShadow>
                <sphereGeometry args={[0.088, 16, 12]} />
              </mesh>
              {/* Nose Bridge */}
              <mesh position={[0, -0.01, -0.112]} rotation={[0.25, 0, 0]} material={mats.skin}>
                <capsuleGeometry args={[0.014, 0.034, 6, 8]} />
              </mesh>
              {/* Ears */}
              <mesh position={[-0.108, -0.005, 0.008]} scale={[0.45, 0.85, 0.65]} material={mats.skin}>
                <sphereGeometry args={[0.028, 10, 8]} />
              </mesh>
              <mesh position={[0.108, -0.005, 0.008]} scale={[0.45, 0.85, 0.65]} material={mats.skin}>
                <sphereGeometry args={[0.028, 10, 8]} />
              </mesh>

              {/* Sculpted Stylish Hair */}
              <mesh position={[0, 0.042, 0.018]} scale={[0.98, 0.96, 1.04]} material={mats.hair} castShadow>
                <sphereGeometry args={[0.122, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
              </mesh>
              <mesh position={[0, 0.095, -0.042]} rotation={[-0.42, 0, 0]} scale={[1.15, 0.72, 1.25]} material={mats.hair} castShadow>
                <capsuleGeometry args={[0.048, 0.08, 8, 12]} />
              </mesh>
              <mesh position={[-0.068, 0.045, 0.025]} rotation={[0.2, 0, 0.28]} material={mats.hair}>
                <capsuleGeometry args={[0.042, 0.06, 6, 10]} />
              </mesh>
              <mesh position={[0.068, 0.045, 0.025]} rotation={[0.2, 0, -0.28]} material={mats.hair}>
                <capsuleGeometry args={[0.042, 0.06, 6, 10]} />
              </mesh>

              {/* GTA-Style Aviator Sunglasses */}
              <group position={[0, 0.016, -0.108]}>
                <mesh position={[-0.042, 0, 0]} rotation={[Math.PI * 0.5, 0, 0.08]} scale={[1.15, 1, 0.88]} material={mats.glassesLens}>
                  <cylinderGeometry args={[0.028, 0.024, 0.014, 14]} />
                </mesh>
                <mesh position={[0.042, 0, 0]} rotation={[Math.PI * 0.5, 0, -0.08]} scale={[1.15, 1, 0.88]} material={mats.glassesLens}>
                  <cylinderGeometry args={[0.028, 0.024, 0.014, 14]} />
                </mesh>
                {/* Metallic Bridge & Temples */}
                <mesh position={[0, 0.012, -0.004]} rotation={[0, 0, Math.PI * 0.5]} material={mats.glassesFrame}>
                  <cylinderGeometry args={[0.004, 0.004, 0.048, 8]} />
                </mesh>
                <mesh position={[-0.086, 0.008, 0.052]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.glassesFrame}>
                  <cylinderGeometry args={[0.0035, 0.0035, 0.1, 6]} />
                </mesh>
                <mesh position={[0.086, 0.008, 0.052]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.glassesFrame}>
                  <cylinderGeometry args={[0.0035, 0.0035, 0.1, 6]} />
                </mesh>
              </group>
            </group>

            {/* Left Two-Segment Articulated Arm + Recurve Bow */}
            <group ref={armLRef} position={[-0.225, 0.43, 0]}>
              <mesh position={[0, -0.13, 0]} material={mats.jacket} castShadow>
                <capsuleGeometry args={[0.048, 0.18, 8, 12]} />
              </mesh>
              <group ref={forearmLRef} position={[0, -0.26, 0]}>
                <mesh material={mats.jacketDark}>
                  <sphereGeometry args={[0.045, 10, 10]} />
                </mesh>
                <mesh position={[0, -0.12, 0]} material={mats.jacketDark} castShadow>
                  <capsuleGeometry args={[0.041, 0.17, 8, 12]} />
                </mesh>
                <mesh position={[0, -0.255, 0]} scale={[0.85, 1.12, 0.68]} material={mats.skin} castShadow>
                  <sphereGeometry args={[0.042, 12, 10]} />
                </mesh>

                {/* 3D Recurve Bow */}
                <group ref={bowGroupRef} position={[0, -0.27, -0.055]} rotation={[0, Math.PI * 0.5, 0]}>
                  <mesh material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.02, 0.02, 0.22, 8]} />
                  </mesh>
                  <mesh position={[-0.06, 0.24, 0]} rotation={[0, 0, 0.24]} material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.013, 0.019, 0.34, 8]} />
                  </mesh>
                  <mesh position={[-0.06, -0.24, 0]} rotation={[0, 0, -0.24]} material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.019, 0.013, 0.34, 8]} />
                  </mesh>
                  <mesh position={[-0.11, 0, 0]} material={mats.bowString}>
                    <cylinderGeometry args={[0.004, 0.004, 0.78, 6]} />
                  </mesh>
                  <group ref={bowArrowRef} position={[0.06, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
                    <mesh material={mats.arrowShaft}>
                      <cylinderGeometry args={[0.01, 0.01, 0.65, 6]} />
                    </mesh>
                    <mesh position={[0, -0.28, 0]} material={mats.fletching}>
                      <coneGeometry args={[0.028, 0.09, 4]} />
                    </mesh>
                  </group>
                </group>
              </group>
            </group>

            {/* Right Two-Segment Articulated Arm + Rolled Biri */}
            <group ref={armRRef} position={[0.225, 0.43, 0]}>
              <mesh position={[0, -0.13, 0]} material={mats.jacket} castShadow>
                <capsuleGeometry args={[0.048, 0.18, 8, 12]} />
              </mesh>
              <group ref={forearmRRef} position={[0, -0.26, 0]}>
                <mesh material={mats.jacketDark}>
                  <sphereGeometry args={[0.045, 10, 10]} />
                </mesh>
                <mesh position={[0, -0.12, 0]} material={mats.jacketDark} castShadow>
                  <capsuleGeometry args={[0.041, 0.17, 8, 12]} />
                </mesh>
                <mesh position={[0, -0.255, 0]} scale={[0.85, 1.12, 0.68]} material={mats.skin} castShadow>
                  <sphereGeometry args={[0.042, 12, 10]} />
                </mesh>

                {/* Rolled Biri / Cigarette */}
                <group
                  ref={biriGroupRef}
                  position={[-0.025, -0.275, -0.055]}
                  rotation={[Math.PI * 0.44, 0, -0.22]}
                >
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
            </group>
          </group>

          {/* Left Two-Segment Articulated Leg (Thigh + Knee + Calf + Sneaker) */}
          <group ref={legLRef} position={[-0.098, 0.82, 0]}>
            <mesh position={[0, -0.18, 0]} material={mats.jeans} castShadow>
              <capsuleGeometry args={[0.068, 0.25, 8, 12]} />
            </mesh>
            <group ref={shinLRef} position={[0, -0.37, 0]}>
              <mesh material={mats.jeans}>
                <sphereGeometry args={[0.058, 10, 10]} />
              </mesh>
              <mesh position={[0, -0.175, 0]} material={mats.jeans} castShadow>
                <capsuleGeometry args={[0.052, 0.25, 8, 12]} />
              </mesh>
              {/* Smooth Sneaker */}
              <group position={[0, -0.38, -0.025]}>
                <mesh position={[0, 0.018, 0]} scale={[0.92, 1, 1.52]} material={mats.sneakerSole} castShadow>
                  <cylinderGeometry args={[0.066, 0.068, 0.036, 14]} />
                </mesh>
                <mesh position={[0, 0.048, -0.008]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.sneakerUpper} castShadow>
                  <capsuleGeometry args={[0.056, 0.08, 8, 12]} />
                </mesh>
                <mesh position={[0, 0.068, 0.03]} material={mats.sneakerAccent}>
                  <cylinderGeometry args={[0.05, 0.054, 0.038, 12]} />
                </mesh>
              </group>
            </group>
          </group>

          {/* Right Two-Segment Articulated Leg (Thigh + Knee + Calf + Sneaker) */}
          <group ref={legRRef} position={[0.098, 0.82, 0]}>
            <mesh position={[0, -0.18, 0]} material={mats.jeans} castShadow>
              <capsuleGeometry args={[0.068, 0.25, 8, 12]} />
            </mesh>
            <group ref={shinRRef} position={[0, -0.37, 0]}>
              <mesh material={mats.jeans}>
                <sphereGeometry args={[0.058, 10, 10]} />
              </mesh>
              <mesh position={[0, -0.175, 0]} material={mats.jeans} castShadow>
                <capsuleGeometry args={[0.052, 0.25, 8, 12]} />
              </mesh>
              {/* Smooth Sneaker */}
              <group position={[0, -0.38, -0.025]}>
                <mesh position={[0, 0.018, 0]} scale={[0.92, 1, 1.52]} material={mats.sneakerSole} castShadow>
                  <cylinderGeometry args={[0.066, 0.068, 0.036, 14]} />
                </mesh>
                <mesh position={[0, 0.048, -0.008]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.sneakerUpper} castShadow>
                  <capsuleGeometry args={[0.056, 0.08, 8, 12]} />
                </mesh>
                <mesh position={[0, 0.068, 0.03]} material={mats.sneakerAccent}>
                  <cylinderGeometry args={[0.05, 0.054, 0.038, 12]} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      </group>

      <points geometry={smokeAssets.geo} material={smokeAssets.mat} frustumCulled={false} />
    </>
  );
}
