import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import RiverWorld from './components/RiverWorld.jsx';
import Boat from './components/Boat.jsx';
import Bike, { BIKE_SPAWN_X, BIKE_SPAWN_Z } from './components/Bike.jsx';
import SnowCar from './components/SnowCar.jsx';
import Player from './components/Player.jsx';
import Dragons from './components/Dragons.jsx';
import Beasts from './components/Beasts.jsx';
import CameraController from './components/CameraController.jsx';
import HUD from './components/HUD.jsx';
import MobileControls from './components/MobileControls.jsx';
import {
  CAM_MODES,
  CAR_SPAWNS,
  CONTROL_MODES,
  DOCK_MAX_X,
  DOCK_MIN_X,
  DOCK_Y,
  DOCK_Z,
  SHORE_X0,
  TOD_PRESETS,
  getGroundHeight,
  getInteractionPrompt,
  isWalkable,
  riverCenterX,
  riverHalfWidth,
  riverTangentAngle,
  terrainHeight,
} from './utils/worldMath.js';
import { soundEngine } from './utils/audio.js';

function detectTouchCapable() {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 900
  );
}

export default function App() {
  const autostart =
    typeof window !== 'undefined' && window.location.search.includes('autostart=1');

  const [started, setStarted] = useState(autostart);
  const [hudHidden, setHudHidden] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(detectTouchCapable);
  const userToggledTouchRef = useRef(false);
  const [toast, setToast] = useState('');
  const lockReticleRef = useRef(null);
  const toastTimerRef = useRef(null);

  const simRef = useRef({
    started: autostart,
    hasMovedSinceStart: false,
    totalTime: 0,
    lanternIntensity: 0.5,
    controlMode: CONTROL_MODES.ON_FOOT,
    activeCarIndex: 0,
    camMode: 0,
    todIndex: 0,
    orbitYaw: 0,
    orbitPitch: 0.24,
    orbitZoom: 13.5,
    isDragging: false,
    keys: {},
    touch: {
      joyX: 0,
      joyY: 0,
      gas: false,
      brake: false,
      boost: false,
    },
    activeRocks: [],
    lockReticleEl: null,
    player: {
      x: SHORE_X0 + 0.3,
      y: DOCK_Y,
      z: 0.15,
      yaw: riverTangentAngle(0) + 0.5,
      speed: 0,
      isMoving: false,
      isSprinting: false,
    },
    bike: {
      x: BIKE_SPAWN_X,
      y: terrainHeight(BIKE_SPAWN_X, BIKE_SPAWN_Z),
      z: BIKE_SPAWN_Z,
      yaw: riverTangentAngle(BIKE_SPAWN_Z),
      speed: 0,
      steerAngle: 0,
      pitch: 0,
      roll: 0.11,
      wheelSpin: 0,
      boosting: false,
    },
    cars: CAR_SPAWNS.map((sp) => ({
      x: sp.x,
      y: sp.y,
      z: sp.z,
      yaw: sp.yaw,
      speed: 0,
      steerAngle: 0,
      pitch: 0,
      roll: 0,
      wheelSpin: 0,
      boosting: false,
    })),
    boat: {
      x: SHORE_X0 - 2.6,
      z: 0,
      yaw: riverTangentAngle(0),
      speed: 0,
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
    speedKmh: 0,
    mode: CONTROL_MODES.ON_FOOT,
    interactionPrompt: 'Press [E] to Board Ship',
    interactionAction: 'BOARD_SHIP',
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
    let speedKmh = 0;
    if (sim.controlMode === CONTROL_MODES.DRIVING_BIKE) {
      speedKmh = Math.round(Math.abs(sim.bike.speed) * 3.6);
    } else if (sim.controlMode === CONTROL_MODES.DRIVING_CAR) {
      const activeCar = sim.cars[sim.activeCarIndex] || sim.cars[0];
      speedKmh = Math.round(Math.abs(activeCar.speed) * 3.6);
    } else if (sim.controlMode === CONTROL_MODES.SAILING) {
      speedKmh = Math.round(Math.abs(sim.boat.speed) * 120);
    } else {
      speedKmh = Math.round(Math.abs(sim.player.speed) * 1.4);
    }
    const { prompt, action } = getInteractionPrompt(sim);

    setHud({
      hp: sim.stats.hp,
      maxHp: sim.stats.maxHp,
      ammo: sim.stats.ammo,
      maxAmmo: sim.stats.maxAmmo,
      score: sim.stats.score,
      dragonsSlain: sim.stats.dragonsSlain,
      orbs: sim.stats.orbs,
      distance: sim.stats.distance,
      speedKmh,
      mode: sim.controlMode,
      interactionPrompt: prompt,
      interactionAction: action,
      windEnergy: sim.boat.windEnergy,
      damageFlash: sim.stats.damageFlash,
      camMode: sim.camMode,
      todIndex: sim.todIndex,
      isGameOver: sim.stats.isGameOver,
      deathReason: sim.stats.deathReason,
    });
  }, []);

  const handleInteract = useCallback(() => {
    const sim = simRef.current;
    if (!started || sim.stats.isDying || sim.stats.isGameOver) return;
    const hit = getInteractionPrompt(sim);
    const { action } = hit;
    if (!action) return;

    sim.hasMovedSinceStart = true;

    if (action === 'BOARD_SHIP') {
      sim.controlMode = CONTROL_MODES.SAILING;
      sim.orbitYaw = 0;
      soundEngine.playChime(523.25);
      notify('Boarded Warship! W/S Sail, Space Boost, F/Click Fire');
    } else if (action === 'DISEMBARK') {
      const b = sim.boat;
      const cx = riverCenterX(b.z);
      const hw = riverHalfWidth(b.z);
      const side = b.x >= cx ? 1 : -1;

      // If near the wooden dock, disembark right onto the dock
      if (side === 1 && Math.abs(b.z - DOCK_Z) <= 3.5) {
        sim.player.x = (DOCK_MIN_X + DOCK_MAX_X) * 0.5 - 0.3;
        sim.player.z = DOCK_Z;
        sim.player.y = DOCK_Y;
      } else {
        const landX = cx + side * (hw + 1.45);
        sim.player.x = landX;
        sim.player.z = b.z;
        sim.player.y = getGroundHeight(landX, b.z);
      }
      sim.player.yaw = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      sim.player.speed = 0;
      b.speed = 0;
      b.steerVel = 0;
      sim.controlMode = CONTROL_MODES.ON_FOOT;
      sim.orbitYaw = 0;
      soundEngine.playChime(440);
      notify('Disembarked onto the riverbank');
    } else if (action === 'RIDE_BIKE') {
      sim.controlMode = CONTROL_MODES.DRIVING_BIKE;
      sim.orbitYaw = 0;
      soundEngine.playChime(659.25);
      notify('On Motorbike! W/S Throttle, A/D Steer, Shift Boost');
    } else if (action === 'DISMOUNT_BIKE') {
      const bk = sim.bike;
      const rightX = Math.cos(bk.yaw);
      const rightZ = -Math.sin(bk.yaw);
      const candidates = [
        [bk.x - rightX * 1.4, bk.z - rightZ * 1.4],
        [bk.x + rightX * 1.4, bk.z + rightZ * 1.4],
        [bk.x + Math.sin(bk.yaw) * 1.5, bk.z + Math.cos(bk.yaw) * 1.5],
      ];
      let chosen = candidates[0];
      for (const c of candidates) {
        if (isWalkable(c[0], c[1])) {
          chosen = c;
          break;
        }
      }
      sim.player.x = chosen[0];
      sim.player.z = chosen[1];
      sim.player.y = getGroundHeight(chosen[0], chosen[1]);
      sim.player.yaw = bk.yaw;
      sim.player.speed = 0;
      sim.controlMode = CONTROL_MODES.ON_FOOT;
      soundEngine.updateBikeEngine(false, 0, false);
      notify('Dismounted motorbike');
    } else if (action === 'DRIVE_CAR') {
      sim.activeCarIndex = hit.carIndex ?? 0;
      sim.controlMode = CONTROL_MODES.DRIVING_CAR;
      sim.orbitYaw = 0;
      soundEngine.playChime(587.33);
      notify('Driving 4x4 Snow Car! W/S Drive, A/D Steer, Shift Turbo');
    } else if (action === 'EXIT_CAR') {
      const car = sim.cars[sim.activeCarIndex] || sim.cars[0];
      const rightX = Math.cos(car.yaw);
      const rightZ = -Math.sin(car.yaw);
      const candidates = [
        [car.x - rightX * 1.9, car.z - rightZ * 1.9],
        [car.x + rightX * 1.9, car.z + rightZ * 1.9],
        [car.x + Math.sin(car.yaw) * 2.2, car.z + Math.cos(car.yaw) * 2.2],
      ];
      let chosen = candidates[0];
      for (const c of candidates) {
        if (isWalkable(c[0], c[1])) {
          chosen = c;
          break;
        }
      }
      sim.player.x = chosen[0];
      sim.player.z = chosen[1];
      sim.player.y = getGroundHeight(chosen[0], chosen[1]);
      sim.player.yaw = car.yaw;
      sim.player.speed = 0;
      sim.controlMode = CONTROL_MODES.ON_FOOT;
      soundEngine.updateBikeEngine(false, 0, false);
      notify('Exited Snow Car');
    }
    syncHud();
  }, [started, notify, syncHud]);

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
    notify('Explore the bank, ride the bike, or press [E] to board your ship!');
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

    sim.controlMode = CONTROL_MODES.ON_FOOT;
    sim.activeCarIndex = 0;
    sim.hasMovedSinceStart = false;
    sim.orbitYaw = 0;
    sim.touch.joyX = 0;
    sim.touch.joyY = 0;
    sim.touch.gas = false;
    sim.touch.brake = false;
    sim.touch.boost = false;

    sim.boat.x = SHORE_X0 - 2.6;
    sim.boat.z = 0;
    sim.boat.yaw = riverTangentAngle(0);
    sim.boat.speed = 0;
    sim.boat.steerVel = 0;
    sim.boat.windEnergy = 1.0;

    sim.player.x = SHORE_X0 + 0.3;
    sim.player.z = 0.15;
    sim.player.y = DOCK_Y;
    sim.player.yaw = riverTangentAngle(0) + 0.5;
    sim.player.speed = 0;

    sim.bike.x = BIKE_SPAWN_X;
    sim.bike.z = BIKE_SPAWN_Z;
    sim.bike.y = terrainHeight(BIKE_SPAWN_X, BIKE_SPAWN_Z);
    sim.bike.yaw = riverTangentAngle(BIKE_SPAWN_Z);
    sim.bike.speed = 0;
    sim.bike.steerAngle = 0;
    sim.bike.pitch = 0;
    sim.bike.roll = 0.11;

    CAR_SPAWNS.forEach((sp, idx) => {
      if (sim.cars[idx]) {
        sim.cars[idx].x = sp.x;
        sim.cars[idx].y = sp.y;
        sim.cars[idx].z = sp.z;
        sim.cars[idx].yaw = sp.yaw;
        sim.cars[idx].speed = 0;
        sim.cars[idx].steerAngle = 0;
        sim.cars[idx].pitch = 0;
        sim.cars[idx].roll = 0;
      }
    });

    if (sim.boatRef?.current) {
      sim.boatRef.current.rotation.set(0, sim.boat.yaw, 0);
      sim.boatRef.current.position.set(sim.boat.x, 0.1, 0);
    }

    soundEngine.updateBikeEngine(false, 0, false);
    sim.resetWorld?.();
    sim.resetDragons?.();
    sim.resetBeasts?.();
    syncHud();
    notify('New Adventure Begun!');
  }, [notify, syncHud]);

  useEffect(() => {
    simRef.current.started = started;
  }, [started]);

  // Keep lock reticle DOM ref and 10Hz HUD refresh
  useEffect(() => {
    simRef.current.lockReticleEl = lockReticleRef.current;
    const id = setInterval(syncHud, 100);
    return () => clearInterval(id);
  }, [syncHud]);

  // Auto-detect touch/mobile viewport unless manually toggled
  useEffect(() => {
    const onResize = () => {
      if (!userToggledTouchRef.current) {
        setShowTouchControls(detectTouchCapable());
      }
    };
    const onFirstTouch = () => {
      if (!userToggledTouchRef.current) {
        setShowTouchControls(true);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  // Global keyboard & pointer controls (supports both mouse and touch camera orbit)
  useEffect(() => {
    let activeCamPointerId = null;
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;

    const onKeyDown = (e) => {
      simRef.current.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'KeyE') handleInteract();
      else if (e.code === 'KeyF') simRef.current.fireMissile?.();
      else if (e.code === 'KeyC') cycleCam();
      else if (e.code === 'KeyL') cycleTod();
      else if (e.code === 'KeyM') toggleAudio();
      else if (e.code === 'KeyH') setHudHidden((prev) => !prev);
    };

    const onKeyUp = (e) => {
      simRef.current.keys[e.code] = false;
    };

    const onPointerDown = (e) => {
      if (e.target.tagName !== 'CANVAS') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (activeCamPointerId !== null) return;
      activeCamPointerId = e.pointerId;
      simRef.current.isDragging = true;
      dragDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e) => {
      if (!simRef.current.isDragging || e.pointerId !== activeCamPointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragDist += Math.hypot(dx, dy);
      if (dragDist > 4) simRef.current.hasMovedSinceStart = true;
      simRef.current.orbitYaw -= dx * 0.0055;
      simRef.current.orbitPitch = THREE.MathUtils.clamp(
        simRef.current.orbitPitch + dy * 0.004,
        -0.05,
        1.0
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerUp = (e) => {
      if (e.pointerId !== activeCamPointerId) return;
      if (
        simRef.current.isDragging &&
        (e.pointerType !== 'mouse' || e.button === 0) &&
        dragDist < 8 &&
        e.target.tagName === 'CANVAS' &&
        started &&
        simRef.current.controlMode === CONTROL_MODES.SAILING
      ) {
        simRef.current.fireMissile?.();
      }
      activeCamPointerId = null;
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
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [started, handleInteract, cycleCam, cycleTod, toggleAudio]);

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 58, near: 0.2, far: 650, position: [SHORE_X0 + 3.5, DOCK_Y + 3.2, 6.5] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.14,
        }}
      >
        <RiverWorld simRef={simRef} syncHud={syncHud} notify={notify} />
        <Boat simRef={simRef} damageBoat={damageBoat} syncHud={syncHud} />
        <Bike simRef={simRef} />
        <SnowCar simRef={simRef} />
        <Player simRef={simRef} />
        <Dragons
          simRef={simRef}
          damageBoat={damageBoat}
          syncHud={syncHud}
          notify={notify}
        />
        <Beasts simRef={simRef} />
        <CameraController simRef={simRef} />
      </Canvas>

      <HUD
        hud={hud}
        started={started}
        hudHidden={hudHidden}
        showTouchControls={showTouchControls}
        toast={toast}
        audioEnabled={audioEnabled}
        onStart={handleStart}
        onRestart={handleRestart}
        onCycleCam={cycleCam}
        onCycleTod={cycleTod}
        onFire={() => simRef.current.fireMissile?.()}
        onToggleAudio={() => toggleAudio()}
        onToggleHud={() => setHudHidden((prev) => !prev)}
        onToggleTouchControls={() => {
          userToggledTouchRef.current = true;
          setShowTouchControls((prev) => !prev);
        }}
        lockReticleRef={lockReticleRef}
      />

      {showTouchControls && started && !hud.isGameOver && !hudHidden && (
        <MobileControls
          simRef={simRef}
          hud={hud}
          onInteract={handleInteract}
          onFire={() => simRef.current.fireMissile?.()}
        />
      )}
    </div>
  );
}
