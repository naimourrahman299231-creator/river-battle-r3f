import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BRIDGE_CX,
  BRIDGE_DECK_Y,
  BRIDGE_HALF_W,
  BRIDGE_HW,
  BRIDGE_SPAN_HALF,
  BRIDGE_Z,
  CONTROL_MODES,
  TOD_PRESETS,
  getActiveTarget,
  getBridgeSurfaceY,
  getGroundHeight,
  getSnowFactor,
  terrainHeight,
} from '../../utils/worldMath.js';
import {
  GUARD_SPAWNS,
  HUNTER_CAMPS,
  HUNTER_SPAWNS,
  LOOT_TABLE,
  MERCHANT_SPAWNS,
  SETTLEMENT_STRUCTURES,
  VILLAGER_SPAWNS,
} from '../../data/npcSpawnPoints.js';
import {
  computeNPCLOD,
  updateGuardAI,
  updateHunterAI,
  updateMerchantAI,
  updateVillagerAI,
} from '../../hooks/useNPCAI.js';
import { getSharedNPCAssets } from './npcVisuals.js';
import Villager from './Villager.jsx';
import Guard from './Guard.jsx';
import Merchant from './Merchant.jsx';
import Hunter from './Hunter.jsx';
import { soundEngine } from '../../utils/audio.js';

const ARROW_POOL_SIZE = 24;
const LOOT_POOL_SIZE = 24;

function buildInitialNPCs() {
  const list = [];

  for (let i = 0; i < VILLAGER_SPAWNS.length; i++) {
    const sp = VILLAGER_SPAWNS[i];
    list.push({
      ...sp,
      x: sp.spawnPos.x,
      y: getGroundHeight(sp.spawnPos.x, sp.spawnPos.z),
      z: sp.spawnPos.z,
      yaw: Math.random() * Math.PI * 2,
      speed: 0,
      speedBias: (Math.random() - 0.5) * 0.3,
      walkPhase: Math.random() * 6.28,
      hp: sp.maxHp,
      maxHp: sp.maxHp,
      alive: true,
      dormant: false,
      lod: 0,
      inFrustum: true,
      state: 'WALK',
      stateTimer: 2 + Math.random() * 4,
      targetX: sp.spawnPos.x + (Math.random() - 0.5) * 6,
      targetZ: sp.spawnPos.z + (Math.random() - 0.5) * 6,
      talkCooldown: Math.random() * 6,
      talkPartner: null,
      stuckTimer: 0,
      hitFlash: 0,
    });
  }

  for (let i = 0; i < GUARD_SPAWNS.length; i++) {
    const sp = GUARD_SPAWNS[i];
    list.push({
      ...sp,
      x: sp.spawnPos.x,
      y: getGroundHeight(sp.spawnPos.x, sp.spawnPos.z),
      z: sp.spawnPos.z,
      yaw: 0,
      speed: 0,
      walkPhase: Math.random() * 6.28,
      hp: sp.maxHp,
      maxHp: sp.maxHp,
      alive: true,
      dormant: false,
      lod: 0,
      inFrustum: true,
      state: 'PATROL',
      patrolIdx: 0,
      stateTimer: 1.5,
      weaponDrawn: false,
      attackCooldown: 0,
      attackSwingTimer: 0,
      alertTimer: 0,
      stuckTimer: 0,
      hitFlash: 0,
    });
  }

  for (let i = 0; i < MERCHANT_SPAWNS.length; i++) {
    const sp = MERCHANT_SPAWNS[i];
    list.push({
      ...sp,
      x: sp.spawnPos.x,
      y: getGroundHeight(sp.spawnPos.x, sp.spawnPos.z),
      z: sp.spawnPos.z,
      yaw: sp.facingYaw || 0,
      speed: 0,
      walkPhase: 0,
      hp: sp.maxHp,
      maxHp: sp.maxHp,
      alive: true,
      dormant: false,
      lod: 0,
      inFrustum: true,
      state: 'MARKET_IDLE',
      stuckTimer: 0,
      hitFlash: 0,
    });
  }

  for (let i = 0; i < HUNTER_SPAWNS.length; i++) {
    const sp = HUNTER_SPAWNS[i];
    list.push({
      ...sp,
      x: sp.spawnPos.x,
      y: getGroundHeight(sp.spawnPos.x, sp.spawnPos.z),
      z: sp.spawnPos.z,
      yaw: Math.random() * Math.PI * 2,
      speed: 0,
      walkPhase: Math.random() * 6.28,
      hp: sp.maxHpPoints,
      maxHpPoints: sp.maxHpPoints,
      alive: true,
      dormant: false,
      lod: 0,
      inFrustum: true,
      state: 'PATROL',
      stateTimer: 2 + Math.random() * 3,
      targetX: sp.homePos.x,
      targetZ: sp.homePos.z,
      attackCooldown: 1 + Math.random(),
      bowDrawTimer: 0,
      aggro: false,
      respawnTimer: 0,
      deathFadeTimer: 0,
      stuckTimer: 0,
      hitFlash: 0,
    });
  }

  return list;
}

