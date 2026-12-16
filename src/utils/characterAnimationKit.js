import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const MODEL_PATHS = {
  PLAYER_CUSTOM: '/models/player.glb',
  NPC_CUSTOM: '/models/npc.glb',
  SOLDIER_FALLBACK: '/models/Soldier.glb',
  MICHELLE_FALLBACK: '/models/Michelle.glb',
};

const modelProbeCache = new Map();
const retargetCache = new Map();
const synthClipCache = new WeakMap();

const tmpVecA = new THREE.Vector3();
const tmpVecB = new THREE.Vector3();
const tmpQuatA = new THREE.Quaternion();
const tmpQuatB = new THREE.Quaternion();
const tmpQuatC = new THREE.Quaternion();

function rotAxis(x, y, z, rad) {
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), rad);
}

function mulQuats(...quats) {
  const out = new THREE.Quaternion();
  for (let i = 0; i < quats.length; i++) {
    out.multiply(quats[i]);
  }
  return out;
}

/**
 * Probe whether a GLB/GLTF file actually exists on the server (avoiding Vite SPA HTML fallbacks).
 */
export function probeModelExists(url) {
  if (modelProbeCache.has(url)) {
    return modelProbeCache.get(url);
  }

  const record = {
    status: 'pending',
    exists: false,
    promise: null,
  };

  record.promise = (async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-15' },
        cache: 'no-cache',
      });
      if (!res.ok) {
        record.exists = false;
        record.status = 'done';
        return false;
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        try {
          await res.body?.cancel?.();
        } catch {
          // ignore
        }
        record.exists = false;
        record.status = 'done';
        return false;
      }
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      // Check GLB magic ('glTF') or JSON GLTF ('{')
      const isGlb =
        bytes.length >= 4 &&
        bytes[0] === 0x67 &&
        bytes[1] === 0x6c &&
        bytes[2] === 0x54 &&
        bytes[3] === 0x46;
      const isGltfJson = bytes.length >= 1 && bytes[0] === 0x7b;
      record.exists = isGlb || isGltfJson;
    } catch {
      record.exists = false;
    }
    record.status = 'done';
    return record.exists;
  })();

  modelProbeCache.set(url, record);
  return record;
}

/**
 * Suspense-compatible resolver: returns preferredUrl if present and valid GLB/GLTF, else fallbackUrl.
 */
export function resolveCharacterModelUrl(preferredUrl, fallbackUrl) {
  if (!preferredUrl) return fallbackUrl;
  const rec = probeModelExists(preferredUrl);
  if (rec.status === 'pending') {
    throw rec.promise;
  }
  return rec.exists ? preferredUrl : fallbackUrl;
}

/**
 * Map Mixamo and generic humanoid bone names to canonical rig keys.
 */
export function resolveHumanoidBones(root) {
  const bonesByName = new Map();
  const allBones = [];
  root.traverse((obj) => {
    if (obj.isBone) {
      allBones.push(obj);
      bonesByName.set(obj.name, obj);
      bonesByName.set(obj.name.toLowerCase(), obj);
    }
  });

  const find = (candidates) => {
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (bonesByName.has(c)) return bonesByName.get(c);
      const low = c.toLowerCase();
      if (bonesByName.has(low)) return bonesByName.get(low);
    }
    // Partial suffix match for prefixed rigs (e.g. Character_Hips, Armature|Hips)
    for (let i = 0; i < candidates.length; i++) {
      const low = candidates[i].toLowerCase().replace(/^mixamorig:?/, '');
      for (let j = 0; j < allBones.length; j++) {
        const bName = allBones[j].name.toLowerCase();
        if (bName === low || bName.endsWith(`:${low}`) || bName.endsWith(`_${low}`) || bName.endsWith(low)) {
          return allBones[j];
        }
      }
    }
    return null;
  };

  return {
    allBones,
    hips: find(['mixamorigHips', 'mixamorig:Hips', 'Hips', 'hips', 'pelvis', 'Pelvis']),
    spine: find(['mixamorigSpine', 'mixamorig:Spine', 'Spine', 'spine', 'spine_01']),
    spine1: find(['mixamorigSpine1', 'mixamorig:Spine1', 'Spine1', 'spine1', 'spine_02']),
    spine2: find(['mixamorigSpine2', 'mixamorig:Spine2', 'Spine2', 'spine2', 'chest', 'Chest', 'UpperChest', 'spine_03']),
    neck: find(['mixamorigNeck', 'mixamorig:Neck', 'Neck', 'neck']),
    head: find(['mixamorigHead', 'mixamorig:Head', 'Head', 'head']),
    shoulderL: find(['mixamorigLeftShoulder', 'mixamorig:LeftShoulder', 'LeftShoulder', 'clavicle_l']),
    armL: find(['mixamorigLeftArm', 'mixamorig:LeftArm', 'LeftArm', 'LeftUpperArm', 'upperarm_l', 'Arm_L']),
    forearmL: find(['mixamorigLeftForeArm', 'mixamorig:LeftForeArm', 'LeftForeArm', 'LeftLowerArm', 'lowerarm_l', 'ForeArm_L']),
    handL: find(['mixamorigLeftHand', 'mixamorig:LeftHand', 'LeftHand', 'hand_l', 'Hand_L']),
    shoulderR: find(['mixamorigRightShoulder', 'mixamorig:RightShoulder', 'RightShoulder', 'clavicle_r']),
    armR: find(['mixamorigRightArm', 'mixamorig:RightArm', 'RightArm', 'RightUpperArm', 'upperarm_r', 'Arm_R']),
    forearmR: find(['mixamorigRightForeArm', 'mixamorig:RightForeArm', 'RightForeArm', 'RightLowerArm', 'lowerarm_r', 'ForeArm_R']),
    handR: find(['mixamorigRightHand', 'mixamorig:RightHand', 'RightHand', 'hand_r', 'Hand_R']),
    upLegL: find(['mixamorigLeftUpLeg', 'mixamorig:LeftUpLeg', 'LeftUpLeg', 'LeftUpperLeg', 'thigh_l', 'UpLeg_L']),
    legL: find(['mixamorigLeftLeg', 'mixamorig:LeftLeg', 'LeftLeg', 'LeftLowerLeg', 'calf_l', 'Leg_L']),
    footL: find(['mixamorigLeftFoot', 'mixamorig:LeftFoot', 'LeftFoot', 'foot_l', 'Foot_L']),
    upLegR: find(['mixamorigRightUpLeg', 'mixamorig:RightUpLeg', 'RightUpLeg', 'RightUpperLeg', 'thigh_r', 'UpLeg_R']),
    legR: find(['mixamorigRightLeg', 'mixamorig:RightLeg', 'RightLeg', 'RightLowerLeg', 'calf_r', 'Leg_R']),
    footR: find(['mixamorigRightFoot', 'mixamorig:RightFoot', 'RightFoot', 'foot_r', 'Foot_R']),
  };
}

