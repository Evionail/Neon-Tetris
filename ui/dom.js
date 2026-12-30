import htm from 'https://unpkg.com/htm@3.1.1/dist/htm.module.js';

export const html = htm.bind(React.createElement);
export const { useState, useEffect, useRef } = React;

// blur(): así Space/Enter no vuelven a pulsar el último botón durante el juego
export const Button = ({ onClick, alt, children, ...rest }) => html`
  <button ...${rest} className=${alt ? 'btn alt' : 'btn'}
    onClick=${e => { e.currentTarget.blur(); onClick(); }}>${children}</button>`;

export function Pad({ buttons, act }) {
  const timer = useRef();
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const press = (action, repeat) => e => {
    e.preventDefault();
    stop();
    act(action);
    navigator.vibrate?.(8);
    const loop = delay => { timer.current = setTimeout(() => { act(action); loop(60); }, delay); };
    if (repeat) loop(170);
  };
  return html`<div className="pad" onContextMenu=${e => e.preventDefault()}>
    ${buttons.map(([icon, action, repeat]) => html`
      <button key=${action} aria-label=${action} onPointerDown=${press(action, repeat)}
        onPointerUp=${stop} onPointerLeave=${stop} onPointerCancel=${stop}>${icon}</button>`)}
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
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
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
  Space: 'drop', Enter: 'pause', KeyP: 'pause', Escape: 'pause',
};

export function useKeys(act) {
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    const onKey = e => {
      const action = KEYS[e.code];
      if (!action || (e.target.tagName === 'BUTTON' && (e.code === 'Enter' || e.code === 'Space'))) return;
      e.preventDefault();
      if (!(e.repeat && (action === 'drop' || action === 'pause'))) latest.current(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
