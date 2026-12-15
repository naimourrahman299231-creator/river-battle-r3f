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
      skin: new THREE.MeshStandardMaterial({ color: 0xebb982, roughness: 0.68 }),
      jacket: new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.62 }),
      jacketTrim: new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.7 }),
      collar: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }),
      pants: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 }),
      boots: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.3 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 }),
      capWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
      capVisor: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x0f172a }),
      biriPaper: new THREE.MeshStandardMaterial({ color: 0xd6bfa0, roughness: 0.9 }),
      biriBand: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }),
      bowWood: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 }),
      bowString: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
      quiverLeather: new THREE.MeshStandardMaterial({ color: 0x5c2b0b, roughness: 0.82 }),
      fletching: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 }),
      arrowShaft: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 }),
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

      // Ground & Jump physics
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

        const targetSpeed = (sprinting ? 10.6 : 6.0) * inputMag;
        p.speed = THREE.MathUtils.lerp(p.speed, targetSpeed, 1 - Math.exp(-dt * 12));

        let nx = p.x + dirX * p.speed * dt;
        let nz = p.z + dirZ * p.speed * dt;

        // Resolve capsule & OBB collisions against trees, rocks, dock railings, vehicles
        [nx, nz] = resolveLandCollisions(nx, nz, 0.38, sim, { playerY: p.y });

        if (isWalkable(nx, nz)) {
          p.x = nx;
          p.z = nz;
        } else {
          // Slide smoothly along the water edge instead of sinking into deep water
          if (isWalkable(nx, p.z)) {
            p.x = nx;
          } else if (isWalkable(p.x, nz)) {
            p.z = nz;
          } else if (!isOnDock(p.x, p.z)) {
            const cx = riverCenterX(p.z);
            const hw = riverHalfWidth(p.z);
            const side = p.x >= cx ? 1 : -1;
            p.x = cx + side * (hw + 0.42);
          }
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
        // Re-check static separation in case of knockback or parked car
        const [rx, rz] = resolveLandCollisions(p.x, p.z, 0.38, sim, { playerY: p.y });
        if (isWalkable(rx, rz)) {
          p.x = rx;
          p.z = rz;
        }
      }

      // Vertical physics + smooth hill/step traversal
      const groundY = getGroundHeight(p.x, p.z);
      if (p.isGrounded) {
        const diff = groundY - p.y;
        if (diff < -0.45) {
          // Stepped off a steep ledge -> fall with gravity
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
      const squashOffset = -landSquashRef.current * 0.22;

      // === Procedural Skeletal Animations ===
      if (!p.isGrounded) {
        // Mid-air Jump Pose
        if (legLRef.current) {
          legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, 0.58, relax);
          legLRef.current.rotation.z = THREE.MathUtils.lerp(legLRef.current.rotation.z, -0.08, relax);
        }
        if (shinLRef.current) shinLRef.current.rotation.x = THREE.MathUtils.lerp(shinLRef.current.rotation.x, -0.85, relax);
        if (legRRef.current) {
          legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, -0.25, relax);
          legRRef.current.rotation.z = THREE.MathUtils.lerp(legRRef.current.rotation.z, 0.08, relax);
        }
        if (shinRRef.current) shinRRef.current.rotation.x = THREE.MathUtils.lerp(shinRRef.current.rotation.x, -0.45, relax);

        if (!isShooting) {
          if (armLRef.current) armLRef.current.rotation.set(0.45, 0, 0.38);
          if (forearmLRef.current) forearmLRef.current.rotation.set(0.35, 0, 0);
          if (armRRef.current) armRRef.current.rotation.set(0.45, 0, -0.38);
          if (forearmRRef.current) forearmRRef.current.rotation.set(0.35, 0, 0);
        }
        if (torsoRef.current) torsoRef.current.rotation.set(-0.08, 0, 0);
        if (bodyRef.current) bodyRef.current.position.y = 0;
      } else if (p.speed > 0.35) {
        // Walk / Sprint Articulated Cycle
        idleSmokeTimerRef.current = 0.4;
        walkPhaseRef.current += dt * (p.isSprinting ? 13.5 : 8.8);
        const swingAmp = THREE.MathUtils.clamp(p.speed / 8.5, 0.22, 0.92);
        const sL = Math.sin(walkPhaseRef.current);
        const sR = Math.sin(walkPhaseRef.current + Math.PI);

        if (legLRef.current) {
          legLRef.current.rotation.set(sL * swingAmp, 0, -0.02);
        }
        if (shinLRef.current) {
          shinLRef.current.rotation.x = -Math.max(0, -sL) * swingAmp * 0.95 - 0.08;
        }
        if (legRRef.current) {
          legRRef.current.rotation.set(sR * swingAmp, 0, 0.02);
        }
        if (shinRRef.current) {
          shinRRef.current.rotation.x = -Math.max(0, -sR) * swingAmp * 0.95 - 0.08;
        }

        if (!isShooting) {
          if (armLRef.current) armLRef.current.rotation.set(-sL * swingAmp * 0.72, 0, 0.08);
          if (forearmLRef.current) forearmLRef.current.rotation.set(0.28 + Math.max(0, -sL) * 0.35, 0, 0);
          if (armRRef.current) armRRef.current.rotation.set(sL * swingAmp * 0.72, 0, -0.08);
          if (forearmRRef.current) forearmRRef.current.rotation.set(0.28 + Math.max(0, sL) * 0.35, 0, 0);
        }
        if (headRef.current && !isShooting) headRef.current.rotation.set(0, 0, 0);
        if (torsoRef.current && !isShooting) {
          torsoRef.current.rotation.set(
            p.isSprinting ? -0.17 : -0.06,
            sL * 0.06,
            0
          );
        }
        if (bodyRef.current) {
          bodyRef.current.position.y =
            Math.abs(Math.sin(walkPhaseRef.current)) * 0.055 + squashOffset;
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

        const idleRelax = 1 - Math.exp(-dt * 10);
        if (legLRef.current) {
          legLRef.current.rotation.x = THREE.MathUtils.lerp(legLRef.current.rotation.x, 0.03, idleRelax);
          legLRef.current.rotation.z = THREE.MathUtils.lerp(legLRef.current.rotation.z, -0.05, idleRelax);
        }
        if (shinLRef.current) shinLRef.current.rotation.x = THREE.MathUtils.lerp(shinLRef.current.rotation.x, -0.05, idleRelax);
        if (legRRef.current) {
          legRRef.current.rotation.x = THREE.MathUtils.lerp(legRRef.current.rotation.x, -0.03, idleRelax);
          legRRef.current.rotation.z = THREE.MathUtils.lerp(legRRef.current.rotation.z, 0.05, idleRelax);
        }
        if (shinRRef.current) shinRRef.current.rotation.x = THREE.MathUtils.lerp(shinRRef.current.rotation.x, -0.04, idleRelax);

        if (!isShooting) {
          if (armLRef.current) {
            armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, 0.06, idleRelax);
            armLRef.current.rotation.y = THREE.MathUtils.lerp(armLRef.current.rotation.y, 0, idleRelax);
            armLRef.current.rotation.z = THREE.MathUtils.lerp(armLRef.current.rotation.z, 0.11, idleRelax);
          }
          if (forearmLRef.current) {
            forearmLRef.current.rotation.x = THREE.MathUtils.lerp(forearmLRef.current.rotation.x, 0.2, idleRelax);
          }

          // Articulated shoulder + elbow brings biri smoothly up to mouth
          const targetArmRX = THREE.MathUtils.lerp(0.24, 1.05, raise);
          const targetArmRY = THREE.MathUtils.lerp(0.05, 0.42, raise);
          const targetArmRZ = THREE.MathUtils.lerp(-0.12, 0.08, raise);
          const targetForearmRX = THREE.MathUtils.lerp(0.22, 1.38, raise);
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

        if (bodyRef.current) {
          bodyRef.current.position.y =
            Math.sin(sim.totalTime * 2.1) * 0.015 + squashOffset;
        }
        const emberGlow = 1.2 + puffPulse * 2.6 + Math.sin(sim.totalTime * 9) * 0.15;
        if (emberMatRef.current) emberMatRef.current.emissiveIntensity = emberGlow;
        if (emberLightRef.current) emberLightRef.current.intensity = 0.12 + puffPulse * 0.55;
      }

      // Bow Aim & Release Upper-Body Override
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
        // Left arm extends forward holding bow
        if (armLRef.current) {
          armLRef.current.rotation.x = THREE.MathUtils.lerp(armLRef.current.rotation.x, 1.52, aimSnap);
          armLRef.current.rotation.y = THREE.MathUtils.lerp(armLRef.current.rotation.y, -0.28, aimSnap);
          armLRef.current.rotation.z = THREE.MathUtils.lerp(armLRef.current.rotation.z, 0.04, aimSnap);
        }
        if (forearmLRef.current) {
          forearmLRef.current.rotation.x = THREE.MathUtils.lerp(forearmLRef.current.rotation.x, 0.08, aimSnap);
        }
        // Right arm draws bowstring back toward cheek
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
          {/* Pelvis / Hips */}
          <mesh position={[0, 0.78, 0]} material={mats.pants} castShadow>
            <boxGeometry args={[0.36, 0.14, 0.21]} />
          </mesh>

          {/* Upper Body Pivot (Torso, Head, Arms, Quiver) */}
          <group ref={torsoRef} position={[0, 0.84, 0]}>
            {/* Sculpted Chest & Waist */}
            <mesh position={[0, 0.28, 0]} material={mats.jacket} castShadow>
              <boxGeometry args={[0.42, 0.48, 0.23]} />
            </mesh>
            {/* Shoulders */}
            <mesh position={[0, 0.46, 0]} material={mats.jacket} castShadow>
              <boxGeometry args={[0.48, 0.14, 0.24]} />
            </mesh>
            {/* Sailor Collar Trim */}
            <mesh position={[0, 0.49, 0.03]} material={mats.collar} castShadow>
              <boxGeometry args={[0.44, 0.09, 0.25]} />
            </mesh>
            {/* Belt & Gold Buckle */}
            <mesh position={[0, 0.04, 0]} material={mats.boots}>
              <boxGeometry args={[0.43, 0.075, 0.24]} />
            </mesh>
            <mesh position={[0, 0.04, -0.125]} material={mats.gold}>
              <boxGeometry args={[0.09, 0.08, 0.025]} />
            </mesh>
            {/* Neck */}
            <mesh position={[0, 0.56, 0]} material={mats.skin}>
              <cylinderGeometry args={[0.065, 0.075, 0.12, 8]} />
            </mesh>

            {/* Back Quiver & Arrows (visible on foot) */}
            <group ref={quiverRef} position={[-0.08, 0.34, 0.17]} rotation={[0.12, 0, -0.45]}>
              <mesh material={mats.quiverLeather} castShadow>
                <cylinderGeometry args={[0.055, 0.042, 0.44, 8]} />
              </mesh>
              <mesh position={[0, 0.18, 0]} material={mats.gold}>
                <cylinderGeometry args={[0.058, 0.058, 0.03, 8]} />
              </mesh>
              {[-0.02, 0, 0.02].map((ox, idx) => (
                <group key={idx} position={[ox, 0.26, (idx - 1) * 0.015]}>
                  <mesh material={mats.arrowShaft}>
                    <cylinderGeometry args={[0.008, 0.008, 0.16, 5]} />
                  </mesh>
                  <mesh position={[0, 0.07, 0]} material={mats.fletching}>
                    <boxGeometry args={[0.035, 0.05, 0.008]} />
                  </mesh>
                </group>
              ))}
            </group>

            {/* Head & Sailor Cap */}
            <group ref={headRef} position={[0, 0.72, 0]}>
              <mesh material={mats.skin} castShadow>
                <boxGeometry args={[0.24, 0.26, 0.25]} />
              </mesh>
              {/* Hair back & sides */}
              <mesh position={[0, 0.03, 0.04]} material={mats.hair}>
                <boxGeometry args={[0.25, 0.18, 0.21]} />
              </mesh>
              {/* Nose */}
              <mesh position={[0, -0.01, -0.135]} material={mats.skin}>
                <boxGeometry args={[0.04, 0.06, 0.035]} />
              </mesh>
              {/* Eyes */}
              <mesh position={[-0.055, 0.025, -0.128]} material={mats.eye}>
                <boxGeometry args={[0.034, 0.036, 0.018]} />
              </mesh>
              <mesh position={[0.055, 0.025, -0.128]} material={mats.eye}>
                <boxGeometry args={[0.034, 0.036, 0.018]} />
              </mesh>
              {/* Captain / Sailor Cap */}
              <mesh position={[0, 0.145, 0.01]} material={mats.capWhite} castShadow>
                <cylinderGeometry args={[0.175, 0.145, 0.1, 12]} />
              </mesh>
              <mesh position={[0, 0.1, 0.01]} material={mats.jacketTrim}>
                <cylinderGeometry args={[0.15, 0.15, 0.035, 12]} />
              </mesh>
              <mesh position={[0, 0.085, -0.13]} material={mats.capVisor}>
                <boxGeometry args={[0.22, 0.022, 0.13]} />
              </mesh>
              <mesh position={[0, 0.135, -0.152]} material={mats.gold}>
                <boxGeometry args={[0.048, 0.038, 0.02]} />
              </mesh>
            </group>

            {/* Left Arm (Shoulder -> Elbow -> Hand + 3D Recurve Bow) */}
            <group ref={armLRef} position={[-0.27, 0.44, 0]}>
              <mesh position={[0, -0.13, 0]} material={mats.jacket} castShadow>
                <cylinderGeometry args={[0.062, 0.055, 0.26, 8]} />
              </mesh>
              <group ref={forearmLRef} position={[0, -0.26, 0]}>
                <mesh position={[0, -0.12, 0]} material={mats.jacketTrim} castShadow>
                  <cylinderGeometry args={[0.052, 0.044, 0.24, 8]} />
                </mesh>
                <mesh position={[0, -0.26, 0]} material={mats.skin} castShadow>
                  <boxGeometry args={[0.085, 0.095, 0.085]} />
                </mesh>

                {/* 3D Recurve Bow */}
                <group ref={bowGroupRef} position={[0, -0.28, -0.06]} rotation={[0, Math.PI * 0.5, 0]}>
                  {/* Grip */}
                  <mesh material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.022, 0.022, 0.22, 6]} />
                  </mesh>
                  {/* Upper & Lower Curved Limbs */}
                  <mesh position={[-0.06, 0.24, 0]} rotation={[0, 0, 0.24]} material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.014, 0.02, 0.34, 6]} />
                  </mesh>
                  <mesh position={[-0.06, -0.24, 0]} rotation={[0, 0, -0.24]} material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.02, 0.014, 0.34, 6]} />
                  </mesh>
                  {/* Bowstring */}
                  <mesh position={[-0.11, 0, 0]} material={mats.bowString}>
                    <cylinderGeometry args={[0.004, 0.004, 0.78, 4]} />
                  </mesh>
                  {/* Nocked Arrow when shooting */}
                  <group ref={bowArrowRef} position={[0.06, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
                    <mesh material={mats.arrowShaft}>
                      <cylinderGeometry args={[0.01, 0.01, 0.65, 5]} />
                    </mesh>
                    <mesh position={[0, -0.28, 0]} material={mats.fletching}>
                      <boxGeometry args={[0.06, 0.1, 0.01]} />
                    </mesh>
                  </group>
                </group>
              </group>
            </group>

            {/* Right Arm (Shoulder -> Elbow -> Hand + Rolled Biri) */}
            <group ref={armRRef} position={[0.27, 0.44, 0]}>
              <mesh position={[0, -0.13, 0]} material={mats.jacket} castShadow>
                <cylinderGeometry args={[0.062, 0.055, 0.26, 8]} />
              </mesh>
              <group ref={forearmRRef} position={[0, -0.26, 0]}>
                <mesh position={[0, -0.12, 0]} material={mats.jacketTrim} castShadow>
                  <cylinderGeometry args={[0.052, 0.044, 0.24, 8]} />
                </mesh>
                <mesh position={[0, -0.26, 0]} material={mats.skin} castShadow>
                  <boxGeometry args={[0.085, 0.095, 0.085]} />
                </mesh>

                {/* Rolled Biri / Cigarette */}
                <group
                  ref={biriGroupRef}
                  position={[-0.025, -0.29, -0.06]}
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

          {/* Left Leg (Hip -> Thigh -> Knee -> Shin -> Boot) */}
          <group ref={legLRef} position={[-0.105, 0.74, 0]}>
            <mesh position={[0, -0.18, 0]} material={mats.pants} castShadow>
              <cylinderGeometry args={[0.082, 0.068, 0.36, 8]} />
            </mesh>
            <group ref={shinLRef} position={[0, -0.36, 0]}>
              <mesh position={[0, -0.15, 0]} material={mats.pants} castShadow>
                <cylinderGeometry args={[0.065, 0.055, 0.3, 8]} />
              </mesh>
              <mesh position={[0, -0.32, -0.03]} material={mats.boots} castShadow>
                <boxGeometry args={[0.13, 0.12, 0.22]} />
              </mesh>
            </group>
          </group>

          {/* Right Leg (Hip -> Thigh -> Knee -> Shin -> Boot) */}
          <group ref={legRRef} position={[0.105, 0.74, 0]}>
            <mesh position={[0, -0.18, 0]} material={mats.pants} castShadow>
              <cylinderGeometry args={[0.082, 0.068, 0.36, 8]} />
            </mesh>
            <group ref={shinRRef} position={[0, -0.36, 0]}>
              <mesh position={[0, -0.15, 0]} material={mats.pants} castShadow>
                <cylinderGeometry args={[0.065, 0.055, 0.3, 8]} />
              </mesh>
              <mesh position={[0, -0.32, -0.03]} material={mats.boots} castShadow>
                <boxGeometry args={[0.13, 0.12, 0.22]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>

      <points geometry={smokeAssets.geo} material={smokeAssets.mat} frustumCulled={false} />
    </>
  );
}