/**
 * Clone a GLTF scene via SkeletonUtils.clone, orient facing -Z, normalize scale, and setup shadows/materials.
 */
export function prepareCharacterClone(gltf, options = {}) {
  const { cloneMaterials = true, targetHeight = 1.76 } = options;
  const clonedScene = SkeletonUtils.clone(gltf.scene);

  const wrapper = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.add(clonedScene);
  wrapper.add(pivot);

  const materials = [];
  clonedScene.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (cloneMaterials && obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => m.clone());
          materials.push(...obj.material);
        } else {
          obj.material = obj.material.clone();
          materials.push(obj.material);
        }
      } else if (obj.material) {
        if (Array.isArray(obj.material)) materials.push(...obj.material);
        else materials.push(obj.material);
      }
    }
  });

  // Preserve base material colors for tinting & hit flash restoration
  for (let i = 0; i < materials.length; i++) {
    const m = materials[i];
    if (!m.userData.baseColor && m.color) {
      m.userData.baseColor = m.color.clone();
    }
    if (m.map) m.map.anisotropy = 4;
  }

  wrapper.updateMatrixWorld(true);
  const bones = resolveHumanoidBones(clonedScene);

  // Auto-detect facing direction: facing -Z has LeftArm at -X and RightArm at +X
  if (bones.armL && bones.armR) {
    bones.armL.getWorldPosition(tmpVecA);
    bones.armR.getWorldPosition(tmpVecB);
    if (tmpVecA.x > tmpVecB.x) {
      pivot.rotation.y = Math.PI;
      wrapper.updateMatrixWorld(true);
    }
  }

  // Measure skinned/static height and normalize only if exported in non-meter units
  let minY = Infinity;
  let maxY = -Infinity;
  clonedScene.traverse((obj) => {
    if (obj.isSkinnedMesh) {
      obj.skeleton.update();
      const pos = obj.geometry?.attributes?.position;
      if (!pos) return;
      const step = Math.max(1, Math.floor(pos.count / 240));
      for (let i = 0; i < pos.count; i += step) {
        tmpVecA.fromBufferAttribute(pos, i);
        obj.applyBoneTransform(i, tmpVecA);
        tmpVecA.applyMatrix4(obj.matrixWorld);
        if (tmpVecA.y < minY) minY = tmpVecA.y;
        if (tmpVecA.y > maxY) maxY = tmpVecA.y;
      }
    } else if (obj.isMesh && obj.geometry) {
      obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        tmpVecA.copy(bb.min).applyMatrix4(obj.matrixWorld);
        tmpVecB.copy(bb.max).applyMatrix4(obj.matrixWorld);
        minY = Math.min(minY, tmpVecA.y, tmpVecB.y);
        maxY = Math.max(maxY, tmpVecA.y, tmpVecB.y);
      }
    }
  });

  if (Number.isFinite(minY) && Number.isFinite(maxY) && maxY - minY > 0.01) {
    const rawH = maxY - minY;
    if (rawH < 0.7 || rawH > 3.2) {
      const s = targetHeight / rawH;
      pivot.scale.setScalar(s);
      wrapper.updateMatrixWorld(true);
      minY *= s;
    }
    pivot.position.y -= minY;
    wrapper.updateMatrixWorld(true);
  }

  // Record rest world quaternions of key socket bones (in wrapper space facing -Z) for universal weapon alignment
  const restBoneQuats = {};
  for (const key of ['spine2', 'chest', 'head', 'handL', 'handR']) {
    const b = bones[key];
    if (b) {
      const q = new THREE.Quaternion();
      b.getWorldQuaternion(q);
      restBoneQuats[key] = q;
      restBoneQuats[`${key}Inv`] = q.clone().invert();
    }
  }

  return {
    wrapper,
    pivot,
    modelScene: clonedScene,
    bones,
    restBoneQuats,
    materials,
  };
}

/**
 * Find matching native clip inside GLTF animations by semantic pattern.
 */
export function findMatchingClip(animations, patterns) {
  if (!animations || animations.length === 0) return null;
  for (let p = 0; p < patterns.length; p++) {
    const rx = patterns[p];
    const match = animations.find((clip) => rx.test(clip.name));
    if (match) return match;
  }
  return null;
}

/**
 * Exact world-space bind-pose retargeting from a source GLTF (e.g. Soldier.glb) to a target prepared character.
 */
