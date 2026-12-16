import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getNameplateTexture, getSharedNPCPropAssets } from './npcVisuals.js';
import GLBNPCCharacter, { syncNPCLocalBoneSocket, updateNPCCharacterRig } from './GLBNPCCharacter.jsx';
import { MODEL_PATHS } from '../../utils/characterAnimationKit.js';

export default function Guard({ npc }) {
  const rootRef = useRef();
  const rigRef = useRef(null);
  const handLSocketRef = useRef();
  const handRSocketRef = useRef();
  const swordHandRef = useRef();
  const shieldHandRef = useRef();
  const torchRef = useRef();
  const labelRef = useRef();
  const hpBarRef = useRef();
  const hpFillRef = useRef();
  const prevSwingRef = useRef(false);

  const assets = useMemo(() => getSharedNPCPropAssets(), []);

  const mats = useMemo(
    () => ({
      labelTex: getNameplateTexture(npc.name, 'Royal Guard', '#60a5fa', '🛡️'),
    }),
    [npc.name]
  );

  useEffect(() => {
    npc.updateVisual = (dt, _t, nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDetailed = npc.alive && !npc.dormant && npc.inFrustum && dist <= 78;
      root.visible = showDetailed;
      if (!showDetailed) return;

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);
      root.updateMatrixWorld(true);

      const isNight = nightFactor > 0.55;
      const drawn = !!npc.weaponDrawn;
      if (swordHandRef.current) swordHandRef.current.visible = drawn;
      if (shieldHandRef.current) shieldHandRef.current.visible = drawn;
      if (torchRef.current) torchRef.current.visible = isNight && !drawn;

      let clipKey = 'idle';
      let timeScale = 1.0;
      let forceRestart = false;

      if (npc.attackSwingTimer > 0) {
        npc.attackSwingTimer = Math.max(0, npc.attackSwingTimer - dt);
        clipKey = 'attack_sword';
        forceRestart = !prevSwingRef.current;
        prevSwingRef.current = true;
      } else {
        prevSwingRef.current = false;
        if (npc.speed > 0.25) {
          if (npc.state === 'COMBAT' && npc.speed >= 3.4) {
            clipKey = 'run';
            timeScale = THREE.MathUtils.clamp(npc.speed / 4.6, 0.85, 1.25);
          } else {
            clipKey = 'walk';
            timeScale = THREE.MathUtils.clamp(npc.speed / 2.2, 0.75, 1.3);
          }
        }
      }

      const rig = rigRef.current;
      updateNPCCharacterRig(rig, dt, clipKey, timeScale, npc.hitFlash, forceRestart);
      if (rig) {
        syncNPCLocalBoneSocket(handLSocketRef.current, root, rig, 'handL');
        syncNPCLocalBoneSocket(handRSocketRef.current, root, rig, 'handR');
      }

      if (labelRef.current) {
        labelRef.current.visible = dist < 26;
      }
      if (hpBarRef.current && hpFillRef.current) {
        const showHp = (npc.hp < npc.maxHp || npc.state === 'COMBAT') && dist < 30;
        hpBarRef.current.visible = showHp;
        if (showHp) {
          const frac = Math.max(0.02, npc.hp / npc.maxHp);
          hpFillRef.current.scale.x = frac;
          hpFillRef.current.position.x = -(1 - frac) * 0.32;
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
        tintColor={0x2563eb}
        tintStrength={0.28}
        targetHeight={1.8}
        rigRef={rigRef}
      />

      {/* Left Hand Socket: Guard Shield */}
      <group ref={handLSocketRef}>
        <mesh
          ref={shieldHandRef}
          position={[-0.08, 0, -0.04]}
          rotation={[0, 0, Math.PI * 0.5]}
          geometry={assets.shieldGeo}
          material={assets.mats.guardBlue}
          castShadow
          visible={false}
        />
      </group>

      {/* Right Hand Socket: Drawn Sword & Night Torch */}
      <group ref={handRSocketRef}>
        <group ref={swordHandRef} position={[0, 0, -0.06]} rotation={[-Math.PI * 0.48, 0, 0]} visible={false}>
          <mesh position={[0, 0.3, 0]} geometry={assets.swordBladeGeo} material={assets.mats.armorSteel} castShadow />
          <mesh position={[0, 0.03, 0]} geometry={assets.swordHiltGeo} material={assets.mats.guardGold} />
        </group>
        <group ref={torchRef} position={[0, 0.04, -0.06]} rotation={[-0.35, 0, 0]} visible={false}>
          <mesh position={[0, 0.18, 0]} geometry={assets.torchStickGeo} material={assets.mats.wood} />
          <mesh position={[0, 0.41, 0]} geometry={assets.torchFlameGeo} material={assets.mats.torchFlame} />
        </group>
      </group>

      {/* Blue Guard Nameplate */}
      <sprite ref={labelRef} position={[0, 2.15, 0]} scale={[1.55, 0.48, 1]}>
        <spriteMaterial map={mats.labelTex} transparent depthTest={false} />
      </sprite>

      {/* Health Bar */}
      <group ref={hpBarRef} position={[0, 1.88, 0]} visible={false}>
        <mesh>
          <planeGeometry args={[0.68, 0.08]} />
          <meshBasicMaterial color={0x0f172a} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={hpFillRef} position={[0, 0, 0.005]}>
          <planeGeometry args={[0.64, 0.05]} />
          <meshBasicMaterial color={0x3b82f6} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
