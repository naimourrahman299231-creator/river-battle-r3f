import * as THREE from 'three';
import {
  CONTROL_MODES,
  DOCK_MAX_X,
  DOCK_MIN_X,
  DOCK_Z,
  getGroundHeight,
  isOnBridge,
  isOnDock,
  isWalkable,
  resolveLandCollisions,
  riverCenterX,
  riverHalfWidth,
} from '../utils/worldMath.js';
import { soundEngine } from '../utils/audio.js';

export function shortestAngleDiff(a, b) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// Allocation-free steering helper to avoid water, trees, buildings, and other NPCs
export function steerAroundObstacles(npc, dirX, dirZ, sim, allNPCs, outVec) {
  let sx = dirX;
  let sz = dirZ;

  // 1. Riverbank repulsion (keep NPCs away from water edge unless on bridge/dock)
  const lookX = npc.x + dirX * 2.4;
  const lookZ = npc.z + dirZ * 2.4;
  if (!isOnBridge(lookX, lookZ) && !isOnDock(lookX, lookZ)) {
    const cx = riverCenterX(lookZ);
    const hw = riverHalfWidth(lookZ);
    const bankDist = Math.abs(lookX - cx) - hw;
    if (bankDist < 1.35) {
      const pushSide = lookX >= cx ? 1 : -1;
      sx += pushSide * 1.45;
    }
  }

  // 2. Tree / Rock colliders look-ahead repulsion
  const colliders = sim?.landColliders;
  if (colliders) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = npc.x - c.x;
      const dz = npc.z - c.z;
      const dSq = dx * dx + dz * dz;
      const avoidR = c.radius + 1.4;
      if (dSq < avoidR * avoidR && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const w = (avoidR - d) / avoidR;
        sx += (dx / d) * w * 1.8;
        sz += (dz / d) * w * 1.8;
      }
    }
  }

  // 3. Building colliders repulsion
  const buildings = sim?.buildingColliders;
  if (buildings) {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const dx = npc.x - b.x;
      const dz = npc.z - b.z;
      const dSq = dx * dx + dz * dz;
      const avoidR = (b.radius || Math.max(b.halfW || 2, b.halfD || 2)) + 1.6;
      if (dSq < avoidR * avoidR && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const w = (avoidR - d) / avoidR;
        sx += (dx / d) * w * 2.2;
        sz += (dz / d) * w * 2.2;
      }
    }
  }

  // 4. Soft separation from nearby NPCs & player
  if (allNPCs) {
    for (let i = 0; i < allNPCs.length; i++) {
      const other = allNPCs[i];
      if (other === npc || !other.alive || other.dormant) continue;
      const dx = npc.x - other.x;
      const dz = npc.z - other.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < 1.35 * 1.35 && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const w = (1.35 - d) / 1.35;
        sx += (dx / d) * w * 1.1;
        sz += (dz / d) * w * 1.1;
      }
    }
  }

  const len = Math.hypot(sx, sz) || 1;
  outVec.x = sx / len;
  outVec.z = sz / len;
}

export function moveNPC(npc, dirX, dirZ, speed, dt, sim, turnRate = 9) {
  let nx = npc.x + dirX * speed * dt;
  let nz = npc.z + dirZ * speed * dt;

  [nx, nz] = resolveLandCollisions(nx, nz, 0.36, sim, { playerY: npc.y });

  // Soft separation from player
  const pdx = nx - sim.player.x;
  const pdz = nz - sim.player.z;
  const pDistSq = pdx * pdx + pdz * pdz;
  if (pDistSq < 0.78 * 0.78 && pDistSq > 0.0001) {
    const pd = Math.sqrt(pDistSq);
    const push = 0.78 - pd;
    nx += (pdx / pd) * push;
    nz += (pdz / pd) * push;
  }

  if (isWalkable(nx, nz)) {
    npc.x = nx;
    npc.z = nz;
  } else if (isWalkable(nx, npc.z)) {
    npc.x = nx;
  } else if (isWalkable(npc.x, nz)) {
    npc.z = nz;
  } else {
    // Pick a fresh angle away from blockage
    npc.stuckTimer += dt;
  }

  npc.y = getGroundHeight(npc.x, npc.z);
  const targetYaw = Math.atan2(-dirX, -dirZ);
  npc.yaw += shortestAngleDiff(npc.yaw, targetYaw) * (1 - Math.exp(-dt * turnRate));
  npc.speed = speed;
  npc.walkPhase += dt * (speed * 2.35 + 1.2);
}