export function retargetClipExact(targetWrapper, sourceGltf, clip, options = {}) {
  const cacheKey = `${options.cacheId || ''}|${clip.name}|${options.sprintLean ? 'sprint' : 'base'}`;
  if (options.cacheId && retargetCache.has(cacheKey)) {
    return retargetCache.get(cacheKey);
  }

  const sourcePrepared = prepareCharacterClone(sourceGltf, { cloneMaterials: false });
  const srcWrap = sourcePrepared.wrapper;
  const tgtWrap = targetWrapper;

  // Put both in TPose if available so rest world quaternions match cleanly
  const srcTPose = findMatchingClip(sourceGltf.animations, [/^tpose$/i, /t[-_ ]?pose/i]);
  const srcMixer = new THREE.AnimationMixer(srcWrap);
  if (srcTPose) {
    srcMixer.clipAction(srcTPose).play();
    srcMixer.update(0);
  }
  srcWrap.updateMatrixWorld(true);

  const tgtTPose = options.targetTPose || null;
  let tgtRestMixer = null;
  if (tgtTPose) {
    tgtRestMixer = new THREE.AnimationMixer(tgtWrap);
    tgtRestMixer.clipAction(tgtTPose).play();
    tgtRestMixer.update(0);
  }
  tgtWrap.updateMatrixWorld(true);

  const srcRestWorldQ = new Map();
  srcWrap.traverse((o) => {
    if (o.isBone) {
      const q = new THREE.Quaternion();
      o.getWorldQuaternion(q);
      srcRestWorldQ.set(o.name, q);
    }
  });

  const tgtRestWorldQ = new Map();
  const boneOrder = [];
  tgtWrap.traverse((o) => {
    if (o.isBone) {
      const q = new THREE.Quaternion();
      o.getWorldQuaternion(q);
      tgtRestWorldQ.set(o.name, q);
      if (srcRestWorldQ.has(o.name)) {
        boneOrder.push(o);
      }
    }
  });

  srcMixer.stopAllAction();
  srcMixer.clipAction(clip).play();

  const speedScale = options.sprintLean ? 0.76 : 1.0;
  const outDuration = Math.max(0.1, clip.duration * speedScale);
  const fps = 30;
  const numFrames = Math.max(2, Math.round(outDuration * fps) + 1);
  const srcDt = clip.duration / (numFrames - 1);
  const outDt = outDuration / (numFrames - 1);

  const tracksData = new Map();
  for (let i = 0; i < boneOrder.length; i++) {
    tracksData.set(boneOrder[i].name, {
      times: new Float32Array(numFrames),
      quats: new Float32Array(numFrames * 4),
    });
  }

  const leanSpineQ = options.sprintLean ? rotAxis(1, 0, 0, -0.22) : null;
  const leanHeadQ = options.sprintLean ? rotAxis(1, 0, 0, 0.18) : null;

  const srcCurWorldQ = new THREE.Quaternion();
  const worldDeltaQ = new THREE.Quaternion();
  const tgtTargetWorldQ = new THREE.Quaternion();
  const tgtParentWorldQ = new THREE.Quaternion();
  const tgtLocalQ = new THREE.Quaternion();

  for (let f = 0; f < numFrames; f++) {
    const tSrc = Math.min(clip.duration - 1e-5, f * srcDt);
    srcMixer.setTime(tSrc);
    srcWrap.updateMatrixWorld(true);

    for (let j = 0; j < boneOrder.length; j++) {
      const b = boneOrder[j];
      const srcBone = srcWrap.getObjectByName(b.name);
      if (!srcBone) continue;

      srcBone.getWorldQuaternion(srcCurWorldQ);
      const srcRest = srcRestWorldQ.get(b.name);
      const tgtRest = tgtRestWorldQ.get(b.name);

      worldDeltaQ.copy(srcRest).invert().premultiply(srcCurWorldQ);

      if (options.sprintLean) {
        if (/spine2|chest/i.test(b.name)) worldDeltaQ.premultiply(leanSpineQ);
        else if (/head/i.test(b.name)) worldDeltaQ.premultiply(leanHeadQ);
      }

      tgtTargetWorldQ.copy(tgtRest).premultiply(worldDeltaQ);
      b.parent.getWorldQuaternion(tgtParentWorldQ);
      tgtLocalQ.copy(tgtParentWorldQ).invert().multiply(tgtTargetWorldQ);

      b.quaternion.copy(tgtLocalQ);
      b.updateMatrixWorld(false);

      const td = tracksData.get(b.name);
      td.times[f] = f * outDt;
      tgtLocalQ.toArray(td.quats, f * 4);
    }
  }

  // Restore target bones to rest pose
  if (tgtRestMixer) {
    tgtRestMixer.stopAllAction();
  }
  tgtWrap.traverse((o) => {
    if (o.isBone && tgtRestWorldQ.has(o.name)) {
      o.parent.getWorldQuaternion(tgtParentWorldQ);
      o.quaternion.copy(tgtParentWorldQ).invert().multiply(tgtRestWorldQ.get(o.name));
    }
  });
  tgtWrap.updateMatrixWorld(true);

  const tracks = [];
  for (const [name, td] of tracksData) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, td.times, td.quats));
  }

  const outClip = new THREE.AnimationClip(options.clipName || clip.name, outDuration, tracks);
  if (options.cacheId) {
    retargetCache.set(cacheKey, outClip);
  }
  return outClip;
}

/**
 * Build a world-space keyframed AnimationClip from pose keyframes on a humanoid rig.
 */
