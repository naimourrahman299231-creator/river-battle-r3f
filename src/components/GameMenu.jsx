import React from 'react';

export const OUTFIT_PRESETS = [
  {
    id: 'midnight',
    name: 'Midnight Navy',
    jacket: '#1e3a8a',
    pants: '#1e293b',
    shirt: '#f1f5f9',
    accent: '#38bdf8',
  },
  {
    id: 'crimson',
    name: 'Crimson Street',
    jacket: '#991b1b',
    pants: '#111827',
    shirt: '#fef2f2',
    accent: '#f87171',
  },
  {
    id: 'emerald',
    name: 'Jungle Spec',
    jacket: '#065f46',
    pants: '#1c1917',
    shirt: '#ecfdf5',
    accent: '#34d399',
  },
  {
    id: 'amber',
    name: 'Sunset Gold',
    jacket: '#b45309',
    pants: '#1e1b4b',
    shirt: '#fffbeb',
    accent: '#fbbf24',
  },
  {
    id: 'arctic',
    name: 'Arctic Ghost',
    jacket: '#cbd5e1',
    pants: '#334155',
    shirt: '#0f172a',
    accent: '#7dd3fc',
  },
  {
    id: 'viper',
    name: 'Violet Viper',
    jacket: '#5b21b6',
    pants: '#0f172a',
    shirt: '#f5f3ff',
    accent: '#c084fc',
  },
];

export const DEFAULT_PROFILE = {
  playerName: 'Captain Ray',
  outfitId: 'midnight',
  career: {
    bestScore: 0,
    dragonsSlain: 0,
    beastsHunted: 0,
    orbsCollected: 0,
    totalDistance: 0,
  },
};

export function loadProfile() {
  try {
    const raw = localStorage.getItem('aetheria_player_profile_v1');
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw);
    return {
      playerName: typeof parsed.playerName === 'string' ? parsed.playerName : DEFAULT_PROFILE.playerName,
      outfitId: OUTFIT_PRESETS.some((p) => p.id === parsed.outfitId) ? parsed.outfitId : 'midnight',
      career: {
        ...DEFAULT_PROFILE.career,
        ...(parsed.career || {}),
      },
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem('aetheria_player_profile_v1', JSON.stringify(profile));
  } catch {
    // ignore storage failures
  }
}

export function getOutfitById(id) {
  return OUTFIT_PRESETS.find((o) => o.id === id) || OUTFIT_PRESETS[0];
}

export default function GameMenu({
  mode,
  profile,
  onChangeName,
  onSelectOutfit,
  onStart,
  onResume,
  onRestart,
  onQuitToProfile,
}) {
  const isPause = mode === 'pause';

  return (
    <div className="modal-overlay game-menu-overlay">
      <div className="modal-card glass game-menu-card">
        <div className="menu-badge">{isPause ? 'GAME PAUSED' : 'PLAYER PROFILE & LOADOUT'}</div>
        <h2>Aetheria: River Battle</h2>
        <p className="menu-subtitle">
          {isPause
            ? 'Customize your look mid-adventure, review career stats, or resume the battle.'
            : 'Customize your survivor, equip your bow on the dock, ride off-road vehicles, and command the river warship.'}
        </p>

        <div className="profile-section">
          <label className="profile-label" htmlFor="player-name-input">
            Player Name
          </label>
          <input
            id="player-name-input"
            type="text"
            maxLength={20}
            className="profile-input"
            value={profile.playerName}
            placeholder="Enter callsign..."
            onChange={(e) => onChangeName(e.target.value)}
          />
        </div>

        <div className="profile-section">
          <div className="profile-label">Outfit Style (Live 3D Preview)</div>
          <div className="outfit-grid">
            {OUTFIT_PRESETS.map((preset) => {
              const selected = profile.outfitId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`outfit-chip ${selected ? 'selected' : ''}`}
                  onClick={() => onSelectOutfit(preset.id)}
                  title={preset.name}
                >
                  <span className="outfit-swatches">
                    <span className="swatch" style={{ background: preset.jacket }} />
                    <span className="swatch" style={{ background: preset.pants }} />
                  </span>
                  <span className="outfit-name">{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="profile-section">
          <div className="profile-label">Career Stats</div>
          <div className="career-grid">
            <div className="career-box">
              <span>Best Score</span>
              <strong>{Math.floor(profile.career.bestScore)}</strong>
            </div>
            <div className="career-box">
              <span>Dragons Slain</span>
              <strong>{profile.career.dragonsSlain}</strong>
            </div>
            <div className="career-box">
              <span>Beasts Hunted</span>
              <strong>{profile.career.beastsHunted}</strong>
            </div>
            <div className="career-box">
              <span>Distance</span>
              <strong>{Math.floor(profile.career.totalDistance)} m</strong>
            </div>
          </div>
        </div>

        <div className="menu-actions">
          {isPause ? (
            <>
              <button type="button" className="primary-btn" onClick={onResume}>
                RESUME GAME
              </button>
              <div className="menu-secondary-row">
                <button type="button" className="pill-btn menu-sec-btn" onClick={onRestart}>
                  Restart Run
                </button>
                <button type="button" className="pill-btn menu-sec-btn danger" onClick={onQuitToProfile}>
                  Quit to Profile
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="primary-btn" onClick={onStart}>
              START GAME
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