function pickRandomWaypoint(npc) {
  const base = npc.spawnPos;
  const r = npc.wanderRadius || 10;
  for (let tries = 0; tries < 8; tries++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 2.5 + Math.random() * r;
    const wx = base.x + Math.cos(ang) * dist;
    const wz = base.z + Math.sin(ang) * dist;
    if (isWalkable(wx, wz)) {
      npc.targetX = wx;
      npc.targetZ = wz;
      return;
    }
  }
  npc.targetX = base.x;
  npc.targetZ = base.z;
}

export function updateVillagerAI(npc, dt, sim, allNPCs, nightFactor, steerTmp, distToPlayer) {
  if (!npc.alive) return;

  const isNight = nightFactor > 0.6;

  // At night, villagers walk back home and rest
  if (isNight) {
    const dx = npc.homePos.x - npc.x;
    const dz = npc.homePos.z - npc.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1.35) {
      npc.state = 'WALK_HOME';
      steerAroundObstacles(npc, dx / dist, dz / dist, sim, allNPCs, steerTmp);
      moveNPC(npc, steerTmp.x, steerTmp.z, 2.55, dt, sim);
    } else {
      npc.state = 'REST_HOME';
      npc.speed = 0;
    }
    return;
  }

  // Daytime autonomous loop
  npc.stateTimer -= dt;
  if (npc.talkCooldown > 0) npc.talkCooldown -= dt;

  if (npc.state === 'IDLE_LOOK' || npc.state === 'SIT' || npc.state === 'TALK') {
    npc.speed = 0;
    if (npc.state === 'TALK' && npc.talkPartner) {
      const dx = npc.talkPartner.x - npc.x;
      const dz = npc.talkPartner.z - npc.z;
      const targetYaw = Math.atan2(-dx, -dz);
      npc.yaw += shortestAngleDiff(npc.yaw, targetYaw) * (1 - Math.exp(-dt * 8));
    }
    if (npc.stateTimer <= 0) {
      npc.talkPartner = null;
      pickRandomWaypoint(npc);
      npc.state = 'WALK';
      npc.stateTimer = 5 + Math.random() * 6;
      npc.stuckTimer = 0;
    }
    return;
  }

  // Check if near another idle/walking villager to chat
  if (npc.talkCooldown <= 0 && allNPCs) {
    for (let i = 0; i < allNPCs.length; i++) {
      const other = allNPCs[i];
      if (
        other === npc ||
        other.role !== 'villager' ||
        !other.alive ||
        other.dormant ||
        other.state === 'TALK' ||
        other.state === 'REST_HOME' ||
        other.talkCooldown > 0
      ) {
        continue;
      }
      const d = Math.hypot(other.x - npc.x, other.z - npc.z);
      if (d < 2.9 && Math.random() < 0.08) {
        npc.state = 'TALK';
        npc.stateTimer = 3.2 + Math.random() * 2.5;
        npc.talkCooldown = 14 + Math.random() * 8;
        npc.talkPartner = other;

        other.state = 'TALK';
        other.stateTimer = npc.stateTimer;
        other.talkCooldown = 14 + Math.random() * 8;
        other.talkPartner = npc;

        if (distToPlayer < 17) {
          soundEngine.playNPCTalk(0.9 + Math.random() * 0.25, Math.max(0.015, 0.065 * (1 - distToPlayer / 18)));
        }
        return;
      }
    }
  }

  // Walk toward random waypoint
  const dx = npc.targetX - npc.x;
  const dz = npc.targetZ - npc.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 1.1 || npc.stateTimer <= 0 || npc.stuckTimer > 1.6) {
    npc.stuckTimer = 0;
    const roll = Math.random();
    if (roll < (npc.sitBias || 0.25)) {
      npc.state = 'SIT';
      npc.stateTimer = 4.0 + Math.random() * 4.5;
    } else if (roll < 0.65) {
      npc.state = 'IDLE_LOOK';
      npc.stateTimer = 2.2 + Math.random() * 3.0;
    } else {
      pickRandomWaypoint(npc);
      npc.state = 'WALK';
      npc.stateTimer = 5.5 + Math.random() * 5.0;
    }
    return;
  }

  steerAroundObstacles(npc, dx / dist, dz / dist, sim, allNPCs, steerTmp);
  moveNPC(npc, steerTmp.x, steerTmp.z, 1.75 + (npc.speedBias || 0), dt, sim);
}

