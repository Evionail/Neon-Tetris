import htm from 'https://unpkg.com/htm@3.1.1/dist/htm.module.js';

export const html = htm.bind(React.createElement);
export const { useState, useEffect, useRef, useCallback } = React;

export const Button = ({ onClick, alt, variant, className = '', children, ...rest }) => {
  const cls = ['btn', alt ? 'alt' : '', variant ? `btn-${variant}` : '', className].filter(Boolean).join(' ');
  return html`
    <button ...${rest} className=${cls}
      onClick=${e => { e.currentTarget.blur(); onClick?.(e); }}>${children}</button>`;
};

export function Pad({ buttons, act, hold }) {
  const timers = useRef(new Map());
  const stopKey = key => {
    const t = timers.current.get(key);
    if (t) { clearTimeout(t); timers.current.delete(key); }
  };
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current.clear(); }, []);

  const down = (action, repeat) => e => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    navigator.vibrate?.(action === 'drop' ? 14 : 7);
    if (hold) {
      hold(action, true);
      return;
    }
    stopKey(action);
    act(action);
    if (repeat) {
      const loop = delay => {
        timers.current.set(action, setTimeout(() => { act(action); loop(60); }, delay));
      };
      loop(170);
    }
  };

  const up = action => e => {
    e.preventDefault();
    if (hold) { hold(action, false); return; }
    stopKey(action);
  };

  return html`<div className="pad" onContextMenu=${e => e.preventDefault()}>
    ${buttons.map(([icon, action, repeat, kind = '']) => html`
      <button key=${action} className=${kind ? `pad-${kind}` : ''} aria-label=${action}
        onPointerDown=${down(action, repeat)}
        onPointerUp=${up(action)}
        onPointerCancel=${up(action)}
        onLostPointerCapture=${up(action)}>${icon}</button>`)}
  </div>`;
}

export function useSwipe(map, act) {
  const drag = useRef(null);
  const cancel = () => { drag.current = null; };
  if (!map) return {};
  return {
    onPointerDown: e => {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { x: e.clientX, y: e.clientY };
    },
    onPointerMove: e => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      drag.current = { x: e.clientX, y: e.clientY, moved: true };
      const action = dir in map ? map[dir] : dir;
      if (action) act(action);
    },
    onPointerUp: () => {
      if (drag.current && !drag.current.moved && map.tap) act(map.tap);
      cancel();
    },
    onPointerCancel: cancel,
  };
}

