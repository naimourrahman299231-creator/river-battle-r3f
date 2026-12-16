import React from 'react';
import {
  CAM_MODES,
  CAM_SHORT,
  CONTROL_MODES,
  MODE_LABELS,
  TOD_PRESETS,
} from '../utils/worldMath.js';

export default function HUD({
  hud,
  started,
  isPaused,
  playerName,
  hudHidden,
  showTouchControls,
  toast,
  audioEnabled,
  onRestart,
  onCycleCam,
  onCycleTod,
  onCycleWeapon,
  onFire,
  onToggleAudio,
  onToggleHud,
  onTogglePause,
  onToggleMap,
  onToggleTouchControls,
  lockReticleRef,
}) {
  const hpPct = Math.max(0, Math.round((hud.hp / hud.maxHp) * 100));
  const hpGradient =
    hpPct > 55
      ? 'linear-gradient(90deg, #10b981, #34d399)'
      : hpPct > 25
        ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
        : 'linear-gradient(90deg, #dc2626, #f87171)';

  return (
    <>
      <div
        className="damage-vignette"
        style={{ opacity: Math.min(0.85, hud.damageFlash * 0.85) }}
      />

      {!hudHidden && (
        <div className="hud-panel glass">
          <h1 className="hud-title">
            <span className="hud-brand">Aetheria Warship</span>
            <span className={`mode-badge ${hud.mode.toLowerCase()}`}>
              {MODE_LABELS[hud.mode]}
            </span>
          </h1>
          <div className="bar-label" style={{ marginBottom: '6px' }}>
            <span>
              <b style={{ color: '#e2e8f0' }}>{playerName || 'Captain'}</b> &middot; Score:{' '}
              <b style={{ color: '#fde047' }}>{Math.floor(hud.score)}</b>
            </span>
            <span>🪙 <b style={{ color: '#fde047' }}>{hud.gold ?? 120}</b> &middot; 🏹 <b style={{ color: '#bae6fd' }}>{hud.quiverArrows ?? 30}</b></span>
          </div>

          <div className="bar-label">
            <span>{hud.mode === CONTROL_MODES.ON_FOOT ? 'Health' : 'Hull Integrity'}</span>
            <span>{hpPct}%</span>
          </div>
          <div className="bar-wrap">
            <div
              className="health-fill"
              style={{ width: `${hpPct}%`, background: hpGradient }}
            />
          </div>

          <div className="bar-label">
            <span>Wind Surge</span>
            <span>
              Missiles: {hud.ammo} / {hud.maxAmmo}
            </span>
          </div>
          <div className="bar-wrap" style={{ height: '6px', marginBottom: '8px' }}>
            <div
              className="wind-fill"
              style={{ width: `${Math.round(hud.windEnergy * 100)}%` }}
            />
          </div>

          <div className="stat-grid">
            <div>
              Dragons <span className="stat-val">{hud.dragonsSlain}</span>
            </div>
            <div>
              Orbs <span className="stat-val">{hud.orbs}</span>
            </div>
            <div>
              Distance <span className="stat-val">{Math.floor(hud.distance)} m</span>
            </div>
            <div>
              Speed <span className="stat-val">{hud.speedKmh} KM/H</span>
            </div>
            <div>
              Sky <span className="stat-val">{TOD_PRESETS[hud.todIndex].name}</span>
            </div>
            <div>
              Camera <span className="stat-val">{CAM_SHORT[hud.camMode]}</span>
            </div>
          </div>
        </div>
      )}

      {!hudHidden && (
        <div className="toolbar">
          {hud.mode === CONTROL_MODES.ON_FOOT && (
            <button className="pill-btn" onClick={onCycleWeapon} title="Switch Weapon (1 / 2 / 3)">
              Weapon: {hud.weaponMode === 'sword' ? '⚔️ Sword' : hud.weaponMode === 'rifle' ? '🔫 Rifle' : '🏹 Bow'}
            </button>
          )}
          <button className="pill-btn" onClick={onCycleCam} title="Cycle Camera (C)">
            Cam: {CAM_MODES[hud.camMode]}
          </button>
          <button className="pill-btn" onClick={onCycleTod} title="Cycle Sky (L)">
            Sky: {TOD_PRESETS[hud.todIndex].name}
          </button>
          {hud.mode === CONTROL_MODES.SAILING && (
            <button className="pill-btn" onClick={onFire} title="Fire Homing Missile (F / Click)">
              Fire Missile (F)
            </button>
          )}
          <button
            className={`pill-btn ${audioEnabled ? 'active' : ''}`}
            onClick={onToggleAudio}
            title="Toggle Audio (N)"
          >
            Audio: {audioEnabled ? 'On' : 'Off'}
          </button>
          <button
            className={`pill-btn ${showTouchControls ? 'active' : ''}`}
            onClick={onToggleTouchControls}
            title="Toggle On-Screen Touch Controls"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="6" width="20" height="12" rx="4" />
              <path d="M6 12h4M8 10v4" />
              <circle cx="15.5" cy="11" r="0.9" fill="currentColor" />
              <circle cx="17.5" cy="13" r="0.9" fill="currentColor" />
            </svg>
            <span>Touch: {showTouchControls ? 'On' : 'Off'}</span>
          </button>
          <button className="pill-btn" onClick={onToggleMap} title="World Map (M)">
            Map (M)
          </button>
          <button className="pill-btn" onClick={onToggleHud} title="Hide HUD (H)">
            Cinema (H)
          </button>
          {started && !hud.isGameOver && (
            <button
              className={`pill-btn ${isPaused ? 'active' : ''}`}
              onClick={onTogglePause}
              title="Menu / Pause (ESC)"
              style={{ borderColor: 'rgba(250, 204, 21, 0.55)', color: '#fef08a' }}
            >
              MENU / PAUSE (ESC)
            </button>
          )}
        </div>
      )}

      {!hudHidden && started && !isPaused && !showTouchControls && (
        <div className="controls-bar glass">
          {hud.mode === CONTROL_MODES.ON_FOOT && (
            <>
              <b>W/A/S/D</b> Move &middot; <b>Alt</b> Walk &middot; <b>Shift</b> Sprint &middot; <b>Space</b> Jump &middot;{' '}
              <b>1/2/3</b> Bow/Sword/Rifle &middot; <b>F / Click</b> Attack &middot; <b>E</b> Interact &middot; <b>Q</b> Heal
            </>
          )}
          {hud.mode === CONTROL_MODES.DRIVING_BIKE && (
            <>
              <b>W/S</b> Throttle / Brake &middot; <b>A/D</b> Steer &middot; <b>Shift</b> Boost &middot;{' '}
              <b>E</b> Dismount &middot; <b>Drag</b> Orbit &middot; <b>C</b> Cam &middot; <b>L</b> Sky
            </>
          )}
          {hud.mode === CONTROL_MODES.DRIVING_CAR && (
            <>
              <b>W/S</b> Accelerate / Reverse &middot; <b>A/D</b> Steer &middot; <b>Shift</b> Turbo &middot;{' '}
              <b>E</b> Exit Car &middot; <b>Drag</b> Orbit &middot; <b>C</b> Cam &middot; <b>L</b> Sky
            </>
          )}
          {hud.mode === CONTROL_MODES.SAILING && (
            <>
              <b>W/S</b> Sail &middot; <b>A/D</b> Steer &middot; <b>Space</b> Wind Surge &middot;{' '}
              <b>F / Click</b> Fire Missile &middot; <b>E</b> Disembark &middot; <b>C</b> Cam
            </>
          )}
        </div>
      )}

      {!hudHidden && started && !hud.isGameOver && hud.interactionPrompt && (
        <div className="interact-prompt glass">{hud.interactionPrompt}</div>
      )}

      <div ref={lockReticleRef} className="lock-reticle" style={{ display: 'none' }}>
        <div className="ring" />
        <div className="tag">DRAGON LOCK</div>
      </div>

      {toast && <div className="toast-pill glass">{toast}</div>}

      {hud.isGameOver && (
        <div className="modal-overlay">
          <div
            className="modal-card glass"
            style={{ borderColor: 'rgba(248, 113, 113, 0.45)' }}
          >
            <h2
              style={{
                background: 'linear-gradient(90deg, #fca5a5, #fde047)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              {hud.mode === CONTROL_MODES.ON_FOOT ? 'Fallen in the Wild' : 'Vessel Destroyed'}
            </h2>
            <p>{hud.deathReason || 'Your wooden warship succumbed to the perils of Aetheria River.'}</p>
            <div className="go-stats">
              <div className="go-box">
                <span>Dragons Slain</span>
                <strong>{hud.dragonsSlain}</strong>
              </div>
              <div className="go-box">
                <span>Orbs Collected</span>
                <strong>{hud.orbs}</strong>
              </div>
              <div className="go-box">
                <span>Distance Traveled</span>
                <strong>{Math.floor(hud.distance)} m</strong>
              </div>
              <div className="go-box">
                <span>Final Score</span>
                <strong>{Math.floor(hud.score)}</strong>
              </div>
            </div>
            <button className="primary-btn" onClick={onRestart}>
              Play Again
            </button>
          </div>
        </div>
      )}
    </>
  );
}