export function updateGuardAI(npc, dt, sim, allNPCs, _nightFactor, steerTmp, distToPlayer, onDamageTarget) {
  if (!npc.alive) return;

  if (npc.attackCooldown > 0) npc.attackCooldown -= dt;
  if (npc.alertTimer > 0) npc.alertTimer -= dt;

  // Scan for hostile targets: Hunters & wild Beasts within guard radius
  let bestThreat = null;
  let bestThreatType = null;
  let bestDist = 26.0;

  if (allNPCs) {
    for (let i = 0; i < allNPCs.length; i++) {
      const other = allNPCs[i];
      if (other.role !== 'hunter' || !other.alive || other.dormant) continue;
      const d = Math.hypot(other.x - npc.x, other.z - npc.z);
      if (d < bestDist) {
        bestDist = d;
        bestThreat = other;
        bestThreatType = 'hunter';
      }
    }
  }

  const beasts = sim.beasts || [];
  for (let i = 0; i < beasts.length; i++) {
    const b = beasts[i];
    if (!b.alive) continue;
    const d = Math.hypot(b.x - npc.x, b.z - npc.z);
    if (d < bestDist) {
      bestDist = d;
      bestThreat = b;
      bestThreatType = 'beast';
    }
  }

  const anchor = npc.patrolPoints[npc.patrolIdx] || npc.spawnPos;
  const distFromPost = Math.hypot(npc.x - anchor.x, npc.z - anchor.z);

  if (bestThreat && distFromPost < 42.0) {
    if (!npc.weaponDrawn) {
      npc.weaponDrawn = true;
      if (distToPlayer < 24) soundEngine.playWeaponDraw();
    }
    npc.state = 'COMBAT';
    const dx = bestThreat.x - npc.x;
    const dz = bestThreat.z - npc.z;
    const d = Math.hypot(dx, dz) || 1;

    if (d > 2.1) {
      steerAroundObstacles(npc, dx / d, dz / d, sim, allNPCs, steerTmp);
      moveNPC(npc, steerTmp.x, steerTmp.z, 4.6, dt, sim, 12);
    } else {
      npc.speed = 0;
      const targetYaw = Math.atan2(-dx, -dz);
      npc.yaw += shortestAngleDiff(npc.yaw, targetYaw) * (1 - Math.exp(-dt * 14));
      if (npc.attackCooldown <= 0) {
        npc.attackCooldown = 1.05;
        npc.attackSwingTimer = 0.36;
        if (distToPlayer < 24) soundEngine.playSwordSlash();
        onDamageTarget(npc, bestThreat, bestThreatType);
      }
    }
    return;
  }

  // No threat — sheathe weapon & resume patrol
  npc.weaponDrawn = false;
  if (npc.state === 'IDLE') {
    npc.speed = 0;
    npc.stateTimer -= dt;
    if (npc.stateTimer <= 0) {
      npc.patrolIdx = (npc.patrolIdx + 1) % npc.patrolPoints.length;
      npc.state = 'PATROL';
    }
    return;
  }

  npc.state = 'PATROL';
  const targetPt = npc.patrolPoints[npc.patrolIdx] || npc.spawnPos;
  const dx = targetPt.x - npc.x;
  const dz = targetPt.z - npc.z;
  const d = Math.hypot(dx, dz);

  if (d < 1.15) {
    npc.state = 'IDLE';
    npc.stateTimer = 2.0 + Math.random() * 2.2;
    npc.speed = 0;
    return;
  }

  steerAroundObstacles(npc, dx / d, dz / d, sim, allNPCs, steerTmp);
  moveNPC(npc, steerTmp.x, steerTmp.z, 2.35, dt, sim, 9);
}

