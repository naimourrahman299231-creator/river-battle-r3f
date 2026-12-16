import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CONTROL_MODES, smoothstep } from '../utils/worldMath.js';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function setEulerDamped(obj, rx, ry, rz, lambda, dt) {
  if (!obj) return;
  const f = 1 - Math.exp(-lambda * dt);
  obj.rotation.x += (rx - obj.rotation.x) * f;
  obj.rotation.y += (ry - obj.rotation.y) * f;
  obj.rotation.z += (rz - obj.rotation.z) * f;
}

export function usePlayerAnimation() {
  const stateRef = useRef({
    walkPhase: 0,
    idleTime: 1.2,
    wIdle: 1,
    wWalk: 0,
    wRun: 0,
    wSprint: 0,
    wAir: 0,
    landAmount: 0,
    turnBank: 0,
    weaponAimBlend: 0,
    recoil: 0,
  });

  const scratch = useMemo(() => ({}), []);

  const triggerLanding = (impactSpeed) => {
    const amt = THREE.MathUtils.clamp(Math.abs(impactSpeed) / 14, 0.25, 1.0);
    stateRef.current.landAmount = Math.max(stateRef.current.landAmount, amt);
  };

  const triggerRecoil = (strength = 1.0) => {
    stateRef.current.recoil = Math.min(1.2, stateRef.current.recoil + strength);
  };

  const updateAnimation = (refs, params, dt) => {
    const st = stateRef.current;
    const {
      mode,
      speed,
      isGrounded,
      vy,
      turnRate,
      weaponMode, // 'bow' | 'sword' | 'rifle'
      bowTimer,
      swordTimer,
      rifleTimer,
      totalTime,
      steerAngle,
      steerVel,
    } = params;

    // 1. Vehicle Poses (Boat, Motorbike, Snow Car, or Future Vehicles)
    if (mode !== CONTROL_MODES.ON_FOOT) {
      st.wAir = damp(st.wAir, 0, 14, dt);
      st.landAmount = damp(st.landAmount, 0, 14, dt);
      if (refs.body) {
        refs.body.position.y = damp(refs.body.position.y, 0, 14, dt);
        refs.body.rotation.set(0, 0, 0);
      }

      if (mode === CONTROL_MODES.SAILING) {
        const s = (steerVel || 0) * 0.14;
        setEulerDamped(refs.hips, 0, 0, 0, 14, dt);
        setEulerDamped(refs.torso, -0.06, 0, -s * 0.4, 14, dt);
        setEulerDamped(refs.chest, -0.04, 0, -s * 0.35, 14, dt);
        setEulerDamped(refs.head, 0, s * 0.3, 0, 14, dt);
        setEulerDamped(refs.legL, 0.06, 0, -0.06, 14, dt);
        setEulerDamped(refs.shinL, -0.08, 0, 0, 14, dt);
        setEulerDamped(refs.footL, 0.02, 0, 0, 14, dt);
        setEulerDamped(refs.legR, -0.04, 0, 0.06, 14, dt);
        setEulerDamped(refs.shinR, -0.06, 0, 0, 14, dt);
        setEulerDamped(refs.footR, 0.02, 0, 0, 14, dt);
        setEulerDamped(refs.armL, 0.78 + s, 0, -0.14, 14, dt);
        setEulerDamped(refs.forearmL, 0.48, 0, 0, 14, dt);
        setEulerDamped(refs.armR, 0.78 - s, 0, 0.14, 14, dt);
        setEulerDamped(refs.forearmR, 0.48, 0, 0, 14, dt);
      } else if (mode === CONTROL_MODES.DRIVING_BIKE) {
        const steer = steerAngle || 0;
        setEulerDamped(refs.hips, -0.08, 0, 0, 14, dt);
        setEulerDamped(refs.torso, -0.22, 0, steer * 0.12, 14, dt);
        setEulerDamped(refs.chest, -0.16, 0, steer * 0.1, 14, dt);
        setEulerDamped(refs.head, 0.22, -steer * 0.35, 0, 14, dt);
        setEulerDamped(refs.legL, 0.94, 0.2, -0.26, 14, dt);
        setEulerDamped(refs.shinL, -0.78, 0, 0, 14, dt);
        setEulerDamped(refs.footL, -0.12, 0, 0, 14, dt);
        setEulerDamped(refs.legR, 0.94, -0.2, 0.26, 14, dt);
        setEulerDamped(refs.shinR, -0.78, 0, 0, 14, dt);
        setEulerDamped(refs.footR, -0.12, 0, 0, 14, dt);
        setEulerDamped(refs.armL, 0.92 + steer * 0.24, 0, -0.16, 14, dt);
        setEulerDamped(refs.forearmL, 0.46, 0, 0, 14, dt);
        setEulerDamped(refs.armR, 0.92 - steer * 0.24, 0, 0.16, 14, dt);
        setEulerDamped(refs.forearmR, 0.46, 0, 0, 14, dt);
      } else {
        // DRIVING_CAR or any future seated 4-wheel vehicle
        const steer = steerAngle || 0;
        setEulerDamped(refs.hips, -0.05, 0, 0, 14, dt);
        setEulerDamped(refs.torso, -0.08, 0, 0, 14, dt);
        setEulerDamped(refs.chest, -0.04, 0, 0, 14, dt);
        setEulerDamped(refs.head, 0.05, -steer * 0.25, 0, 14, dt);
        setEulerDamped(refs.legL, 1.24, 0, -0.08, 14, dt);
        setEulerDamped(refs.shinL, -0.92, 0, 0, 14, dt);
        setEulerDamped(refs.footL, -0.2, 0, 0, 14, dt);
        setEulerDamped(refs.legR, 1.24, 0, 0.08, 14, dt);
        setEulerDamped(refs.shinR, -0.92, 0, 0, 14, dt);
        setEulerDamped(refs.footR, -0.2, 0, 0, 14, dt);
        setEulerDamped(refs.armL, 0.78 + steer * 0.22, 0, -0.12, 14, dt);
        setEulerDamped(refs.forearmL, 0.5, 0, 0, 14, dt);
        setEulerDamped(refs.armR, 0.78 - steer * 0.22, 0, 0.12, 14, dt);
        setEulerDamped(refs.forearmR, 0.5, 0, 0, 14, dt);
      }
      return { smokePhase: 0, puffPulse: 0, exhaleActive: false };
    }

    // 2. On-Foot Locomotion Blend Weights (Idle / Walk / Run / Sprint / Air / Land)
    const tgtIdle = isGrounded && speed < 0.4 ? 1 : 0;
    const tgtWalk = isGrounded && speed >= 0.4 && speed < 4.5 ? 1 : 0;
    const tgtRun = isGrounded && speed >= 4.5 && speed < 8.6 ? 1 : 0;
    const tgtSprint = isGrounded && speed >= 8.6 ? 1 : 0;
    const tgtAir = !isGrounded ? 1 : 0;

    st.wIdle = damp(st.wIdle, tgtIdle, 10, dt);
    st.wWalk = damp(st.wWalk, tgtWalk, 11, dt);
    st.wRun = damp(st.wRun, tgtRun, 11, dt);
    st.wSprint = damp(st.wSprint, tgtSprint, 10, dt);
    st.wAir = damp(st.wAir, tgtAir, 14, dt);
    st.landAmount = damp(st.landAmount, 0, 11, dt);
    st.recoil = damp(st.recoil, 0, 18, dt);

    const normSum = st.wIdle + st.wWalk + st.wRun + st.wSprint || 1;
    const bIdle = st.wIdle / normSum;
    const bWalk = st.wWalk / normSum;
    const bRun = st.wRun / normSum;
    const bSprint = st.wSprint / normSum;

    // Continuous stride phase tied to speed so feet plant naturally
    const strideFreq =
      bWalk * 6.4 + bRun * 9.8 + bSprint * 13.6 + bIdle * 0.0;
    st.walkPhase += dt * strideFreq;

    if (speed > 0.4) {
      st.idleTime = 0.4;
    } else {
      st.idleTime = (st.idleTime + dt) % 5.4;
    }

    // Turn banking lean
    const targetBank = THREE.MathUtils.clamp((turnRate || 0) * 0.055 * Math.min(1, speed / 5), -0.18, 0.18);
    st.turnBank = damp(st.turnBank, targetBank, 9, dt);

    // Compute Lower-Body Gait Angles (Blended across Idle, Walk, Run, Sprint)
    const ph = st.walkPhase;
    const sL = Math.sin(ph);
    const sR = Math.sin(ph + Math.PI);
    const cL = Math.cos(ph);
    const cR = Math.cos(ph + Math.PI);

    const strideAmp = bWalk * 0.38 + bRun * 0.64 + bSprint * 0.88;
    const kneeLift = bWalk * 0.48 + bRun * 0.88 + bSprint * 1.18;
    const bobAmp = bWalk * 0.025 + bRun * 0.05 + bSprint * 0.072;

    // Grounded Leg Angles
    let gLegLX = bIdle * 0.03 + sL * strideAmp;
    let gShinLX = bIdle * -0.05 + (-Math.max(0, -sL) * kneeLift - (bRun + bSprint) * 0.14);
    let gFootLX = bIdle * 0.02 + cL * (bWalk * 0.14 + bRun * 0.22 + bSprint * 0.28);

    let gLegRX = bIdle * -0.03 + sR * strideAmp;
    let gShinRX = bIdle * -0.04 + (-Math.max(0, -sR) * kneeLift - (bRun + bSprint) * 0.14);
    let gFootRX = bIdle * 0.02 + cR * (bWalk * 0.14 + bRun * 0.22 + bSprint * 0.28);

    // Air Jump / Fall Pose
    const airRise = THREE.MathUtils.clamp((vy || 0) / 8, -1, 1);
    const airLegLX = 0.48 + airRise * 0.22;
    const airShinLX = -0.82 - Math.max(0, airRise) * 0.22;
    const airLegRX = -0.22 + airRise * 0.12;
    const airShinRX = -0.42;

    // Landing Compression Overlay
    const landKnee = st.landAmount * 0.55;
    const legLX = THREE.MathUtils.lerp(gLegLX, airLegLX, st.wAir) + landKnee * 0.65;
    const shinLX = THREE.MathUtils.lerp(gShinLX, airShinLX, st.wAir) - landKnee * 1.15;
    const footLX = THREE.MathUtils.lerp(gFootLX, -0.22, st.wAir) + landKnee * 0.35;

    const legRX = THREE.MathUtils.lerp(gLegRX, airLegRX, st.wAir) + landKnee * 0.55;
    const shinRX = THREE.MathUtils.lerp(gShinRX, airShinRX, st.wAir) - landKnee * 1.05;
    const footRX = THREE.MathUtils.lerp(gFootRX, -0.18, st.wAir) + landKnee * 0.3;

    const bobY =
      bIdle * Math.sin(totalTime * 2.1) * 0.011 +
      Math.abs(Math.sin(ph)) * bobAmp * (1 - st.wAir) -
      st.landAmount * 0.16;

    const hipsYaw = sL * (bWalk * 0.04 + bRun * 0.07 + bSprint * 0.1) * (1 - st.wAir);
    const forwardLean =
      -(bWalk * 0.03 + bRun * 0.11 + bSprint * 0.22) * (1 - st.wAir) -
      st.landAmount * 0.18 +
      st.wAir * (airRise > 0 ? -0.08 : 0.06);

    if (refs.body) {
      refs.body.position.y = bobY;
      refs.body.rotation.set(0, 0, st.turnBank);
    }

    setEulerDamped(refs.hips, 0, hipsYaw, 0, 16, dt);
    setEulerDamped(refs.legL, legLX, 0, -0.035, 18, dt);
    setEulerDamped(refs.shinL, shinLX, 0, 0, 18, dt);
    setEulerDamped(refs.footL, footLX, 0, 0, 18, dt);
    setEulerDamped(refs.legR, legRX, 0, 0.035, 18, dt);
    setEulerDamped(refs.shinR, shinRX, 0, 0, 18, dt);
    setEulerDamped(refs.footR, footRX, 0, 0, 18, dt);

    // 3. Upper-Body Locomotion + Weapon / Idle Layer
    const isAimBow = weaponMode === 'bow' && bowTimer > 0.01;
    const isSwingSword = weaponMode === 'sword' && swordTimer > 0.01;
    const isAimRifle = weaponMode === 'rifle' && (rifleTimer > 0.01 || speed < 6.0);
    const isFiringRifle = weaponMode === 'rifle' && rifleTimer > 0.01;

    const raiseSmoke = smoothstep(1.6, 2.35, st.idleTime) * (1 - smoothstep(3.15, 3.85, st.idleTime));
    const puffPulse = smoothstep(2.3, 2.65, st.idleTime) * (1 - smoothstep(2.95, 3.3, st.idleTime));
    const exhaleActive = bIdle > 0.65 && weaponMode === 'bow' && st.idleTime >= 3.35 && st.idleTime <= 4.55;

    // Default locomotion arms
    const armSwing = bWalk * 0.32 + bRun * 0.62 + bSprint * 0.88;
    let torsoX = forwardLean * 0.55;
    let torsoY = -hipsYaw * 0.6;
    let chestX = forwardLean * 0.45;
    let chestY = -sL * (bWalk * 0.04 + bRun * 0.08 + bSprint * 0.12) * (1 - st.wAir);

    let headX = -forwardLean * 0.45 + bIdle * Math.sin(totalTime * 1.1) * 0.02;
    let headY = bIdle * Math.sin(totalTime * 0.68) * 0.1;

    let armLX = THREE.MathUtils.lerp(bIdle * 0.06 - sL * armSwing, 0.52, st.wAir);
    let armLY = 0;
    let armLZ = THREE.MathUtils.lerp(0.09, 0.36, st.wAir);
    let foreLX = THREE.MathUtils.lerp(bIdle * 0.2 + Math.max(0, -sL) * armSwing * 0.65, 0.42, st.wAir);

    let armRX = THREE.MathUtils.lerp(bIdle * 0.08 + sL * armSwing, 0.52, st.wAir);
    let armRY = 0;
    let armRZ = THREE.MathUtils.lerp(-0.09, -0.36, st.wAir);
    let foreRX = THREE.MathUtils.lerp(bIdle * 0.22 + Math.max(0, sL) * armSwing * 0.65, 0.42, st.wAir);

    // Idle smoking detail when standing with bow holstered
    if (bIdle > 0.6 && weaponMode === 'bow' && !isAimBow) {
      armRX = THREE.MathUtils.lerp(armRX, THREE.MathUtils.lerp(0.2, 1.05, raiseSmoke), bIdle);
      armRY = THREE.MathUtils.lerp(armRY, THREE.MathUtils.lerp(0.04, 0.42, raiseSmoke), bIdle);
      armRZ = THREE.MathUtils.lerp(armRZ, THREE.MathUtils.lerp(-0.1, 0.08, raiseSmoke), bIdle);
      foreRX = THREE.MathUtils.lerp(foreRX, THREE.MathUtils.lerp(0.24, 1.38, raiseSmoke), bIdle);
      headX += (raiseSmoke * -0.09 + (exhaleActive ? 0.14 : 0)) * bIdle;
    }

    // Weapon Stance Overrides
    if (isAimBow) {
      const drawWeight = THREE.MathUtils.clamp(bowTimer / 0.34, 0, 1);
      torsoY = 0.22;
      chestY = 0.2;
      headY = -0.36;
      headX = 0.02;
      armLX = 1.5;
      armLY = -0.26;
      armLZ = 0.04;
      foreLX = 0.08;
      armRX = 1.42;
      armRY = 0.36 + drawWeight * 0.34;
      armRZ = -0.25;
      foreRX = 1.15 + drawWeight * 0.42;
    } else if (weaponMode === 'sword') {
      if (isSwingSword) {
        const sw = 1 - swordTimer / 0.32;
        torsoY = (sw - 0.5) * 0.6;
        chestY = (sw - 0.5) * 0.55;
        headY = -(sw - 0.5) * 0.35;
        armRX = 1.85 - sw * 1.65;
        armRY = 0.25 - sw * 0.45;
        armRZ = -0.25;
        foreRX = 0.45;
        armLX = 0.68;
        foreLX = 0.72;
      } else if (bSprint < 0.5) {
        // Combat ready sword guard
        chestY = THREE.MathUtils.lerp(chestY, 0.15, 0.6);
        armRX = THREE.MathUtils.lerp(armRX, 0.62, 0.75);
        armRY = -0.18;
        armRZ = -0.22;
        foreRX = 0.68;
        armLX = THREE.MathUtils.lerp(armLX, 0.32, 0.55);
        foreLX = 0.55;
      }
    } else if (weaponMode === 'rifle') {
      if (isAimRifle && bSprint < 0.65) {
        const ads = isFiringRifle ? 1.0 : bIdle * 0.8 + bWalk * 0.6 + bRun * 0.35;
        const kick = st.recoil * 0.14;
        torsoY = THREE.MathUtils.lerp(torsoY, 0.22, ads);
        chestY = THREE.MathUtils.lerp(chestY, 0.18, ads);
        headY = THREE.MathUtils.lerp(headY, -0.32, ads);
        headX = THREE.MathUtils.lerp(headX, 0.04 - kick * 0.4, ads);

        // Two-handed tactical carbine grip (PUBG-style)
        armRX = THREE.MathUtils.lerp(armRX, 1.18 + kick, 0.85);
        armRY = THREE.MathUtils.lerp(armRY, 0.32, 0.85);
        armRZ = THREE.MathUtils.lerp(armRZ, -0.16, 0.85);
        foreRX = THREE.MathUtils.lerp(foreRX, 1.08 + kick * 0.5, 0.85);

        armLX = THREE.MathUtils.lerp(armLX, 1.24 + kick * 0.8, 0.85);
        armLY = THREE.MathUtils.lerp(armLY, -0.52, 0.85);
        armLZ = THREE.MathUtils.lerp(armLZ, 0.12, 0.85);
        foreLX = THREE.MathUtils.lerp(foreLX, 0.72, 0.85);
      } else {
        // Sprint low-ready rifle carry across chest
        armRX = 0.78;
        armRY = 0.45;
        armRZ = -0.18;
        foreRX = 1.1;
        armLX = 0.82;
        armLY = -0.58;
        foreLX = 0.95;
      }
    }

    const upperLambda = isAimBow || isSwingSword || isFiringRifle ? 24 : 14;
    setEulerDamped(refs.torso, torsoX, torsoY, 0, upperLambda, dt);
    setEulerDamped(refs.chest, chestX, chestY, 0, upperLambda, dt);
    setEulerDamped(refs.head, headX, headY, 0, upperLambda, dt);
    setEulerDamped(refs.armL, armLX, armLY, armLZ, upperLambda, dt);
    setEulerDamped(refs.forearmL, foreLX, 0, 0, upperLambda, dt);
    setEulerDamped(refs.armR, armRX, armRY, armRZ, upperLambda, dt);
    setEulerDamped(refs.forearmR, foreRX, 0, 0, upperLambda, dt);

    return {
      smokePhase: st.idleTime,
      puffPulse,
      exhaleActive,
    };
  };

  return {
    scratch,
    triggerLanding,
    triggerRecoil,
    updateAnimation,
  };
}