function bakePoseKeyframesClip(clipName, duration, keyframes, prepared, tposeClip) {
  const { wrapper, bones } = prepared;

  let restMixer = null;
  if (tposeClip) {
    restMixer = new THREE.AnimationMixer(wrapper);
    restMixer.clipAction(tposeClip).play();
    restMixer.update(0);
  }
  wrapper.updateMatrixWorld(true);

  // Record rest world quaternions & initial local quaternions
  const restWorldQ = new Map();
  const initLocalQ = new Map();
  const restHipWorldPos = new THREE.Vector3();
  let restHipLocalPos = null;

  wrapper.traverse((o) => {
    if (o.isBone) {
      const q = new THREE.Quaternion();
      o.getWorldQuaternion(q);
      restWorldQ.set(o.name, q);
      initLocalQ.set(o.name, o.quaternion.clone());
    }
  });
  if (bones.hips) {
    bones.hips.getWorldPosition(restHipWorldPos);
    restHipLocalPos = bones.hips.position.clone();
  }

  const boneEntries = [
    ['hips', bones.hips],
    ['spine', bones.spine],
    ['spine1', bones.spine1],
    ['spine2', bones.spine2],
    ['neck', bones.neck],
    ['head', bones.head],
    ['armL', bones.armL],
    ['forearmL', bones.forearmL],
    ['handL', bones.handL],
    ['armR', bones.armR],
    ['forearmR', bones.forearmR],
    ['handR', bones.handR],
    ['upLegL', bones.upLegL],
    ['legL', bones.legL],
    ['footL', bones.footL],
    ['upLegR', bones.upLegR],
    ['legR', bones.legR],
    ['footR', bones.footR],
  ].filter(([, b]) => !!b);

  const trackMap = new Map();
  const numFrames = keyframes.length;
  for (const [, bone] of boneEntries) {
    trackMap.set(bone.name, {
      times: new Float32Array(numFrames),
      quats: new Float32Array(numFrames * 4),
    });
  }

  let hipPosTimes = null;
  let hipPosVals = null;
  if (bones.hips && keyframes.some((kf) => kf.hipOffsetY || kf.hipOffsetZ || kf.hipOffsetX)) {
    hipPosTimes = new Float32Array(numFrames);
    hipPosVals = new Float32Array(numFrames * 3);
  }

  const tgtWorldQ = new THREE.Quaternion();
  const parentWorldQ = new THREE.Quaternion();
  const localQ = new THREE.Quaternion();
  const worldPos = new THREE.Vector3();

  for (let f = 0; f < numFrames; f++) {
    const kf = keyframes[f];
    const t = kf.t * duration;

    if (hipPosTimes && bones.hips) {
      worldPos.copy(restHipWorldPos);
      worldPos.x += kf.hipOffsetX || 0;
      worldPos.y += kf.hipOffsetY || 0;
      worldPos.z += kf.hipOffsetZ || 0;
      bones.hips.parent.worldToLocal(worldPos);
      hipPosTimes[f] = t;
      worldPos.toArray(hipPosVals, f * 3);
    }

    for (const [key, bone] of boneEntries) {
      const delta = kf[key];
      const restW = restWorldQ.get(bone.name);
      if (delta) {
        tgtWorldQ.copy(restW).premultiply(delta);
      } else {
        tgtWorldQ.copy(restW);
      }
      bone.parent.getWorldQuaternion(parentWorldQ);
      localQ.copy(parentWorldQ).invert().multiply(tgtWorldQ);
      bone.quaternion.copy(localQ);
      bone.updateMatrixWorld(false);

      const td = trackMap.get(bone.name);
      td.times[f] = t;
      localQ.toArray(td.quats, f * 4);
    }
  }

  // Restore original pose
  if (restMixer) restMixer.stopAllAction();
  wrapper.traverse((o) => {
    if (o.isBone && initLocalQ.has(o.name)) {
      o.quaternion.copy(initLocalQ.get(o.name));
    }
  });
  if (bones.hips && restHipLocalPos) bones.hips.position.copy(restHipLocalPos);
  wrapper.updateMatrixWorld(true);

  const tracks = [];
  for (const [name, td] of trackMap) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, td.times, td.quats));
  }
  if (hipPosTimes) {
    tracks.push(new THREE.VectorKeyframeTrack(`${bones.hips.name}.position`, hipPosTimes, hipPosVals));
  }
  return new THREE.AnimationClip(clipName, duration, tracks);
}

// Helper constructors for anatomical world-space limb poses
const ARM_L_DOWN = rotAxis(0, 0, 1, 1.28);
const ARM_R_DOWN = rotAxis(0, 0, 1, -1.28);

function poseArm(side, fwdRad, outRad, yawRad, elbowBend) {
  const down = rotAxis(0, 0, 1, side < 0 ? 1.28 - outRad : -(1.28 - outRad));
  const swing = mulQuats(rotAxis(0, 1, 0, yawRad), rotAxis(1, 0, 0, fwdRad));
  return {
    arm: mulQuats(swing, down),
    forearm: mulQuats(swing, rotAxis(1, 0, 0, elbowBend), down),
  };
}

function poseLeg(side, fwdRad, outRad, kneeBend, ankleRad = 0) {
  const thigh = mulQuats(rotAxis(0, 0, 1, side < 0 ? -outRad : outRad), rotAxis(1, 0, 0, fwdRad));
  const shin = mulQuats(thigh, rotAxis(1, 0, 0, -Math.max(0, kneeBend)));
  const foot = mulQuats(shin, rotAxis(1, 0, 0, ankleRad));
  return { thigh, shin, foot };
}

function makeWalkOrRunCycle(name, duration, strideAmp, kneeAmp, leanRad, armAmp, prepared, tposeClip) {
  const steps = 9;
  const keyframes = [];
  for (let i = 0; i < steps; i++) {
    const frac = i / (steps - 1);
    const ph = frac * Math.PI * 2;
    const sL = Math.sin(ph);
    const sR = Math.sin(ph + Math.PI);
    const lLeg = poseLeg(-1, sL * strideAmp, 0.03, Math.max(0, -sL) * kneeAmp + 0.14, Math.cos(ph) * 0.16);
    const rLeg = poseLeg(1, sR * strideAmp, 0.03, Math.max(0, -sR) * kneeAmp + 0.14, Math.cos(ph + Math.PI) * 0.16);
    const lArm = poseArm(-1, -sL * armAmp, 0.08, 0, 0.35 + Math.max(0, -sL) * 0.45);
    const rArm = poseArm(1, sL * armAmp, 0.08, 0, 0.35 + Math.max(0, sL) * 0.45);
    keyframes.push({
      t: frac,
      hipOffsetY: Math.abs(sL) * (strideAmp * 0.06) - 0.03,
      hips: rotAxis(0, 1, 0, sL * 0.06),
      spine: rotAxis(1, 0, 0, leanRad * 0.5),
      spine2: mulQuats(rotAxis(0, 1, 0, -sL * 0.08), rotAxis(1, 0, 0, leanRad * 0.5)),
      head: rotAxis(1, 0, 0, -leanRad * 0.6),
      armL: lArm.arm,
      forearmL: lArm.forearm,
      armR: rArm.arm,
      forearmR: rArm.forearm,
      upLegL: lLeg.thigh,
      legL: lLeg.shin,
      footL: lLeg.foot,
      upLegR: rLeg.thigh,
      legR: rLeg.shin,
      footR: rLeg.foot,
    });
  }
  return bakePoseKeyframesClip(name, duration, keyframes, prepared, tposeClip);
}

/**
 * Build a complete AnimationClip dictionary for any character (player or NPC).
 * Uses native clips where available, retargets Soldier locomotion when missing, and synthesizes
 * jump, sprint, weapon attacks, death, sit, talk, greet, and vehicle clips.
 */
