import htm from 'https://unpkg.com/htm@3.1.1/dist/htm.module.js';

export const html = htm.bind(React.createElement);
export const { useState, useEffect, useRef } = React;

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

const KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyX: 'cw', KeyZ: 'ccw', KeyQ: 'ccw',
  KeyE: 'bomb', KeyC: 'bomb', ShiftLeft: 'bomb', ShiftRight: 'bomb',
  Space: 'drop', Enter: 'pause', KeyP: 'pause', Escape: 'pause',
};

const CONTINUOUS_KEYS = new Set(['left', 'right', 'down']);
const SINGLE_PRESS_ACTIONS = new Set(['drop', 'pause', 'up', 'cw', 'ccw', 'bomb']);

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
