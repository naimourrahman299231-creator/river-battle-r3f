import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

function createClothBumpTexture(scale = 24, contrast = 32) {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const weave = ((x + y) % 4 < 2 ? 1 : -1) * contrast + ((x * 7 + y * 13) % 19) - 9;
      const v = Math.max(0, Math.min(255, 128 + weave));
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(scale, scale);
  return tex;
}

export default function CharacterModel({
  refs,
  outfit,
}) {
  const mats = useMemo(() => {
    const weaveBump = createClothBumpTexture(10, 26);
    const denimBump = createClothBumpTexture(14, 34);
    return {
      skin: new THREE.MeshStandardMaterial({
        color: 0xd9a87e,
        roughness: 0.54,
        metalness: 0.03,
      }),
      skinShadow: new THREE.MeshStandardMaterial({
        color: 0xc49068,
        roughness: 0.58,
      }),
      jacket: new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        bumpMap: weaveBump,
        bumpScale: 0.015,
        roughness: 0.58,
        metalness: 0.08,
      }),
      jacketDark: new THREE.MeshStandardMaterial({
        color: 0x13265c,
        bumpMap: weaveBump,
        bumpScale: 0.018,
        roughness: 0.66,
        metalness: 0.1,
      }),
      shirt: new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        bumpMap: weaveBump,
        bumpScale: 0.008,
        roughness: 0.76,
      }),
      pants: new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        bumpMap: denimBump,
        bumpScale: 0.02,
        roughness: 0.8,
        metalness: 0.04,
      }),
      rig: new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.68,
        metalness: 0.15,
      }),
      leather: new THREE.MeshStandardMaterial({
        color: 0x2c1b10,
        roughness: 0.52,
        metalness: 0.12,
      }),
      metal: new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.85,
        roughness: 0.24,
      }),
      buckle: new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        metalness: 0.85,
        roughness: 0.22,
      }),
      bootUpper: new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.52,
        metalness: 0.08,
      }),
      bootAccent: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.42,
      }),
      bootSole: new THREE.MeshStandardMaterial({
        color: 0x090d16,
        roughness: 0.78,
      }),
      hair: new THREE.MeshStandardMaterial({
        color: 0x18120e,
        roughness: 0.68,
        metalness: 0.08,
      }),
      glassesFrame: new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.9,
        roughness: 0.18,
      }),
      glassesLens: new THREE.MeshStandardMaterial({
        color: 0x060a12,
        metalness: 0.88,
        roughness: 0.08,
      }),
      glove: new THREE.MeshStandardMaterial({
        color: 0x171717,
        roughness: 0.62,
        metalness: 0.08,
      }),
      bowRiser: new THREE.MeshStandardMaterial({
        color: 0x292524,
        metalness: 0.55,
        roughness: 0.38,
      }),
      bowWood: new THREE.MeshStandardMaterial({
        color: 0x78350f,
        roughness: 0.55,
      }),
      bowString: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.45,
      }),
      quiverLeather: new THREE.MeshStandardMaterial({
        color: 0x451a03,
        roughness: 0.72,
      }),
      fletching: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.62,
      }),
      arrowShaft: new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.68,
      }),
      swordBlade: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.92,
        roughness: 0.16,
      }),
      swordGrip: new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.78,
      }),
      gunBody: new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        metalness: 0.68,
        roughness: 0.34,
      }),
      gunDark: new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.75,
        roughness: 0.28,
      }),
      opticGlow: new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
      }),
      muzzleFlash: new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
      }),
      biriPaper: new THREE.MeshStandardMaterial({ color: 0xd6bfa0, roughness: 0.9 }),
      biriBand: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }),
    };
  }, []);

  // Sync live outfit colors
  useEffect(() => {
    if (!outfit) return;
    mats.jacket.color.set(outfit.jacket);
    mats.jacketDark.color.set(outfit.jacket).multiplyScalar(0.68);
    mats.pants.color.set(outfit.pants);
    mats.shirt.color.set(outfit.shirt || '#f1f5f9');
    mats.bootAccent.color.set(outfit.accent || outfit.jacket);
  }, [outfit, mats]);

  return (
    <group ref={refs.body}>
      {/* Subtle Tactical Rim / Fill Light for High-Quality Shading */}
      <pointLight
        position={[-0.55, 1.85, 0.75]}
        color={0xbfe6ff}
        intensity={0.34}
        distance={3.6}
        decay={2}
      />

      {/* Pelvis / Hips Assembly */}
      <group ref={refs.hips} position={[0, 0.88, 0]}>
        <mesh scale={[1.18, 0.78, 0.84]} material={mats.pants} castShadow receiveShadow>
          <sphereGeometry args={[0.142, 18, 14]} />
        </mesh>

        {/* Tactical Utility Belt + Buckle + Thigh Holster */}
        <mesh position={[0, 0.06, 0]} scale={[1.18, 1, 0.84]} material={mats.leather} castShadow>
          <cylinderGeometry args={[0.136, 0.142, 0.058, 18]} />
        </mesh>
        <mesh position={[0, 0.06, -0.118]} material={mats.buckle}>
          <boxGeometry args={[0.056, 0.044, 0.018]} />
        </mesh>
        <mesh position={[0.155, 0.03, -0.02]} material={mats.rig} castShadow>
          <boxGeometry args={[0.048, 0.095, 0.085]} />
        </mesh>
        <mesh position={[-0.155, 0.03, 0.01]} material={mats.rig} castShadow>
          <boxGeometry args={[0.046, 0.085, 0.075]} />
        </mesh>

        {/* Lower Abdomen / Waist Pivot */}
        <group ref={refs.torso} position={[0, 0.07, 0]}>
          <mesh position={[0, 0.11, 0]} scale={[1.12, 1, 0.78]} material={mats.shirt} castShadow receiveShadow>
            <cylinderGeometry args={[0.142, 0.128, 0.22, 16]} />
          </mesh>

          {/* Upper Chest / Ribcage Pivot */}
          <group ref={refs.chest} position={[0, 0.21, 0]}>
            {/* Athletic Inner T-Shirt + Pectoral Volume */}
            <mesh position={[0, 0.12, 0]} scale={[1.22, 1, 0.79]} material={mats.shirt} castShadow receiveShadow>
              <cylinderGeometry args={[0.168, 0.138, 0.26, 18]} />
            </mesh>
            <mesh position={[0, 0.16, -0.028]} scale={[1.24, 0.76, 0.86]} material={mats.shirt} castShadow>
              <sphereGeometry args={[0.142, 16, 12]} />
            </mesh>

            {/* Layered GTA/PUBG Tactical Field Jacket */}
            <mesh position={[0, 0.04, 0.022]} scale={[1.25, 1.0, 0.76]} material={mats.jacket} castShadow receiveShadow>
              <cylinderGeometry args={[0.178, 0.138, 0.45, 18, 1, false, -Math.PI * 0.79, Math.PI * 1.58]} />
            </mesh>
            {/* Jacket Lapels & Zip Trim */}
            <mesh position={[-0.088, 0.04, -0.09]} rotation={[0.04, 0.24, 0.04]} material={mats.jacketDark} castShadow>
              <capsuleGeometry args={[0.031, 0.37, 6, 10]} />
            </mesh>
            <mesh position={[0.088, 0.04, -0.09]} rotation={[0.04, -0.24, -0.04]} material={mats.jacketDark} castShadow>
              <capsuleGeometry args={[0.031, 0.37, 6, 10]} />
            </mesh>
            {/* Jacket Stand Collar */}
            <mesh position={[0, 0.26, 0.015]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.jacketDark} castShadow>
              <torusGeometry args={[0.096, 0.025, 10, 18, Math.PI * 1.48]} />
            </mesh>

            {/* Tactical Shoulder Straps & Chest Rig Trim */}
            <mesh position={[-0.115, 0.24, 0]} rotation={[0, 0, 0.18]} material={mats.rig}>
              <boxGeometry args={[0.068, 0.022, 0.16]} />
            </mesh>
            <mesh position={[0.115, 0.24, 0]} rotation={[0, 0, -0.18]} material={mats.rig}>
              <boxGeometry args={[0.068, 0.022, 0.16]} />
            </mesh>
            <mesh position={[0, 0.06, 0.125]} material={mats.rig} castShadow>
              <boxGeometry args={[0.24, 0.22, 0.035]} />
            </mesh>

            {/* Sculpted Deltoids / Shoulders */}
            <mesh position={[-0.215, 0.21, 0]} scale={[1.06, 0.96, 0.96]} material={mats.jacket} castShadow receiveShadow>
              <sphereGeometry args={[0.075, 14, 12]} />
            </mesh>
            <mesh position={[0.215, 0.21, 0]} scale={[1.06, 0.96, 0.96]} material={mats.jacket} castShadow receiveShadow>
              <sphereGeometry args={[0.075, 14, 12]} />
            </mesh>

            {/* Back Quiver & Arrows (Visible when Bow equipped) */}
            <group ref={refs.quiver} position={[-0.07, 0.08, 0.165]} rotation={[0.14, 0, -0.46]}>
              <mesh material={mats.quiverLeather} castShadow>
                <cylinderGeometry args={[0.048, 0.036, 0.42, 12]} />
              </mesh>
              <mesh position={[0, 0.18, 0]} material={mats.buckle}>
                <cylinderGeometry args={[0.051, 0.051, 0.028, 12]} />
              </mesh>
              {[-0.018, 0, 0.018].map((ox, idx) => (
                <group key={idx} position={[ox, 0.24, (idx - 1) * 0.014]}>
                  <mesh material={mats.arrowShaft}>
                    <cylinderGeometry args={[0.007, 0.007, 0.15, 6]} />
                  </mesh>
                  <mesh position={[0, 0.065, 0]} material={mats.fletching}>
                    <coneGeometry args={[0.022, 0.055, 4]} />
                  </mesh>
                </group>
              ))}
            </group>

            {/* Neck */}
            <mesh position={[0, 0.31, 0]} material={mats.skin} castShadow>
              <cylinderGeometry args={[0.052, 0.064, 0.13, 14]} />
            </mesh>

            {/* Realistic Sculpted Head + Hair + Aviator Sunglasses */}
            <group ref={refs.head} position={[0, 0.46, 0]}>
              <mesh scale={[0.92, 1.08, 0.98]} material={mats.skin} castShadow receiveShadow>
                <sphereGeometry args={[0.116, 22, 18]} />
              </mesh>
              {/* Jaw & Chin */}
              <mesh position={[0, -0.046, -0.03]} scale={[0.8, 0.85, 0.88]} material={mats.skin} castShadow>
                <sphereGeometry args={[0.086, 16, 12]} />
              </mesh>
              {/* Brow & Nose Bridge */}
              <mesh position={[0, 0.034, -0.098]} scale={[1.35, 0.45, 0.55]} material={mats.skinShadow}>
                <boxGeometry args={[0.085, 0.035, 0.04]} />
              </mesh>
              <mesh position={[0, -0.01, -0.112]} rotation={[0.25, 0, 0]} material={mats.skin}>
                <capsuleGeometry args={[0.013, 0.034, 6, 8]} />
              </mesh>
              {/* Ears */}
              <mesh position={[-0.106, -0.005, 0.008]} scale={[0.45, 0.85, 0.65]} material={mats.skin}>
                <sphereGeometry args={[0.027, 10, 8]} />
              </mesh>
              <mesh position={[0.106, -0.005, 0.008]} scale={[0.45, 0.85, 0.65]} material={mats.skin}>
                <sphereGeometry args={[0.027, 10, 8]} />
              </mesh>

              {/* Sculpted Modern Hair */}
              <mesh position={[0, 0.042, 0.018]} scale={[0.98, 0.96, 1.04]} material={mats.hair} castShadow>
                <sphereGeometry args={[0.12, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
              </mesh>
              <mesh position={[0, 0.094, -0.042]} rotation={[-0.42, 0, 0]} scale={[1.15, 0.72, 1.25]} material={mats.hair} castShadow>
                <capsuleGeometry args={[0.046, 0.08, 8, 12]} />
              </mesh>
              <mesh position={[-0.068, 0.045, 0.025]} rotation={[0.2, 0, 0.28]} material={mats.hair}>
                <capsuleGeometry args={[0.04, 0.06, 6, 10]} />
              </mesh>
              <mesh position={[0.068, 0.045, 0.025]} rotation={[0.2, 0, -0.28]} material={mats.hair}>
                <capsuleGeometry args={[0.04, 0.06, 6, 10]} />
              </mesh>

              {/* Aviator Tactical Sunglasses */}
              <group position={[0, 0.016, -0.108]}>
                <mesh position={[-0.042, 0, 0]} rotation={[Math.PI * 0.5, 0, 0.08]} scale={[1.15, 1, 0.88]} material={mats.glassesLens}>
                  <cylinderGeometry args={[0.027, 0.023, 0.014, 14]} />
                </mesh>
                <mesh position={[0.042, 0, 0]} rotation={[Math.PI * 0.5, 0, -0.08]} scale={[1.15, 1, 0.88]} material={mats.glassesLens}>
                  <cylinderGeometry args={[0.027, 0.023, 0.014, 14]} />
                </mesh>
                <mesh position={[0, 0.012, -0.004]} rotation={[0, 0, Math.PI * 0.5]} material={mats.glassesFrame}>
                  <cylinderGeometry args={[0.004, 0.004, 0.048, 8]} />
                </mesh>
                <mesh position={[-0.086, 0.008, 0.052]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.glassesFrame}>
                  <cylinderGeometry args={[0.0035, 0.0035, 0.1, 6]} />
                </mesh>
                <mesh position={[0.086, 0.008, 0.052]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.glassesFrame}>
                  <cylinderGeometry args={[0.0035, 0.0035, 0.1, 6]} />
                </mesh>
              </group>
            </group>

            {/* Left Articulated Arm + Tactical Glove + Recurve Bow */}
            <group ref={refs.armL} position={[-0.228, 0.2, 0]}>
              <mesh position={[0, -0.135, 0]} material={mats.jacket} castShadow receiveShadow>
                <capsuleGeometry args={[0.049, 0.185, 8, 12]} />
              </mesh>
              <group ref={refs.forearmL} position={[0, -0.27, 0]}>
                <mesh material={mats.jacketDark}>
                  <sphereGeometry args={[0.045, 10, 10]} />
                </mesh>
                <mesh position={[0, -0.125, 0]} material={mats.jacketDark} castShadow receiveShadow>
                  <capsuleGeometry args={[0.042, 0.175, 8, 12]} />
                </mesh>
                <mesh position={[0, -0.258, 0]} scale={[0.88, 1.15, 0.72]} material={mats.glove} castShadow>
                  <sphereGeometry args={[0.042, 12, 10]} />
                </mesh>

                {/* Composite Recurve Bow */}
                <group ref={refs.bow} position={[0, -0.27, -0.055]} rotation={[0, Math.PI * 0.5, 0]}>
                  <mesh material={mats.bowRiser} castShadow>
                    <cylinderGeometry args={[0.021, 0.021, 0.23, 8]} />
                  </mesh>
                  <mesh position={[-0.06, 0.24, 0]} rotation={[0, 0, 0.24]} material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.013, 0.019, 0.34, 8]} />
                  </mesh>
                  <mesh position={[-0.06, -0.24, 0]} rotation={[0, 0, -0.24]} material={mats.bowWood} castShadow>
                    <cylinderGeometry args={[0.019, 0.013, 0.34, 8]} />
                  </mesh>
                  <mesh position={[-0.11, 0, 0]} material={mats.bowString}>
                    <cylinderGeometry args={[0.004, 0.004, 0.78, 6]} />
                  </mesh>
                  <group ref={refs.bowArrow} position={[0.06, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
                    <mesh material={mats.arrowShaft}>
                      <cylinderGeometry args={[0.01, 0.01, 0.65, 6]} />
                    </mesh>
                    <mesh position={[0, -0.28, 0]} material={mats.fletching}>
                      <coneGeometry args={[0.028, 0.09, 4]} />
                    </mesh>
                  </group>
                </group>
              </group>
            </group>

            {/* Right Articulated Arm + Tactical Glove + Sword / Firearm / Idle Biri */}
            <group ref={refs.armR} position={[0.228, 0.2, 0]}>
              <mesh position={[0, -0.135, 0]} material={mats.jacket} castShadow receiveShadow>
                <capsuleGeometry args={[0.049, 0.185, 8, 12]} />
              </mesh>
              <group ref={refs.forearmR} position={[0, -0.27, 0]}>
                <mesh material={mats.jacketDark}>
                  <sphereGeometry args={[0.045, 10, 10]} />
                </mesh>
                <mesh position={[0, -0.125, 0]} material={mats.jacketDark} castShadow receiveShadow>
                  <capsuleGeometry args={[0.042, 0.175, 8, 12]} />
                </mesh>
                <mesh position={[0, -0.258, 0]} scale={[0.88, 1.15, 0.72]} material={mats.glove} castShadow>
                  <sphereGeometry args={[0.042, 12, 10]} />
                </mesh>

                {/* Tactical Katana / Longsword */}
                <group ref={refs.sword} position={[0, -0.27, -0.05]} rotation={[-Math.PI * 0.45, 0, 0]} visible={false}>
                  <mesh position={[0, -0.06, 0]} material={mats.swordGrip}>
                    <cylinderGeometry args={[0.016, 0.018, 0.22, 8]} />
                  </mesh>
                  <mesh position={[0, 0.05, 0]} material={mats.buckle}>
                    <boxGeometry args={[0.14, 0.022, 0.042]} />
                  </mesh>
                  <mesh position={[0, 0.48, 0]} material={mats.swordBlade} castShadow>
                    <boxGeometry args={[0.034, 0.84, 0.014]} />
                  </mesh>
                  <mesh position={[0, 0.93, 0]} material={mats.swordBlade}>
                    <coneGeometry args={[0.02, 0.1, 4]} />
                  </mesh>
                </group>

                {/* PUBG-Style Tactical Carbine Rifle */}
                <group ref={refs.rifle} position={[-0.03, -0.26, -0.12]} rotation={[Math.PI * 0.5, 0, 0]} visible={false}>
                  {/* Receiver & Stock */}
                  <mesh position={[0, 0.05, 0]} material={mats.gunBody} castShadow>
                    <boxGeometry args={[0.055, 0.34, 0.085]} />
                  </mesh>
                  <mesh position={[0, -0.22, -0.01]} material={mats.gunDark} castShadow>
                    <boxGeometry args={[0.046, 0.24, 0.075]} />
                  </mesh>
                  {/* Pistol Grip & Magazine */}
                  <mesh position={[0, -0.03, 0.075]} rotation={[-0.25, 0, 0]} material={mats.gunDark}>
                    <boxGeometry args={[0.038, 0.06, 0.11]} />
                  </mesh>
                  <mesh position={[0, 0.12, 0.1]} rotation={[0.18, 0, 0]} material={mats.gunDark} castShadow>
                    <boxGeometry args={[0.036, 0.075, 0.15]} />
                  </mesh>
                  {/* Barrel + Suppressor + Optic Sight */}
                  <mesh position={[0, 0.36, -0.015]} material={mats.gunDark} castShadow>
                    <cylinderGeometry args={[0.015, 0.018, 0.36, 8]} />
                  </mesh>
                  <mesh position={[0, 0.58, -0.015]} material={mats.metal} castShadow>
                    <cylinderGeometry args={[0.022, 0.022, 0.14, 10]} />
                  </mesh>
                  <mesh position={[0, 0.07, -0.065]} material={mats.gunDark}>
                    <boxGeometry args={[0.042, 0.1, 0.045]} />
                  </mesh>
                  <mesh position={[0, 0.07, -0.07]} material={mats.opticGlow}>
                    <sphereGeometry args={[0.012, 8, 8]} />
                  </mesh>
                  {/* Muzzle Flash */}
                  <mesh ref={refs.muzzleFlash} position={[0, 0.7, -0.015]} material={mats.muzzleFlash} visible={false}>
                    <octahedronGeometry args={[0.09, 0]} />
                  </mesh>
                </group>

                {/* Rolled Biri / Cigarette (when standing idle with bow holstered) */}
                <group
                  ref={refs.biriGroup}
                  position={[-0.025, -0.275, -0.055]}
                  rotation={[Math.PI * 0.44, 0, -0.22]}
                >
                  <mesh material={mats.biriPaper} castShadow>
                    <cylinderGeometry args={[0.011, 0.015, 0.12, 8]} />
                  </mesh>
                  <mesh position={[0, -0.045, 0]} material={mats.biriBand}>
                    <cylinderGeometry args={[0.0155, 0.0155, 0.012, 8]} />
                  </mesh>
                  <mesh ref={refs.emberTip} position={[0, 0.062, 0]}>
                    <sphereGeometry args={[0.014, 8, 8]} />
                    <meshStandardMaterial
                      ref={refs.emberMat}
                      color={0xff5722}
                      emissive={0xff3d00}
                      emissiveIntensity={1.3}
                    />
                  </mesh>
                  <pointLight
                    ref={refs.emberLight}
                    position={[0, 0.07, 0]}
                    color={0xff6b2b}
                    intensity={0.15}
                    distance={2.2}
                    decay={2}
                  />
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* Left Articulated Leg (Thigh + Knee + Calf + Combat Boot) */}
        <group ref={refs.legL} position={[-0.1, -0.03, 0]}>
          <mesh position={[0, -0.19, 0]} material={mats.pants} castShadow receiveShadow>
            <capsuleGeometry args={[0.07, 0.27, 8, 12]} />
          </mesh>
          <group ref={refs.shinL} position={[0, -0.39, 0]}>
            <mesh material={mats.rig}>
              <sphereGeometry args={[0.059, 10, 10]} />
            </mesh>
            <mesh position={[0, -0.185, 0]} material={mats.pants} castShadow receiveShadow>
              <capsuleGeometry args={[0.054, 0.27, 8, 12]} />
            </mesh>
            <group ref={refs.footL} position={[0, -0.39, -0.02]}>
              <mesh position={[0, 0.018, 0]} scale={[0.95, 1, 1.56]} material={mats.bootSole} castShadow>
                <cylinderGeometry args={[0.066, 0.068, 0.036, 14]} />
              </mesh>
              <mesh position={[0, 0.052, -0.008]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.bootUpper} castShadow>
                <capsuleGeometry args={[0.056, 0.085, 8, 12]} />
              </mesh>
              <mesh position={[0, 0.08, 0.028]} material={mats.bootAccent}>
                <cylinderGeometry args={[0.052, 0.056, 0.045, 12]} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Right Articulated Leg (Thigh + Knee + Calf + Combat Boot) */}
        <group ref={refs.legR} position={[0.1, -0.03, 0]}>
          <mesh position={[0, -0.19, 0]} material={mats.pants} castShadow receiveShadow>
            <capsuleGeometry args={[0.07, 0.27, 8, 12]} />
          </mesh>
          <group ref={refs.shinR} position={[0, -0.39, 0]}>
            <mesh material={mats.rig}>
              <sphereGeometry args={[0.059, 10, 10]} />
            </mesh>
            <mesh position={[0, -0.185, 0]} material={mats.pants} castShadow receiveShadow>
              <capsuleGeometry args={[0.054, 0.27, 8, 12]} />
            </mesh>
            <group ref={refs.footR} position={[0, -0.39, -0.02]}>
              <mesh position={[0, 0.018, 0]} scale={[0.95, 1, 1.56]} material={mats.bootSole} castShadow>
                <cylinderGeometry args={[0.066, 0.068, 0.036, 14]} />
              </mesh>
              <mesh position={[0, 0.052, -0.008]} rotation={[Math.PI * 0.5, 0, 0]} material={mats.bootUpper} castShadow>
                <capsuleGeometry args={[0.056, 0.085, 8, 12]} />
              </mesh>
              <mesh position={[0, 0.08, 0.028]} material={mats.bootAccent}>
                <cylinderGeometry args={[0.052, 0.056, 0.045, 12]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