export function updateMerchantAI(npc, dt, sim, nightFactor, distToPlayer) {
  if (!npc.alive) return;
  const isNight = nightFactor > 0.6;

  if (isNight) {
    npc.state = 'CLOSED';
    const dx = npc.homePos.x - npc.x;
    const dz = npc.homePos.z - npc.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.5) {
      moveNPC(npc, dx / d, dz / d, 1.6, dt, sim);
    } else {
      npc.speed = 0;
    }
    return;
  }

  const dx = npc.spawnPos.x - npc.x;
  const dz = npc.spawnPos.z - npc.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.6) {
    npc.state = 'WALK';
    moveNPC(npc, dx / d, dz / d, 1.8, dt, sim);
    return;
  }

  npc.speed = 0;
  npc.state = distToPlayer < 8.5 ? 'MARKET_GREET' : 'MARKET_IDLE';

  if (distToPlayer < 7.5 && sim.controlMode === CONTROL_MODES.ON_FOOT) {
    const pdx = sim.player.x - npc.x;
    const pdz = sim.player.z - npc.z;
    const targetYaw = Math.atan2(-pdx, -pdz);
    npc.yaw += shortestAngleDiff(npc.yaw, targetYaw) * (1 - Math.exp(-dt * 8));
  } else {
    npc.yaw += shortestAngleDiff(npc.yaw, npc.facingYaw || 0) * (1 - Math.exp(-dt * 6));
  }
}

