import { Component, Suspense, useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  MODEL_PATHS,
  buildCharacterClipSet,
  createCharacterMixer,
  prepareCharacterClone,
  resolveCharacterModelUrl,
} from '../utils/characterAnimationKit.js';

useGLTF.preload(MODEL_PATHS.SOLDIER_FALLBACK);

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    console.warn('[CharacterModel] Falling back to Soldier.glb:', err?.message || err);
    this.props.onErrorFallback?.();
  }

  render() {
    if (this.state.hasError) return this.props.fallback ?? null;
    return this.props.children;
  }
}

const tmpTint = new THREE.Color();

function GLBCharacterInstance({ modelUrl, outfit, animRigRef }) {
  const gltf = useGLTF(modelUrl);
  const locomotionGltf = useGLTF(MODEL_PATHS.SOLDIER_FALLBACK);

  const rig = useMemo(() => {
    const prepared = prepareCharacterClone(gltf, {
      cloneMaterials: true,
      targetHeight: 1.78,
    });
    const clips = buildCharacterClipSet(
      gltf,
      prepared,
      locomotionGltf,
      `player:${modelUrl}`
    );
    const { mixer, actions } = createCharacterMixer(prepared, clips);
    return {
      ...prepared,
      clips,
      mixer,
      actions,
    };
  }, [gltf, locomotionGltf, modelUrl]);

  // Expose AnimationMixer, actions, wrapper, and skeleton bone sockets to Player.jsx
  useEffect(() => {
    if (animRigRef) {
      animRigRef.current = rig;
    }
    return () => {
      rig.mixer?.stopAllAction();
      if (animRigRef && animRigRef.current === rig) {
        animRigRef.current = null;
      }
    };
  }, [rig, animRigRef]);

  // Apply subtle PBR-preserving outfit tint from GameMenu presets
  useEffect(() => {
    if (!rig?.materials?.length) return;
    const isDefault = !outfit || outfit.id === 'midnight';
    if (!isDefault) {
      tmpTint.set(outfit.jacket);
    }
    for (let i = 0; i < rig.materials.length; i++) {
      const mat = rig.materials[i];
      if (!mat.color || !mat.userData?.baseColor) continue;
      if (/visor|glass|eye|skin/i.test(mat.name)) continue;
      if (isDefault) {
        mat.color.copy(mat.userData.baseColor);
      } else {
        // Blend base PBR albedo color gently with selected jacket theme
        mat.color.copy(mat.userData.baseColor).lerp(tmpTint, 0.34);
      }
    }
  }, [outfit, rig]);

  return (
    <group>
      <pointLight
        position={[-0.55, 1.85, 0.75]}
        color={0xbfe6ff}
        intensity={0.32}
        distance={3.6}
        decay={2}
      />
      <primitive object={rig.wrapper} />
    </group>
  );
}

function ResolvedPlayerModel({ outfit, animRigRef }) {
  const modelUrl = resolveCharacterModelUrl(
    MODEL_PATHS.PLAYER_CUSTOM,
    MODEL_PATHS.SOLDIER_FALLBACK
  );
  return <GLBCharacterInstance modelUrl={modelUrl} outfit={outfit} animRigRef={animRigRef} />;
}

export default function CharacterModel({ animRigRef, outfit }) {
  const [forceFallback, setForceFallback] = useState(false);

  return (
    <Suspense fallback={null}>
      {forceFallback ? (
        <GLBCharacterInstance
          modelUrl={MODEL_PATHS.SOLDIER_FALLBACK}
          outfit={outfit}
          animRigRef={animRigRef}
        />
      ) : (
        <ModelErrorBoundary
          onErrorFallback={() => setForceFallback(true)}
          fallback={
            <GLBCharacterInstance
              modelUrl={MODEL_PATHS.SOLDIER_FALLBACK}
              outfit={outfit}
              animRigRef={animRigRef}
            />
          }
        >
          <ResolvedPlayerModel outfit={outfit} animRigRef={animRigRef} />
        </ModelErrorBoundary>
      )}
    </Suspense>
  );
}
