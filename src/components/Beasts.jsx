import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mulberry32, riverCenterX, riverHalfWidth, terrainHeight, getActiveTarget, getSnowFactor } from '../utils/worldMath.js';
import { createTigerTexture } from '../utils/textures.js';

const BEAST_SLOTS = 18;

function buildBeastMesh(isTiger, mats) {
  const grp = new THREE.Group();
  const bodyMat = isTiger ? mats.tigerBody : mats.lionBody;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.68, 1.75), bodyMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  grp.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.54, 0.62), bodyMat);
  head.position.set(0, 1.15, 1.05);
  head.castShadow = true;
  grp.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.26), mats.snout);
  snout.position.set(0, 1.04, 1.4);
  grp.add(snout);

  const earGeo = new THREE.ConeGeometry(0.11, 0.2, 4);
  const earL = new THREE.Mesh(earGeo, bodyMat);
  earL.position.set(-0.2, 1.48, 1.0);
  const earR = new THREE.Mesh(earGeo, bodyMat);
  earR.position.set(0.2, 1.48, 1.0);
  grp.add(earL, earR);

  if (!isTiger) {
    const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), mats.lionMane);
    mane.position.set(0, 1.18, 0.82);
    mane.scale.set(1.05, 1.12, 0.85);
    mane.castShadow = true;
    grp.add(mane);
  }

  const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
  legGeo.translate(0, -0.34, 0);
  const legOffsets = [
    [-0.26, 0.68, 0.62],
    [0.26, 0.68, 0.62],
    [-0.26, 0.68, -0.62],
    [0.26, 0.68, -0.62],
  ];
  const legs = legOffsets.map(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    grp.add(leg);
    return leg;
  });

  const tail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 1.0, 6),
    isTiger ? mats.tigerDark : mats.lionMane
  );
  tail.position.set(0, 1.02, -1.15);
  tail.rotation.x = -0.7;
  grp.add(tail);

  return { group: grp, legs, tail };
}

export default function Beasts({ simRef }) {
  const groupRef = useRef();

  const mats = useMemo(() => {
    const tigerTex = createTigerTexture();
    return {
      tigerBody: new THREE.MeshStandardMaterial({ map: tigerTex, roughness: 0.7 }),
      tigerDark: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 }),
      lionBody: new THREE.MeshStandardMaterial({ color: 0xd99b43, roughness: 0.75 }),
      lionMane: new THREE.MeshStandardMaterial({ color: 0x6b3a17, roughness: 0.88 }),
      snout: new THREE.MeshStandardMaterial({ color: 0xf3d49b, roughness: 0.7 }),
    };
  }, []);

  const poolRef = useRef([]);

  useEffect(() => {
    const parent = groupRef.current;
    const pool = [];
    for (let i = 0; i < BEAST_SLOTS; i++) {
      const isTiger = i % 2 === 0;
      const side = i % 2 === 0 ? -1 : 1;
      const rand = mulberry32(i * 911 + 31);
      const meshData = buildBeastMesh(isTiger, mats);
      parent?.add(meshData.group);
      pool.push({
        ...meshData,
        side,
        baseZ: 20 - i * 28,
        bankOffset: 2.0 + rand() * 4.5,
        walkPhase: rand() * 6.28,
        dir: rand() > 0.5 ? 1 : -1,
        speed: 1.9 + rand() * 1.2,
        paceRange: 10 + rand() * 8,
        zLocal: 0,
      });
    }
    poolRef.current = pool;

    simRef.current.resetBeasts = () => {
      pool.forEach((b, idx) => {
        b.baseZ = 20 - idx * 28;
        b.zLocal = 0;
      });
    };

    return () => {
      for (const b of pool) parent?.remove(b.group);
    };
  }, [mats, simRef]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    const t = sim.totalTime;
    const pool = poolRef.current;

    const active = getActiveTarget(sim);
    for (let i = 0; i < pool.length; i++) {
      const an = pool[i];
      if (an.baseZ > active.z + 55) {
        an.baseZ -= BEAST_SLOTS * 28;
      } else if (an.baseZ < active.z - BEAST_SLOTS * 28 + 30) {
        an.baseZ += BEAST_SLOTS * 28;
      }

      an.zLocal += an.dir * an.speed * dt;
      if (Math.abs(an.zLocal) > an.paceRange) {
        an.zLocal = Math.sign(an.zLocal) * an.paceRange;
        an.dir *= -1;
      }

      const wz = an.baseZ + an.zLocal;
      if (getSnowFactor(wz) > 0.72) {
        an.group.visible = false;
        continue;
      }
      an.group.visible = true;
      const wx = riverCenterX(wz) + an.side * (riverHalfWidth(wz) + an.bankOffset);
      const wy = terrainHeight(wx, wz);

      an.group.position.set(wx, wy, wz);
      an.group.rotation.y = an.dir > 0 ? 0 : Math.PI;

      an.walkPhase += dt * 7.5;
      const swing = Math.sin(an.walkPhase) * 0.45;
      an.legs[0].rotation.x = swing;
      an.legs[1].rotation.x = -swing;
      an.legs[2].rotation.x = -swing;
      an.legs[3].rotation.x = swing;
      an.tail.rotation.z = Math.sin(t * 4.0 + i) * 0.25;
    }
  });

  return <group ref={groupRef} />;
}
