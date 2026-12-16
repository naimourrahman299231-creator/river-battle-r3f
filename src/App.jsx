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
import Arrows from './components/Arrows.jsx';
import Birds from './components/Birds.jsx';
import CameraController from './components/CameraController.jsx';
import HUD from './components/HUD.jsx';
import MobileControls from './components/MobileControls.jsx';
import GameMenu, { getOutfitById, loadProfile, saveProfile } from './components/GameMenu.jsx';
import MiniMap from './components/MiniMap.jsx';
import NPCManager from './components/npc/NPCManager.jsx';
import MerchantModal from './components/npc/MerchantModal.jsx';
import { ITEM_BY_ID } from './data/npcSpawnPoints.js';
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
  const [isPaused, setIsPaused] = useState(false);
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [activeMerchant, setActiveMerchant] = useState(null);
  const [merchantTick, setMerchantTick] = useState(0);
  const [profile, setProfile] = useState(loadProfile);
  const [hudHidden, setHudHidden] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(detectTouchCapable);
  const userToggledTouchRef = useRef(false);
  const committedRunStatsRef = useRef({ dragons: 0, beasts: 0, orbs: 0, distance: 0 });
  const [toast, setToast] = useState('');
  const lockReticleRef = useRef(null);
  const toastTimerRef = useRef(null);

  const simRef = useRef({
    started: autostart,
    paused: false,
    hasMovedSinceStart: false,
    totalTime: 0,
    lanternIntensity: 0.5,
    outfit: getOutfitById(loadProfile().outfitId),
    controlMode: CONTROL_MODES.ON_FOOT,
    activeCarIndex: 0,
    camMode: 0,
    todIndex: 0,
    orbitYaw: riverTangentAngle(0) + 0.5,
    orbitPitch: 0.24,
    orbitZoom: 13.5,
    isDragging: false,
    isPointerLocked: false,
    keys: {},
    touch: {
      joyX: 0,
      joyY: 0,
      left: false,
      right: false,
      gas: false,
      brake: false,
      boost: false,
      jump: false,
    },
    activeRocks: [],
    landColliders: [],
    lockReticleEl: null,
    player: {
      x: SHORE_X0 + 0.3,
      y: DOCK_Y,
      z: 0.15,
      vy: 0,
      isGrounded: true,
      yaw: riverTangentAngle(0) + 0.5,
      speed: 0,
      isMoving: false,
      isSprinting: false,
      weaponMode: 'bow',
      bowShootTimer: 0,
      swordSwingTimer: 0,
      rifleShootTimer: 0,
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
      gold: 120,
      quiverArrows: 30,
      inventory: {
        bread_loaf: 2,
        health_potion: 1,
      },
      equipment: {
        bow: false,
        armor: false,
        boots: false,
      },
      score: 0,
      dragonsSlain: 0,
      beastsHunted: 0,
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
    npcs: [],
    buildingColliders: [],
    notify: () => {},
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
    gold: 120,
    quiverArrows: 30,
    score: 0,
    dragonsSlain: 0,
    orbs: 0,
    distance: 0,
    speedKmh: 0,
    mode: CONTROL_MODES.ON_FOOT,
    weaponMode: 'bow',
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

  useEffect(() => {
    simRef.current.notify = notify;
  }, [notify]);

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
      gold: sim.stats.gold ?? 120,
      quiverArrows: sim.stats.quiverArrows ?? 30,
      score: sim.stats.score,
      dragonsSlain: sim.stats.dragonsSlain,
      orbs: sim.stats.orbs,
      distance: sim.stats.distance,
      speedKmh,
      mode: sim.controlMode,
      weaponMode: sim.player.weaponMode || 'bow',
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

  const commitCareerProgress = useCallback(() => {
    const st = simRef.current.stats;
    const prev = committedRunStatsRef.current;
    const dDragons = Math.max(0, (st.dragonsSlain || 0) - prev.dragons);
    const dBeasts = Math.max(0, (st.beastsHunted || 0) - prev.beasts);
    const dOrbs = Math.max(0, (st.orbs || 0) - prev.orbs);
    const dDist = Math.max(0, (st.distance || 0) - prev.distance);

    committedRunStatsRef.current = {
      dragons: st.dragonsSlain || 0,
      beasts: st.beastsHunted || 0,
      orbs: st.orbs || 0,
      distance: st.distance || 0,
    };

    setProfile((curr) => {
      const next = {
        ...curr,
        career: {
          bestScore: Math.max(curr.career.bestScore, Math.floor(st.score || 0)),
          dragonsSlain: curr.career.dragonsSlain + dDragons,
          beastsHunted: curr.career.beastsHunted + dBeasts,
          orbsCollected: curr.career.orbsCollected + dOrbs,
          totalDistance: curr.career.totalDistance + dDist,
        },
      };
      saveProfile(next);
      return next;
    });
  }, []);

  const exitLockIfAny = useCallback(() => {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
  }, []);

  const handleInteract = useCallback(() => {
    const sim = simRef.current;
    if (activeMerchant) {
      setActiveMerchant(null);
      return;
    }
    if (!started || sim.paused || sim.stats.isDying || sim.stats.isGameOver) return;
    const hit = getInteractionPrompt(sim);
    const { action } = hit;
    if (!action) return;

    sim.hasMovedSinceStart = true;

    if (action === 'TRADE_MERCHANT') {
      const isNight = (TOD_PRESETS[sim.todIndex]?.nightFactor || 0) > 0.6;
      const merch = sim.npcs?.find((n) => n.id === hit.merchantId);
      if (!merch) return;
      if (isNight) {
        soundEngine.playNPCTalk(0.85, 0.05);
        notify(`${merch.name}: "Sorry traveler, my stall is closed until sunrise!"`);
        return;
      }
      exitLockIfAny();
      soundEngine.playChime(659.25);
      setActiveMerchant(merch);
      return;
    } else if (action === 'BOARD_SHIP') {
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
      sim.player.vy = 0;
      sim.player.isGrounded = true;
      b.speed = 0;
      b.steerVel = 0;
      sim.controlMode = CONTROL_MODES.ON_FOOT;
      sim.orbitYaw = sim.player.yaw;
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
      sim.player.vy = 0;
      sim.player.isGrounded = true;
      sim.controlMode = CONTROL_MODES.ON_FOOT;
      sim.orbitYaw = sim.player.yaw;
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
      sim.player.vy = 0;
      sim.player.isGrounded = true;
      sim.controlMode = CONTROL_MODES.ON_FOOT;
      sim.orbitYaw = sim.player.yaw;
      soundEngine.updateBikeEngine(false, 0, false);
      notify('Exited Snow Car');
    }
    syncHud();
  }, [started, activeMerchant, exitLockIfAny, notify, syncHud]);

  const handleBuyItem = useCallback(
    (item) => {
      const sim = simRef.current;
      const st = sim.stats;
      if ((st.gold || 0) < item.price) {
        notify('Not enough Gold!');
        return;
      }
      st.gold -= item.price;

      if (item.effect?.arrows) {
        st.quiverArrows = Math.min(99, (st.quiverArrows || 0) + item.effect.arrows);
        if (item.effect.arrowBonusDmg) st.arrowBonusDmg = item.effect.arrowBonusDmg;
        notify(`Bought ${item.name}!`);
      } else if (item.effect?.equipSlot) {
        const slot = item.effect.equipSlot;
        st.equipment = st.equipment || {};
        st.equipment[slot] = true;
        if (item.effect.bonusMaxHp) {
          st.maxHp += item.effect.bonusMaxHp;
          st.hp = Math.min(st.maxHp, st.hp + item.effect.bonusMaxHp);
        }
        notify(`Equipped ${item.name}!`);
      } else {
        st.inventory = st.inventory || {};
        st.inventory[item.id] = (st.inventory[item.id] || 0) + 1;
        notify(`Purchased ${item.name}`);
      }

      soundEngine.playCoin();
      setMerchantTick((v) => v + 1);
      syncHud();
    },
    [notify, syncHud]
  );

  const handleSellItem = useCallback(
    (itemId) => {
      const sim = simRef.current;
      const st = sim.stats;
      if (itemId === 'arrows_bundle') {
        if ((st.quiverArrows || 0) < 10) return;
        st.quiverArrows -= 10;
        st.gold = (st.gold || 0) + 10;
        soundEngine.playCoin();
        notify('Sold 10 Wooden Arrows (+10 Gold)');
        setMerchantTick((v) => v + 1);
        syncHud();
        return;
      }
      const item = ITEM_BY_ID[itemId];
      if (!item || !(st.inventory?.[itemId] > 0)) return;
      st.inventory[itemId] -= 1;
      if (st.inventory[itemId] <= 0) delete st.inventory[itemId];
      st.gold = (st.gold || 0) + item.sellPrice;
      soundEngine.playCoin();
      notify(`Sold ${item.name} (+${item.sellPrice} Gold)`);
      setMerchantTick((v) => v + 1);
      syncHud();
    },
    [notify, syncHud]
  );

  const handleUseInventoryItem = useCallback(
    (itemId) => {
      const sim = simRef.current;
      const st = sim.stats;
      const item = ITEM_BY_ID[itemId];
      if (!item || !(st.inventory?.[itemId] > 0)) return false;

      st.inventory[itemId] -= 1;
      if (st.inventory[itemId] <= 0) delete st.inventory[itemId];

      if (item.effect?.heal) {
        st.hp = Math.min(st.maxHp, st.hp + item.effect.heal);
      }
      if (item.effect?.wind) {
        sim.boat.windEnergy = 1.0;
      }
      soundEngine.playChime(784);
      notify(`Used ${item.name}!`);
      setMerchantTick((v) => v + 1);
      syncHud();
      return true;
    },
    [notify, syncHud]
  );

  const handleQuickHeal = useCallback(() => {
    const sim = simRef.current;
    if (!started || sim.paused || sim.stats.isGameOver) return;
    if (sim.stats.hp >= sim.stats.maxHp) {
      notify('Health is already full!');
      return;
    }
    const order = ['bread_loaf', 'roast_venison', 'health_potion', 'wind_tonic'];
    for (const id of order) {
      if ((sim.stats.inventory?.[id] || 0) > 0) {
        handleUseInventoryItem(id);
        return;
      }
    }
    notify('No food or potions in satchel! Visit a Merchant.');
  }, [started, handleUseInventoryItem, notify]);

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
        commitCareerProgress();
      }
      syncHud();
    },
    [notify, syncHud, commitCareerProgress]
  );

  const damagePlayer = useCallback(
    (amount, reason) => {
      const sim = simRef.current;
      const st = sim.stats;
      if (st.isDying || st.isGameOver || st.invulnTimer > 0) return;

      st.hp = Math.max(0, st.hp - amount);
      st.invulnTimer = 0.65;
      st.shakeIntensity = Math.min(1.5, st.shakeIntensity + 0.7);
      st.damageFlash = 1.0;
      soundEngine.playArrowHit();
      notify(`${reason} (-${amount}% Health)`);

      if (st.hp <= 0) {
        st.isGameOver = true;
        st.shakeIntensity = 1.6;
        st.deathReason = `Overpowered by a ${reason.replace(' Attack', '')} on the riverbank.`;
        exitLockIfAny();
        commitCareerProgress();
        soundEngine.playExplosion(false);
      }
      syncHud();
    },
    [notify, syncHud, exitLockIfAny, commitCareerProgress]
  );

  const handleFire = useCallback(() => {
    const sim = simRef.current;
    if (!started || sim.paused || sim.stats.isDying || sim.stats.isGameOver) return;
    if (sim.controlMode === CONTROL_MODES.SAILING) {
      sim.fireMissile?.();
    } else if (sim.controlMode === CONTROL_MODES.ON_FOOT) {
      const wm = sim.player.weaponMode || 'bow';
      if (wm === 'sword') sim.swingSword?.();
      else if (wm === 'rifle') sim.fireRifle?.();
      else sim.fireArrow?.();
    }
  }, [started]);

  const selectWeapon = useCallback(
    (weaponMode) => {
      const sim = simRef.current;
      sim.player.weaponMode = weaponMode;
      const labels = { bow: 'Recurve Bow', sword: 'Tactical Longsword', rifle: 'Carbine Rifle' };
      soundEngine.playWeaponDraw?.();
      notify(`Equipped: ${labels[weaponMode] || weaponMode}`);
      syncHud();
    },
    [notify, syncHud]
  );

  const cycleWeapon = useCallback(() => {
    const order = ['bow', 'sword', 'rifle'];
    const cur = simRef.current.player.weaponMode || 'bow';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    selectWeapon(next);
  }, [selectWeapon]);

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
    setIsPaused(false);
    setFullMapOpen(false);
    setActiveMerchant(null);
    setStarted(true);
    toggleAudio(true);
    notify('Explore the bank, ride the bike, or press [E] to board your ship!');
  }, [toggleAudio, notify]);

  const handleRestart = useCallback(() => {
    commitCareerProgress();
    const sim = simRef.current;
    sim.stats.hp = 100;
    sim.stats.maxHp = 100;
    sim.stats.ammo = 10;
    sim.stats.gold = 120;
    sim.stats.quiverArrows = 30;
    sim.stats.inventory = { bread_loaf: 2, health_potion: 1 };
    sim.stats.equipment = { bow: false, armor: false, boots: false };
    sim.stats.score = 0;
    sim.stats.dragonsSlain = 0;
    sim.stats.beastsHunted = 0;
    sim.stats.orbs = 0;
    sim.stats.distance = 0;
    committedRunStatsRef.current = { dragons: 0, beasts: 0, orbs: 0, distance: 0 };
    sim.stats.invulnTimer = 0;
    sim.stats.shakeIntensity = 0;
    sim.stats.damageFlash = 0;
    sim.stats.isDying = false;
    sim.stats.deathTimer = 0;
    sim.stats.isGameOver = false;
    sim.stats.deathReason = '';
    setIsPaused(false);
    setFullMapOpen(false);
    setActiveMerchant(null);

    sim.controlMode = CONTROL_MODES.ON_FOOT;
    sim.activeCarIndex = 0;
    sim.hasMovedSinceStart = false;
    sim.orbitYaw = riverTangentAngle(0) + 0.5;
    sim.orbitPitch = 0.24;
    sim.touch.joyX = 0;
    sim.touch.joyY = 0;
    sim.touch.left = false;
    sim.touch.right = false;
    sim.touch.gas = false;
    sim.touch.brake = false;
    sim.touch.boost = false;
    sim.touch.jump = false;

    sim.boat.x = SHORE_X0 - 2.6;
    sim.boat.z = 0;
    sim.boat.yaw = riverTangentAngle(0);
    sim.boat.speed = 0;
    sim.boat.steerVel = 0;
    sim.boat.windEnergy = 1.0;

    sim.player.x = SHORE_X0 + 0.3;
    sim.player.z = 0.15;
    sim.player.y = DOCK_Y;
    sim.player.vy = 0;
    sim.player.isGrounded = true;
    sim.player.yaw = riverTangentAngle(0) + 0.5;
    sim.player.speed = 0;
    sim.player.weaponMode = 'bow';
    sim.player.bowShootTimer = 0;
    sim.player.swordSwingTimer = 0;
    sim.player.rifleShootTimer = 0;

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
    sim.resetArrows?.();
    sim.resetNPCs?.();
    syncHud();
    notify('New Adventure Begun!');
  }, [notify, syncHud]);

  useEffect(() => {
    simRef.current.started = started;
    simRef.current.paused = isPaused || fullMapOpen || !!activeMerchant;
    if (isPaused || fullMapOpen || activeMerchant) {
      soundEngine.updateBikeEngine(false, 0, false);
    }
  }, [started, isPaused, fullMapOpen, activeMerchant]);

  useEffect(() => {
    simRef.current.outfit = getOutfitById(profile.outfitId);
  }, [profile.outfitId]);

  const handleChangeName = useCallback((name) => {
    setProfile((curr) => {
      const next = { ...curr, playerName: name };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleSelectOutfit = useCallback((outfitId) => {
    simRef.current.outfit = getOutfitById(outfitId);
    setProfile((curr) => {
      const next = { ...curr, outfitId };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    if (!started || simRef.current.stats.isGameOver) return;
    exitLockIfAny();
    commitCareerProgress();
    setFullMapOpen(false);
    setIsPaused((prev) => !prev);
  }, [started, exitLockIfAny, commitCareerProgress]);

  const handleToggleMap = useCallback(() => {
    if (!started || simRef.current.stats.isGameOver || isPaused) return;
    setFullMapOpen((prev) => {
      const next = !prev;
      if (next) exitLockIfAny();
      return next;
    });
  }, [started, isPaused, exitLockIfAny]);

  const handleQuitToProfile = useCallback(() => {
    handleRestart();
    setIsPaused(false);
    setFullMapOpen(false);
    setActiveMerchant(null);
    setStarted(false);
    exitLockIfAny();
  }, [handleRestart, exitLockIfAny]);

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

  // Global keyboard & pointer controls (pointer lock, right/left drag fallback, right-side touch-drag)
  useEffect(() => {
    let activeCamPointerId = null;
    let activePointerType = null;
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;

    const applyOrbitDelta = (dx, dy, sensitivity = 0.005) => {
      simRef.current.hasMovedSinceStart = true;
      simRef.current.orbitYaw -= dx * sensitivity;
      simRef.current.orbitPitch = THREE.MathUtils.clamp(
        simRef.current.orbitPitch + dy * (sensitivity * 0.78),
        -0.32,
        1.12
      );
    };

    const onKeyDown = (e) => {
      if (e.code === 'Space' && started && !isPaused && !fullMapOpen) e.preventDefault();
      simRef.current.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'Escape') {
        if (activeMerchant) setActiveMerchant(null);
        else if (fullMapOpen) setFullMapOpen(false);
        else handleTogglePause();
      } else if (e.code === 'KeyM' && !activeMerchant) {
        handleToggleMap();
      } else if (e.code === 'KeyE') {
        handleInteract();
      } else if (e.code === 'KeyQ' && !activeMerchant) {
        handleQuickHeal();
      } else if (e.code === 'KeyF' && !activeMerchant) {
        handleFire();
      } else if (e.code === 'Digit1' && !activeMerchant) {
        selectWeapon('bow');
      } else if (e.code === 'Digit2' && !activeMerchant) {
        selectWeapon('sword');
      } else if (e.code === 'Digit3' && !activeMerchant) {
        selectWeapon('rifle');
      } else if (e.code === 'KeyC') {
        cycleCam();
      } else if (e.code === 'KeyL') {
        cycleTod();
      } else if (e.code === 'KeyN') {
        toggleAudio();
      } else if (e.code === 'KeyH') {
        setHudHidden((prev) => !prev);
      }
    };

    const onKeyUp = (e) => {
      simRef.current.keys[e.code] = false;
    };

    const onMouseMove = (e) => {
      if (simRef.current.paused) return;
      const lockedEl = document.pointerLockElement;
      if (lockedEl && lockedEl.tagName === 'CANVAS') {
        applyOrbitDelta(e.movementX || 0, e.movementY || 0, 0.0032);
      }
    };

    const onPointerLockChange = () => {
      simRef.current.isPointerLocked = document.pointerLockElement?.tagName === 'CANVAS';
    };

    const onContextMenu = (e) => {
      if (e.target.tagName === 'CANVAS') e.preventDefault();
    };

    const onPointerDown = (e) => {
      if (e.target.tagName !== 'CANVAS' || simRef.current.paused) return;
      // Touch camera look: track touches anywhere on canvas (preferring right side when touch controls active)
      if (e.pointerType !== 'mouse') {
        if (activeCamPointerId !== null) return;
        activeCamPointerId = e.pointerId;
        activePointerType = e.pointerType;
        simRef.current.isDragging = true;
        dragDist = 0;
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }

      // Desktop mouse: if already pointer-locked, left click shoots immediately
      if (document.pointerLockElement === e.target) {
        if (e.button === 0 && started) {
          handleFire();
        }
        return;
      }

      // Not pointer-locked: support both right-click drag fallback (button 2) and left-click drag/lock (button 0)
      if (e.button !== 0 && e.button !== 2) return;
      if (activeCamPointerId !== null) return;
      activeCamPointerId = e.pointerId;
      activePointerType = 'mouse';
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
      if (dragDist > 4) {
        const sens = activePointerType === 'mouse' ? 0.0055 : 0.0062;
        applyOrbitDelta(dx, dy, sens);
      }
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerUp = (e) => {
      if (e.pointerId !== activeCamPointerId) return;
      const wasClick = dragDist < 8 && e.target.tagName === 'CANVAS';
      if (wasClick && started) {
        if (e.pointerType === 'mouse' && e.button === 0) {
          handleFire();
          if (document.pointerLockElement !== e.target && e.target.requestPointerLock) {
            try {
              const maybePromise = e.target.requestPointerLock();
              if (maybePromise && typeof maybePromise.catch === 'function') {
                maybePromise.catch(() => {});
              }
            } catch {
              // ignore pointer lock restrictions
            }
          }
        } else if (e.pointerType !== 'mouse' && simRef.current.controlMode === CONTROL_MODES.SAILING) {
          handleFire();
        }
      }
      activeCamPointerId = null;
      activePointerType = null;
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
    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, [
    started,
    isPaused,
    fullMapOpen,
    activeMerchant,
    handleInteract,
    handleQuickHeal,
    handleFire,
    selectWeapon,
    handleTogglePause,
    handleToggleMap,
    cycleCam,
    cycleTod,
    toggleAudio,
  ]);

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
        <Beasts
          simRef={simRef}
          damagePlayer={damagePlayer}
          syncHud={syncHud}
          notify={notify}
        />
        <NPCManager
          simRef={simRef}
          damagePlayer={damagePlayer}
          syncHud={syncHud}
          notify={notify}
        />
        <Arrows simRef={simRef} />
        <Birds simRef={simRef} />
        <CameraController simRef={simRef} />
      </Canvas>

      <HUD
        hud={hud}
        started={started}
        isPaused={isPaused}
        playerName={profile.playerName}
        hudHidden={hudHidden}
        showTouchControls={showTouchControls}
        toast={toast}
        audioEnabled={audioEnabled}
        onRestart={handleRestart}
        onCycleCam={cycleCam}
        onCycleTod={cycleTod}
        onCycleWeapon={cycleWeapon}
        onFire={handleFire}
        onToggleAudio={() => toggleAudio()}
        onToggleHud={() => setHudHidden((prev) => !prev)}
        onTogglePause={handleTogglePause}
        onToggleMap={handleToggleMap}
        onToggleTouchControls={() => {
          userToggledTouchRef.current = true;
          setShowTouchControls((prev) => !prev);
        }}
        lockReticleRef={lockReticleRef}
      />

      {started && !hud.isGameOver && !hudHidden && !isPaused && (
        <MiniMap
          simRef={simRef}
          fullMapOpen={fullMapOpen}
          onToggleFullMap={handleToggleMap}
          compact={showTouchControls}
        />
      )}

      {activeMerchant && (
        <MerchantModal
          key={merchantTick}
          merchant={activeMerchant}
          playerState={simRef.current.stats}
          onBuy={handleBuyItem}
          onSell={handleSellItem}
          onUseItem={handleUseInventoryItem}
          onClose={() => setActiveMerchant(null)}
        />
      )}

      {(!started || isPaused) && !hud.isGameOver && (
        <GameMenu
          mode={isPaused ? 'pause' : 'start'}
          profile={profile}
          onChangeName={handleChangeName}
          onSelectOutfit={handleSelectOutfit}
          onStart={handleStart}
          onResume={() => setIsPaused(false)}
          onRestart={handleRestart}
          onQuitToProfile={handleQuitToProfile}
        />
      )}

      {showTouchControls && started && !isPaused && !fullMapOpen && !hud.isGameOver && !hudHidden && (
        <MobileControls
          simRef={simRef}
          hud={hud}
          onInteract={handleInteract}
          onFire={handleFire}
        />
      )}
    </div>
  );
}
