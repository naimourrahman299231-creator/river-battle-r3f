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
  hudHidden,
  showTouchControls,
  toast,
  audioEnabled,
  onStart,
  onRestart,
  onCycleCam,
  onCycleTod,
  onFire,
  onToggleAudio,
  onToggleHud,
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
            <span>Score: <b style={{ color: '#fde047' }}>{Math.floor(hud.score)}</b></span>
            <span>Mode: <b style={{ color: '#f8fafc' }}>{MODE_LABELS[hud.mode]}</b></span>
          </div>

          <div className="bar-label">
            <span>Hull Integrity</span>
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
            title="Toggle Audio (M)"
          >
            Audio: {audioEnabled ? 'On' : 'Off'}
          </button>
          <button
            className={`pill-btn ${showTouchControls ? 'active' : ''}`}
            onClick={onToggleTouchControls}
            title="Toggle On-Screen Touch Controls"
          >
            Touch: {showTouchControls ? 'On' : 'Off'}
          </button>
          <button className="pill-btn" onClick={onToggleHud} title="Hide HUD (H)">
            Cinema (H)
          </button>
        </div>
      )}

      {!hudHidden && !showTouchControls && (
        <div className="controls-bar glass">
          {hud.mode === CONTROL_MODES.ON_FOOT && (
            <>
              <b>W/A/S/D</b> Move &middot; <b>Shift</b> Sprint &middot; <b>E</b> Board / Ride &middot;{' '}
              <b>Drag</b> Orbit &middot; <b>C</b> Cam &middot; <b>L</b> Sky &middot; <b>M</b> Audio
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

      {!started && (
        <div className="modal-overlay">
          <div className="modal-card glass">
            <h2>Aetheria: Dragon River Warship</h2>
            <p>
              Begin on the wooden dock beside your moored warship, off-road dirt bike, and 4x4 Snow
              Buggy. Explore the lush Jungle and Snow &amp; Glacier biomes on foot or by vehicle,
              then press <b>E</b> to board your warship and battle fire-breathing dragons!
            </p>
            <button className="primary-btn" onClick={onStart}>
              Begin Adventure
            </button>
          </div>
        </div>
      )}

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
              Vessel Destroyed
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
                <span>Distance Sailed</span>
                <strong>{Math.floor(hud.distance)} m</strong>
              </div>
              <div className="go-box">
                <span>Final Score</span>
                <strong>{Math.floor(hud.score)}</strong>
              </div>
            </div>
            <button className="primary-btn" onClick={onRestart}>
              Sail Again
            </button>
          </div>
        </div>
      )}
    </>
  );
}