function SettlementLandmarks({ nightRef }) {
  const mats = useMemo(() => ({
    woodWall: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 }),
    darkTimber: new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.85 }),
    roofThatch: new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 }),
    roofSnow: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, flatShading: true }),
    tentCanvas: new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.88, side: THREE.DoubleSide }),
    tentSnow: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, side: THREE.DoubleSide }),
    windowGlow: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    bridgeDeck: new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.78 }),
  }), []);

  // Build Grand Bridge segments along X
  const bridgePieces = useMemo(() => {
    const pieces = [];
    const step = 2.6;
    for (let x = BRIDGE_CX - BRIDGE_SPAN_HALF; x < BRIDGE_CX + BRIDGE_SPAN_HALF; x += step) {
      const nextX = Math.min(BRIDGE_CX + BRIDGE_SPAN_HALF, x + step);
      const midX = (x + nextX) * 0.5;
      const y0 = getBridgeSurfaceY(x);
      const y1 = getBridgeSurfaceY(nextX);
      const midY = (y0 + y1) * 0.5;
      const dx = nextX - x;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) + 0.08;
      const angle = Math.atan2(dy, dx);
      pieces.push({ x: midX, y: midY, len, angle });
    }
    return pieces;
  }, []);

  return (
    <group>
      {/* Grand Arched River Bridge at z = -92 */}
      <group position={[0, 0, BRIDGE_Z]}>
        {bridgePieces.map((p, idx) => (
          <group key={idx} position={[p.x, p.y - 0.14, 0]} rotation={[0, 0, p.angle]}>
            <mesh material={mats.bridgeDeck} receiveShadow castShadow>
              <boxGeometry args={[p.len, 0.28, BRIDGE_HALF_W * 2]} />
            </mesh>
            {/* Side Railings */}
            <mesh position={[0, 0.56, -BRIDGE_HALF_W + 0.12]} material={mats.darkTimber} castShadow>
              <boxGeometry args={[p.len, 0.12, 0.12]} />
            </mesh>
            <mesh position={[0, 0.56, BRIDGE_HALF_W - 0.12]} material={mats.darkTimber} castShadow>
              <boxGeometry args={[p.len, 0.12, 0.12]} />
            </mesh>
            {idx % 2 === 0 && (
              <>
                <mesh position={[0, 0.3, -BRIDGE_HALF_W + 0.12]} material={mats.darkTimber}>
                  <boxGeometry args={[0.14, 0.6, 0.14]} />
                </mesh>
                <mesh position={[0, 0.3, BRIDGE_HALF_W - 0.12]} material={mats.darkTimber}>
                  <boxGeometry args={[0.14, 0.6, 0.14]} />
                </mesh>
              </>
            )}
          </group>
        ))}

        {/* Stone Bank Piers outside main boat channel */}
        {[-1, 1].map((side) => {
          const px = BRIDGE_CX + side * (BRIDGE_HW + 1.8);
          const py = terrainHeight(px, BRIDGE_Z);
          const h = Math.max(2, BRIDGE_DECK_Y - py + 1.0);
          return (
            <group key={`pier-${side}`} position={[px, py + h * 0.5 - 0.6, 0]}>
              <mesh material={mats.stone} castShadow receiveShadow>
                <boxGeometry args={[2.2, h, BRIDGE_HALF_W * 2 + 0.4]} />
              </mesh>
              <mesh position={[0, h * 0.5 + 1.2, -BRIDGE_HALF_W + 0.12]} material={mats.windowGlow}>
                <sphereGeometry args={[0.2, 8, 8]} />
              </mesh>
              <mesh position={[0, h * 0.5 + 1.2, BRIDGE_HALF_W - 0.12]} material={mats.windowGlow}>
                <sphereGeometry args={[0.2, 8, 8]} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Village Houses, Market Stalls, Gates, Benches & Campfires */}
      {SETTLEMENT_STRUCTURES.map((s) => {
        if (s.type === 'house') {
          return (
            <group key={s.id} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]}>
              <mesh position={[0, 1.35, 0]} material={mats.woodWall} castShadow receiveShadow>
                <boxGeometry args={[4.0, 2.7, 3.6]} />
              </mesh>
              <mesh position={[0, 3.35, 0]} rotation={[0, Math.PI * 0.25, 0]} material={s.snow ? mats.roofSnow : mats.roofThatch} castShadow>
                <coneGeometry args={[3.45, 1.8, 4]} />
              </mesh>
              {/* Door & Glowing Window */}
              <mesh position={[0, 0.9, 1.82]} material={mats.darkTimber}>
                <boxGeometry args={[0.85, 1.75, 0.08]} />
              </mesh>
              <mesh position={[1.15, 1.5, 1.82]} material={mats.windowGlow}>
                <boxGeometry args={[0.55, 0.55, 0.06]} />
              </mesh>
            </group>
          );
        }

        if (s.type === 'stall') {
          return (
            <group key={s.id} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]}>
              {/* Counter */}
              <mesh position={[0, 0.52, 0.55]} material={mats.woodWall} castShadow receiveShadow>
                <boxGeometry args={[2.8, 1.0, 0.85]} />
              </mesh>
              {/* Corner Posts */}
              {[-1.3, 1.3].map((px) =>
                [-0.75, 0.85].map((pz) => (
                  <mesh key={`${px}-${pz}`} position={[px, 1.35, pz]} material={mats.darkTimber} castShadow>
                    <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
                  </mesh>
                ))
              )}
              {/* Awning Canopy */}
              <mesh position={[0, 2.65, 0.05]} rotation={[0.16, 0, 0]} castShadow>
                <boxGeometry args={[3.15, 0.14, 2.15]} />
                <meshStandardMaterial color={s.color || 0xeab308} roughness={0.78} />
              </mesh>
              {/* Stall Lantern */}
              <mesh position={[1.28, 2.25, 0.88]} material={mats.windowGlow}>
                <sphereGeometry args={[0.14, 8, 8]} />
              </mesh>
              {/* Crates */}
              <mesh position={[-1.0, 0.3, -0.4]} material={mats.darkTimber} castShadow>
                <boxGeometry args={[0.58, 0.58, 0.58]} />
              </mesh>
            </group>
          );
        }

        if (s.type === 'gate') {
          return (
            <group key={s.id} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]}>
              <mesh position={[-1.65, 2.1, 0]} material={mats.stone} castShadow receiveShadow>
                <boxGeometry args={[1.15, 4.2, 1.15]} />
              </mesh>
              <mesh position={[1.65, 2.1, 0]} material={mats.stone} castShadow receiveShadow>
                <boxGeometry args={[1.15, 4.2, 1.15]} />
              </mesh>
              <mesh position={[0, 4.05, 0]} material={mats.darkTimber} castShadow>
                <boxGeometry args={[4.6, 0.72, 1.25]} />
              </mesh>
              <mesh position={[-1.65, 4.4, 0]} material={mats.windowGlow}>
                <sphereGeometry args={[0.2, 8, 8]} />
              </mesh>
              <mesh position={[1.65, 4.4, 0]} material={mats.windowGlow}>
                <sphereGeometry args={[0.2, 8, 8]} />
              </mesh>
            </group>
          );
        }

        if (s.type === 'bench') {
          return (
            <group key={s.id} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]}>
              <mesh position={[0, 0.42, 0]} material={mats.woodWall} castShadow>
                <boxGeometry args={[1.9, 0.12, 0.55]} />
              </mesh>
              <mesh position={[-0.75, 0.21, 0]} material={mats.darkTimber}>
                <boxGeometry args={[0.14, 0.42, 0.46]} />
              </mesh>
              <mesh position={[0.75, 0.21, 0]} material={mats.darkTimber}>
                <boxGeometry args={[0.14, 0.42, 0.46]} />
              </mesh>
            </group>
          );
        }

        // Campfire
        return (
          <group key={s.id} position={[s.x, s.y, s.z]}>
            <mesh position={[0, 0.08, 0]} material={mats.stone}>
              <torusGeometry args={[0.55, 0.14, 6, 10]} />
            </mesh>
            <mesh position={[0, 0.14, 0]} rotation={[0, 0.5, 1.3]} material={mats.darkTimber}>
              <cylinderGeometry args={[0.07, 0.07, 0.9, 6]} />
            </mesh>
            <mesh position={[0, 0.14, 0]} rotation={[0, -0.6, 1.3]} material={mats.darkTimber}>
              <cylinderGeometry args={[0.07, 0.07, 0.9, 6]} />
            </mesh>
            <mesh position={[0, 0.36, 0]} material={mats.flame}>
              <coneGeometry args={[0.22, 0.55, 6]} />
            </mesh>
          </group>
        );
      })}

      {/* Hunter Camp Tents & Campfires */}
      {HUNTER_CAMPS.map((c) => (
        <group key={c.id} position={[c.x, c.y, c.z]}>
          <mesh position={[0, 1.15, 0]} material={c.snow ? mats.tentSnow : mats.tentCanvas} castShadow>
            <coneGeometry args={[2.1, 2.35, 6, 1, true]} />
          </mesh>
          <group position={[c.side * -2.6, 0, 1.5]}>
            <mesh position={[0, 0.08, 0]} material={mats.stone}>
              <torusGeometry args={[0.48, 0.12, 6, 8]} />
            </mesh>
            <mesh position={[0, 0.3, 0]} material={mats.flame}>
              <coneGeometry args={[0.18, 0.45, 6]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

export default function NPCManager({ simRef, damagePlayer, syncHud, notify }) {
  const { camera } = useThree();
  const arrowGroupRef = useRef();
  const lootGroupRef = useRef();
  const lodInstRef = useRef();

  const assets = useMemo(() => getSharedNPCAssets(), []);

  // Stable list of NPC state objects
  const npcs = useMemo(() => buildInitialNPCs(), []);

  const arrowPool = useMemo(() => {
    const shaftGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6);
    shaftGeo.rotateX(Math.PI / 2);
    const headGeo = new THREE.ConeGeometry(0.048, 0.16, 6);
    headGeo.rotateX(Math.PI / 2);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0x991b1b, emissiveIntensity: 0.5 });

    const arr = [];
    for (let i = 0; i < ARROW_POOL_SIZE; i++) {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.z = 0.46;
      grp.add(shaft, head);
      grp.visible = false;
      arr.push({
        group: grp,
        active: false,
        vel: new THREE.Vector3(),
        life: 0,
        targetIsPlayer: false,
        shooterId: '',
      });
    }
    return arr;
  }, []);

  const lootPool = useMemo(() => {
    const chestGeo = new THREE.BoxGeometry(0.45, 0.34, 0.34);
    const chestMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.55,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
    });
    const bandGeo = new THREE.BoxGeometry(0.47, 0.08, 0.36);
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 });

    const arr = [];
    for (let i = 0; i < LOOT_POOL_SIZE; i++) {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(chestGeo, chestMat), new THREE.Mesh(bandGeo, bandMat));
      grp.visible = false;
      arr.push({
        group: grp,
        active: false,
        x: 0,
        y: 0,
        z: 0,
        life: 0,
        gold: 0,
        arrows: 0,
        itemId: null,
      });
    }
    return arr;
  }, []);

  // Pre-allocated scratch math objects (zero allocations inside useFrame)
  const scratch = useMemo(() => ({
    frustum: new THREE.Frustum(),
    projMat: new THREE.Matrix4(),
    sphere: new THREE.Sphere(),
    steer: { x: 0, z: 0 },
    dummy: new THREE.Object3D(),
    colVillager: new THREE.Color(0x22c55e),
    colGuard: new THREE.Color(0x3b82f6),
    colMerchant: new THREE.Color(0xfacc15),
    colHunter: new THREE.Color(0xef4444),
    lookTarget: new THREE.Vector3(),
  }), []);

  const playerFootAccRef = useRef(0);
  const nightRef = useRef(0);

  // Register buildings, NPCs, damageNPC, and resetNPCs on simRef
  useEffect(() => {
    const sim = simRef.current;
    sim.npcs = npcs;

    const colliders = [];
    for (let i = 0; i < SETTLEMENT_STRUCTURES.length; i++) {
      const s = SETTLEMENT_STRUCTURES[i];
      if (s.type === 'house') {
        colliders.push({ x: s.x, z: s.z, shape: 'obb', yaw: s.yaw, halfW: 2.05, halfD: 1.85 });
      } else if (s.type === 'stall') {
        colliders.push({ x: s.x, z: s.z, shape: 'obb', yaw: s.yaw, halfW: 1.55, halfD: 1.05 });
      } else if (s.type === 'gate') {
        const cos = Math.cos(s.yaw);
        const sin = Math.sin(s.yaw);
        colliders.push({ x: s.x - cos * 1.65, z: s.z + sin * 1.65, shape: 'circle', radius: 0.72 });
        colliders.push({ x: s.x + cos * 1.65, z: s.z - sin * 1.65, shape: 'circle', radius: 0.72 });
      } else if (s.type === 'campfire') {
        colliders.push({ x: s.x, z: s.z, shape: 'circle', radius: 0.75 });
      } else if (s.type === 'bench') {
        colliders.push({ x: s.x, z: s.z, shape: 'obb', yaw: s.yaw, halfW: 0.95, halfD: 0.32 });
      }
    }
    for (let i = 0; i < HUNTER_CAMPS.length; i++) {
      const c = HUNTER_CAMPS[i];
      colliders.push({ x: c.x, z: c.z, shape: 'circle', radius: 1.9 });
    }
    sim.buildingColliders = colliders;

    const spawnLootDrop = (x, y, z) => {
      for (let i = 0; i < lootPool.length; i++) {
        const slot = lootPool[i];
        if (!slot.active) {
          slot.active = true;
          slot.x = x;
          slot.y = y + 0.25;
          slot.z = z;
          slot.life = 55;
          slot.gold = 18 + Math.floor(Math.random() * 22);
          slot.arrows = 4 + Math.floor(Math.random() * 5);
          slot.itemId = null;
          const r = Math.random();
          let acc = 0;
          for (let li = 0; li < LOOT_TABLE.length; li++) {
            acc += LOOT_TABLE[li].chance;
            if (r <= acc) {
              slot.itemId = LOOT_TABLE[li].id;
              break;
            }
          }
          slot.group.position.set(slot.x, slot.y, slot.z);
          slot.group.visible = true;
          return;
        }
      }
    };

    sim.damageNPC = (npc, dmg = 25, attackerType = 'player') => {
      if (!npc || !npc.alive) return;
      npc.hp -= dmg;
      npc.hitFlash = 0.25;
      if (npc.role === 'hunter') npc.aggro = true;
      soundEngine.playArrowHit();
      sim.emitExplosion?.(npc.x, npc.y + 1.0, npc.z, 12, 0.35);

      if (npc.hp <= 0) {
        npc.hp = 0;
        npc.alive = false;
        npc.speed = 0;
        if (npc.role === 'hunter') {
          npc.deathFadeTimer = 2.6;
          npc.respawnTimer = 28.0;
          sim.emitExplosion?.(npc.x, npc.y + 0.9, npc.z, 26, 0.6);
          spawnLootDrop(npc.x, npc.y, npc.z);
          if (attackerType === 'player') {
            sim.stats.score += 120;
            notify?.(`Defeated ${npc.name}! Loot dropped (+120 Score)`);
          } else {
            notify?.(`Guard defeated ${npc.name}!`);
          }
          syncHud?.();
        } else {
          // Non-hunter respawn safeguard
          npc.respawnTimer = 20.0;
        }
      }
    };

    sim.resetNPCs = () => {
      const fresh = buildInitialNPCs();
      for (let i = 0; i < npcs.length; i++) {
        Object.assign(npcs[i], fresh[i], { updateVisual: npcs[i].updateVisual });
      }
      for (let i = 0; i < arrowPool.length; i++) {
        arrowPool[i].active = false;
        arrowPool[i].group.visible = false;
      }
      for (let i = 0; i < lootPool.length; i++) {
        lootPool[i].active = false;
        lootPool[i].group.visible = false;
      }
    };

    // Attach pooled arrows & loot meshes
    const ap = arrowGroupRef.current;
    const lp = lootGroupRef.current;
    arrowPool.forEach((a) => ap?.add(a.group));
    lootPool.forEach((l) => lp?.add(l.group));

    return () => {
      arrowPool.forEach((a) => ap?.remove(a.group));
      lootPool.forEach((l) => lp?.remove(l.group));
      sim.npcs = [];
      sim.buildingColliders = [];
    };
  }, [simRef, npcs, arrowPool, lootPool, notify, syncHud]);

  const fireHunterArrow = (hunter, targetObj, targetIsPlayer) => {
    for (let i = 0; i < arrowPool.length; i++) {
      const a = arrowPool[i];
      if (!a.active) {
        const sx = hunter.x;
        const sy = hunter.y + 1.28;
        const sz = hunter.z;
        const dx = targetObj.x - sx;
        const dz = targetObj.z - sz;
        const dist = Math.hypot(dx, dz) || 1;
        const flightTime = dist / 26.0;
        const ty = (targetObj.y || 0) + 1.05;
        const vy = (ty - sy) / flightTime + 0.5 * 9.8 * flightTime;

        a.active = true;
        a.life = 2.8;
        a.targetIsPlayer = targetIsPlayer;
        a.shooterId = hunter.id;
        a.group.position.set(sx, sy, sz);
        a.vel.set((dx / dist) * 26.0, vy, (dz / dist) * 26.0);
        scratch.lookTarget.copy(a.group.position).add(a.vel);
        a.group.lookAt(scratch.lookTarget);
        a.group.visible = true;

        if (dist < 28) soundEngine.playBowShoot();
        return;
      }
    }
  };

  const guardDamageTarget = (guard, target, targetType) => {
    const sim = simRef.current;
    if (targetType === 'hunter') {
      sim.damageNPC?.(target, guard.attackDamage || 18, 'guard');
    } else if (targetType === 'beast') {
      sim.damageBeast?.(target, 1);
    }
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;

    const t = sim.totalTime;
    const activeTarget = getActiveTarget(sim);
    const nightFactor = TOD_PRESETS[sim.todIndex]?.nightFactor || 0;
    nightRef.current = nightFactor;

    // Player footstep sound effects when on foot
    if (
      sim.started &&
      sim.controlMode === CONTROL_MODES.ON_FOOT &&
      sim.player.isMoving &&
      sim.player.isGrounded
    ) {
      const stepInterval = sim.player.isSprinting ? 0.28 : 0.42;
      playerFootAccRef.current += dt;
      if (playerFootAccRef.current >= stepInterval) {
        playerFootAccRef.current = 0;
        const snow = getSnowFactor(sim.player.z) > 0.5;
        soundEngine.playFootstep(sim.player.isSprinting ? 0.085 : 0.055, snow);
      }
    }

    // Update camera frustum for culling
    camera.updateMatrixWorld();
    scratch.projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    scratch.frustum.setFromProjectionMatrix(scratch.projMat);

    const lodMesh = lodInstRef.current;
    let lodWriteIdx = 0;

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (npc.hitFlash > 0) npc.hitFlash = Math.max(0, npc.hitFlash - dt);
      if (npc.deathFadeTimer > 0) npc.deathFadeTimer = Math.max(0, npc.deathFadeTimer - dt);

      const dist = computeNPCLOD(npc, activeTarget, scratch.frustum, scratch.sphere);

      if (!npc.dormant) {
        if (npc.role === 'villager') {
          updateVillagerAI(npc, dt, sim, npcs, nightFactor, scratch.steer, dist);
        } else if (npc.role === 'guard') {
          updateGuardAI(npc, dt, sim, npcs, nightFactor, scratch.steer, dist, guardDamageTarget);
        } else if (npc.role === 'merchant') {
          updateMerchantAI(npc, dt, sim, nightFactor, dist);
        } else if (npc.role === 'hunter') {
          updateHunterAI(npc, dt, sim, npcs, nightFactor, scratch.steer, dist, fireHunterArrow);
        }
      }

      // Update LOD 0 articulated mesh
      if (npc.updateVisual) {
        npc.updateVisual(dt, t, nightFactor, dist);
      }

      // Update LOD 1 instanced proxy mesh (single draw call for distant NPCs!)
      if (lodMesh && npc.alive && !npc.dormant && npc.lod === 1 && npc.inFrustum && lodWriteIdx < 64) {
        scratch.dummy.position.set(npc.x, npc.y, npc.z);
        scratch.dummy.rotation.set(0, npc.yaw, 0);
        scratch.dummy.scale.set(1, 1, 1);
        scratch.dummy.updateMatrix();
        lodMesh.setMatrixAt(lodWriteIdx, scratch.dummy.matrix);
        const col =
          npc.role === 'villager'
            ? scratch.colVillager
            : npc.role === 'guard'
              ? scratch.colGuard
              : npc.role === 'merchant'
                ? scratch.colMerchant
                : scratch.colHunter;
        lodMesh.setColorAt(lodWriteIdx, col);
        lodWriteIdx++;
      }
    }

    if (lodMesh) {
      lodMesh.count = lodWriteIdx;
      lodMesh.instanceMatrix.needsUpdate = true;
      if (lodMesh.instanceColor) lodMesh.instanceColor.needsUpdate = true;
    }

    // Update Pooled Hunter Arrows
    for (let i = 0; i < arrowPool.length; i++) {
      const a = arrowPool[i];
      if (!a.active) continue;
      a.life -= dt;
      a.vel.y -= 9.8 * dt;
      a.group.position.addScaledVector(a.vel, dt);
      scratch.lookTarget.copy(a.group.position).add(a.vel);
      a.group.lookAt(scratch.lookTarget);

      let hit = false;

      // Hit Player
      if (sim.started && !sim.stats.isGameOver && !sim.stats.isDying) {
        const pdx = a.group.position.x - sim.player.x;
        const pdy = a.group.position.y - (sim.player.y + 1.0);
        const pdz = a.group.position.z - sim.player.z;
        if (pdx * pdx + pdy * pdy + pdz * pdz < 0.72 * 0.72) {
          damagePlayer?.(12, 'Hunter Arrow');
          hit = true;
        }
      }

      // Hit Guards
      if (!hit) {
        for (let g = 0; g < npcs.length; g++) {
          const gn = npcs[g];
          if (gn.role !== 'guard' || !gn.alive || gn.dormant) continue;
          const gdx = a.group.position.x - gn.x;
          const gdy = a.group.position.y - (gn.y + 1.0);
          const gdz = a.group.position.z - gn.z;
          if (gdx * gdx + gdy * gdy + gdz * gdz < 0.72 * 0.72) {
            sim.damageNPC?.(gn, 12, 'hunter');
            hit = true;
            break;
          }
        }
      }

      const gy = getGroundHeight(a.group.position.x, a.group.position.z);
      if (hit || a.group.position.y <= gy || a.life <= 0) {
        a.active = false;
        a.group.visible = false;
      }
    }

    // Update Pooled Loot Drops
    for (let i = 0; i < lootPool.length; i++) {
      const l = lootPool[i];
      if (!l.active) continue;
      l.life -= dt;
      l.group.rotation.y += dt * 1.8;
      l.group.position.y = l.y + Math.sin(t * 3.0 + i) * 0.09;

      const dx = sim.player.x - l.x;
      const dz = sim.player.z - l.z;
      if (sim.controlMode === CONTROL_MODES.ON_FOOT && dx * dx + dz * dz < 2.3 * 2.3) {
        sim.stats.gold = (sim.stats.gold || 0) + l.gold;
        sim.stats.quiverArrows = Math.min(99, (sim.stats.quiverArrows || 0) + l.arrows);
        let msg = `Looted +${l.gold} Gold & +${l.arrows} Arrows`;
        if (l.itemId) {
          sim.stats.inventory = sim.stats.inventory || {};
          sim.stats.inventory[l.itemId] = (sim.stats.inventory[l.itemId] || 0) + 1;
          const found = LOOT_TABLE.find((tItem) => tItem.id === l.itemId);
          if (found) msg += ` & ${found.label}!`;
        }
        soundEngine.playCoin();
        notify?.(msg);
        syncHud?.();
        l.active = false;
        l.group.visible = false;
        continue;
      }

      if (l.life <= 0) {
        l.active = false;
        l.group.visible = false;
      }
    }
  });

  return (
    <group>
      <SettlementLandmarks nightRef={nightRef} />

      {/* Instanced LOD 1 Proxy Mesh for distant NPCs */}
      <instancedMesh
        ref={lodInstRef}
        args={[assets.lodBodyGeo, assets.mats.lodMat, 64]}
        frustumCulled={false}
        castShadow
      />

      {/* Articulated LOD 0 Pooled NPCs */}
      {npcs.map((npc) => {
        if (npc.role === 'villager') return <Villager key={npc.id} npc={npc} />;
        if (npc.role === 'guard') return <Guard key={npc.id} npc={npc} />;
        if (npc.role === 'merchant') return <Merchant key={npc.id} npc={npc} />;
        return <Hunter key={npc.id} npc={npc} />;
      })}

      {/* Pooled Projectiles & Loot Drops */}
      <group ref={arrowGroupRef} />
      <group ref={lootGroupRef} />
    </group>
  );
}
