import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONTROL_MODES, getActiveTarget, riverCenterX } from '../utils/worldMath.js';
import { createSoftParticleTexture } from '../utils/textures.js';
import { soundEngine } from '../utils/audio.js';

const FX_MAX = 520;

const DRAGON_THEMES = [
  { body: 0xb91c1c, wing: 0xf97316, eye: 0xfef08a },
  { body: 0x0f766e, wing: 0x2dd4bf, eye: 0xfde047 },
  { body: 0x4c1d95, wing: 0xc084fc, eye: 0xfb7185 },
  { body: 0xb45309, wing: 0xfbbf24, eye: 0xfffbeb },
];

function createDragonMesh(theme) {
  const grp = new THREE.Group();
  const scaleMat = new THREE.MeshStandardMaterial({
    color: theme.body,
    roughness: 0.45,
    metalness: 0.22,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: theme.wing,
    emissive: theme.wing,
    emissiveIntensity: 0.25,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: theme.eye });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 3.6), scaleMat);
  torso.castShadow = true;
  grp.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 1.9, 8), scaleMat);
  neck.rotation.x = Math.PI * 0.34;
  neck.position.set(0, 0.65, 2.25);
  grp.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 1.35), scaleMat);
  head.position.set(0, 1.25, 3.15);
  head.castShadow = true;
  grp.add(head);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 1.15), scaleMat);
  jaw.position.set(0, 0.78, 3.22);
  grp.add(jaw);

  const hornGeo = new THREE.ConeGeometry(0.14, 0.95, 6);
  const hornL = new THREE.Mesh(hornGeo, hornMat);
  hornL.rotation.x = -Math.PI * 0.32;
  hornL.position.set(-0.34, 1.78, 2.7);
  const hornR = new THREE.Mesh(hornGeo, hornMat);
  hornR.rotation.x = -Math.PI * 0.32;
  hornR.position.set(0.34, 1.78, 2.7);
  grp.add(hornL, hornR);

  const eyeGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.42, 1.36, 3.45);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.42, 1.36, 3.45);
  grp.add(eyeL, eyeR);

  const tailSegments = [];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.ConeGeometry(0.55 - i * 0.11, 1.35, 6),
      scaleMat
    );
    seg.rotation.x = -Math.PI / 2;
    seg.position.set(0, -0.05, -2.1 - i * 1.05);
    grp.add(seg);
    tailSegments.push(seg);
  }

  function buildWing(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.7, 0.45, 0.35);

    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.6, 6), scaleMat);
    spar.rotation.z = (-sideSign * Math.PI) / 2;
    spar.position.set(sideSign * 2.3, 0, 0.25);
    pivot.add(spar);

    const innerMem = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.3), wingMat);
    innerMem.rotation.x = -Math.PI / 2;
    innerMem.position.set(sideSign * 1.45, 0, -0.65);
    innerMem.castShadow = true;
    pivot.add(innerMem);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(sideSign * 2.8, 0, 0);
    const outerMem = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.85), wingMat);
    outerMem.rotation.x = -Math.PI / 2;
    outerMem.position.set(sideSign * 1.25, 0, -0.55);
    outerMem.castShadow = true;
    outerPivot.add(outerMem);

    pivot.add(outerPivot);
    grp.add(pivot);
    return { pivot, outerPivot };
  }

  const wingL = buildWing(-1);
  const wingR = buildWing(1);

  return { group: grp, wingL, wingR, jaw, tailSegments };
}

