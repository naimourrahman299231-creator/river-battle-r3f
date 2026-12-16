import { Component, Suspense, useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  MODEL_PATHS,
  buildCharacterClipSet,
  createCharacterMixer,
  prepareCharacterClone,
  resolveCharacterModelUrl,
} from '../../utils/characterAnimationKit.js';

useGLTF.preload(MODEL_PATHS.MICHELLE_FALLBACK);
useGLTF.preload(MODEL_PATHS.SOLDIER_FALLBACK);

class NPCModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err) {
    console.warn('[GLBNPCCharacter] Falling back to built-in model:', err?.message || err);
    this.props.onErrorFallback?.();
  }

  render() {
    if (this.state.hasError) return this.props.fallback ?? null;
    return this.props.children;
  }
}

const tmpTint = new THREE.Color();
const tmpMatInv = new THREE.Matrix4();
const tmpMat = new THREE.Matrix4();
const tmpVec = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const tmpRootQuat = new THREE.Quaternion();

function GLBNPCInstance({ modelUrl, tintColor, tintStrength = 0.28, targetHeight = 1.74, rigRef }) {
  const gltf = useGLTF(modelUrl);
  const locomotionGltf = useGLTF(MODEL_PATHS.SOLDIER_FALLBACK);

  const rig = useMemo(() => {
    const prepared = prepareCharacterClone(gltf, {
      cloneMaterials: true,
      targetHeight,
    });
    const clips = buildCharacterClipSet(
      gltf,
      prepared,
      locomotionGltf,
      `npc:${modelUrl}`
    );
    const { mixer, actions } = createCharacterMixer(prepared, clips);

    if (tintColor) {
      tmpTint.set(tintColor);
      for (let i = 0; i < prepared.materials.length; i++) {
        const mat = prepared.materials[i];
        if (!mat.color || !mat.userData?.baseColor) continue;
        if (/visor|glass|eye|skin/i.test(mat.name)) continue;
        mat.color.copy(mat.userData.baseColor).lerp(tmpTint, tintStrength);
      }
    }

    return {
      ...prepared,
      clips,
      mixer,
      actions,
      activeKey: 'idle',
    };
  }, [gltf, locomotionGltf, modelUrl, tintColor, tintStrength, targetHeight]);

  useEffect(() => {
    if (rigRef) rigRef.current = rig;
    return () => {
      rig.mixer?.stopAllAction();
      if (rigRef && rigRef.current === rig) {
        rigRef.current = null;
      }
    };
  }, [rig, rigRef]);

  return <primitive object={rig.wrapper} />;
}

function ResolvedNPCModel({ fallbackUrl, tintColor, tintStrength, targetHeight, rigRef }) {
  const modelUrl = resolveCharacterModelUrl(MODEL_PATHS.NPC_CUSTOM, fallbackUrl);
  return (
    <GLBNPCInstance
      modelUrl={modelUrl}
      tintColor={tintColor}
      tintStrength={tintStrength}
      targetHeight={targetHeight}
      rigRef={rigRef}
    />
  );
}

export default function GLBNPCCharacter({
  fallbackUrl = MODEL_PATHS.MICHELLE_FALLBACK,
  tintColor,
  tintStrength = 0.28,
  targetHeight = 1.74,
  rigRef,
}) {
  const [forceFallback, setForceFallback] = useState(false);

  return (
    <Suspense fallback={null}>
      {forceFallback ? (
        <GLBNPCInstance
          modelUrl={fallbackUrl}
          tintColor={tintColor}
          tintStrength={tintStrength}
          targetHeight={targetHeight}
          rigRef={rigRef}
        />
      ) : (
        <NPCModelErrorBoundary
          onErrorFallback={() => setForceFallback(true)}
          fallback={
            <GLBNPCInstance
              modelUrl={fallbackUrl}
              tintColor={tintColor}
              tintStrength={tintStrength}
              targetHeight={targetHeight}
              rigRef={rigRef}
            />
          }
        >
          <ResolvedNPCModel
            fallbackUrl={fallbackUrl}
            tintColor={tintColor}
            tintStrength={tintStrength}
            targetHeight={targetHeight}
            rigRef={rigRef}
          />
        </NPCModelErrorBoundary>
      )}
    </Suspense>
  );
}

/**
 * Update an NPC's AnimationMixer, hit-flash emissive, and optional weapon socket transforms.
 */
export function updateNPCCharacterRig(rig, dt, clipKey, timeScale = 1.0, hitFlash = 0, forceRestart = false) {
  if (!rig || !rig.mixer || !rig.actions) return;

  const targetKey = rig.actions[clipKey] ? clipKey : rig.actions.idle ? 'idle' : null;
  if (targetKey) {
    const nextAction = rig.actions[targetKey];
    const prevAction = rig.activeKey ? rig.actions[rig.activeKey] : null;
    if (rig.activeKey !== targetKey || forceRestart) {
      nextAction.enabled = true;
      nextAction.reset();
      nextAction.setEffectiveTimeScale(timeScale);
      nextAction.setEffectiveWeight(1);
      nextAction.play();
      if (prevAction && prevAction !== nextAction) {
        prevAction.crossFadeTo(nextAction, 0.16, true);
      }
      rig.activeKey = targetKey;
    } else {
      nextAction.setEffectiveTimeScale(timeScale);
    }
  }

  rig.mixer.update(dt);
  rig.wrapper.updateMatrixWorld(true);

  if (rig.materials) {
    for (let i = 0; i < rig.materials.length; i++) {
      const m = rig.materials[i];
      if (!m.emissive) continue;
      if (hitFlash > 0) {
        m.emissive.setHex(0xff3322);
        m.emissiveIntensity = hitFlash * 3.2;
      } else if (m.emissiveIntensity > 0) {
        m.emissiveIntensity = 0;
      }
    }
  }
}

/**
 * Sync an NPC's held prop group (placed inside rootRef) to a GLB bone socket in rootRef local space.
 */
export function syncNPCLocalBoneSocket(socketObj, rootObj, rig, boneKey) {
  if (!socketObj || !rootObj || !rig?.wrapper || !rig?.bones?.[boneKey]) return;
  const bone = rig.bones[boneKey];
  const invRest = rig.restBoneQuats?.[`${boneKey}Inv`];

  bone.getWorldPosition(tmpVec);
  rootObj.worldToLocal(tmpVec);
  socketObj.position.copy(tmpVec);

  if (invRest) {
    tmpMatInv.copy(rig.wrapper.matrixWorld).invert();
    tmpMat.multiplyMatrices(tmpMatInv, bone.matrixWorld);
    tmpMat.decompose(tmpVec, tmpQuat, tmpScale);
    tmpQuat.multiply(invRest);
    // rig.wrapper sits directly inside rootObj with yaw = 0 relative to rootObj
    tmpRootQuat.copy(rig.wrapper.quaternion).multiply(tmpQuat);
    socketObj.quaternion.copy(tmpRootQuat);
  }
}
