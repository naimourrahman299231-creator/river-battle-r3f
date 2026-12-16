import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getNameplateTexture, getSharedNPCPropAssets } from './npcVisuals.js';
import GLBNPCCharacter, { syncNPCLocalBoneSocket, updateNPCCharacterRig } from './GLBNPCCharacter.jsx';
import { MODEL_PATHS } from '../../utils/characterAnimationKit.js';

export default function Hunter({ npc }) {
  const rootRef = useRef();
  const rigRef = useRef(null);
  const handLSocketRef = useRef();
  const labelRef = useRef();
  const hpBarRef = useRef();
  const hpFillRef = useRef();
  const prevDeadRef = useRef(false);

  const assets = useMemo(() => getSharedNPCPropAssets(), []);

  const mats = useMemo(() => {
    const cloakHex = npc.snow ? 0x475569 : 0x14532d;
    return {
      cloakHex,
      labelTex: getNameplateTexture(npc.name, 'Hostile Hunter', '#f87171', '🏹'),
    };
  }, [npc.name, npc.snow]);

  useEffect(() => {
    npc.updateVisual = (dt, _t, _nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDeath = !npc.alive && npc.deathFadeTimer > 0 && dist < 55;
      const showDetailed =
        ((npc.alive && !npc.dormant && dist <= 78) || showDeath) && npc.inFrustum;
      root.visible = showDetailed;
      if (!showDetailed) {
        if (npc.alive) prevDeadRef.current = false;
        return;
      }

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);
      root.updateMatrixWorld(true);

      let clipKey = 'idle';
      let timeScale = 1.0;
      let forceRestart = false;

      if (!npc.alive) {
        clipKey = 'death';
        forceRestart = !prevDeadRef.current;
        prevDeadRef.current = true;
      } else {
        prevDeadRef.current = false;
        if (npc.state === 'AIM_BOW' || npc.bowDrawTimer > 0) {
          clipKey = 'attack_bow';
        } else if (npc.speed > 0.25) {
          if (npc.state === 'CHASE' && npc.speed >= 3.4) {
            clipKey = 'run';
            timeScale = THREE.MathUtils.clamp(npc.speed / 4.5, 0.85, 1.3);
          } else {
            clipKey = 'walk';
            timeScale = THREE.MathUtils.clamp(npc.speed / 2.1, 0.75, 1.3);
          }
        }
      }

      const rig = rigRef.current;
      updateNPCCharacterRig(rig, dt, clipKey, timeScale, npc.hitFlash, forceRestart);
      if (rig && npc.alive) {
        syncNPCLocalBoneSocket(handLSocketRef.current, root, rig, 'handL');
      }
      if (handLSocketRef.current) {
        handLSocketRef.current.visible = npc.alive;
      }

      if (labelRef.current) {
        labelRef.current.visible = npc.alive && dist < 30;
      }
      if (hpBarRef.current && hpFillRef.current) {
        const showHp = npc.alive && (npc.hp < npc.maxHpPoints || npc.aggro) && dist < 34;
        hpBarRef.current.visible = showHp;
        if (showHp) {
          const frac = Math.max(0.02, npc.hp / npc.maxHpPoints);
          hpFillRef.current.scale.x = frac;
          hpFillRef.current.position.x = -(1 - frac) * 0.34;
        }
      }
    };

    return () => {
      npc.updateVisual = null;
    };
  }, [npc]);

  return (
    <group ref={rootRef} visible={false}>
      <GLBNPCCharacter
        fallbackUrl={MODEL_PATHS.SOLDIER_FALLBACK}
        tintColor={mats.cloakHex}
        tintStrength={0.42}
        targetHeight={1.78}
        rigRef={rigRef}
      />

      {/* Left Hand Socket: Hunter Recurve Bow */}
      <group ref={handLSocketRef}>
        <group position={[0, 0, -0.05]} rotation={[Math.PI * 0.5, 0, 0]}>
          <mesh geometry={assets.bowGripGeo} material={assets.mats.wood} castShadow />
          <mesh position={[-0.05, 0.21, 0]} rotation={[0, 0, 0.25]} geometry={assets.bowLimbGeo} material={assets.mats.wood} />
          <mesh position={[-0.05, -0.21, 0]} rotation={[0, 0, -0.25]} geometry={assets.bowLimbGeo} material={assets.mats.wood} />
          <mesh position={[-0.1, 0, 0]} geometry={assets.bowStringGeo} material={assets.mats.string} />
        </group>
      </group>

      {/* Red Hunter Nameplate */}
      <sprite ref={labelRef} position={[0, 2.15, 0]} scale={[1.6, 0.48, 1]}>
        <spriteMaterial map={mats.labelTex} transparent depthTest={false} />
      </sprite>

      {/* Health Bar */}
      <group ref={hpBarRef} position={[0, 1.88, 0]} visible={false}>
        <mesh>
          <planeGeometry args={[0.72, 0.085]} />
          <meshBasicMaterial color={0x0f172a} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={hpFillRef} position={[0, 0, 0.005]}>
          <planeGeometry args={[0.68, 0.055]} />
          <meshBasicMaterial color={0xef4444} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
