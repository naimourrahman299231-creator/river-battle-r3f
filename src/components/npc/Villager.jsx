import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getNameplateTexture, getSpeechTexture } from './npcVisuals.js';
import GLBNPCCharacter, { updateNPCCharacterRig } from './GLBNPCCharacter.jsx';
import { MODEL_PATHS } from '../../utils/characterAnimationKit.js';

export default function Villager({ npc }) {
  const rootRef = useRef();
  const rigRef = useRef(null);
  const labelRef = useRef();
  const speechRef = useRef();
  const hpBarRef = useRef();
  const hpFillRef = useRef();

  const mats = useMemo(() => {
    const o = npc.outfit || { tunic: 0x3f6212 };
    return {
      tintColor: o.tunic,
      labelTex: getNameplateTexture(npc.name, npc.zone === 'dock' ? 'Dockfolk' : 'Villager', '#4ade80'),
      speechTex: getSpeechTexture('💬'),
    };
  }, [npc.name, npc.zone, npc.outfit]);

  useEffect(() => {
    npc.updateVisual = (dt, t, _nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDetailed = npc.alive && !npc.dormant && npc.inFrustum && dist <= 78;
      root.visible = showDetailed;
      if (!showDetailed) return;

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);
      root.updateMatrixWorld(true);

      let clipKey = 'idle';
      let timeScale = 1.0;
      if (npc.state === 'SIT' || npc.state === 'REST_HOME') {
        clipKey = 'sit';
      } else if (npc.state === 'TALK') {
        clipKey = 'talk';
      } else if (npc.speed > 0.25) {
        clipKey = 'walk';
        timeScale = THREE.MathUtils.clamp(npc.speed / 1.85, 0.75, 1.35);
      }

      updateNPCCharacterRig(rigRef.current, dt, clipKey, timeScale, npc.hitFlash);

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
  }, [npc]);

  return (
    <group ref={rootRef} visible={false}>
      <GLBNPCCharacter
        fallbackUrl={MODEL_PATHS.MICHELLE_FALLBACK}
        tintColor={mats.tintColor}
        tintStrength={0.22}
        targetHeight={1.68}
        rigRef={rigRef}
      />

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
