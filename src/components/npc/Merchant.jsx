import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getNameplateTexture } from './npcVisuals.js';
import GLBNPCCharacter, { updateNPCCharacterRig } from './GLBNPCCharacter.jsx';
import { MODEL_PATHS } from '../../utils/characterAnimationKit.js';

export default function Merchant({ npc }) {
  const rootRef = useRef();
  const rigRef = useRef(null);
  const labelDayRef = useRef();
  const labelNightRef = useRef();
  const coinIconRef = useRef();

  const mats = useMemo(
    () => ({
      cloakColor: npc.cloakColor || 0xd97706,
      labelDayTex: getNameplateTexture(npc.name, 'Merchant · [E] Trade', '#facc15', '💰'),
      labelNightTex: getNameplateTexture(npc.name, 'Shop Closed (Night)', '#94a3b8', '🌙'),
    }),
    [npc.name, npc.cloakColor]
  );

  useEffect(() => {
    npc.updateVisual = (dt, t, nightFactor, dist) => {
      const root = rootRef.current;
      if (!root) return;

      const showDetailed = npc.alive && !npc.dormant && npc.inFrustum && dist <= 78;
      root.visible = showDetailed;
      if (!showDetailed) return;

      root.position.set(npc.x, npc.y, npc.z);
      root.rotation.set(0, npc.yaw, 0);
      root.updateMatrixWorld(true);

      const isClosed = nightFactor > 0.6 || npc.state === 'CLOSED';
      let clipKey = 'idle';
      let timeScale = 1.0;

      if (isClosed && npc.speed < 0.2) {
        clipKey = 'sit';
      } else if (npc.speed > 0.25) {
        clipKey = 'walk';
        timeScale = THREE.MathUtils.clamp(npc.speed / 1.85, 0.75, 1.3);
      } else if (npc.state === 'MARKET_GREET') {
        clipKey = 'greet';
      }

      updateNPCCharacterRig(rigRef.current, dt, clipKey, timeScale, npc.hitFlash);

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
  }, [npc]);

  return (
    <group ref={rootRef} visible={false}>
      <GLBNPCCharacter
        fallbackUrl={MODEL_PATHS.MICHELLE_FALLBACK}
        tintColor={mats.cloakColor}
        tintStrength={0.34}
        targetHeight={1.72}
        rigRef={rigRef}
      />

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
