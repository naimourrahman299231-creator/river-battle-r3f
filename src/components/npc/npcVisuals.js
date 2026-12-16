import * as THREE from 'three';

let cachedAssets = null;
const labelTexCache = new Map();

export function getSharedNPCAssets() {
  if (cachedAssets) return cachedAssets;

  const pelvisGeo = new THREE.SphereGeometry(0.135, 10, 8);
  const torsoGeo = new THREE.CylinderGeometry(0.155, 0.125, 0.42, 10);
  const neckGeo = new THREE.CylinderGeometry(0.048, 0.058, 0.11, 8);
  const headGeo = new THREE.SphereGeometry(0.115, 12, 10);
  const hairCapGeo = new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const limbUpperGeo = new THREE.CapsuleGeometry(0.045, 0.17, 4, 8);
  const limbLowerGeo = new THREE.CapsuleGeometry(0.039, 0.16, 4, 8);
  const legUpperGeo = new THREE.CapsuleGeometry(0.055, 0.22, 4, 8);
  const legLowerGeo = new THREE.CapsuleGeometry(0.046, 0.22, 4, 8);
  const bootGeo = new THREE.BoxGeometry(0.095, 0.075, 0.16);
  const shoulderGeo = new THREE.SphereGeometry(0.065, 8, 8);

  // Guard / Merchant / Hunter Props
  const helmetGeo = new THREE.SphereGeometry(0.128, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const plumeGeo = new THREE.BoxGeometry(0.04, 0.11, 0.16);
  const shieldGeo = new THREE.CylinderGeometry(0.22, 0.18, 0.04, 8);
  const swordBladeGeo = new THREE.BoxGeometry(0.04, 0.56, 0.015);
  const swordHiltGeo = new THREE.BoxGeometry(0.14, 0.03, 0.03);
  const torchStickGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.42, 6);
  const torchFlameGeo = new THREE.SphereGeometry(0.055, 8, 8);

  const hoodGeo = new THREE.ConeGeometry(0.145, 0.22, 8);
  const packGeo = new THREE.BoxGeometry(0.24, 0.3, 0.14);
  const hatBrimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.02, 12);
  const hatCrownGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.12, 10);

  const bowGripGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.22, 6);
  const bowLimbGeo = new THREE.CylinderGeometry(0.011, 0.016, 0.3, 6);
  const bowStringGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.72, 4);

  // LOD 1 Proxy Mesh (single instanced humanoid silhouette)
  const lodBodyGeo = new THREE.CapsuleGeometry(0.22, 0.95, 4, 8);
  lodBodyGeo.translate(0, 0.75, 0);

  // Shared materials
  const mats = {
    armorSteel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 }),
    guardBlue: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58 }),
    guardGold: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.28 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.75 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 }),
    string: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
    hunterCloak: new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.82 }),
    hunterDark: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 }),
    hunterMask: new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 }),
    torchFlame: new THREE.MeshBasicMaterial({ color: 0xfb923c }),
    packBrown: new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.85 }),
    lodMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }),
  };

  cachedAssets = {
    pelvisGeo,
    torsoGeo,
    neckGeo,
    headGeo,
    hairCapGeo,
    limbUpperGeo,
    limbLowerGeo,
    legUpperGeo,
    legLowerGeo,
    bootGeo,
    shoulderGeo,
    helmetGeo,
    plumeGeo,
    shieldGeo,
    swordBladeGeo,
    swordHiltGeo,
    torchStickGeo,
    torchFlameGeo,
    hoodGeo,
    packGeo,
    hatBrimGeo,
    hatCrownGeo,
    bowGripGeo,
    bowLimbGeo,
    bowStringGeo,
    lodBodyGeo,
    mats,
  };

  return cachedAssets;
}

