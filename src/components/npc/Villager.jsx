import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  applyHumanoidPose,
  getNameplateTexture,
  getSharedNPCAssets,
  getSpeechTexture,
} from './npcVisuals.js';

export default function Villager({ npc }) {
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
  const speechRef = useRef();
  const hpBarRef = useRef();
  const hpFillRef = useRef();

  const assets = useMemo(() => getSharedNPCAssets(), []);

  const mats = useMemo(() => {
    const o = npc.outfit || { tunic: 0x3f6212, pants: 0x292524, hair: 0x3b2314, skin: 0xe2b48b };
    return {
      tunic: new THREE.MeshStandardMaterial({ color: o.tunic, roughness: 0.78 }),
      pants: new THREE.MeshStandardMaterial({ color: o.pants, roughness: 0.85 }),
      hair: new THREE.MeshStandardMaterial({ color: o.hair, roughness: 0.78 }),
      skin: new THREE.MeshStandardMaterial({ color: o.skin, roughness: 0.62 }),
      labelTex: getNameplateTexture(npc.name, npc.zone === 'dock' ? 'Dockfolk' : 'Villager', '#4ade80'),
      speechTex: getSpeechTexture('💬'),
    };
  }, [npc.name, npc.zone, npc.outfit]);

  const poseState = useMemo(() => ({ mode: 'IDLE', walkPhase: 0, time: 0, phaseOffset: Math.random() * 6.28 }), []);

  useEffect(() => {
    npc.updateVisual = (dt, t, _nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDetailed = npc.alive && !npc.dormant && npc.inFrustum && npc.lod === 0;
      root.visible = showDetailed;
      if (!showDetailed) return;

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);

      if (npc.hitFlash > 0) {
        mats.tunic.emissive.setHex(0xff3322);
        mats.tunic.emissiveIntensity = npc.hitFlash * 3.5;
      } else if (mats.tunic.emissiveIntensity > 0) {
        mats.tunic.emissiveIntensity = 0;
      }

      if (npc.state === 'SIT' || npc.state === 'REST_HOME') {
        poseState.mode = 'SIT';
      } else if (npc.state === 'TALK') {
        poseState.mode = 'TALK';
      } else if (npc.speed > 0.25) {
        poseState.mode = 'WALK';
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

      if (labelRef.current) {
        labelRef.current.visible = dist < 24;
      }
      if (speechRef.current) {
        speechRef.current.visible = npc.state === 'TALK' && dist < 24;
        speechRef.current.position.y = 2.48 + Math.sin(t * 4.5) * 0.05;
      }
      if (hpBarRef.current && hpFillRef.current) {
        const damaged = npc.hp < npc.maxHp;
        hpBarRef.current.visible = damaged && dist < 28;
        if (damaged) {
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
        {/* Pelvis */}
        <mesh position={[0, 0.82, 0]} scale={[1.1, 0.72, 0.8]} geometry={assets.pelvisGeo} material={mats.pants} castShadow />

        {/* Torso */}
        <group ref={torsoRef} position={[0, 0.88, 0]}>
          <mesh position={[0, 0.24, 0]} scale={[1.12, 1, 0.78]} geometry={assets.torsoGeo} material={mats.tunic} castShadow />
          <mesh position={[-0.19, 0.42, 0]} geometry={assets.shoulderGeo} material={mats.tunic} />
          <mesh position={[0.19, 0.42, 0]} geometry={assets.shoulderGeo} material={mats.tunic} />
          <mesh position={[0, 0.5, 0]} geometry={assets.neckGeo} material={mats.skin} />

          {/* Head */}
          <group ref={headRef} position={[0, 0.65, 0]}>
            <mesh scale={[0.92, 1.05, 0.96]} geometry={assets.headGeo} material={mats.skin} castShadow />
            <mesh position={[0, 0.035, 0.015]} geometry={assets.hairCapGeo} material={mats.hair} />
          </group>

          {/* Left Arm */}
          <group ref={armLRef} position={[-0.21, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.tunic} castShadow />
            <group ref={forearmLRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={mats.skin} />
            </group>
          </group>

          {/* Right Arm */}
          <group ref={armRRef} position={[0.21, 0.41, 0]}>
            <mesh position={[0, -0.12, 0]} geometry={assets.limbUpperGeo} material={mats.tunic} castShadow />
            <group ref={forearmRRef} position={[0, -0.24, 0]}>
              <mesh position={[0, -0.11, 0]} geometry={assets.limbLowerGeo} material={mats.skin} />
            </group>
          </group>
        </group>

        {/* Left Leg */}
        <group ref={legLRef} position={[-0.095, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={mats.pants} castShadow />
          <group ref={shinLRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={mats.pants} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
        </group>

        {/* Right Leg */}
        <group ref={legRRef} position={[0.095, 0.8, 0]}>
          <mesh position={[0, -0.18, 0]} geometry={assets.legUpperGeo} material={mats.pants} castShadow />
          <group ref={shinRRef} position={[0, -0.37, 0]}>
            <mesh position={[0, -0.17, 0]} geometry={assets.legLowerGeo} material={mats.pants} />
            <mesh position={[0, -0.36, -0.025]} geometry={assets.bootGeo} material={assets.mats.boots} />
          </group>
        </group>
      </group>

      {/* Nameplate Billboard */}
      <sprite ref={labelRef} position={[0, 2.08, 0]} scale={[1.45, 0.45, 1]}>
        <spriteMaterial map={mats.labelTex} transparent depthTest={false} />
      </sprite>

      {/* Speech Bubble */}
      <sprite ref={speechRef} position={[0, 2.48, 0]} scale={[0.75, 0.38, 1]} visible={false}>
        <spriteMaterial map={mats.speechTex} transparent depthTest={false} />
      </sprite>

      {/* Health Bar (shown when damaged) */}
      <group ref={hpBarRef} position={[0, 1.82, 0]} visible={false}>
        <mesh>
          <planeGeometry args={[0.68, 0.08]} />
          <meshBasicMaterial color={0x0f172a} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={hpFillRef} position={[0, 0, 0.005]}>
          <planeGeometry args={[0.64, 0.05]} />
          <meshBasicMaterial color={0x22c55e} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