// Gestión unificada de puntero: clic izq/der, long-press táctil y pan con zoom (clic medio o Espacio+drag)
export function useBoardPointer({ enabled, stageRef, getDims, onPrimary, onFlag, onHover }) {
  const state = useRef({ active: null, pan: null, timer: null, spaceHeld: false });

  const clearTimer = () => {
    if (state.current.timer) {
      clearTimeout(state.current.timer);
      state.current.timer = null;
    }
  };

  useEffect(() => {
    if (!enabled) return clearTimer;
    const onKeyDown = e => {
      if (e.code === 'Space' && e.target?.tagName !== 'INPUT') state.current.spaceHeld = true;
    };
    const onKeyUp = e => {
      if (e.code === 'Space') state.current.spaceHeld = false;
    };
    const onBlur = () => { state.current.spaceHeld = false; state.current.pan = null; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      clearTimer();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled]);

  if (!enabled) return {};

  const cellFromEvent = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { cols, rows } = getDims();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * cols);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * rows);
    if (x < 0 || x >= cols || y < 0 || y >= rows) return null;
    return { x, y };
  };

  return {
    onContextMenu: e => e.preventDefault(),
    onPointerDown: e => {
      const scroller = stageRef?.current;
      // Arrastrar tablero con zoom usando clic central o Espacio + clic izquierdo
      if (e.pointerType === 'mouse' && scroller && (e.button === 1 || (e.button === 0 && state.current.spaceHeld))) {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        state.current.pan = {
          x: e.clientX, y: e.clientY,
          sl: scroller.scrollLeft, st: scroller.scrollTop,
        };
        return;
      }

      const cell = cellFromEvent(e);
      if (!cell) return;

      if (e.pointerType === 'mouse') {
        if (e.button === 2) {
          e.preventDefault();
          onFlag(cell.x, cell.y);
          return;
        }
        if (e.button === 0) {
          state.current.active = { ...cell, clientX: e.clientX, clientY: e.clientY, moved: false, flagged: false };
        }
        return;
      }

      // Táctil: permite desplazamiento nativo y pulsación larga (380 ms) para bandera
      clearTimer();
      state.current.active = { ...cell, clientX: e.clientX, clientY: e.clientY, moved: false, flagged: false };
      state.current.timer = setTimeout(() => {
        const cur = state.current.active;
        if (cur && !cur.moved) {
          cur.flagged = true;
          navigator.vibrate?.(18);
          onFlag(cur.x, cur.y);
        }
      }, 380);
    },
    onPointerMove: e => {
      if (state.current.pan && stageRef?.current) {
        const p = state.current.pan;
        stageRef.current.scrollLeft = p.sl - (e.clientX - p.x);
        stageRef.current.scrollTop = p.st - (e.clientY - p.y);
        return;
      }
      if (e.pointerType === 'mouse') {
        const cell = cellFromEvent(e);
        onHover?.(cell ? cell.x : -1, cell ? cell.y : -1);
      }
      const cur = state.current.active;
      if (!cur) return;
      if (Math.hypot(e.clientX - cur.clientX, e.clientY - cur.clientY) > 12) {
        cur.moved = true;
        clearTimer();
      }
    },
    onPointerUp: e => {
      if (state.current.pan) {
        state.current.pan = null;
        return;
      }
      clearTimer();
      const cur = state.current.active;
      state.current.active = null;
      if (!cur || cur.moved || cur.flagged) return;
      const cell = cellFromEvent(e);
      if (cell) onPrimary(cell.x, cell.y);
    },
    onPointerCancel: () => {
      clearTimer();
      state.current.active = null;
      state.current.pan = null;
    },
    onPointerLeave: e => {
      if (e.pointerType === 'mouse') onHover?.(-1, -1);
    },
  };
}

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyX: 'cw', KeyZ: 'ccw', KeyQ: 'ccw',
  KeyE: 'bomb', KeyC: 'bomb', ShiftLeft: 'bomb', ShiftRight: 'bomb',
  Equal: 'zoomIn', NumpadAdd: 'zoomIn',
  Minus: 'zoomOut', NumpadSubtract: 'zoomOut',
  Digit0: 'zoomReset', Numpad0: 'zoomReset',
  Space: 'drop', Enter: 'pause', KeyP: 'pause', Escape: 'pause',
};

const CONTINUOUS_KEYS = new Set(['left', 'right', 'down']);
const SINGLE_PRESS_ACTIONS = new Set(['drop', 'pause', 'up', 'cw', 'ccw', 'bomb', 'zoomIn', 'zoomOut', 'zoomReset']);

export function useKeys(act, hold) {
  const latest = useRef({ act, hold });
  latest.current = { act, hold };
  useEffect(() => {
    const onDown = e => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const action = KEYS[e.code];
      if (!action) return;
      if (tag === 'BUTTON' && (e.code === 'Enter' || e.code === 'Space')) return;
      e.preventDefault();
      const { act: a, hold: h } = latest.current;
      if (h && CONTINUOUS_KEYS.has(action)) {
        if (!e.repeat) h(action, true);
        return;
      }
      if (!(e.repeat && SINGLE_PRESS_ACTIONS.has(action))) {
        a(action);
      }
    };
    const onUp = e => {
      const action = KEYS[e.code];
      if (!action || !CONTINUOUS_KEYS.has(action)) return;
      latest.current.hold?.(action, false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);
}