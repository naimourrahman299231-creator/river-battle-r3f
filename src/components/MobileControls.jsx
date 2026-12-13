import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CONTROL_MODES } from '../utils/worldMath.js';

const ACTION_BUTTON_LABELS = {
  BOARD_SHIP: 'Board Ship',
  DISEMBARK: 'Disembark',
  RIDE_BIKE: 'Ride Bike',
  DISMOUNT_BIKE: 'Dismount',
  DRIVE_CAR: 'Drive Car',
  EXIT_CAR: 'Exit Car',
};

function HoldTouchButton({ className, label, subLabel, onStateChange }) {
  const pointerIdRef = useRef(null);
  const [pressed, setPressed] = useState(false);

  const release = useCallback(
    (e) => {
      if (pointerIdRef.current === null) return;
      if (e && e.pointerId !== pointerIdRef.current) return;
      pointerIdRef.current = null;
      setPressed(false);
      onStateChange(false);
    },
    [onStateChange]
  );

  useEffect(() => () => onStateChange(false), [onStateChange]);

  return (
    <button
      type="button"
      className={`touch-btn ${className || ''} ${pressed ? 'pressed' : ''}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture not supported
        }
        setPressed(true);
        onStateChange(true);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        release(e);
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        release(e);
      }}
      onLostPointerCapture={release}
    >
      <span className="touch-btn-label">{label}</span>
      {subLabel && <span className="touch-btn-sub">{subLabel}</span>}
    </button>
  );
}

export default function MobileControls({ simRef, hud, onInteract, onFire }) {
  const joyBaseRef = useRef(null);
  const joyKnobRef = useRef(null);
  const joyPointerIdRef = useRef(null);
  const [joyActive, setJoyActive] = useState(false);

  const resetJoystick = useCallback(() => {
    joyPointerIdRef.current = null;
    setJoyActive(false);
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    const t = simRef.current.touch;
    t.joyX = 0;
    t.joyY = 0;
  }, [simRef]);

  useEffect(() => () => resetJoystick(), [resetJoystick]);

  const updateJoystickFromEvent = useCallback(
    (e) => {
      const base = joyBaseRef.current;
      const knob = joyKnobRef.current;
      if (!base || !knob) return;
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.36;

      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR && dist > 0.001) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }

      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;

      let nx = dx / maxR;
      let ny = -dy / maxR; // up is +1
      if (Math.abs(nx) < 0.08) nx = 0;
      if (Math.abs(ny) < 0.08) ny = 0;

      simRef.current.touch.joyX = nx;
      simRef.current.touch.joyY = ny;
    },
    [simRef]
  );

  const setGas = useCallback(
    (active) => {
      simRef.current.touch.gas = active;
    },
    [simRef]
  );

  const setBrake = useCallback(
    (active) => {
      simRef.current.touch.brake = active;
    },
    [simRef]
  );

  const setBoost = useCallback(
    (active) => {
      simRef.current.touch.boost = active;
    },
    [simRef]
  );

  const isOnFoot = hud.mode === CONTROL_MODES.ON_FOOT;
  const isSailing = hud.mode === CONTROL_MODES.SAILING;
  const interactLabel = hud.interactionAction
    ? ACTION_BUTTON_LABELS[hud.interactionAction] || 'Interact'
    : '';

  return (
    <div
      className="mobile-controls"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left-Side Analog Virtual Joystick */}
      <div className="touch-left">
        <div
          ref={joyBaseRef}
          className={`joy-base glass ${joyActive ? 'active' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (joyPointerIdRef.current !== null) return;
            joyPointerIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            setJoyActive(true);
            updateJoystickFromEvent(e);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== joyPointerIdRef.current) return;
            e.preventDefault();
            e.stopPropagation();
            updateJoystickFromEvent(e);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== joyPointerIdRef.current) return;
            e.stopPropagation();
            resetJoystick();
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== joyPointerIdRef.current) return;
            e.stopPropagation();
            resetJoystick();
          }}
          onLostPointerCapture={resetJoystick}
        >
          <span className="joy-tick top" />
          <span className="joy-tick bottom" />
          <span className="joy-tick left" />
          <span className="joy-tick right" />
          <div ref={joyKnobRef} className="joy-knob" />
        </div>
      </div>

      {/* Right-Side Context-Sensitive Action Cluster */}
      <div className="touch-right">
        <div className="touch-utility-row">
          {hud.interactionAction && (
            <button
              type="button"
              className="touch-btn touch-interact"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onInteract();
              }}
            >
              <span className="touch-btn-label">{interactLabel}</span>
              <span className="touch-btn-sub">E</span>
            </button>
          )}

          {isSailing && (
            <button
              type="button"
              className="touch-btn touch-fire"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onFire();
              }}
            >
              <span className="touch-btn-label">FIRE</span>
              <span className="touch-btn-sub">{hud.ammo}/{hud.maxAmmo}</span>
            </button>
          )}

          <HoldTouchButton
            className="touch-boost"
            label={isOnFoot ? 'SPRINT' : 'BOOST'}
            subLabel={isSailing ? 'WIND' : 'TURBO'}
            onStateChange={setBoost}
          />
        </div>

        <div className="touch-pedal-row">
          <HoldTouchButton
            className="touch-brake"
            label={isOnFoot ? 'BACK' : 'BRAKE'}
            subLabel={isOnFoot ? '▼' : 'REV'}
            onStateChange={setBrake}
          />
          <HoldTouchButton
            className="touch-gas"
            label={isOnFoot ? 'RUN' : 'GAS'}
            subLabel="▲"
            onStateChange={setGas}
          />
        </div>
      </div>
    </div>
  );
}
