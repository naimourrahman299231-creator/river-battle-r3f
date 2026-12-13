import * as THREE from 'three';
import { mulberry32 } from './worldMath.js';

export function createWoodTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#6d3b1e';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const plankH = 512 / planks;
  const rand = mulberry32(42);
  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const tone = Math.floor(rand() * 24 - 12);
    ctx.fillStyle = `rgb(${112 + tone}, ${60 + Math.floor(tone * 0.6)}, ${30 + Math.floor(tone * 0.35)})`;
    ctx.fillRect(0, y0, 512, plankH - 2);

    for (let g = 0; g < 60; g++) {
      const gy = y0 + rand() * (plankH - 3);
      const alpha = 0.06 + rand() * 0.14;
      ctx.strokeStyle =
        rand() > 0.4
          ? `rgba(42, 18, 6, ${alpha})`
          : `rgba(175, 108, 56, ${alpha})`;
      ctx.lineWidth = 0.8 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        170,
        gy + (rand() - 0.5) * 8,
        340,
        gy + (rand() - 0.5) * 8,
        512,
        gy
      );
      ctx.stroke();

      bctx.strokeStyle = `rgba(195, 195, 195, ${alpha * 1.4})`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.moveTo(0, gy);
      bctx.lineTo(512, gy);
      bctx.stroke();
    }
    ctx.fillStyle = 'rgba(22, 10, 4, 0.85)';
    ctx.fillRect(0, y0 + plankH - 2, 512, 2);
    bctx.fillStyle = '#141414';
    bctx.fillRect(0, y0 + plankH - 2, 512, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

export function createSailTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#fcf6e8');
  grad.addColorStop(0.5, '#f4e8cf');
  grad.addColorStop(1, '#e6d3ad');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(130, 105, 70, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 512; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 32, 448, 448);

  ctx.save();
  ctx.translate(256, 250);
  ctx.strokeStyle = '#b45309';
  ctx.fillStyle = 'rgba(15, 118, 110, 0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -110);
    ctx.lineTo(14, -22);
    ctx.lineTo(0, 0);
    ctx.lineTo(-14, -22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTerrainTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#c8d6bd';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const rand = mulberry32(99);
  for (let i = 0; i < 6000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 5;
    const v = Math.floor(170 + rand() * 75);
    ctx.fillStyle = `rgba(${v - 18}, ${v}, ${v - 25}, 0.24)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const bv = Math.floor(90 + rand() * 90);
    bctx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.35)`;
    bctx.fillRect(x, y, r, r);
  }
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(90, 140, 75, 0.22)' : 'rgba(215, 230, 165, 0.18)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y - 4 - rand() * 5);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 6);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(22, 6);
  return { map, bump };
}

export function createBarkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c4030';
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(1337);
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle =
      rand() > 0.4 ? 'rgba(32, 20, 14, 0.4)' : 'rgba(115, 86, 62, 0.32)';
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 3, 16 + rand() * 45);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStoneTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7d858c';
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(777);
  for (let i = 0; i < 1600; i++) {
    const g = Math.floor(85 + rand() * 75);
    ctx.fillStyle =
      rand() < 0.14
        ? 'rgba(74, 118, 68, 0.35)'
        : `rgba(${g}, ${g + 4}, ${g + 8}, 0.28)`;
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 9, 2 + rand() * 9);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9aa88c';
  ctx.fillRect(0, 0, 512, 512);
  const rand = mulberry32(2026);
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const shade = Math.floor(135 + rand() * 115);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = `rgba(${shade - 12}, ${shade}, ${shade - 18}, 0.55)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5 + rand() * 11, 3 + rand() * 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTigerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 175, 256, 81);
  ctx.fillStyle = '#1c1917';
  for (let x = 10; x < 250; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 9, 0);
    ctx.lineTo(x + 3, 155);
    ctx.lineTo(x - 5, 130);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftParticleTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.78)');
  g.addColorStop(0.65, 'rgba(220,245,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
