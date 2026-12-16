import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  applyHumanoidPose,
  getNameplateTexture,
  getSharedNPCAssets,
} from './npcVisuals.js';

export default function Guard({ npc }) {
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
  const swordHandRef = useRef();
  const swordHipRef = useRef();
  const torchRef = useRef();
  const labelRef = useRef();
  const hpBarRef = useRef();
  const hpFillRef = useRef();

  const assets = useMemo(() => getSharedNPCAssets(), []);

  const mats = useMemo(() => ({
    skin: new THREE.MeshStandardMaterial({ color: 0xdfb186, roughness: 0.6 }),
    armor: assets.mats.armorSteel.clone(),
    labelTex: getNameplateTexture(npc.name, 'Royal Guard', '#60a5fa', '🛡️'),
  }), [npc.name, assets.mats.armorSteel]);

  const poseState = useMemo(() => ({
    mode: 'IDLE',
    walkPhase: 0,
    time: 0,
    phaseOffset: Math.random() * 6.28,
    sprint: false,
    swingFrac: 0,
    holdTorch: false,
  }), []);

  useEffect(() => {
    npc.updateVisual = (dt, t, nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDetailed = npc.alive && !npc.dormant && npc.inFrustum && npc.lod === 0;
      root.visible = showDetailed;
      if (!showDetailed) return;

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);

      if (npc.hitFlash > 0) {
        mats.armor.emissive.setHex(0xff3322);
        mats.armor.emissiveIntensity = npc.hitFlash * 3.5;
      } else if (mats.armor.emissiveIntensity > 0) {
        mats.armor.emissiveIntensity = 0;
      }

      const isNight = nightFactor > 0.55;
      const drawn = !!npc.weaponDrawn;
      if (swordHandRef.current) swordHandRef.current.visible = drawn;
      if (swordHipRef.current) swordHipRef.current.visible = !drawn;
      if (torchRef.current) torchRef.current.visible = isNight && !drawn;

      if (npc.attackSwingTimer > 0) {
        npc.attackSwingTimer = Math.max(0, npc.attackSwingTimer - dt);
        poseState.mode = 'COMBAT_SLASH';
        poseState.swingFrac = 1 - npc.attackSwingTimer / 0.36;
      } else if (npc.speed > 0.25) {
        poseState.mode = 'WALK';
        poseState.sprint = npc.state === 'COMBAT';
      } else {
        poseState.mode = 'IDLE';
        poseState.sprint = false;
      }

      poseState.holdTorch = isNight && !drawn;
      poseState.walkPhase = npc.walkPhase;
      poseState.time = t;

      applyHumanoidPose(
        {
          body: bodyRef.current,
          torso: torsoRef.current,
          head: headRef.current,
          armL: armLRef.current,
          forearmL: forearmLRef.current,
          armR: armRRef.current,
          forearmR: forearmRRef.current,
          legL: legLRef.current,
          shinL: shinLRef.current,
          legR: legRRef.current,
          shinR: shinRRef.current,
        },
        dt,
        poseState
      );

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
  }, [npc, mats, poseState]);

  return (
    <group ref={rootRef} visible={false}>
      <group ref={bodyRef}>
        <mesh position={[0, 0.82, 0]} scale={[1.14, 0.74, 0.84]} geometry={assets.pelvisGeo} material={assets.mats.leather} castShadow />

        {/* Sheathed Sword on Hip */}
        <group ref={swordHipRef} position={[-0.17, 0.85, 0.06]} rotation={[0.55, 0, 0.2]}>
          <mesh position={[0, -0.25, 0]} geometry={assets.swordBladeGeo} material={assets.mats.armorSteel} />
          <mesh position={[0, 0.03, 0]} geometry={assets.swordHiltGeo} material={assets.mats.guardGold} />
        </group>

        <group ref={torsoRef} position={[0, 0.88, 0]}>
          {/* Steel Breastplate + Blue Tabard */}
          <mesh position={[0, 0.24, 0]} scale={[1.18, 1.02, 0.84]} geometry={assets.torsoGeo} material={mats.armor} castShadow />
          <mesh position={[0, 0.22, -0.02]} scale={[0.92, 0.92, 0.9]} geometry={assets.torsoGeo} material={assets.mats.guardBlue} />
          <mesh position={[-0.21, 0.43, 0]} scale={[1.15, 1.15, 1.15]} geometry={assets.shoulderGeo} material={mats.armor} />
          <mesh position={[0.21, 0.43, 0]} scale={[1.15, 1.15, 1.15]} geometry={assets.shoulderGeo} material={mats.armor} />
          <mesh position={[0, 0.5, 0]} geometry={assets.neckGeo} material={mats.skin} />

          {/* Head & Knight Helmet */}
          <group ref={headRef} position={[0, 0.65, 0]}>
            <mesh scale={[0.92, 1.04, 0.95]} geometry={assets.headGeo} material={mats.skin} castShadow />
            <mesh position={[0, 0.03, 0]} geometry={assets.helmetGeo} material={mats.armor} castShadow />
            <mesh position={[0, 0.16, 0.01]} geometry={assets.plumeGeo} material={assets.mats.guardBlue} />
          </group>

          {/* Left Arm + Round Guard Shield */}
          <group ref={armLRef} position={[-0.22, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.armor} castShadow />
            <group ref={forearmLRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={assets.mats.leather} />
              <mesh position={[-0.07, -0.14, -0.03]} rotation={[0, 0, Math.PI * 0.5]} geometry={assets.shieldGeo} material={assets.mats.guardBlue} castShadow />
            </group>
          </group>

          {/* Right Arm + Drawn Sword / Night Torch */}
          <group ref={armRRef} position={[0.22, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.armor} castShadow />
            <group ref={forearmRRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={assets.mats.leather} />
              <group ref={swordHandRef} position={[0, -0.24, -0.1]} rotation={[-Math.PI * 0.48, 0, 0]} visible={false}>
                <mesh position={[0, 0.3, 0]} geometry={assets.swordBladeGeo} material={assets.mats.armorSteel} castShadow />
                <mesh position={[0, 0.03, 0]} geometry={assets.swordHiltGeo} material={assets.mats.guardGold} />
              </group>
              <group ref={torchRef} position={[0, -0.22, -0.08]} rotation={[-0.35, 0, 0]} visible={false}>
                <mesh position={[0, 0.18, 0]} geometry={assets.torchStickGeo} material={assets.mats.wood} />
                <mesh position={[0, 0.41, 0]} geometry={assets.torchFlameGeo} material={assets.mats.torchFlame} />
              </group>
            </group>
          </group>
        </group>

        {/* Legs */}
        <group ref={legLRef} position={[-0.1, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={mats.armor} castShadow />
          <group ref={shinLRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={assets.mats.boots} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
        </group>
        <group ref={legRRef} position={[0.1, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={mats.armor} castShadow />
          <group ref={shinRRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={assets.mats.boots} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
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
