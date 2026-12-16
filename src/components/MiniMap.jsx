import React, { useEffect, useRef } from 'react';
import {
  BRIDGE_CX,
  BRIDGE_HALF_W,
  BRIDGE_SPAN_HALF,
  BRIDGE_Z,
  CONTROL_MODES,
  DOCK_HALF_W,
  DOCK_MAX_X,
  DOCK_MIN_X,
  DOCK_Z,
  SNOW_OUTPOST_ZS,
  getActiveTarget,
  getSnowFactor,
  riverCenterX,
  riverHalfWidth,
} from '../utils/worldMath.js';

function getHeadingYaw(sim) {
  const mode = sim.controlMode;
  if (mode === CONTROL_MODES.SAILING) return sim.boat.yaw + sim.orbitYaw;
  if (mode === CONTROL_MODES.DRIVING_BIKE) return sim.bike.yaw + sim.orbitYaw;
  if (mode === CONTROL_MODES.DRIVING_CAR) {
    const car = sim.cars?.[sim.activeCarIndex] || sim.cars?.[0];
    return (car ? car.yaw : 0) + sim.orbitYaw;
  }
  return sim.hasMovedSinceStart ? sim.orbitYaw : sim.player.yaw;
}

function getEntityYaw(sim) {
  const mode = sim.controlMode;
  if (mode === CONTROL_MODES.SAILING) return sim.boat.yaw;
  if (mode === CONTROL_MODES.DRIVING_BIKE) return sim.bike.yaw;
  if (mode === CONTROL_MODES.DRIVING_CAR) {
    const car = sim.cars?.[sim.activeCarIndex] || sim.cars?.[0];
    return car ? car.yaw : 0;
  }
  return sim.player.yaw;
}

function worldToRadar(wx, wz, tx, tz, camYaw, scale, cx, cy) {
  const dx = wx - tx;
  const dz = wz - tz;
  const cosY = Math.cos(camYaw);
  const sinY = Math.sin(camYaw);
  const rx = dx * cosY - dz * sinY;
  const ry = dx * sinY + dz * cosY;
  return [cx + rx * scale, cy + ry * scale];
}

