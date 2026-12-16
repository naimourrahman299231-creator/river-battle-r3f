import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  applyHumanoidPose,
  getNameplateTexture,
  getSharedNPCAssets,
} from './npcVisuals.js';

export default function Merchant({ npc }) {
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
  const labelDayRef = useRef();
  const labelNightRef = useRef();
  const coinIconRef = useRef();

  const assets = useMemo(() => getSharedNPCAssets(), []);

  const mats = useMemo(() => {
    const cloakColor = npc.cloakColor || 0xd97706;
    return {
      skin: new THREE.MeshStandardMaterial({ color: 0xdfb186, roughness: 0.6 }),
      cloak: new THREE.MeshStandardMaterial({ color: cloakColor, roughness: 0.7 }),
      apron: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }),
      hat: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 }),
      labelDayTex: getNameplateTexture(npc.name, 'Merchant · [E] Trade', '#facc15', '💰'),
      labelNightTex: getNameplateTexture(npc.name, 'Shop Closed (Night)', '#94a3b8', '🌙'),
    };
  }, [npc.name, npc.cloakColor]);

  const poseState = useMemo(() => ({
    mode: 'IDLE',
    walkPhase: 0,
    time: 0,
    phaseOffset: Math.random() * 6.28,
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

      const isClosed = nightFactor > 0.6 || npc.state === 'CLOSED';
      if (isClosed && npc.speed < 0.2) {
        poseState.mode = 'SIT';
      } else if (npc.speed > 0.25) {
        poseState.mode = 'WALK';
      } else if (npc.state === 'MARKET_GREET') {
        poseState.mode = 'MARKET_GREET';
      } else {
        poseState.mode = 'IDLE';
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

      if (labelDayRef.current) labelDayRef.current.visible = !isClosed && dist < 28;
      if (labelNightRef.current) labelNightRef.current.visible = isClosed && dist < 28;
      if (coinIconRef.current) {
        coinIconRef.current.visible = !isClosed && dist < 34;
        coinIconRef.current.position.y = 2.48 + Math.sin(t * 2.8) * 0.08;
        coinIconRef.current.rotation.y = t * 2.2;
      }
    };

    return () => {
      npc.updateVisual = null;
    };
  }, [npc, poseState]);

  return (
    <group ref={rootRef} visible={false}>
      <group ref={bodyRef}>
        <mesh position={[0, 0.82, 0]} scale={[1.15, 0.74, 0.84]} geometry={assets.pelvisGeo} material={assets.mats.leather} castShadow />

        <group ref={torsoRef} position={[0, 0.88, 0]}>
          <mesh position={[0, 0.24, 0]} scale={[1.16, 1, 0.82]} geometry={assets.torsoGeo} material={mats.cloak} castShadow />
          {/* Trader Apron */}
          <mesh position={[0, 0.14, -0.05]} scale={[0.92, 0.95, 0.75]} geometry={assets.torsoGeo} material={mats.apron} />
          {/* Merchant Backpack */}
          <mesh position={[0, 0.25, 0.16]} geometry={assets.packGeo} material={assets.mats.packBrown} castShadow />

          <mesh position={[-0.2, 0.42, 0]} geometry={assets.shoulderGeo} material={mats.cloak} />
          <mesh position={[0.2, 0.42, 0]} geometry={assets.shoulderGeo} material={mats.cloak} />
          <mesh position={[0, 0.5, 0]} geometry={assets.neckGeo} material={mats.skin} />

          {/* Head & Wide-Brimmed Merchant Hat */}
          <group ref={headRef} position={[0, 0.65, 0]}>
            <mesh scale={[0.92, 1.05, 0.95]} geometry={assets.headGeo} material={mats.skin} castShadow />
            <mesh position={[0, 0.08, 0]} geometry={assets.hatBrimGeo} material={mats.hat} castShadow />
            <mesh position={[0, 0.14, 0]} geometry={assets.hatCrownGeo} material={mats.hat} castShadow />
          </group>

          {/* Arms */}
          <group ref={armLRef} position={[-0.21, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.cloak} castShadow />
            <group ref={forearmLRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={mats.skin} />
            </group>
          </group>
          <group ref={armRRef} position={[0.21, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.cloak} castShadow />
            <group ref={forearmRRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={mats.skin} />
            </group>
          </group>
        </group>

        {/* Legs */}
        <group ref={legLRef} position={[-0.095, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={assets.mats.leather} castShadow />
          <group ref={shinLRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={assets.mats.leather} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
        </group>
        <group ref={legRRef} position={[0.095, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={assets.mats.leather} castShadow />
          <group ref={shinRRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={assets.mats.leather} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
        </group>
      </group>

      {/* Merchant Nameplates */}
      <sprite ref={labelDayRef} position={[0, 2.16, 0]} scale={[1.75, 0.54, 1]}>
        <spriteMaterial map={mats.labelDayTex} transparent depthTest={false} />
      </sprite>
      <sprite ref={labelNightRef} position={[0, 2.16, 0]} scale={[1.75, 0.54, 1]} visible={false}>
        <spriteMaterial map={mats.labelNightTex} transparent depthTest={false} />
      </sprite>

      {/* Spinning Golden Trade Emblem */}
      <mesh ref={coinIconRef} position={[0, 2.48, 0]}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color={0xfacc15} emissive={0xd97706} emissiveIntensity={0.65} metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
  );
}
