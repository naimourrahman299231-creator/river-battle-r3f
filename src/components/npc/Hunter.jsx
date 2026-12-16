import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  applyHumanoidPose,
  getNameplateTexture,
  getSharedNPCAssets,
} from './npcVisuals.js';

export default function Hunter({ npc }) {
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
  const labelRef = useRef();
  const hpBarRef = useRef();
  const hpFillRef = useRef();

  const assets = useMemo(() => getSharedNPCAssets(), []);

  const mats = useMemo(() => {
    const cloakHex = npc.snow ? 0x475569 : 0x14532d;
    return {
      skin: new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.65 }),
      cloak: new THREE.MeshStandardMaterial({ color: cloakHex, roughness: 0.82 }),
      mask: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 }),
      labelTex: getNameplateTexture(npc.name, 'Hostile Hunter', '#f87171', '🏹'),
    };
  }, [npc.name, npc.snow]);

  const poseState = useMemo(() => ({
    mode: 'IDLE',
    walkPhase: 0,
    time: 0,
    phaseOffset: Math.random() * 6.28,
    sprint: false,
  }), []);

  useEffect(() => {
    npc.updateVisual = (dt, t, _nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDeath = !npc.alive && npc.deathFadeTimer > 0 && dist < 55;
      const showDetailed =
        ((npc.alive && !npc.dormant && npc.lod === 0) || showDeath) && npc.inFrustum;
      root.visible = showDetailed;
      if (!showDetailed) return;

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);

      if (npc.hitFlash > 0) {
        mats.cloak.emissive.setHex(0xff3322);
        mats.cloak.emissiveIntensity = npc.hitFlash * 4.0;
      } else if (mats.cloak.emissiveIntensity > 0) {
        mats.cloak.emissiveIntensity = 0;
      }

      if (!npc.alive) {
        poseState.mode = 'DEAD';
      } else if (npc.state === 'AIM_BOW' || npc.bowDrawTimer > 0) {
        poseState.mode = 'AIM_BOW';
      } else if (npc.speed > 0.25) {
        poseState.mode = 'WALK';
        poseState.sprint = npc.state === 'CHASE';
      } else {
        poseState.mode = 'IDLE';
        poseState.sprint = false;
      }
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
  }, [npc, mats, poseState]);

  return (
    <group ref={rootRef} visible={false}>
      <group ref={bodyRef}>
        <mesh position={[0, 0.82, 0]} scale={[1.12, 0.72, 0.82]} geometry={assets.pelvisGeo} material={assets.mats.hunterDark} castShadow />

        <group ref={torsoRef} position={[0, 0.88, 0]}>
          <mesh position={[0, 0.24, 0]} scale={[1.14, 1, 0.8]} geometry={assets.torsoGeo} material={mats.cloak} castShadow />
          <mesh position={[-0.19, 0.42, 0]} geometry={assets.shoulderGeo} material={mats.cloak} />
          <mesh position={[0.19, 0.42, 0]} geometry={assets.shoulderGeo} material={mats.cloak} />
          <mesh position={[0, 0.5, 0]} geometry={assets.neckGeo} material={mats.skin} />

          {/* Head + Outlaw Hood & Crimson Mask */}
          <group ref={headRef} position={[0, 0.65, 0]}>
            <mesh scale={[0.92, 1.04, 0.95]} geometry={assets.headGeo} material={mats.skin} castShadow />
            <mesh position={[0, 0.1, 0.01]} geometry={assets.hoodGeo} material={mats.cloak} castShadow />
            <mesh position={[0, -0.04, -0.025]} scale={[0.88, 0.62, 0.92]} geometry={assets.headGeo} material={mats.mask} />
          </group>

          {/* Left Arm + Hunter Bow */}
          <group ref={armLRef} position={[-0.21, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.cloak} castShadow />
            <group ref={forearmLRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={assets.mats.hunterDark} />
              <group position={[0, -0.23, -0.05]} rotation={[0, Math.PI * 0.5, 0]}>
                <mesh geometry={assets.bowGripGeo} material={assets.mats.wood} castShadow />
                <mesh position={[-0.05, 0.21, 0]} rotation={[0, 0, 0.25]} geometry={assets.bowLimbGeo} material={assets.mats.wood} />
                <mesh position={[-0.05, -0.21, 0]} rotation={[0, 0, -0.25]} geometry={assets.bowLimbGeo} material={assets.mats.wood} />
                <mesh position={[-0.1, 0, 0]} geometry={assets.bowStringGeo} material={assets.mats.string} />
              </group>
            </group>
          </group>

          {/* Right Arm */}
          <group ref={armRRef} position={[0.21, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.cloak} castShadow />
            <group ref={forearmRRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={assets.mats.hunterDark} />
            </group>
          </group>
        </group>

        {/* Legs */}
        <group ref={legLRef} position={[-0.095, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={assets.mats.hunterDark} castShadow />
          <group ref={shinLRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={assets.mats.hunterDark} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
        </group>
        <group ref={legRRef} position={[0.095, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={assets.mats.hunterDark} castShadow />
          <group ref={shinRRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={assets.mats.hunterDark} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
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
