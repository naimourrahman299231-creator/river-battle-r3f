import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CONTROL_MODES } from '../utils/worldMath.js';

const ACTION_BUTTON_LABELS = {
  BOARD_SHIP: 'ENTER',
  DISEMBARK: 'EXIT',
  RIDE_BIKE: 'ENTER',
  DISMOUNT_BIKE: 'EXIT',
  DRIVE_CAR: 'ENTER',
  EXIT_CAR: 'EXIT',
  TRADE_MERCHANT: 'TRADE',
};

const ACTION_BUTTON_SUBS = {
  BOARD_SHIP: 'SHIP [E]',
  DISEMBARK: 'DOCK [E]',
  RIDE_BIKE: 'BIKE [E]',
  DISMOUNT_BIKE: 'BIKE [E]',
  DRIVE_CAR: 'CAR [E]',
  EXIT_CAR: 'CAR [E]',
  TRADE_MERCHANT: 'SHOP [E]',
};

const JOY_DEADZONE = 0.12;
const JOY_MAX_RADIUS = 46;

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
  const joyZoneRef = useRef(null);
  const joyBaseRef = useRef(null);
  const joyKnobRef = useRef(null);
  const joyPointerIdRef = useRef(null);
  const joyOriginRef = useRef({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [joyCenter, setJoyCenter] = useState(null);

  const resetTouchAxes = useCallback(() => {
    const t = simRef.current.touch;
    t.joyX = 0;
    t.joyY = 0;
    t.left = false;
    t.right = false;
    t.gas = false;
    t.brake = false;
    t.boost = false;
    t.jump = false;
  }, [simRef]);

  const resetJoystick = useCallback(() => {
    joyPointerIdRef.current = null;
    setJoyActive(false);
    setJoyCenter(null);
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    const t = simRef.current.touch;
    t.joyX = 0;
    t.joyY = 0;
  }, [simRef]);

  useEffect(() => {
    resetJoystick();
    resetTouchAxes();
  }, [hud.mode, resetJoystick, resetTouchAxes]);

  useEffect(() => () => {
    resetJoystick();
    resetTouchAxes();
  }, [resetJoystick, resetTouchAxes]);

  const updateJoystickFromEvent = useCallback(
    (e) => {
      const knob = joyKnobRef.current;
      if (!knob) return;
      const origin = joyOriginRef.current;

      let dx = e.clientX - origin.x;
      let dy = e.clientY - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > JOY_MAX_RADIUS && dist > 0.001) {
        dx = (dx / dist) * JOY_MAX_RADIUS;
        dy = (dy / dist) * JOY_MAX_RADIUS;
      }

      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;

      const rawX = dx / JOY_MAX_RADIUS;
      const rawY = -dy / JOY_MAX_RADIUS; // up is +1
      const mag = Math.hypot(rawX, rawY);

      if (mag < JOY_DEADZONE) {
        simRef.current.touch.joyX = 0;
        simRef.current.touch.joyY = 0;
      } else {
        const scaled = (Math.min(1, mag) - JOY_DEADZONE) / (1 - JOY_DEADZONE);
        simRef.current.touch.joyX = (rawX / mag) * scaled;
        simRef.current.touch.joyY = (rawY / mag) * scaled;
      }
    },
    [simRef]
  );

  const setLeft = useCallback((active) => {
    simRef.current.touch.left = active;
  }, [simRef]);

  const setRight = useCallback((active) => {
    simRef.current.touch.right = active;
  }, [simRef]);

  const setGas = useCallback((active) => {
    simRef.current.touch.gas = active;
  }, [simRef]);

  const setBrake = useCallback((active) => {
    simRef.current.touch.brake = active;
  }, [simRef]);

  const setBoost = useCallback((active) => {
    simRef.current.touch.boost = active;
  }, [simRef]);

  const setJump = useCallback((active) => {
    simRef.current.touch.jump = active;
  }, [simRef]);

  const isOnFoot = hud.mode === CONTROL_MODES.ON_FOOT;
  const isSailing = hud.mode === CONTROL_MODES.SAILING;
  const interactLabel = hud.interactionAction
    ? ACTION_BUTTON_LABELS[hud.interactionAction] || 'ENTER'
    : '';
  const interactSub = hud.interactionAction
    ? ACTION_BUTTON_SUBS[hud.interactionAction] || 'E'
    : 'E';

  return (
    <div
      className="mobile-controls"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left Side: Free Fire Floating Analog Joystick (ON_FOOT) OR < / > Steer Buttons (Vehicle/Boat) */}
      {isOnFoot ? (
        <div
          ref={joyZoneRef}
          className="joy-float-zone"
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
            const clampedX = Math.max(76, Math.min(window.innerWidth * 0.45, e.clientX));
            const clampedY = Math.max(96, Math.min(window.innerHeight - 92, e.clientY));
            joyOriginRef.current = { x: clampedX, y: clampedY };
            setJoyCenter({ x: clampedX, y: clampedY });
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
          <div
            ref={joyBaseRef}
            className={`joy-base glass ${joyActive ? 'active floating' : 'home'}`}
            style={
              joyCenter
                ? {
                    position: 'fixed',
                    left: `${joyCenter.x}px`,
                    top: `${joyCenter.y}px`,
                    transform: 'translate(-50%, -50%)',
                  }
                : undefined
            }
          >
            <span className="joy-tick top" />
            <span className="joy-tick bottom" />
            <span className="joy-tick left" />
            <span className="joy-tick right" />
            <div ref={joyKnobRef} className="joy-knob" />
          </div>
        </div>
      ) : (
        <div className="touch-left">
          <div className="touch-steer-row">
            <HoldTouchButton
              className="touch-steer"
              label="‹"
              subLabel="LEFT"
              onStateChange={setLeft}
            />
            <HoldTouchButton
              className="touch-steer"
              label="›"
              subLabel="RIGHT"
              onStateChange={setRight}
            />
          </div>
        </div>
      )}

      {/* Right Side: Context-Sensitive Action Cluster */}
      {isOnFoot ? (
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
                <span className="touch-btn-sub">{interactSub}</span>
              </button>
            )}

            <HoldTouchButton
              className="touch-boost"
              label="RUN"
              subLabel="SPRINT"
              onStateChange={setBoost}
            />
          </div>

          <div className="touch-pedal-row">
            <HoldTouchButton
              className="touch-jump"
              label="JUMP"
              subLabel="SPACE"
              onStateChange={setJump}
            />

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
              <span className="touch-btn-label">SHOOT</span>
              <span className="touch-btn-sub">BOW</span>
            </button>
          </div>
        </div>
      ) : (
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
                <span className="touch-btn-sub">{interactSub}</span>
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
                <span className="touch-btn-sub">F · {hud.ammo}/{hud.maxAmmo}</span>
              </button>
            )}

            <HoldTouchButton
              className="touch-boost"
              label="BOOST"
              subLabel={isSailing ? 'WIND' : 'TURBO'}
              onStateChange={setBoost}
            />
          </div>

          <div className="touch-pedal-row">
            <HoldTouchButton
              className="touch-brake"
              label="▼"
              subLabel="BRAKE"
              onStateChange={setBrake}
            />
            <HoldTouchButton
              className="touch-gas"
              label="▲"
              subLabel="GAS"
              onStateChange={setGas}
            />
          </div>
        </div>
      )}
    </div>
  );
}
