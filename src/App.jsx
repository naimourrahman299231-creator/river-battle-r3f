import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import RiverWorld from './components/RiverWorld.jsx';
import Boat from './components/Boat.jsx';
import Dragons from './components/Dragons.jsx';
import Beasts from './components/Beasts.jsx';
import HUD from './components/HUD.jsx';
import { CAM_MODES, TOD_PRESETS, riverCenterX, riverTangentAngle } from './utils/worldMath.js';
import { soundEngine } from './utils/audio.js';

export default function App() {
  const autostart =
    typeof window !== 'undefined' && window.location.search.includes('autostart=1');

  const [started, setStarted] = useState(autostart);
  const [hudHidden, setHudHidden] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [toast, setToast] = useState('');
  const lockReticleRef = useRef(null);
  const toastTimerRef = useRef(null);

  const simRef = useRef({
    totalTime: 0,
    lanternIntensity: 0.5,
    camMode: 0,
    todIndex: 0,
    orbitYaw: 0,
    orbitPitch: 0.24,
    orbitZoom: 13.5,
    isDragging: false,
    keys: {},
    activeRocks: [],
    lockReticleEl: null,
    boat: {
      x: riverCenterX(0),
      z: 0,
      yaw: riverTangentAngle(0),
      speed: 0.24,
      steerVel: 0,
      windEnergy: 1.0,
      rippleTimer: 0,
    },
    stats: {
      hp: 100,
      maxHp: 100,
      ammo: 10,
      maxAmmo: 12,
      score: 0,
      dragonsSlain: 0,
      orbs: 0,
      distance: 0,
      invulnTimer: 0,
      shakeIntensity: 0,
      damageFlash: 0,
      isDying: false,
      deathTimer: 0,
      isGameOver: false,
      deathReason: '',
    },
    spawnRipple: () => {},
    emitParticle: () => {},
    emitExplosion: () => {},
    spawnShockwave: () => {},
  });

  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    ammo: 10,
    maxAmmo: 12,
    score: 0,
    dragonsSlain: 0,
    orbs: 0,
    distance: 0,
    speedKnots: 16,
    windEnergy: 1,
    damageFlash: 0,
    camMode: 0,
    todIndex: 0,
    isGameOver: false,
    deathReason: '',
  });

  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2100);
  }, []);

  const syncHud = useCallback(() => {
    const sim = simRef.current;
    setHud({
      hp: sim.stats.hp,
      maxHp: sim.stats.maxHp,
      ammo: sim.stats.ammo,
      maxAmmo: sim.stats.maxAmmo,
      score: sim.stats.score,
      dragonsSlain: sim.stats.dragonsSlain,
      orbs: sim.stats.orbs,
      distance: sim.stats.distance,
      speedKnots: Math.round(Math.abs(sim.boat.speed) * 65),
      windEnergy: sim.boat.windEnergy,
      damageFlash: sim.stats.damageFlash,
      camMode: sim.camMode,
      todIndex: sim.todIndex,
      isGameOver: sim.stats.isGameOver,
      deathReason: sim.stats.deathReason,
    });
  }, []);

  const damageBoat = useCallback(
    (amount, reason) => {
      const sim = simRef.current;
      const st = sim.stats;
      if (st.isDying || st.isGameOver || st.invulnTimer > 0) return;

      st.hp = Math.max(0, st.hp - amount);
      st.invulnTimer = 0.55;
      st.shakeIntensity = Math.min(1.6, st.shakeIntensity + 0.85);
      st.damageFlash = 1.0;
      soundEngine.playExplosion(false);
      notify(`${reason} (-${amount} Hull)`);

      if (st.hp <= 0) {
        st.isDying = true;
        st.deathTimer = 1.5;
        st.shakeIntensity = 1.8;
        st.deathReason = `${reason} destroyed your wooden warship.`;
        sim.emitExplosion(sim.boat.x, 1.5, sim.boat.z, 85, 1.4);
        sim.spawnShockwave(sim.boat.x, 1.2, sim.boat.z, 0xf97316);
        soundEngine.playExplosion(true);
      }
      syncHud();
    },
    [notify, syncHud]
  );

  const cycleCam = useCallback(() => {
    const sim = simRef.current;
    sim.camMode = (sim.camMode + 1) % CAM_MODES.length;
    notify(`Camera: ${CAM_MODES[sim.camMode]}`);
    syncHud();
  }, [notify, syncHud]);

  const cycleTod = useCallback(() => {
    const sim = simRef.current;
    sim.todIndex = (sim.todIndex + 1) % TOD_PRESETS.length;
    notify(`Sky: ${TOD_PRESETS[sim.todIndex].name}`);
    syncHud();
  }, [notify, syncHud]);

  const toggleAudio = useCallback((forceOn) => {
    const on = soundEngine.toggle(forceOn);
    setAudioEnabled(on);
  }, []);

  const handleStart = useCallback(() => {
    setStarted(true);
    toggleAudio(true);
    notify('Dragons sighted ahead — press F or Click to fire!');
  }, [toggleAudio, notify]);

  const handleRestart = useCallback(() => {
    const sim = simRef.current;
    sim.stats.hp = 100;
    sim.stats.ammo = 10;
    sim.stats.score = 0;
    sim.stats.dragonsSlain = 0;
    sim.stats.orbs = 0;
    sim.stats.distance = 0;
    sim.stats.invulnTimer = 0;
    sim.stats.shakeIntensity = 0;
    sim.stats.damageFlash = 0;
    sim.stats.isDying = false;
    sim.stats.deathTimer = 0;
    sim.stats.isGameOver = false;
    sim.stats.deathReason = '';

    sim.boat.x = riverCenterX(0);
    sim.boat.z = 0;
    sim.boat.yaw = riverTangentAngle(0);
    sim.boat.speed = 0.24;
    sim.boat.steerVel = 0;
    sim.boat.windEnergy = 1.0;

    if (sim.boatRef?.current) {
      sim.boatRef.current.rotation.set(0, sim.boat.yaw, 0);
      sim.boatRef.current.position.set(sim.boat.x, 0.1, 0);
    }

    sim.resetWorld?.();
    sim.resetDragons?.();
    sim.resetBeasts?.();
    syncHud();
    notify('New Voyage Begun!');
  }, [notify, syncHud]);

  // Keep lock reticle DOM ref and 10Hz HUD refresh
  useEffect(() => {
    simRef.current.lockReticleEl = lockReticleRef.current;
    const id = setInterval(syncHud, 100);
    return () => clearInterval(id);
  }, [syncHud]);

  // Global keyboard & pointer controls
  useEffect(() => {
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;

    const onKeyDown = (e) => {
      simRef.current.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'KeyF') simRef.current.fireMissile?.();
      else if (e.code === 'KeyC') cycleCam();
      else if (e.code === 'KeyL') cycleTod();
      else if (e.code === 'KeyM') toggleAudio();
      else if (e.code === 'KeyH') setHudHidden((prev) => !prev);
    };

    const onKeyUp = (e) => {
      simRef.current.keys[e.code] = false;
    };

    const onMouseDown = (e) => {
      if (e.button !== 0 || e.target.tagName !== 'CANVAS') return;
      simRef.current.isDragging = true;
      dragDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onMouseMove = (e) => {
      if (!simRef.current.isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragDist += Math.hypot(dx, dy);
      simRef.current.orbitYaw -= dx * 0.0055;
      simRef.current.orbitPitch = THREE.MathUtils.clamp(
        simRef.current.orbitPitch + dy * 0.004,
        -0.05,
        1.0
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onMouseUp = (e) => {
      if (
        simRef.current.isDragging &&
        e.button === 0 &&
        dragDist < 6 &&
        e.target.tagName === 'CANVAS' &&
        started
      ) {
        simRef.current.fireMissile?.();
      }
      simRef.current.isDragging = false;
    };

    const onWheel = (e) => {
      simRef.current.orbitZoom = THREE.MathUtils.clamp(
        simRef.current.orbitZoom + e.deltaY * 0.01,
        6.0,
        28.0
      );
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [started, cycleCam, cycleTod, toggleAudio]);

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 58, near: 0.2, far: 650, position: [0, 6, 16] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.14,
        }}
      >
        <RiverWorld simRef={simRef} syncHud={syncHud} notify={notify} />
        <Boat simRef={simRef} damageBoat={damageBoat} syncHud={syncHud} />
        <Dragons
          simRef={simRef}
          damageBoat={damageBoat}
          syncHud={syncHud}
          notify={notify}
        />
        <Beasts simRef={simRef} />
      </Canvas>

      <HUD
        hud={hud}
        started={started}
        hudHidden={hudHidden}
        toast={toast}
        audioEnabled={audioEnabled}
        onStart={handleStart}
        onRestart={handleRestart}
        onCycleCam={cycleCam}
        onCycleTod={cycleTod}
        onFire={() => simRef.current.fireMissile?.()}
        onToggleAudio={() => toggleAudio()}
        onToggleHud={() => setHudHidden((prev) => !prev)}
        lockReticleRef={lockReticleRef}
      />
    </div>
  );
}