export function getNameplateTexture(text, subText = '', accentColor = '#4ade80', icon = '') {
  const key = `${text}|${subText}|${accentColor}|${icon}`;
  if (labelTexCache.has(key)) return labelTexCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 256, 80);

  // Pill background
  const pillW = 232;
  const pillH = subText ? 54 : 38;
  const x = (256 - pillW) * 0.5;
  const y = subText ? 16 : 24;
  ctx.fillStyle = 'rgba(8, 15, 28, 0.78)';
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 14);
  ctx.fill();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f8fafc';
  const title = icon ? `${icon} ${text}` : text;
  ctx.fillText(title, 128, subText ? y + 18 : y + pillH * 0.5, pillW - 18);

  if (subText) {
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = accentColor;
    ctx.fillText(subText, 128, y + 39, pillW - 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  labelTexCache.set(key, tex);
  return tex;
}

export function getSpeechTexture(text = '💬') {
  const key = `speech|${text}`;
  if (labelTexCache.has(key)) return labelTexCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.beginPath();
  ctx.roundRect(14, 6, 100, 44, 16);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(text, 64, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  labelTexCache.set(key, tex);
  return tex;
}

export function applyHumanoidPose(refs, dt, state) {
  const relax = 1 - Math.exp(-dt * 12);
  const {
    body,
    torso,
    head,
    armL,
    forearmL,
    armR,
    forearmR,
    legL,
    shinL,
    legR,
    shinR,
  } = refs;

  if (!body) return;

  if (state.mode === 'DEAD') {
    body.position.y = THREE.MathUtils.lerp(body.position.y, -0.58, relax);
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -Math.PI * 0.46, relax);
    if (armL) armL.rotation.set(0.2, 0, 0.55);
    if (armR) armR.rotation.set(-0.2, 0, -0.55);
    return;
  }

  body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, 0, relax);

  if (state.mode === 'SIT') {
    body.position.y = THREE.MathUtils.lerp(body.position.y, -0.34, relax);
    if (torso) torso.rotation.set(0.08, 0, 0);
    if (head) {
      head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, Math.sin(state.time * 0.9 + state.phaseOffset) * 0.22, relax);
      head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, 0.08, relax);
    }
    if (legL) legL.rotation.set(1.28, 0, -0.06);
    if (shinL) shinL.rotation.set(-1.35, 0, 0);
    if (legR) legR.rotation.set(1.28, 0, 0.06);
    if (shinR) shinR.rotation.set(-1.35, 0, 0);
    if (armL) armL.rotation.set(0.45, 0, 0.12);
    if (forearmL) forearmL.rotation.set(0.45, 0, 0);
    if (armR) armR.rotation.set(0.45, 0, -0.12);
    if (forearmR) forearmR.rotation.set(0.45, 0, 0);
    return;
  }

  if (state.mode === 'WALK') {
    const amp = state.sprint ? 0.72 : 0.48;
    const sL = Math.sin(state.walkPhase);
    const sR = Math.sin(state.walkPhase + Math.PI);
    body.position.y = Math.abs(sL) * 0.04;
    if (torso) torso.rotation.set(state.sprint ? -0.14 : -0.04, sL * 0.05, 0);
    if (head) head.rotation.set(0, 0, 0);
    if (legL) legL.rotation.set(sL * amp, 0, -0.02);
    if (shinL) shinL.rotation.set(-Math.max(0, -sL) * amp * 0.85 - 0.06, 0, 0);
    if (legR) legR.rotation.set(sR * amp, 0, 0.02);
    if (shinR) shinR.rotation.set(-Math.max(0, -sR) * amp * 0.85 - 0.06, 0, 0);
    if (armL) armL.rotation.set(-sL * amp * 0.65, 0, 0.08);
    if (forearmL) forearmL.rotation.set(0.28, 0, 0);
    if (armR) armR.rotation.set(state.holdTorch ? 0.95 : sL * amp * 0.65, 0, -0.08);
    if (forearmR) forearmR.rotation.set(state.holdTorch ? 0.55 : 0.28, 0, 0);
    return;
  }

  if (state.mode === 'TALK') {
    body.position.y = Math.sin(state.time * 2.4 + state.phaseOffset) * 0.012;
    const g1 = Math.sin(state.time * 4.5 + state.phaseOffset);
    const g2 = Math.cos(state.time * 3.2 + state.phaseOffset);
    if (torso) torso.rotation.set(0, g2 * 0.08, 0);
    if (head) head.rotation.set(g1 * 0.08, g2 * 0.16, 0);
    if (legL) legL.rotation.set(0.03, 0, -0.04);
    if (shinL) shinL.rotation.set(-0.04, 0, 0);
    if (legR) legR.rotation.set(-0.03, 0, 0.04);
    if (shinR) shinR.rotation.set(-0.04, 0, 0);
    if (armL) armL.rotation.set(0.42 + g1 * 0.25, 0, 0.18);
    if (forearmL) forearmL.rotation.set(0.65 + g2 * 0.25, 0, 0);
    if (armR) armR.rotation.set(0.48 - g2 * 0.28, 0, -0.18);
    if (forearmR) forearmR.rotation.set(0.72 + g1 * 0.22, 0, 0);
    return;
  }

  if (state.mode === 'COMBAT_SLASH') {
    const swing = state.swingFrac || 0;
    body.position.y = 0.02;
    if (torso) torso.rotation.set(-0.15, (swing - 0.5) * 0.65, 0);
    if (head) head.rotation.set(0.05, 0, 0);
    if (legL) legL.rotation.set(0.32, 0, -0.06);
    if (shinL) shinL.rotation.set(-0.22, 0, 0);
    if (legR) legR.rotation.set(-0.28, 0, 0.06);
    if (shinR) shinR.rotation.set(-0.15, 0, 0);
    if (armL) armL.rotation.set(0.95, -0.25, 0.2);
    if (forearmL) forearmL.rotation.set(0.75, 0, 0);
    if (armR) armR.rotation.set(1.75 - swing * 1.45, 0.15, -0.22);
    if (forearmR) forearmR.rotation.set(0.45, 0, 0);
    return;
  }

  if (state.mode === 'AIM_BOW') {
    body.position.y = 0;
    if (torso) torso.rotation.set(-0.05, 0.35, 0);
    if (head) head.rotation.set(0.02, -0.32, 0);
    if (legL) legL.rotation.set(0.18, 0, -0.06);
    if (shinL) shinL.rotation.set(-0.12, 0, 0);
    if (legR) legR.rotation.set(-0.18, 0, 0.06);
    if (shinR) shinR.rotation.set(-0.12, 0, 0);
    if (armL) armL.rotation.set(1.5, -0.25, 0.05);
    if (forearmL) forearmL.rotation.set(0.08, 0, 0);
    if (armR) armR.rotation.set(1.4, 0.48, -0.25);
    if (forearmR) forearmR.rotation.set(1.25, 0, 0);
    return;
  }

  if (state.mode === 'MARKET_GREET') {
    const wave = Math.sin(state.time * 5.2 + state.phaseOffset) * 0.25;
    body.position.y = Math.sin(state.time * 2.0) * 0.015;
    if (torso) torso.rotation.set(0, 0, 0);
    if (head) head.rotation.set(0.05, Math.sin(state.time * 1.6) * 0.12, 0);
    if (legL) legL.rotation.set(0.02, 0, -0.04);
    if (shinL) shinL.rotation.set(-0.03, 0, 0);
    if (legR) legR.rotation.set(-0.02, 0, 0.04);
    if (shinR) shinR.rotation.set(-0.03, 0, 0);
    if (armL) armL.rotation.set(0.25, 0, 0.14);
    if (forearmL) forearmL.rotation.set(0.4, 0, 0);
    if (armR) armR.rotation.set(1.65 + wave, 0.2, -0.35);
    if (forearmR) forearmR.rotation.set(0.55 + wave * 0.5, 0, 0);
    return;
  }

  // Default IDLE / MARKET_IDLE
  body.position.y = Math.sin(state.time * 2.0 + state.phaseOffset) * 0.012;
  if (torso) torso.rotation.set(0, 0, 0);
  if (head) {
    head.rotation.y = THREE.MathUtils.lerp(
      head.rotation.y,
      Math.sin(state.time * 0.85 + state.phaseOffset) * 0.24,
      relax
    );
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, 0, relax);
  }
  if (legL) legL.rotation.set(0.02, 0, -0.04);
  if (shinL) shinL.rotation.set(-0.04, 0, 0);
  if (legR) legR.rotation.set(-0.02, 0, 0.04);
  if (shinR) shinR.rotation.set(-0.04, 0, 0);
  if (armL) armL.rotation.set(0.06, 0, 0.09);
  if (forearmL) forearmL.rotation.set(0.22, 0, 0);
  if (armR) armR.rotation.set(state.holdTorch ? 0.95 : 0.06, 0, -0.09);
  if (forearmR) forearmR.rotation.set(state.holdTorch ? 0.55 : 0.22, 0, 0);
}