export function buildCharacterClipSet(gltf, prepared, locomotionGltf, cacheId) {
  const animations = gltf?.animations || [];
  const tposeClip = findMatchingClip(animations, [/^tpose$/i, /t[-_ ]?pose/i]);

  const clips = {};

  // 1. Native clip matching
  const nativeIdle = findMatchingClip(animations, [/^idle$/i, /idle|stand/i]);
  const nativeWalk = findMatchingClip(animations, [/^walk$/i, /walk/i]);
  const nativeRun = findMatchingClip(animations, [/^run$/i, /\brun\b|jog/i]);
  const nativeSprint = findMatchingClip(animations, [/^sprint$/i, /sprint/i]);
  const nativeJump = findMatchingClip(animations, [/^jump$/i, /jump|leap/i]);
  const nativeAttack = findMatchingClip(animations, [/^attack$/i, /attack|slash|shoot|fire|punch/i]);
  const nativeDeath = findMatchingClip(animations, [/^death$/i, /death|die|dying|dead/i]);
  const nativeSit = findMatchingClip(animations, [/^sit$/i, /sit/i]);
  const nativeTalk = findMatchingClip(animations, [/^talk$/i, /talk|agree/i]);
  const nativeGreet = findMatchingClip(animations, [/^greet$/i, /greet|wave/i]);

  if (nativeIdle) clips.idle = nativeIdle;
  if (nativeWalk) clips.walk = nativeWalk;
  if (nativeRun) clips.run = nativeRun;
  if (nativeSprint) clips.sprint = nativeSprint;
  if (nativeJump) clips.jump = nativeJump;
  if (nativeAttack) clips.attack = nativeAttack;
  if (nativeDeath) clips.death = nativeDeath;
  if (nativeSit) clips.sit = nativeSit;
  if (nativeTalk) clips.talk = nativeTalk;
  if (nativeGreet) clips.greet = nativeGreet;

  // 2. Retarget Idle / Walk / Run from Soldier.glb if missing (e.g. Michelle.glb or custom Mixamo GLB)
  if (locomotionGltf && prepared.bones.hips) {
    const srcAnims = locomotionGltf.animations || [];
    const srcIdle = findMatchingClip(srcAnims, [/^idle$/i, /idle/i]);
    const srcWalk = findMatchingClip(srcAnims, [/^walk$/i, /walk/i]);
    const srcRun = findMatchingClip(srcAnims, [/^run$/i, /run/i]);

    const retargetOpts = { cacheId, targetTPose: tposeClip };
    if (!clips.idle && srcIdle) {
      clips.idle = retargetClipExact(prepared.wrapper, locomotionGltf, srcIdle, {
        ...retargetOpts,
        clipName: 'idle',
      });
    }
    if (!clips.walk && srcWalk) {
      clips.walk = retargetClipExact(prepared.wrapper, locomotionGltf, srcWalk, {
        ...retargetOpts,
        clipName: 'walk',
      });
    }
    if (!clips.run && srcRun) {
      clips.run = retargetClipExact(prepared.wrapper, locomotionGltf, srcRun, {
        ...retargetOpts,
        clipName: 'run',
      });
    }
    if (!clips.sprint && srcRun) {
      clips.sprint = retargetClipExact(prepared.wrapper, locomotionGltf, srcRun, {
        ...retargetOpts,
        clipName: 'sprint',
        sprintLean: true,
      });
    }
  }

  // 3. Cache synthesized clips per model source (shared across NPC clones)
  const synthKeyObj = gltf || prepared.wrapper;
  let cachedSynth = synthClipCache.get(synthKeyObj);
  if (!cachedSynth) {
    cachedSynth = {};

    if (!clips.idle) {
      const lArm = poseArm(-1, 0.05, 0.08, 0, 0.22);
      const rArm = poseArm(1, 0.05, 0.08, 0, 0.22);
      const lLeg = poseLeg(-1, 0.03, 0.04, 0.05);
      const rLeg = poseLeg(1, -0.03, 0.04, 0.05);
      cachedSynth.idle = bakePoseKeyframesClip(
        'idle',
        2.4,
        [
          {
            t: 0,
            spine2: rotAxis(1, 0, 0, 0.0),
            head: rotAxis(0, 1, 0, -0.04),
            armL: lArm.arm,
            forearmL: lArm.forearm,
            armR: rArm.arm,
            forearmR: rArm.forearm,
            upLegL: lLeg.thigh,
            legL: lLeg.shin,
            upLegR: rLeg.thigh,
            legR: rLeg.shin,
          },
          {
            t: 0.5,
            spine2: rotAxis(1, 0, 0, -0.04),
            head: rotAxis(0, 1, 0, 0.05),
            armL: lArm.arm,
            forearmL: lArm.forearm,
            armR: rArm.arm,
            forearmR: rArm.forearm,
            upLegL: lLeg.thigh,
            legL: lLeg.shin,
            upLegR: rLeg.thigh,
            legR: rLeg.shin,
          },
          {
            t: 1,
            spine2: rotAxis(1, 0, 0, 0.0),
            head: rotAxis(0, 1, 0, -0.04),
            armL: lArm.arm,
            forearmL: lArm.forearm,
            armR: rArm.arm,
            forearmR: rArm.forearm,
            upLegL: lLeg.thigh,
            legL: lLeg.shin,
            upLegR: rLeg.thigh,
            legR: rLeg.shin,
          },
        ],
        prepared,
        tposeClip
      );
    }

    if (!clips.walk) {
      cachedSynth.walk = makeWalkOrRunCycle('walk', 0.96, 0.42, 0.52, -0.04, 0.34, prepared, tposeClip);
    }
    if (!clips.run) {
      cachedSynth.run = makeWalkOrRunCycle('run', 0.66, 0.68, 0.92, -0.12, 0.62, prepared, tposeClip);
    }
    if (!clips.sprint) {
      cachedSynth.sprint = makeWalkOrRunCycle('sprint', 0.52, 0.86, 1.15, -0.22, 0.82, prepared, tposeClip);
    }

    // Jump (athletic airborne tuck)
    if (!clips.jump) {
      const jArmL = poseArm(-1, 0.55, 0.32, 0, 0.55);
      const jArmR = poseArm(1, 0.48, 0.32, 0, 0.62);
      const jLegL = poseLeg(-1, 0.62, 0.06, 0.95, -0.22);
      const jLegR = poseLeg(1, -0.22, 0.06, 0.45, -0.22);
      const jArmL2 = poseArm(-1, 0.72, 0.42, 0, 0.42);
      const jArmR2 = poseArm(1, 0.65, 0.42, 0, 0.45);
      cachedSynth.jump = bakePoseKeyframesClip(
        'jump',
        0.75,
        [
          {
            t: 0,
            hipOffsetY: 0.05,
            spine2: rotAxis(1, 0, 0, -0.1),
            armL: jArmL.arm,
            forearmL: jArmL.forearm,
            armR: jArmR.arm,
            forearmR: jArmR.forearm,
            upLegL: jLegL.thigh,
            legL: jLegL.shin,
            footL: jLegL.foot,
            upLegR: jLegR.thigh,
            legR: jLegR.shin,
            footR: jLegR.foot,
          },
          {
            t: 0.5,
            hipOffsetY: 0.08,
            spine2: rotAxis(1, 0, 0, 0.04),
            armL: jArmL2.arm,
            forearmL: jArmL2.forearm,
            armR: jArmR2.arm,
            forearmR: jArmR2.forearm,
            upLegL: jLegL.thigh,
            legL: jLegL.shin,
            footL: jLegL.foot,
            upLegR: jLegR.thigh,
            legR: jLegR.shin,
            footR: jLegR.foot,
          },
          {
            t: 1,
            hipOffsetY: 0.04,
            spine2: rotAxis(1, 0, 0, -0.08),
            armL: jArmL.arm,
            forearmL: jArmL.forearm,
            armR: jArmR.arm,
            forearmR: jArmR.forearm,
            upLegL: jLegL.thigh,
            legL: jLegL.shin,
            footL: jLegL.foot,
            upLegR: jLegR.thigh,
            legR: jLegR.shin,
            footR: jLegR.foot,
          },
        ],
        prepared,
        tposeClip
      );
    }

    // Sword slash attack
    {
      const swLegL = poseLeg(-1, 0.34, 0.06, 0.25);
      const swLegR = poseLeg(1, -0.3, 0.06, 0.16);
      const swL = poseArm(-1, 0.72, 0.2, -0.25, 0.75);
      const swR0 = poseArm(1, 1.85, 0.22, 0.25, 0.42);
      const swR1 = poseArm(1, 0.35, 0.15, -0.35, 0.45);
      cachedSynth.attack_sword = bakePoseKeyframesClip(
        'attack_sword',
        0.34,
        [
          {
            t: 0,
            spine2: rotAxis(0, 1, 0, -0.32),
            head: rotAxis(0, 1, 0, 0.22),
            armL: swL.arm,
            forearmL: swL.forearm,
            armR: swR0.arm,
            forearmR: swR0.forearm,
            upLegL: swLegL.thigh,
            legL: swLegL.shin,
            upLegR: swLegR.thigh,
            legR: swLegR.shin,
          },
          {
            t: 0.55,
            spine2: mulQuats(rotAxis(1, 0, 0, -0.18), rotAxis(0, 1, 0, 0.38)),
            head: rotAxis(0, 1, 0, -0.28),
            armL: swL.arm,
            forearmL: swL.forearm,
            armR: swR1.arm,
            forearmR: swR1.forearm,
            upLegL: swLegL.thigh,
            legL: swLegL.shin,
            upLegR: swLegR.thigh,
            legR: swLegR.shin,
          },
          {
            t: 1,
            spine2: rotAxis(0, 1, 0, 0.12),
            armL: swL.arm,
            forearmL: swL.forearm,
            armR: swR1.arm,
            forearmR: swR1.forearm,
            upLegL: swLegL.thigh,
            legL: swLegL.shin,
            upLegR: swLegR.thigh,
            legR: swLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );
    }

    // Bow aim & release
    {
      const bLegL = poseLeg(-1, 0.18, 0.06, 0.14);
      const bLegR = poseLeg(1, -0.2, 0.06, 0.14);
      const bArmL = poseArm(-1, 1.48, 0.06, -0.26, 0.08);
      const bArmR0 = poseArm(1, 1.42, 0.22, 0.42, 1.18);
      const bArmR1 = poseArm(1, 1.4, 0.25, 0.55, 1.55);
      cachedSynth.attack_bow = bakePoseKeyframesClip(
        'attack_bow',
        0.38,
        [
          {
            t: 0,
            spine2: rotAxis(0, 1, 0, 0.32),
            head: rotAxis(0, 1, 0, -0.3),
            armL: bArmL.arm,
            forearmL: bArmL.forearm,
            armR: bArmR0.arm,
            forearmR: bArmR0.forearm,
            upLegL: bLegL.thigh,
            legL: bLegL.shin,
            upLegR: bLegR.thigh,
            legR: bLegR.shin,
          },
          {
            t: 0.65,
            spine2: rotAxis(0, 1, 0, 0.36),
            head: rotAxis(0, 1, 0, -0.34),
            armL: bArmL.arm,
            forearmL: bArmL.forearm,
            armR: bArmR1.arm,
            forearmR: bArmR1.forearm,
            upLegL: bLegL.thigh,
            legL: bLegL.shin,
            upLegR: bLegR.thigh,
            legR: bLegR.shin,
          },
          {
            t: 1,
            spine2: rotAxis(0, 1, 0, 0.24),
            head: rotAxis(0, 1, 0, -0.24),
            armL: bArmL.arm,
            forearmL: bArmL.forearm,
            armR: bArmR0.arm,
            forearmR: bArmR0.forearm,
            upLegL: bLegL.thigh,
            legL: bLegL.shin,
            upLegR: bLegR.thigh,
            legR: bLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );
    }

    // Rifle ADS + recoil
    {
      const rLegL = poseLeg(-1, 0.2, 0.06, 0.22);
      const rLegR = poseLeg(1, -0.22, 0.06, 0.18);
      const rArmL = poseArm(-1, 1.24, 0.12, -0.48, 0.72);
      const rArmR = poseArm(1, 1.18, 0.14, 0.28, 1.02);
      const rArmRKick = poseArm(1, 1.3, 0.14, 0.28, 1.08);
      cachedSynth.attack_rifle = bakePoseKeyframesClip(
        'attack_rifle',
        0.2,
        [
          {
            t: 0,
            spine2: rotAxis(0, 1, 0, 0.22),
            head: rotAxis(0, 1, 0, -0.2),
            armL: rArmL.arm,
            forearmL: rArmL.forearm,
            armR: rArmR.arm,
            forearmR: rArmR.forearm,
            upLegL: rLegL.thigh,
            legL: rLegL.shin,
            upLegR: rLegR.thigh,
            legR: rLegR.shin,
          },
          {
            t: 0.35,
            spine2: mulQuats(rotAxis(1, 0, 0, 0.08), rotAxis(0, 1, 0, 0.22)),
            head: rotAxis(0, 1, 0, -0.2),
            armL: rArmL.arm,
            forearmL: rArmL.forearm,
            armR: rArmRKick.arm,
            forearmR: rArmRKick.forearm,
            upLegL: rLegL.thigh,
            legL: rLegL.shin,
            upLegR: rLegR.thigh,
            legR: rLegR.shin,
          },
          {
            t: 1,
            spine2: rotAxis(0, 1, 0, 0.22),
            head: rotAxis(0, 1, 0, -0.2),
            armL: rArmL.arm,
            forearmL: rArmL.forearm,
            armR: rArmR.arm,
            forearmR: rArmR.forearm,
            upLegL: rLegL.thigh,
            legL: rLegL.shin,
            upLegR: rLegR.thigh,
            legR: rLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );
    }

    // Death collapse
    if (!clips.death) {
      const dArmL0 = poseArm(-1, 0.25, 0.35, 0, 0.35);
      const dArmR0 = poseArm(1, 0.25, 0.35, 0, 0.35);
      const dArmL1 = poseArm(-1, 0.1, 0.85, 0, 0.2);
      const dArmR1 = poseArm(1, -0.1, 0.85, 0, 0.2);
      const dLegL = poseLeg(-1, 0.05, 0.12, 0.22);
      const dLegR = poseLeg(1, -0.05, 0.12, 0.18);
      const fallHalf = rotAxis(1, 0, 0, 0.72);
      const fallFull = mulQuats(rotAxis(0, 0, 1, 0.14), rotAxis(1, 0, 0, 1.48));
      cachedSynth.death = bakePoseKeyframesClip(
        'death',
        0.95,
        [
          {
            t: 0,
            hipOffsetY: 0,
            armL: dArmL0.arm,
            forearmL: dArmL0.forearm,
            armR: dArmR0.arm,
            forearmR: dArmR0.forearm,
          },
          {
            t: 0.4,
            hipOffsetY: -0.36,
            hips: fallHalf,
            spine: fallHalf,
            spine1: fallHalf,
            spine2: rotAxis(1, 0, 0, 0.52),
            armL: dArmL0.arm,
            forearmL: dArmL0.forearm,
            armR: dArmR0.arm,
            forearmR: dArmR0.forearm,
            upLegL: mulQuats(fallHalf, dLegL.thigh),
            legL: mulQuats(fallHalf, dLegL.shin),
            upLegR: mulQuats(fallHalf, dLegR.thigh),
            legR: mulQuats(fallHalf, dLegR.shin),
          },
          {
            t: 1,
            hipOffsetY: -0.9,
            hips: fallFull,
            spine: fallFull,
            spine1: fallFull,
            spine2: fallFull,
            neck: fallFull,
            head: fallFull,
            armL: mulQuats(fallFull, dArmL1.arm),
            forearmL: mulQuats(fallFull, dArmL1.forearm),
            armR: mulQuats(fallFull, dArmR1.arm),
            forearmR: mulQuats(fallFull, dArmR1.forearm),
            upLegL: mulQuats(fallFull, dLegL.thigh),
            legL: mulQuats(fallFull, dLegL.shin),
            upLegR: mulQuats(fallFull, dLegR.thigh),
            legR: mulQuats(fallFull, dLegR.shin),
          },
        ],
        prepared,
        tposeClip
      );
    }

    // NPC Sit / Talk / Greet
    if (!clips.sit) {
      const sLegL = poseLeg(-1, 1.25, 0.06, 1.32);
      const sLegR = poseLeg(1, 1.25, 0.06, 1.32);
      const sArmL = poseArm(-1, 0.42, 0.12, 0, 0.48);
      const sArmR = poseArm(1, 0.42, 0.12, 0, 0.48);
      cachedSynth.sit = bakePoseKeyframesClip(
        'sit',
        1.6,
        [
          {
            t: 0,
            hipOffsetY: -0.36,
            spine2: rotAxis(1, 0, 0, -0.08),
            head: rotAxis(0, 1, 0, -0.1),
            armL: sArmL.arm,
            forearmL: sArmL.forearm,
            armR: sArmR.arm,
            forearmR: sArmR.forearm,
            upLegL: sLegL.thigh,
            legL: sLegL.shin,
            upLegR: sLegR.thigh,
            legR: sLegR.shin,
          },
          {
            t: 0.5,
            hipOffsetY: -0.36,
            spine2: rotAxis(1, 0, 0, -0.05),
            head: rotAxis(0, 1, 0, 0.12),
            armL: sArmL.arm,
            forearmL: sArmL.forearm,
            armR: sArmR.arm,
            forearmR: sArmR.forearm,
            upLegL: sLegL.thigh,
            legL: sLegL.shin,
            upLegR: sLegR.thigh,
            legR: sLegR.shin,
          },
          {
            t: 1,
            hipOffsetY: -0.36,
            spine2: rotAxis(1, 0, 0, -0.08),
            head: rotAxis(0, 1, 0, -0.1),
            armL: sArmL.arm,
            forearmL: sArmL.forearm,
            armR: sArmR.arm,
            forearmR: sArmR.forearm,
            upLegL: sLegL.thigh,
            legL: sLegL.shin,
            upLegR: sLegR.thigh,
            legR: sLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );
    }

    if (!clips.talk) {
      const tL0 = poseArm(-1, 0.35, 0.16, 0, 0.68);
      const tR0 = poseArm(1, 0.45, 0.16, 0, 0.72);
      const tL1 = poseArm(-1, 0.62, 0.22, -0.15, 0.88);
      const tR1 = poseArm(1, 0.28, 0.14, 0.15, 0.55);
      cachedSynth.talk = bakePoseKeyframesClip(
        'talk',
        1.8,
        [
          { t: 0, head: rotAxis(0, 1, 0, 0.08), armL: tL0.arm, forearmL: tL0.forearm, armR: tR0.arm, forearmR: tR0.forearm },
          { t: 0.5, head: rotAxis(0, 1, 0, -0.1), armL: tL1.arm, forearmL: tL1.forearm, armR: tR1.arm, forearmR: tR1.forearm },
          { t: 1, head: rotAxis(0, 1, 0, 0.08), armL: tL0.arm, forearmL: tL0.forearm, armR: tR0.arm, forearmR: tR0.forearm },
        ],
        prepared,
        tposeClip
      );
    }

    if (!clips.greet) {
      const gL = poseArm(-1, 0.2, 0.12, 0, 0.38);
      const gR0 = poseArm(1, 1.55, 0.34, 0.18, 0.55);
      const gR1 = poseArm(1, 1.75, 0.48, 0.18, 0.75);
      cachedSynth.greet = bakePoseKeyframesClip(
        'greet',
        1.2,
        [
          { t: 0, head: rotAxis(0, 1, 0, 0.06), armL: gL.arm, forearmL: gL.forearm, armR: gR0.arm, forearmR: gR0.forearm },
          { t: 0.5, head: rotAxis(0, 1, 0, -0.06), armL: gL.arm, forearmL: gL.forearm, armR: gR1.arm, forearmR: gR1.forearm },
          { t: 1, head: rotAxis(0, 1, 0, 0.06), armL: gL.arm, forearmL: gL.forearm, armR: gR0.arm, forearmR: gR0.forearm },
        ],
        prepared,
        tposeClip
      );
    }

    // Vehicle poses (Boat helm, Motorbike, Snow Car)
    {
      const sArmL = poseArm(-1, 0.78, 0.14, 0, 0.48);
      const sArmR = poseArm(1, 0.78, 0.14, 0, 0.48);
      const sLegL = poseLeg(-1, 0.06, 0.06, 0.08);
      const sLegR = poseLeg(1, -0.04, 0.06, 0.06);
      cachedSynth.sail = bakePoseKeyframesClip(
        'sail',
        1.2,
        [
          {
            t: 0,
            spine2: rotAxis(1, 0, 0, -0.06),
            armL: sArmL.arm,
            forearmL: sArmL.forearm,
            armR: sArmR.arm,
            forearmR: sArmR.forearm,
            upLegL: sLegL.thigh,
            legL: sLegL.shin,
            upLegR: sLegR.thigh,
            legR: sLegR.shin,
          },
          {
            t: 1,
            spine2: rotAxis(1, 0, 0, -0.06),
            armL: sArmL.arm,
            forearmL: sArmL.forearm,
            armR: sArmR.arm,
            forearmR: sArmR.forearm,
            upLegL: sLegL.thigh,
            legL: sLegL.shin,
            upLegR: sLegR.thigh,
            legR: sLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );

      const bArmL = poseArm(-1, 0.92, 0.16, 0, 0.46);
      const bArmR = poseArm(1, 0.92, 0.16, 0, 0.46);
      const bLegL = poseLeg(-1, 0.94, 0.24, 0.78);
      const bLegR = poseLeg(1, 0.94, 0.24, 0.78);
      cachedSynth.drive_bike = bakePoseKeyframesClip(
        'drive_bike',
        1.0,
        [
          {
            t: 0,
            hipOffsetY: -0.18,
            spine: rotAxis(1, 0, 0, -0.22),
            spine2: rotAxis(1, 0, 0, -0.14),
            head: rotAxis(1, 0, 0, 0.22),
            armL: bArmL.arm,
            forearmL: bArmL.forearm,
            armR: bArmR.arm,
            forearmR: bArmR.forearm,
            upLegL: bLegL.thigh,
            legL: bLegL.shin,
            upLegR: bLegR.thigh,
            legR: bLegR.shin,
          },
          {
            t: 1,
            hipOffsetY: -0.18,
            spine: rotAxis(1, 0, 0, -0.22),
            spine2: rotAxis(1, 0, 0, -0.14),
            head: rotAxis(1, 0, 0, 0.22),
            armL: bArmL.arm,
            forearmL: bArmL.forearm,
            armR: bArmR.arm,
            forearmR: bArmR.forearm,
            upLegL: bLegL.thigh,
            legL: bLegL.shin,
            upLegR: bLegR.thigh,
            legR: bLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );

      const cArmL = poseArm(-1, 0.78, 0.12, 0, 0.5);
      const cArmR = poseArm(1, 0.78, 0.12, 0, 0.5);
      const cLegL = poseLeg(-1, 1.24, 0.08, 0.92);
      const cLegR = poseLeg(1, 1.24, 0.08, 0.92);
      cachedSynth.drive_car = bakePoseKeyframesClip(
        'drive_car',
        1.0,
        [
          {
            t: 0,
            hipOffsetY: -0.26,
            spine: rotAxis(1, 0, 0, -0.06),
            armL: cArmL.arm,
            forearmL: cArmL.forearm,
            armR: cArmR.arm,
            forearmR: cArmR.forearm,
            upLegL: cLegL.thigh,
            legL: cLegL.shin,
            upLegR: cLegR.thigh,
            legR: cLegR.shin,
          },
          {
            t: 1,
            hipOffsetY: -0.26,
            spine: rotAxis(1, 0, 0, -0.06),
            armL: cArmL.arm,
            forearmL: cArmL.forearm,
            armR: cArmR.arm,
            forearmR: cArmR.forearm,
            upLegL: cLegL.thigh,
            legL: cLegL.shin,
            upLegR: cLegR.thigh,
            legR: cLegR.shin,
          },
        ],
        prepared,
        tposeClip
      );
    }

    synthClipCache.set(synthKeyObj, cachedSynth);
  }

  for (const [k, v] of Object.entries(cachedSynth)) {
    if (!clips[k]) clips[k] = v;
  }

  // Generic 'attack' fallback
  if (!clips.attack) {
    clips.attack = clips.attack_sword || clips.attack_bow || clips.attack_rifle;
  }

  return clips;
}

/**
 * Create an AnimationMixer and pre-register all AnimationActions on a prepared character.
 */
export function createCharacterMixer(prepared, clips) {
  const mixer = new THREE.AnimationMixer(prepared.wrapper);
  const actions = {};

  for (const [key, clip] of Object.entries(clips)) {
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (key === 'death' || key === 'attack' || key.startsWith('attack_')) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = key === 'death';
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[key] = action;
  }

  if (actions.idle) {
    actions.idle.reset().play();
  }

  return { mixer, actions };
}
