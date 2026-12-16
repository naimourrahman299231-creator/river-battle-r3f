import * as THREE from 'three';

let cachedPropAssets = null;
const labelTexCache = new Map();

/**
 * Shared weapon/prop assets for NPC equipment attachments (no character body primitives).
 */
export function getSharedNPCPropAssets() {
  if (cachedPropAssets) return cachedPropAssets;

  const shieldGeo = new THREE.CylinderGeometry(0.22, 0.18, 0.04, 10);
  const swordBladeGeo = new THREE.BoxGeometry(0.04, 0.56, 0.015);
  const swordHiltGeo = new THREE.BoxGeometry(0.14, 0.03, 0.03);
  const torchStickGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.42, 6);
  const torchFlameGeo = new THREE.SphereGeometry(0.055, 8, 8);

  const bowGripGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.22, 6);
  const bowLimbGeo = new THREE.CylinderGeometry(0.011, 0.016, 0.3, 6);
  const bowStringGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.72, 4);

  const mats = {
    armorSteel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 }),
    guardBlue: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.58 }),
    guardGold: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.28 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 }),
    string: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
    torchFlame: new THREE.MeshBasicMaterial({ color: 0xfb923c }),
  };

  cachedPropAssets = {
    shieldGeo,
    swordBladeGeo,
    swordHiltGeo,
    torchStickGeo,
    torchFlameGeo,
    bowGripGeo,
    bowLimbGeo,
    bowStringGeo,
    mats,
  };

  return cachedPropAssets;
}

export function getNameplateTexture(text, subText = '', accentColor = '#4ade80', icon = '') {
  const key = `${text}|${subText}|${accentColor}|${icon}`;
  if (labelTexCache.has(key)) return labelTexCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 256, 80);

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
