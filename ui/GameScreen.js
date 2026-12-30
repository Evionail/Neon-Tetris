import { html, useState, useEffect, useRef, Button, Pad, useSwipe, useKeys } from './dom.js';
import { setup, createParticles } from '../core/canvas.js';
import * as audio from '../core/audio.js';
import { best, save } from '../core/storage.js';

export function GameScreen({ game, onExit }) {
  const [status, setStatus] = useState('menu'); // menu | playing | paused | over
  const [stats, setStats] = useState(null);
  const [record, setRecord] = useState(() => best(game.id));
  const [sound, setSound] = useState({ ...audio.prefs });
  const board = useRef(), preview = useRef(), run = useRef(null), live = useRef(status);
  live.current = status;

  const render = dt => {
    const { engine, fx, ctx, side } = run.current;
    if (!engine.dirty && !fx.active) return; // no repintar si nada cambió
    engine.dirty = false;
    ctx.clearRect(0, 0, board.current.width, board.current.height);
    engine.draw(ctx);
    fx.draw(ctx, dt);
    if (side) {
      side.clearRect(0, 0, preview.current.width, preview.current.height);
      engine.preview(side);
    }
  };

  const start = () => {
    audio.unlock();
    audio.setTempo(1);
    const fx = createParticles();
    const engine = game.create((event, arg) => {
      if (event === 'stats') {
        setStats({ ...engine.stats });
        audio.setTempo(engine.stats.level);
        return;
      }
      audio.play(event, arg);
      if (event === 'over') {
        const top = Math.max(best(game.id), engine.stats.score);
        save(game.id + ':best', top);
        setRecord(top);
        setStatus('over');
        navigator.vibrate?.(200);
      }
    }, fx);
    run.current = {
      engine, fx,
      ctx: setup(board.current, game.cols, game.rows),
      side: game.preview ? setup(preview.current, 5, 3) : null,
    };
    setStats({ ...engine.stats });
    setStatus('playing');
  };

  useEffect(() => {
    if (status !== 'playing') return;
    let frame, last = performance.now();
    const loop = now => {
      const dt = Math.min(Math.max(now - last, 0), 100); // sin saltos tras cambiar de pestaña
      last = now;
      run.current.engine.tick(dt);
      render(dt);
      if (!run.current.engine.over) frame = requestAnimationFrame(loop);
    };
    run.current.engine.dirty = true;
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [status]);

  useEffect(() => {
    if (status !== 'playing' || !sound.music) return;
    audio.startMusic();
    return audio.stopMusic;
  }, [status, sound.music]);

  useEffect(() => { // auto-pausa
    const onHide = () => { if (document.hidden) setStatus(s => (s === 'playing' ? 'paused' : s)); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const togglePause = () => {
    audio.unlock();
    setStatus(s => (s === 'playing' ? 'paused' : s === 'paused' ? 'playing' : s));
  };
  const act = action => {
    if (action === 'pause') return ['menu', 'over'].includes(live.current) ? start() : togglePause();
    if (live.current === 'playing') run.current.engine.act(action);
  };
  const flip = key => { audio.unlock(); audio.toggle(key); setSound({ ...audio.prefs }); };
  useKeys(act);
  const swipe = useSwipe(game.swipe, act);

  const over = status === 'over', paused = status === 'paused';
  return html`
    <main className="screen">
      <header className="bar">
        <${Button} onClick=${onExit} aria-label="Volver">←<//>
        <h1>NEON ${game.name}</h1>
        <${Button} onClick=${() => flip('music')} aria-pressed=${sound.music} aria-label="Música">♫<//>
        <${Button} onClick=${() => flip('sfx')} aria-pressed=${sound.sfx} aria-label="Efectos">FX<//>
        <${Button} onClick=${togglePause} aria-label="Pausa">II<//>
      </header>
      <div className="hud">
        ${Object.entries(game.stats).map(([key, label]) => html`
          <div key=${key} className="stat"><small>${label}</small><b>${stats?.[key] ?? '–'}</b></div>`)}
        <div className="stat"><small>Récord</small><b>${record}</b></div>
        <canvas ref=${preview} className="next" hidden=${!game.preview} aria-label="Siguiente pieza"></canvas>
      </div>
      <div className="stage">
        <canvas ref=${board} className="board" style=${{ '--cols': game.cols, '--rows': game.rows }} ...${swipe}></canvas>
        ${status !== 'playing' && html`
          <div className="overlay">
            <h2>${over ? 'GAME OVER' : paused ? 'PAUSA' : '¿LISTO?'}</h2>
            ${over && html`<p className="final">${stats.score}</p>`}
            <${Button} onClick=${paused ? togglePause : start}>${paused ? 'Reanudar' : over ? 'Reiniciar' : 'Iniciar'}<//>
            ${status !== 'menu' && html`<${Button} alt onClick=${onExit}>Salir<//>`}
          </div>`}
      </div>
      <${Pad} buttons=${game.pad} act=${act} />
    </main>`;
}