export default function Dragons({ simRef, damageBoat, syncHud, notify }) {
  const { camera } = useThree();
  const groupRef = useRef();

  const assets = useMemo(() => {
    const softTex = createSoftParticleTexture();
    const fxPositions = new Float32Array(FX_MAX * 3);
    const fxColors = new Float32Array(FX_MAX * 3);
    const fxVel = Array.from({ length: FX_MAX }, () => new THREE.Vector3());
    const fxLife = new Float32Array(FX_MAX);
    const fxMaxLife = new Float32Array(FX_MAX);
    const fxGravity = new Float32Array(FX_MAX);
    for (let i = 0; i < FX_MAX; i++) fxPositions[i * 3 + 1] = -999;

    const fxGeo = new THREE.BufferGeometry();
    fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPositions, 3));
    fxGeo.setAttribute('color', new THREE.BufferAttribute(fxColors, 3));
    const fxMat = new THREE.PointsMaterial({
      map: softTex,
      size: 1.55,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const fireballGeo = new THREE.SphereGeometry(0.46, 12, 12);
    const fireballMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
    const fireballGlowGeo = new THREE.SphereGeometry(0.75, 10, 10);
    const fireballGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.42,
    });

    const missileBodyGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.05, 8);
    missileBodyGeo.rotateX(Math.PI / 2);
    const missileNoseGeo = new THREE.ConeGeometry(0.13, 0.34, 8);
    missileNoseGeo.rotateX(-Math.PI / 2);
    const missileBodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.7,
      roughness: 0.25,
    });
    const missileNoseMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.7,
    });

    return {
      fxPositions,
      fxColors,
      fxVel,
      fxLife,
      fxMaxLife,
      fxGravity,
      fxGeo,
      fxMat,
      fireballGeo,
      fireballMat,
      fireballGlowGeo,
      fireballGlowMat,
      missileBodyGeo,
      missileNoseGeo,
      missileBodyMat,
      missileNoseMat,
    };
  }, []);

  const stateRef = useRef({
    dragons: [],
    fireballs: [],
    missiles: [],
    shockwaves: [],
    fxCursor: 0,
    barrelToggle: 0,
  });

  const projVec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const parent = groupRef.current;
    const st = stateRef.current;

    const emitParticle = (x, y, z, vx, vy, vz, r, g, b, life, grav) => {
      const idx = st.fxCursor;
      st.fxCursor = (st.fxCursor + 1) % FX_MAX;
      assets.fxPositions[idx * 3] = x;
      assets.fxPositions[idx * 3 + 1] = y;
      assets.fxPositions[idx * 3 + 2] = z;
      assets.fxColors[idx * 3] = r;
      assets.fxColors[idx * 3 + 1] = g;
      assets.fxColors[idx * 3 + 2] = b;
      assets.fxVel[idx].set(vx, vy, vz);
      assets.fxLife[idx] = life;
      assets.fxMaxLife[idx] = life;
      assets.fxGravity[idx] = grav;
    };

    const emitExplosion = (x, y, z, count, scale) => {
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = (4 + Math.random() * 14) * scale;
        const isEmber = Math.random() < 0.72;
        emitParticle(
          x,
          y,
          z,
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 2.5,
          Math.sin(phi) * Math.sin(theta) * spd,
          isEmber ? 1.0 : 0.7,
          isEmber ? 0.35 + Math.random() * 0.5 : 0.7,
          isEmber ? 0.08 : 0.75,
          0.55 + Math.random() * 0.65,
          6.5
        );
      }
    };

    const spawnShockwave = (x, y, z, colorHex) => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.0, 14, 12),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.75 })
      );
      mesh.position.set(x, y, z);
      parent?.add(mesh);
      st.shockwaves.push({ mesh, age: 0, maxAge: 0.45 });
    };

    const spawnDragon = (zAhead, xBias) => {
      const theme = DRAGON_THEMES[Math.floor(Math.random() * DRAGON_THEMES.length)];
      const parts = createDragonMesh(theme);
      const x = riverCenterX(zAhead) + (xBias !== undefined ? xBias : (Math.random() - 0.5) * 18);
      const y = 8.0 + Math.random() * 4.5;
      parts.group.position.set(x, y, zAhead);
      parent?.add(parts.group);
      st.dragons.push({
        ...parts,
        baseY: y,
        flapPhase: Math.random() * 6.28,
        weavePhase: Math.random() * 6.28,
        fireCooldown: 1.6 + Math.random() * 2.2,
      });
    };

    const getLockedDragon = () => {
      const sim = simRef.current;
      const boatObj = sim.boatRef?.current;
      if (!boatObj) return null;
      let best = null;
      let bestDist = 185 * 185;
      for (let i = 0; i < st.dragons.length; i++) {
        const d = st.dragons[i];
        const dz = sim.boat.z - d.group.position.z;
        if (dz < -10) continue;
        const dSq = d.group.position.distanceToSquared(boatObj.position);
        if (dSq < bestDist) {
          bestDist = dSq;
          best = d;
        }
      }
      return best;
    };

    const fireMissile = () => {
      const sim = simRef.current;
      if (sim.controlMode !== CONTROL_MODES.SAILING) return;
      if (sim.stats.isGameOver || sim.stats.isDying) return;
      if (sim.stats.ammo <= 0) {
        notify('Out of Missiles! Collect Blue Spirit Orbs to Reload');
        return;
      }
      const turret = sim.turretRef?.current;
      if (!turret) return;

      sim.stats.ammo -= 1;
      syncHud();
      st.barrelToggle = 1 - st.barrelToggle;

      const grp = new THREE.Group();
      const body = new THREE.Mesh(assets.missileBodyGeo, assets.missileBodyMat);
      const nose = new THREE.Mesh(assets.missileNoseGeo, assets.missileNoseMat);
      nose.position.z = -0.68;
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      flame.position.z = 0.62;
      grp.add(body, nose, flame);

      const spawnPos = new THREE.Vector3(st.barrelToggle === 0 ? -0.24 : 0.24, 0.08, -0.9);
      turret.localToWorld(spawnPos);
      grp.position.copy(spawnPos);

      const target = getLockedDragon();
      const fwd = new THREE.Vector3(
        -Math.sin(sim.boat.yaw),
        0.16,
        -Math.cos(sim.boat.yaw)
      ).normalize();
      if (target) fwd.copy(target.group.position).sub(spawnPos).normalize();
      grp.lookAt(spawnPos.clone().add(fwd));
      parent?.add(grp);

      st.missiles.push({
        group: grp,
        vel: fwd.multiplyScalar(48),
        target,
        life: 4.0,
      });
      soundEngine.playMissileLaunch();
    };

    simRef.current.dragons = st.dragons;
    simRef.current.emitParticle = emitParticle;
    simRef.current.emitExplosion = emitExplosion;
    simRef.current.spawnShockwave = spawnShockwave;
    simRef.current.getLockedDragon = getLockedDragon;
    simRef.current.fireMissile = fireMissile;
    simRef.current.spawnDragon = spawnDragon;
    simRef.current.resetDragons = () => {
      for (const d of st.dragons) parent?.remove(d.group);
      st.dragons.length = 0;
      for (const f of st.fireballs) parent?.remove(f.group);
      st.fireballs.length = 0;
      for (const m of st.missiles) parent?.remove(m.group);
      st.missiles.length = 0;
      for (const sw of st.shockwaves) parent?.remove(sw.mesh);
      st.shockwaves.length = 0;
      for (let d = 0; d < 4; d++) spawnDragon(-68 - d * 62, d === 0 ? 11 : undefined);
    };

    for (let d = 0; d < 4; d++) spawnDragon(-68 - d * 62, d === 0 ? 11 : undefined);

    return () => {
      for (const d of st.dragons) parent?.remove(d.group);
      for (const f of st.fireballs) parent?.remove(f.group);
      for (const m of st.missiles) parent?.remove(m.group);
      for (const sw of st.shockwaves) parent?.remove(sw.mesh);
      st.dragons.length = 0;
      st.fireballs.length = 0;
      st.missiles.length = 0;
      st.shockwaves.length = 0;
    };
  }, [assets, simRef, syncHud, notify]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const sim = simRef.current;
    if (sim.paused) return;
    const t = sim.totalTime;
    const st = stateRef.current;
    const parent = groupRef.current;
    const boatObj = sim.boatRef?.current;
    if (!parent || !boatObj) return;
    const active = getActiveTarget(sim);
    const isSailing = sim.controlMode === CONTROL_MODES.SAILING;

    while (st.dragons.length < 4) {
      sim.spawnDragon(active.z - 140 - Math.random() * 140);
    }

    // Update Dragons & Fireball Attacks
    for (let i = st.dragons.length - 1; i >= 0; i--) {
      const d = st.dragons[i];
      if (d.group.position.z > active.z + 45) {
        parent.remove(d.group);
        st.dragons.splice(i, 1);
        continue;
      }

      d.flapPhase += dt * 6.8;
      d.weavePhase += dt * 1.15;
      const dzTarget = active.z - 72;
      if (d.group.position.z > dzTarget) {
        d.group.position.z -= dt * (8.5 + (isSailing ? Math.max(0, sim.boat.speed) * 42 : 4));
      } else {
        d.group.position.z += dt * 3.0;
      }

      const targetX = riverCenterX(d.group.position.z) + Math.sin(d.weavePhase) * 14.0;
      const dx = targetX - d.group.position.x;
      d.group.position.x += dx * dt * 1.4;
      d.group.position.y = d.baseY + Math.sin(d.flapPhase * 0.5) * 1.4;

      const flap = Math.sin(d.flapPhase);
      d.wingL.pivot.rotation.z = -flap * 0.62;
      d.wingL.outerPivot.rotation.z = -Math.sin(d.flapPhase - 0.5) * 0.42;
      d.wingR.pivot.rotation.z = flap * 0.62;
      d.wingR.outerPivot.rotation.z = Math.sin(d.flapPhase - 0.5) * 0.42;

      for (let s = 0; s < d.tailSegments.length; s++) {
        d.tailSegments[s].position.x = Math.sin(t * 4.5 + s * 0.8 + i) * 0.22 * (s + 1);
      }

      const toBoat = boatObj.position.clone().sub(d.group.position);
      d.group.rotation.y = Math.atan2(toBoat.x, toBoat.z);
      d.group.rotation.z = THREE.MathUtils.clamp(-dx * 0.04, -0.35, 0.35);

      d.fireCooldown -= dt;
      d.jaw.rotation.x = isSailing && d.fireCooldown < 0.35 ? 0.35 : 0.0;
      if (d.fireCooldown <= 0) {
        if (isSailing && !sim.stats.isDying && !sim.stats.isGameOver) {
          const distToBoat = d.group.position.distanceTo(boatObj.position);
          if (distToBoat < 145 && distToBoat > 20) {
            const mouthPos = d.group.position.clone().add(new THREE.Vector3(0, 0.8, 0));
            const aimTarget = boatObj.position.clone().add(new THREE.Vector3(0, 1.0, -sim.boat.speed * 18));
            const fbGrp = new THREE.Group();
            fbGrp.add(
              new THREE.Mesh(assets.fireballGeo, assets.fireballMat),
              new THREE.Mesh(assets.fireballGlowGeo, assets.fireballGlowMat)
            );
            fbGrp.position.copy(mouthPos);
            parent.add(fbGrp);
            st.fireballs.push({
              group: fbGrp,
              vel: aimTarget.sub(mouthPos).normalize().multiplyScalar(32),
              life: 4.5,
            });
            soundEngine.playDragonRoar();
          }
        }
        d.fireCooldown = 2.6 + Math.random() * 2.4;
      }
    }

    // Update Dragon Fireballs
    for (let i = st.fireballs.length - 1; i >= 0; i--) {
      const fb = st.fireballs[i];
      fb.life -= dt;
      fb.group.position.addScaledVector(fb.vel, dt);
      sim.emitParticle(
        fb.group.position.x,
        fb.group.position.y,
        fb.group.position.z,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        1.0,
        0.45,
        0.08,
        0.32,
        0.0
      );

      if (fb.group.position.distanceToSquared(boatObj.position) < 6.2) {
        sim.emitExplosion(fb.group.position.x, fb.group.position.y, fb.group.position.z, 26, 0.7);
        sim.spawnRipple(fb.group.position.x, fb.group.position.z, 1.4);
        parent.remove(fb.group);
        st.fireballs.splice(i, 1);
        damageBoat(22, 'Dragon Fireball');
        continue;
      }
      if (fb.group.position.y <= 0 || fb.life <= 0) {
        if (fb.group.position.y <= 0) sim.spawnRipple(fb.group.position.x, fb.group.position.z, 1.2);
        sim.emitExplosion(fb.group.position.x, Math.max(0.2, fb.group.position.y), fb.group.position.z, 14, 0.45);
        parent.remove(fb.group);
        st.fireballs.splice(i, 1);
      }
    }

    // Update Homing Missiles
    for (let i = st.missiles.length - 1; i >= 0; i--) {
      const m = st.missiles[i];
      m.life -= dt;
      if (!m.target || st.dragons.indexOf(m.target) === -1) {
        m.target = sim.getLockedDragon();
      }
      if (m.target) {
        const desiredDir = m.target.group.position.clone().sub(m.group.position).normalize();
        const curDir = m.vel
          .clone()
          .normalize()
          .lerp(desiredDir, 1 - Math.exp(-dt * 8.5))
          .normalize();
        m.vel.copy(curDir).multiplyScalar(54);
        m.group.lookAt(m.group.position.clone().add(curDir));
      }
      m.group.position.addScaledVector(m.vel, dt);

      sim.emitParticle(
        m.group.position.x,
        m.group.position.y,
        m.group.position.z,
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4,
        0.95,
        0.72,
        0.38,
        0.42,
        -0.8
      );

      let hit = false;
      for (let j = st.dragons.length - 1; j >= 0; j--) {
        const dr = st.dragons[j];
        if (m.group.position.distanceToSquared(dr.group.position) < 16.0) {
          hit = true;
          sim.emitExplosion(dr.group.position.x, dr.group.position.y, dr.group.position.z, 75, 1.35);
          sim.spawnShockwave(dr.group.position.x, dr.group.position.y, dr.group.position.z, 0xfb923c);
          soundEngine.playExplosion(true);
          sim.stats.shakeIntensity = Math.min(1.2, sim.stats.shakeIntensity + 0.45);
          sim.stats.dragonsSlain += 1;
          sim.stats.score += 250;
          sim.stats.gold = (sim.stats.gold || 0) + 35;
          sim.stats.inventory = sim.stats.inventory || {};
          sim.stats.inventory.dragon_scale = (sim.stats.inventory.dragon_scale || 0) + 1;
          notify('Dragon Slain! +250 Score · +35 Gold & Dragon Scale');
          syncHud();
          parent.remove(dr.group);
          st.dragons.splice(j, 1);
          break;
        }
      }
      if (hit || m.life <= 0) {
        if (!hit) sim.emitExplosion(m.group.position.x, m.group.position.y, m.group.position.z, 18, 0.5);
        parent.remove(m.group);
        st.missiles.splice(i, 1);
      }
    }

    // Update Shockwaves & FX Particle Pool
    for (let i = st.shockwaves.length - 1; i >= 0; i--) {
      const sw = st.shockwaves[i];
      sw.age += dt;
      const p = sw.age / sw.maxAge;
      sw.mesh.scale.setScalar(1.0 + p * 8.5);
      sw.mesh.material.opacity = (1.0 - p) * 0.7;
      if (p >= 1.0) {
        parent.remove(sw.mesh);
        st.shockwaves.splice(i, 1);
      }
    }

    const fxPosAttr = assets.fxGeo.attributes.position;
    for (let i = 0; i < FX_MAX; i++) {
      if (assets.fxLife[i] > 0) {
        assets.fxLife[i] -= dt;
        assets.fxPositions[i * 3] += assets.fxVel[i].x * dt;
        assets.fxPositions[i * 3 + 1] += assets.fxVel[i].y * dt;
        assets.fxPositions[i * 3 + 2] += assets.fxVel[i].z * dt;
        assets.fxVel[i].y -= assets.fxGravity[i] * dt;
        if (assets.fxLife[i] <= 0) assets.fxPositions[i * 3 + 1] = -999;
      }
    }
    fxPosAttr.needsUpdate = true;

    // Update projected lock-on reticle position in DOM directly for 60fps smoothness
    const lockEl = sim.lockReticleEl;
    if (lockEl) {
      const locked = isSailing ? sim.getLockedDragon() : null;
      if (locked && !sim.stats.isDying && !sim.stats.isGameOver) {
        projVec.copy(locked.group.position).project(camera);
        if (projVec.z < 1) {
          lockEl.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
          lockEl.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
          lockEl.style.display = 'block';
        } else {
          lockEl.style.display = 'none';
        }
      } else {
        lockEl.style.display = 'none';
      }
    }
  });

  return (
    <group ref={groupRef}>
      <points geometry={assets.fxGeo} material={assets.fxMat} frustumCulled={false} />
    </group>
  );
}