export function updateHunterAI(npc, dt, sim, allNPCs, nightFactor, steerTmp, distToPlayer, onFireArrow) {
  if (!npc.alive) {
    npc.respawnTimer -= dt;
    if (npc.respawnTimer <= 0 && distToPlayer > 72) {
      npc.alive = true;
      npc.hp = npc.maxHpPoints;
      npc.x = npc.spawnPos.x;
      npc.z = npc.spawnPos.z;
      npc.y = getGroundHeight(npc.x, npc.z);
      npc.state = 'PATROL';
      npc.aggro = false;
    }
    return;
  }

  if (npc.attackCooldown > 0) npc.attackCooldown -= dt;
  if (npc.bowDrawTimer > 0) npc.bowDrawTimer -= dt;

  // Night makes hunters more active: wider vision, faster movement & faster shots
  const nightBonus = nightFactor > 0.5 ? 1.0 : 0.0;
  const visionDist = 27.0 + nightBonus * 10.0;
  const patrolSpeed = 2.0 + nightBonus * 0.65;
  const chaseSpeed = 4.3 + nightBonus * 0.7;
  const shotCadence = nightBonus > 0 ? 1.45 : 1.95;

  const playerAttackable =
    sim.started &&
    !sim.stats.isGameOver &&
    !sim.stats.isDying &&
    !isOnDock(sim.player.x, sim.player.z) &&
    (sim.controlMode === CONTROL_MODES.ON_FOOT || distToPlayer < 16);

  // Check if a guard is fighting closer than player
  let targetObj = null;
  let targetIsPlayer = false;

  if (playerAttackable && (distToPlayer <= visionDist || (npc.aggro && distToPlayer <= 42))) {
    targetObj = sim.player;
    targetIsPlayer = true;
    npc.aggro = true;
  } else {
    // Check nearby guard
    let nearestGuard = null;
    let gDist = 18.0;
    if (allNPCs) {
      for (let i = 0; i < allNPCs.length; i++) {
        const g = allNPCs[i];
        if (g.role !== 'guard' || !g.alive || g.dormant) continue;
        const d = Math.hypot(g.x - npc.x, g.z - npc.z);
        if (d < gDist) {
          gDist = d;
          nearestGuard = g;
        }
      }
    }
    if (nearestGuard) {
      targetObj = nearestGuard;
    } else {
      npc.aggro = false;
    }
  }

  if (targetObj) {
    const dx = targetObj.x - npc.x;
    const dz = targetObj.z - npc.z;
    const d = Math.hypot(dx, dz) || 1;

    if (d > 17.5) {
      npc.state = 'CHASE';
      steerAroundObstacles(npc, dx / d, dz / d, sim, allNPCs, steerTmp);
      moveNPC(npc, steerTmp.x, steerTmp.z, chaseSpeed, dt, sim, 11);
    } else if (d < 8.5) {
      // Backpedal slightly while aiming
      npc.state = 'AIM_BOW';
      steerAroundObstacles(npc, -dx / d, -dz / d, sim, allNPCs, steerTmp);
      moveNPC(npc, steerTmp.x, steerTmp.z, 2.2, dt, sim, 11);
    } else {
      npc.state = 'AIM_BOW';
      npc.speed = 0;
    }

    const aimYaw = Math.atan2(-dx, -dz);
    npc.yaw += shortestAngleDiff(npc.yaw, aimYaw) * (1 - Math.exp(-dt * 12));

    if (d <= 26.0 && npc.attackCooldown <= 0) {
      npc.attackCooldown = shotCadence + Math.random() * 0.45;
      npc.bowDrawTimer = 0.45;
      onFireArrow(npc, targetObj, targetIsPlayer);
    }
    return;
  }

  // Patrol around hunter camp
  npc.state = 'PATROL';
  npc.stateTimer -= dt;
  const dx = npc.targetX - npc.x;
  const dz = npc.targetZ - npc.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 1.2 || npc.stateTimer <= 0) {
    const ang = Math.random() * Math.PI * 2;
    const r = 3.5 + Math.random() * (npc.patrolRadius || 10);
    const wx = npc.homePos.x + Math.cos(ang) * r;
    const wz = npc.homePos.z + Math.sin(ang) * r;
    npc.targetX = isWalkable(wx, wz) ? wx : npc.homePos.x;
    npc.targetZ = isWalkable(wx, wz) ? wz : npc.homePos.z;
    npc.stateTimer = 4.5 + Math.random() * 4.0;
  } else {
    steerAroundObstacles(npc, dx / dist, dz / dist, sim, allNPCs, steerTmp);
    moveNPC(npc, steerTmp.x, steerTmp.z, patrolSpeed, dt, sim, 8);
  }
}

// Compute LOD tier: 0 = full articulated (<46m), 1 = instanced proxy (46..102m), 2 = despawned/dormant (>102m)
export function computeNPCLOD(npc, activeTarget, frustum, sphereTmp) {
  const dx = npc.x - activeTarget.x;
  const dz = npc.z - activeTarget.z;
  const distSq = dx * dx + dz * dz;
  const dist = Math.sqrt(distSq);

  if (dist > 106) {
    npc.dormant = true;
    npc.lod = 2;
    npc.inFrustum = false;
    return dist;
  }

  npc.dormant = false;
  sphereTmp.center.set(npc.x, npc.y + 1.0, npc.z);
  sphereTmp.radius = 2.0;
  npc.inFrustum = frustum ? frustum.intersectsSphere(sphereTmp) : true;
  npc.lod = dist <= 46 ? 0 : 1;
  return dist;
}

// Helper hook returning shared AI constants / refs if needed by individual components
export function useNPCAI() {
  return {
    shortestAngleDiff,
    steerAroundObstacles,
    moveNPC,
    updateVillagerAI,
    updateGuardAI,
    updateMerchantAI,
    updateHunterAI,
    computeNPCLOD,
  };
}
