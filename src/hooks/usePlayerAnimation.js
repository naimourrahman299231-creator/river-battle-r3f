import { useRef } from 'react';
import * as THREE from 'three';
import { CONTROL_MODES } from '../utils/worldMath.js';

export function usePlayerAnimation() {
  const stateRef = useRef({
    activeKey: null,
    landDip: 0,
    recoil: 0,
    turnBank: 0,
    prevAttackStamp: 0,
    wasDead: false,
  });

  const triggerLanding = (impactSpeed) => {
    const amt = THREE.MathUtils.clamp(Math.abs(impactSpeed) / 14, 0.15, 0.65);
    stateRef.current.landDip = Math.max(stateRef.current.landDip, amt);
  };

  const triggerRecoil = (strength = 1.0) => {
    stateRef.current.recoil = Math.min(1.2, stateRef.current.recoil + strength);
  };

  const playClip = (actions, targetKey, fadeSeconds = 0.16, timeScale = 1.0, forceRestart = false) => {
    if (!actions) return;
    const nextAction = actions[targetKey] || actions.idle;
    if (!nextAction) return;

    const st = stateRef.current;
    const prevKey = st.activeKey;
    const prevAction = prevKey ? actions[prevKey] : null;

    if (prevKey === targetKey && !forceRestart) {
      nextAction.setEffectiveTimeScale(timeScale);
      return;
    }

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSeconds, true);
    }

    st.activeKey = targetKey;
  };

  const updateAnimation = (animRig, params, dt) => {
    if (!animRig || !animRig.mixer || !animRig.actions) {
      return { activeClip: 'idle', isDead: false, isAttacking: false };
    }

    const { mixer, actions, wrapper } = animRig;
    const st = stateRef.current;
    const {
      mode,
      speed = 0,
      isGrounded = true,
      turnRate = 0,
      weaponMode = 'bow',
      bowTimer = 0,
      swordTimer = 0,
      rifleTimer = 0,
      isDead = false,
    } = params;

    st.landDip = THREE.MathUtils.lerp(st.landDip, 0, 1 - Math.exp(-dt * 12));
    st.recoil = THREE.MathUtils.lerp(st.recoil, 0, 1 - Math.exp(-dt * 18));

    let targetKey = 'idle';
    let fadeDuration = 0.16;
    let timeScale = 1.0;
    let forceRestart = false;

    const isAttacking =
      !isDead &&
      mode === CONTROL_MODES.ON_FOOT &&
      (bowTimer > 0.01 || swordTimer > 0.01 || rifleTimer > 0.01);

    if (isDead) {
      targetKey = actions.death ? 'death' : 'idle';
      fadeDuration = 0.14;
      forceRestart = !st.wasDead;
      st.wasDead = true;
    } else {
      st.wasDead = false;

      if (mode !== CONTROL_MODES.ON_FOOT) {
        if (mode === CONTROL_MODES.SAILING) {
          targetKey = actions.sail ? 'sail' : 'idle';
        } else if (mode === CONTROL_MODES.DRIVING_BIKE) {
          targetKey = actions.drive_bike ? 'drive_bike' : 'sit';
        } else {
          targetKey = actions.drive_car ? 'drive_car' : 'sit';
        }
        fadeDuration = 0.18;
      } else if (isAttacking) {
        if (weaponMode === 'sword') {
          targetKey = actions.attack_sword ? 'attack_sword' : 'attack';
        } else if (weaponMode === 'rifle') {
          targetKey = actions.attack_rifle ? 'attack_rifle' : 'attack';
        } else {
          targetKey = actions.attack_bow ? 'attack_bow' : 'attack';
        }
        fadeDuration = 0.08;

        // Detect rapid consecutive attacks (e.g. rapid carbine shots or swings) to restart clip cleanly
        const curTimer = Math.max(bowTimer, swordTimer, rifleTimer);
        if (curTimer > st.prevAttackStamp + 0.04) {
          forceRestart = true;
        }
        st.prevAttackStamp = curTimer;
      } else {
        st.prevAttackStamp = 0;
        if (!isGrounded) {
          targetKey = actions.jump ? 'jump' : 'idle';
          fadeDuration = 0.1;
        } else if (speed >= 8.6) {
          targetKey = actions.sprint ? 'sprint' : 'run';
          fadeDuration = 0.14;
          timeScale = THREE.MathUtils.clamp(speed / 9.8, 0.95, 1.38);
        } else if (speed >= 4.5) {
          targetKey = actions.run ? 'run' : 'walk';
          fadeDuration = 0.15;
          timeScale = THREE.MathUtils.clamp(speed / 5.8, 0.85, 1.28);
        } else if (speed >= 0.4) {
          targetKey = actions.walk ? 'walk' : 'idle';
          fadeDuration = 0.16;
          timeScale = THREE.MathUtils.clamp(speed / 2.2, 0.72, 1.35);
        } else {
          targetKey = 'idle';
          fadeDuration = 0.2;
          timeScale = 1.0;
        }
      }
    }

    playClip(actions, targetKey, fadeDuration, timeScale, forceRestart);
    mixer.update(dt);

    // Subtle procedural turn banking and landing compression on the root wrapper
    if (wrapper) {
      const targetBank =
        mode === CONTROL_MODES.ON_FOOT && isGrounded && !isDead
          ? THREE.MathUtils.clamp(turnRate * 0.045 * Math.min(1, speed / 5.5), -0.15, 0.15)
          : 0;
      st.turnBank = THREE.MathUtils.lerp(st.turnBank, targetBank, 1 - Math.exp(-dt * 10));
      wrapper.rotation.z = st.turnBank;
      wrapper.position.y = mode === CONTROL_MODES.ON_FOOT ? -st.landDip * 0.14 : 0;
      wrapper.updateMatrixWorld(true);
    }

    return {
      activeClip: targetKey,
      isDead,
      isAttacking,
    };
  };

  return {
    triggerLanding,
    triggerRecoil,
    updateAnimation,
  };
}