function drawBiomeStrips(ctx, zMin, zMax, step, halfWidth) {
  for (let z = zMin; z < zMax; z += step) {
    const zNext = z + step;
    const snow = getSnowFactor((z + zNext) * 0.5);
    const r = Math.round(22 + (226 - 22) * snow);
    const g = Math.round(101 + (238 - 101) * snow);
    const b = Math.round(52 + (248 - 52) * snow);
    const cx0 = riverCenterX(z);
    const cx1 = riverCenterX(zNext);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.moveTo(cx0 - halfWidth, z);
    ctx.lineTo(cx0 + halfWidth, z);
    ctx.lineTo(cx1 + halfWidth, zNext + 0.6);
    ctx.lineTo(cx1 - halfWidth, zNext + 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRiverRibbon(ctx, zMin, zMax, step) {
  const leftPts = [];
  const rightPts = [];
  for (let z = zMin; z <= zMax; z += step) {
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    leftPts.push([cx - hw, z]);
    rightPts.push([cx + hw, z]);
  }
  if (leftPts.length < 2) return;

  ctx.beginPath();
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  for (let i = 1; i < leftPts.length; i++) {
    ctx.lineTo(leftPts[i][0], leftPts[i][1]);
  }
  for (let i = rightPts.length - 1; i >= 0; i--) {
    ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = '#0369a1';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
  ctx.stroke();

  // Docks & Grand Bridge
  ctx.fillStyle = '#d97706';
  ctx.fillRect(DOCK_MIN_X, DOCK_Z - DOCK_HALF_W, DOCK_MAX_X - DOCK_MIN_X, DOCK_HALF_W * 2);

  if (BRIDGE_Z >= zMin - 20 && BRIDGE_Z <= zMax + 20) {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(
      BRIDGE_CX - BRIDGE_SPAN_HALF,
      BRIDGE_Z - BRIDGE_HALF_W,
      BRIDGE_SPAN_HALF * 2,
      BRIDGE_HALF_W * 2
    );
  }

  ctx.fillStyle = '#7dd3fc';
  for (let i = 0; i < SNOW_OUTPOST_ZS.length; i++) {
    const oz = SNOW_OUTPOST_ZS[i];
    if (oz >= zMin - 15 && oz <= zMax + 15) {
      const ox = riverCenterX(oz) + riverHalfWidth(oz) + 3.2;
      ctx.fillRect(ox - 3.5, oz - 3.2, 7.0, 6.4);
    }
  }
}

function drawDot(ctx, x, y, radius, fill, stroke = null, glow = null) {
  ctx.save();
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 7;
  }
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBoatIcon(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.72, size * 0.35);
  ctx.lineTo(0, size * 0.85);
  ctx.lineTo(-size * 0.72, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = '#38bdf8';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#eff6ff';
  ctx.stroke();
  ctx.restore();
}

function drawPlayerArrow(ctx, x, y, angle, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.72, size * 0.78);
  ctx.lineTo(0, size * 0.36);
  ctx.lineTo(-size * 0.72, size * 0.78);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#f59e0b';
  ctx.stroke();
  ctx.restore();
}

export default function MiniMap({ simRef, fullMapOpen, onToggleFullMap, compact }) {
  const radarCanvasRef = useRef(null);
  const fullCanvasRef = useRef(null);

  // Throttled ~30 FPS 2D Canvas Radar & Full Map Renderer
  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;

    const renderRadar = (sim) => {
      const canvas = radarCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssSize = compact ? 104 : 154;
      if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
        canvas.width = cssSize * dpr;
        canvas.height = cssSize * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const half = cssSize * 0.5;
      const radius = half - 5;
      const worldRadius = 78;
      const scale = radius / worldRadius;
      const active = getActiveTarget(sim);
      const camYaw = getHeadingYaw(sim);
      const entYaw = getEntityYaw(sim);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssSize, cssSize);

      // Clip circular radar
      ctx.beginPath();
      ctx.arc(half, half, radius, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#0f291e';
      ctx.fillRect(0, 0, cssSize, cssSize);

      // World transform for terrain, river & docks
      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(camYaw);
      ctx.scale(scale, scale);
      ctx.translate(-active.x, -active.z);

      const zMin = active.z - worldRadius * 1.45;
      const zMax = active.z + worldRadius * 1.45;
      drawBiomeStrips(ctx, zMin, zMax, 8, 220);
      drawRiverRibbon(ctx, zMin, zMax, 5);
      ctx.restore();

      // Subtle radar range ring & crosshair
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(half, half, radius * 0.52, 0, Math.PI * 2);
      ctx.stroke();

      const clampToRadar = (mx, my) => {
        const vx = mx - half;
        const vy = my - half;
        const d = Math.hypot(vx, vy);
        const maxR = radius - 6;
        if (d <= maxR) return [mx, my, false];
        return [half + (vx / d) * maxR, half + (vy / d) * maxR, true];
      };

      // Spirit Orbs (glowing cyan)
      const orbs = sim.activeOrbs || [];
      for (let i = 0; i < orbs.length; i++) {
        const gp = orbs[i].group?.position;
        if (!gp) continue;
        const [ox, oy] = worldToRadar(gp.x, gp.z, active.x, active.z, camYaw, scale, half, half);
        if (Math.hypot(ox - half, oy - half) <= radius - 3) {
          drawDot(ctx, ox, oy, 2.8, '#67e8f9', '#ecfeff', '#22d3ee');
        }
      }

      // NPCs (Villagers=green, Merchants=yellow, Guards=blue, Hostile Hunters=red)
      const npcs = sim.npcs || [];
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (!n.alive) continue;
        const [nx, ny] = worldToRadar(n.x, n.z, active.x, active.z, camYaw, scale, half, half);
        if (Math.hypot(nx - half, ny - half) <= radius - 3) {
          if (n.role === 'villager') {
            drawDot(ctx, nx, ny, 2.3, '#22c55e');
          } else if (n.role === 'merchant') {
            drawDot(ctx, nx, ny, 3.2, '#facc15', '#713f12', '#eab308');
          } else if (n.role === 'guard') {
            drawDot(ctx, nx, ny, 2.9, '#3b82f6', '#dbeafe');
          } else if (n.role === 'hunter') {
            const aggro = n.aggro;
            drawDot(ctx, nx, ny, aggro ? 3.4 : 2.8, '#ef4444', aggro ? '#fef2f2' : null, aggro ? '#ef4444' : null);
          }
        }
      }

      // Beasts (Tigers & Lions - red dots)
      const beasts = sim.beasts || [];
      for (let i = 0; i < beasts.length; i++) {
        const b = beasts[i];
        if (!b.alive) continue;
        const [bx, by] = worldToRadar(b.x, b.z, active.x, active.z, camYaw, scale, half, half);
        if (Math.hypot(bx - half, by - half) <= radius - 3) {
          const isAggro = b.state === 'CHASE';
          drawDot(
            ctx,
            bx,
            by,
            isAggro ? 3.8 : 2.8,
            isAggro ? '#ef4444' : '#f87171',
            isAggro ? '#fef2f2' : null,
            isAggro ? '#ef4444' : null
          );
        }
      }

      // Dragons (red threat dots)
      const dragons = sim.dragons || [];
      for (let i = 0; i < dragons.length; i++) {
        const gp = dragons[i].group?.position;
        if (!gp) continue;
        const [dx, dy, edge] = clampToRadar(
          ...worldToRadar(gp.x, gp.z, active.x, active.z, camYaw, scale, half, half)
        );
        drawDot(ctx, dx, dy, edge ? 3.0 : 4.2, '#ef4444', '#fee2e2', '#dc2626');
      }

      // Parked Vehicles (pinned to radar rim if far so you can always find your way back)
      if (sim.controlMode !== CONTROL_MODES.SAILING && sim.boat) {
        const [bx, by] = clampToRadar(
          ...worldToRadar(sim.boat.x, sim.boat.z, active.x, active.z, camYaw, scale, half, half)
        );
        drawBoatIcon(ctx, bx, by, 5.2);
      }

      if (sim.controlMode !== CONTROL_MODES.DRIVING_BIKE && sim.bike) {
        const [kx, ky] = clampToRadar(
          ...worldToRadar(sim.bike.x, sim.bike.z, active.x, active.z, camYaw, scale, half, half)
        );
        drawDot(ctx, kx, ky, 4.0, '#facc15', '#422006', '#eab308');
      }

      if (sim.cars) {
        for (let i = 0; i < sim.cars.length; i++) {
          if (sim.controlMode === CONTROL_MODES.DRIVING_CAR && i === sim.activeCarIndex) continue;
          const c = sim.cars[i];
          const [cx, cy] = clampToRadar(
            ...worldToRadar(c.x, c.z, active.x, active.z, camYaw, scale, half, half)
          );
          drawDot(ctx, cx, cy, 4.0, '#22d3ee', '#083344', '#06b6d4');
        }
      }

      // Center Directional Arrow
      drawPlayerArrow(ctx, half, half, camYaw - entYaw, compact ? 5.6 : 7.0);
      ctx.restore();

      // Outer Glass Ring + Rotating 'N' North Indicator
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.beginPath();
      ctx.arc(half, half, radius, 0, Math.PI * 2);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.stroke();

      const nx = half + Math.sin(camYaw) * (radius - 2);
      const ny = half - Math.cos(camYaw) * (radius - 2);
      ctx.beginPath();
      ctx.arc(nx, ny, compact ? 7.5 : 8.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#fde047';
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = `800 ${compact ? 8 : 9.5}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', nx, ny + 0.5);
      ctx.restore();
    };

    const renderFullMap = (sim) => {
      const canvas = fullCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const active = getActiveTarget(sim);
      const entYaw = getEntityYaw(sim);
      // North-up tactical view spanning ~760m of river around active target
      const spanZ = 760;
      const scale = h / spanZ;
      const centerZ = active.z - 190;
      const centerX = riverCenterX(centerZ);
      const zMin = centerZ - spanZ * 0.55;
      const zMax = centerZ + spanZ * 0.55;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#081814';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(scale, scale);
      ctx.translate(-centerX, -centerZ);

      drawBiomeStrips(ctx, zMin, zMax, 14, 480);
      drawRiverRibbon(ctx, zMin, zMax, 8);
      ctx.restore();

      // Distance & Biome transition grid lines
      const firstMark = Math.ceil(zMin / 200) * 200;
      ctx.font = '700 11px system-ui, sans-serif';
      for (let mz = firstMark; mz <= zMax; mz += 200) {
        const sy = h * 0.5 + (mz - centerZ) * scale;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
        ctx.stroke();
        const snow = getSnowFactor(mz);
        const tag = snow > 0.65 ? 'SNOW BIOME' : snow < 0.15 ? 'JUNGLE' : 'TRANSITION';
        ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
        ctx.fillText(`${Math.abs(mz)} m · ${tag}`, 12, sy - 5);
      }

      const toFull = (wx, wz) => [
        w * 0.5 + (wx - centerX) * scale,
        h * 0.5 + (wz - centerZ) * scale,
      ];

      // Spirit Orbs
      const orbs = sim.activeOrbs || [];
      for (let i = 0; i < orbs.length; i++) {
        const gp = orbs[i].group?.position;
        if (!gp) continue;
        const [ox, oy] = toFull(gp.x, gp.z);
        drawDot(ctx, ox, oy, 3.8, '#67e8f9', '#ecfeff', '#22d3ee');
      }

      // NPCs on Full Tactical Map
      const npcs = sim.npcs || [];
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (!n.alive) continue;
        const [nx, ny] = toFull(n.x, n.z);
        if (n.role === 'villager') {
          drawDot(ctx, nx, ny, 2.8, '#22c55e');
        } else if (n.role === 'merchant') {
          drawDot(ctx, nx, ny, 4.2, '#facc15', '#713f12', '#eab308');
        } else if (n.role === 'guard') {
          drawDot(ctx, nx, ny, 3.6, '#3b82f6', '#dbeafe');
        } else if (n.role === 'hunter') {
          drawDot(ctx, nx, ny, 3.6, '#ef4444', n.aggro ? '#fef2f2' : null);
        }
      }

      // Beasts
      const beasts = sim.beasts || [];
      for (let i = 0; i < beasts.length; i++) {
        const b = beasts[i];
        if (!b.alive) continue;
        const [bx, by] = toFull(b.x, b.z);
        drawDot(ctx, bx, by, 3.6, '#f87171', b.state === 'CHASE' ? '#fff' : null);
      }

      // Dragons
      const dragons = sim.dragons || [];
      for (let i = 0; i < dragons.length; i++) {
        const gp = dragons[i].group?.position;
        if (!gp) continue;
        const [dx, dy] = toFull(gp.x, gp.z);
        drawDot(ctx, dx, dy, 5.2, '#ef4444', '#fef2f2', '#dc2626');
      }

      // Parked Vehicles
      if (sim.controlMode !== CONTROL_MODES.SAILING && sim.boat) {
        const [bx, by] = toFull(sim.boat.x, sim.boat.z);
        drawBoatIcon(ctx, bx, by, 7);
      }
      if (sim.controlMode !== CONTROL_MODES.DRIVING_BIKE && sim.bike) {
        const [kx, ky] = toFull(sim.bike.x, sim.bike.z);
        drawDot(ctx, kx, ky, 5, '#facc15', '#422006', '#eab308');
      }
      if (sim.cars) {
        for (let i = 0; i < sim.cars.length; i++) {
          if (sim.controlMode === CONTROL_MODES.DRIVING_CAR && i === sim.activeCarIndex) continue;
          const c = sim.cars[i];
          const [cx, cy] = toFull(c.x, c.z);
          drawDot(ctx, cx, cy, 5, '#22d3ee', '#083344', '#06b6d4');
        }
      }

      // Active Player / Vehicle Arrow
      const [px, py] = toFull(active.x, active.z);
      drawPlayerArrow(ctx, px, py, -entYaw, 8.5);
      ctx.restore();
    };

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastDraw < 33) return; // ~30 FPS cap
      lastDraw = now;
      const sim = simRef.current;
      if (!sim) return;
      renderRadar(sim);
      if (fullMapOpen) renderFullMap(sim);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [simRef, fullMapOpen, compact]);

  return (
    <>
      {/* Real-Time Corner Radar Mini-Map */}
      <button
        type="button"
        className={`minimap-wrap glass ${compact ? 'compact' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFullMap();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        title="Expand World Map (M)"
      >
        <canvas ref={radarCanvasRef} className="minimap-canvas" />
        <span className="minimap-hint">MAP [M]</span>
      </button>

      {/* Expandable Full-Screen Tactical World Map */}
      {fullMapOpen && (
        <div
          className="modal-overlay fullmap-overlay"
          onClick={onToggleFullMap}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="modal-card glass fullmap-card" onClick={(e) => e.stopPropagation()}>
            <div className="fullmap-header">
              <div>
                <h3>Tactical World Map</h3>
                <span className="fullmap-sub">North-Up River Navigation &amp; Biomes</span>
              </div>
              <button type="button" className="pill-btn" onClick={onToggleFullMap}>
                Close (M)
              </button>
            </div>

            <div className="fullmap-canvas-wrap">
              <canvas ref={fullCanvasRef} className="fullmap-canvas" />
            </div>

            <div className="fullmap-legend">
              <span><i className="leg-dot" style={{ background: '#ffffff', border: '1.5px solid #f59e0b' }} /> You</span>
              <span><i className="leg-dot" style={{ background: '#22c55e' }} /> Villagers</span>
              <span><i className="leg-dot" style={{ background: '#facc15' }} /> Merchants</span>
              <span><i className="leg-dot" style={{ background: '#3b82f6' }} /> Guards</span>
              <span><i className="leg-dot" style={{ background: '#ef4444' }} /> Hunters / Threats</span>
              <span><i className="leg-dot" style={{ background: '#38bdf8' }} /> Warship</span>
              <span><i className="leg-dot" style={{ background: '#67e8f9', boxShadow: '0 0 6px #22d3ee' }} /> Orbs</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
