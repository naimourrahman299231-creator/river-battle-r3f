import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getActiveTarget, mulberry32, riverCenterX, terrainHeight } from '../utils/worldMath.js';

const BIRD_COUNT = 24;

const BIRD_PALETTE = [0xf8fafc, 0xfef3c7, 0x94a3b8, 0x38bdf8, 0xfbbf24];

function createBirdMesh(colorHex, mats) {
  const grp = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.65 });

  // Sleek body (+Z forward)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.5), bodyMat);
  body.castShadow = true;
  grp.add(body);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.24), bodyMat);
  tail.position.set(0, 0.02, -0.34);
  grp.add(tail);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 4), mats.beak);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.02, 0.32);
  grp.add(beak);

  const wingGeo = new THREE.BoxGeometry(0.55, 0.03, 0.22);
  const wingL = new THREE.Group();
  wingL.position.set(-0.08, 0.05, 0.02);
  const wingLMesh = new THREE.Mesh(wingGeo, bodyMat);
  wingLMesh.position.x = -0.27;
  wingLMesh.castShadow = true;
  wingL.add(wingLMesh);

  const wingR = new THREE.Group();
  wingR.position.set(0.08, 0.05, 0.02);
  const wingRMesh = new THREE.Mesh(wingGeo, bodyMat);
  wingRMesh.position.x = 0.27;
  wingRMesh.castShadow = true;
  wingR.add(wingRMesh);

  grp.add(wingL, wingR);
  return { group: grp, wingL, wingR };
}

export default function Birds({ simRef }) {
  const groupRef = useRef();
  const birdsRef = useRef([]);

  const mats = useMemo(
    () => ({
      beak: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }),
    }),
    []
  );

  useEffect(() => {
    const parent = groupRef.current;
    const rand = mulberry32(4049);
    const list = [];

    for (let i = 0; i < BIRD_COUNT; i++) {
      const flockIdx = Math.floor(i / 4);
      const color = BIRD_PALETTE[flockIdx % BIRD_PALETTE.length];
      const meshData = createBirdMesh(color, mats);
      parent?.add(meshData.group);

      const scale = 0.8 + rand() * 0.45;
      meshData.group.scale.setScalar(scale);

      list.push({
        ...meshData,
        flockIdx,
        bankShift: flockIdx % 3 === 0 ? 0 : flockIdx % 3 === 1 ? -24 : 24,
        baseZ: -20 - flockIdx * 52 + (rand() - 0.5) * 14,
        orbitRadius: 12 + rand() * 22,
        orbitSpeed: (0.28 + rand() * 0.22) * (flockIdx % 2 === 0 ? 1 : -1),
        orbitPhase: rand() * Math.PI * 2,
        baseY: 8.5 + rand() * 12.0,
        swoopPhase: rand() * Math.PI * 2,
        flapPhase: rand() * Math.PI * 2,
        flapSpeed: 10.5 + rand() * 4.5,
      });
    }
    birdsRef.current = list;

    return () => {
      for (const b of list) parent?.remove(b.group);
    };
  }, [mats]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;
    const t = sim.totalTime;
    const active = getActiveTarget(sim);
    const birds = birdsRef.current;

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (b.baseZ > active.z + 75) {
        b.baseZ -= 6 * 52;
      } else if (b.baseZ < active.z - 250) {
        b.baseZ += 6 * 52;
      }

      const prevAngle = b.orbitPhase;
      b.orbitPhase += b.orbitSpeed * dt;

      const cx = riverCenterX(b.baseZ) + b.bankShift;
      const x = cx + Math.cos(b.orbitPhase) * b.orbitRadius;
      const z = b.baseZ + Math.sin(b.orbitPhase) * (b.orbitRadius * 0.72);
      const swoop = Math.sin(t * 0.7 + b.swoopPhase) * 3.2;
      const groundClear = terrainHeight(x, z) + 6.0;
      const y = Math.max(groundClear, Math.max(4.8, b.baseY + swoop));

      const px = cx + Math.cos(prevAngle) * b.orbitRadius;
      const pz = b.baseZ + Math.sin(prevAngle) * (b.orbitRadius * 0.72);
      const dx = x - px;
      const dz = z - pz;

      b.group.position.set(x, y, z);
      if (dx * dx + dz * dz > 0.000001) {
        b.group.rotation.y = Math.atan2(dx, dz);
      }
      b.group.rotation.z = -b.orbitSpeed * 0.65;

      // Flap-and-glide rhythm
      b.flapPhase += dt * b.flapSpeed;
      const glideGate = Math.sin(t * 0.9 + b.flockIdx * 1.4) > -0.35 ? 1 : 0.15;
      const flap = Math.sin(b.flapPhase) * 0.65 * glideGate;
      b.wingL.rotation.z = -flap;
      b.wingR.rotation.z = flap;
    }
  });

  return <group ref={groupRef} />;
}
