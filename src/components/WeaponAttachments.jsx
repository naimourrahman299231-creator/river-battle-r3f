import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Equipment attachments synced to the GLB character's skeleton bone sockets (handL, handR, spine2).
 */
export default function WeaponAttachments({ refs }) {
  const mats = useMemo(
    () => ({
      bowRiser: new THREE.MeshStandardMaterial({ color: 0x292524, metalness: 0.55, roughness: 0.38 }),
      bowWood: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55 }),
      bowString: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }),
      quiverLeather: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 }),
      buckle: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.22 }),
      fletching: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.62 }),
      arrowShaft: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.68 }),
      swordBlade: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 }),
      swordGrip: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }),
      gunBody: new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.68, roughness: 0.34 }),
      gunDark: new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.28 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.24 }),
      opticGlow: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      muzzleFlash: new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
      }),
    }),
    []
  );

  return (
    <>
      {/* Back Quiver Socket (synced to chest / spine2 bone) */}
      <group ref={refs.quiverSocket}>
        <group ref={refs.quiver} position={[-0.08, 0.02, 0.18]} rotation={[0.14, 0, -0.46]}>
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
      </group>

      {/* Left Hand Socket (Recurve Bow) */}
      <group ref={refs.handLSocket}>
        <group ref={refs.bow} position={[0, 0, -0.04]} rotation={[Math.PI * 0.5, 0, 0]}>
          <mesh material={mats.bowRiser} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.23, 8]} />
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

      {/* Right Hand Socket (Sword / Carbine Rifle / Smoke Emitter) */}
      <group ref={refs.handRSocket}>
        {/* Tactical Longsword */}
        <group ref={refs.sword} position={[0, 0, -0.05]} rotation={[-Math.PI * 0.48, 0, 0]} visible={false}>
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

        {/* Tactical Carbine Rifle */}
        <group ref={refs.rifle} position={[-0.02, 0.02, -0.14]} rotation={[Math.PI * 0.5, 0, 0]} visible={false}>
          <mesh position={[0, 0.05, 0]} material={mats.gunBody} castShadow>
            <boxGeometry args={[0.055, 0.34, 0.085]} />
          </mesh>
          <mesh position={[0, -0.22, -0.01]} material={mats.gunDark} castShadow>
            <boxGeometry args={[0.046, 0.24, 0.075]} />
          </mesh>
          <mesh position={[0, -0.03, 0.075]} rotation={[-0.25, 0, 0]} material={mats.gunDark}>
            <boxGeometry args={[0.038, 0.06, 0.11]} />
          </mesh>
          <mesh position={[0, 0.12, 0.1]} rotation={[0.18, 0, 0]} material={mats.gunDark} castShadow>
            <boxGeometry args={[0.036, 0.075, 0.15]} />
          </mesh>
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
          <mesh ref={refs.muzzleFlash} position={[0, 0.7, -0.015]} material={mats.muzzleFlash} visible={false}>
            <octahedronGeometry args={[0.09, 0]} />
          </mesh>
        </group>

        {/* Invisible socket for idle ember/smoke particle emission */}
        <group ref={refs.emberTip} position={[0, 0.02, -0.06]} />
      </group>
    </>
  );
}
