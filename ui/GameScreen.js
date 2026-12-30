import { html, useState, useEffect, useRef, Button, Pad, useSwipe, useKeys } from './dom.js';
import { setup, createParticles } from '../core/canvas.js';
import * as audio from '../core/audio.js';
import {
  best, saveBest, loadLeaderboard, qualifiesForLeaderboard, saveLeaderboardEntry, loadAlias,
} from '../core/storage.js';

const formatTime = sec => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function SolarReactor({ solar = 0, max = 6, ready = false, queued = false, active = false, canUse = false, onTrigger }) {
  const rays = Array.from({ length: max }, (_, i) => {
    const angle = (i / max) * Math.PI * 2 - Math.PI / 2;
    const r1 = 27, r2 = 42;
    return {
      x1: (50 + Math.cos(angle) * r1).toFixed(1),
      y1: (50 + Math.sin(angle) * r1).toFixed(1),
      x2: (50 + Math.cos(angle) * r2).toFixed(1),
      y2: (50 + Math.sin(angle) * r2).toFixed(1),
      lit: i < solar || queued || active,
    };
  });

  const armed = queued || active;
  const stateClass = armed ? 'is-armed' : ready ? 'is-ready' : '';
  const statusLabel = active
    ? '¡IMPACTO 3×3!'
    : queued
      ? 'EN COLA'
      : ready
        ? '¡USAR BOMBA!'
        : `${solar} / ${max} RAYOS`;

  const subLabel = active
    ? 'Apunta y suelta'
    : queued
      ? 'Sale en Siguiente'
      : ready
        ? 'Pulsa [E] o toca'
        : '4 líneas = +5 rayos';

  const trigger = e => {
    e.preventDefault();
    e.currentTarget.blur();
    if (ready && canUse) {
      navigator.vibrate?.(22);
      onTrigger();
    }
  };

  return html`
    <button type="button"
      className=${`solar-card glass ${stateClass}`}
      disabled=${!ready || !canUse}
      aria-label=${ready ? 'Activar Bomba Solar' : `Energía Solar ${solar} de ${max}`}
      onPointerDown=${trigger}
      onClick=${e => e.currentTarget.blur()}>
      <div className="solar-orb">
        <svg viewBox="0 0 100 100" className="solar-svg" aria-hidden="true">
          <circle cx="50" cy="50" r="46" className="solar-ring" />
          ${rays.map((r, i) => html`
            <line key=${i} x1=${r.x1} y1=${r.y1} x2=${r.x2} y2=${r.y2}
              strokeWidth=${max <= 6 ? '5' : '3.6'}
              className=${`solar-ray ${r.lit ? 'lit' : ''}`} />
          `)}
          <circle cx="50" cy="50" r="20" className="solar-core" />
          <text x="50" y="51.5" textAnchor="middle" dominantBaseline="middle" className="solar-core-txt">
            ${armed ? '3×3' : ready ? '⚡' : `${solar}/${max}`}
          </text>
        </svg>
      </div>
      <div className="solar-info">
        <small>ENERGÍA SOLAR</small>
        <strong>${statusLabel}</strong>
        <span className="solar-sub">${subLabel}</span>
      </div>
    </button>`;
}

function Top5List({ list, highlightId, compact = false }) {
  if (!list.length) {
    return html`<p className="lb-empty">Aún no hay marcas en Desafío. ¡Sé el primero!</p>`;
  }
  return html`
    <ol className=${`lb-list ${compact ? 'compact' : ''}`}>
      ${list.map((row, idx) => html`
        <li key=${row.id || idx} className=${`lb-row ${highlightId && row.id === highlightId ? 'is-new' : ''}`}>
          <span className="lb-rank">#${idx + 1}</span>
          <span className="lb-name">${row.name}</span>
          <span className="lb-score">${row.score.toLocaleString('es')}</span>
          ${!compact && html`<span className="lb-meta">N${row.level} · ${row.lines}L</span>`}
        </li>
      `)}
    </ol>`;
}

export function GameScreen({ game, onExit }) {
  const modes = game.modes || null;
  const [modeId, setModeId] = useState(game.defaultMode || modes?.[0]?.id || null);
  const activeMode = modes ? modes.find(m => m.id === modeId) || modes[0] : null;
  const hasLeaderboard = Boolean(activeMode?.leaderboard);
  const hasSolar = Boolean(game.hasSolar);

  const [status, setStatus] = useState('menu'); // menu | playing | paused | over
  const [pauseReason, setPauseReason] = useState(null);
  const [stats, setStats] = useState(null);
  const [record, setRecord] = useState(() => best(game.id, modeId));
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [leaderboard, setLeaderboard] = useState(() => (hasLeaderboard ? loadLeaderboard(game.id, modeId) : []));
  const [canSubmitTop, setCanSubmitTop] = useState(false);
  const [alias, setAlias] = useState(loadAlias);
  const [savedEntryId, setSavedEntryId] = useState(null);
  const [showTopModal, setShowTopModal] = useState(false);
  const [sound, setSound] = useState({ ...audio.prefs });

  const board = useRef(), preview = useRef(), run = useRef(null);
  const live = useRef({ status, modeId });
  live.current = { status, modeId };

  useEffect(() => {
    setRecord(best(game.id, modeId));
    setLeaderboard(hasLeaderboard ? loadLeaderboard(game.id, modeId) : []);
  }, [game.id, modeId, hasLeaderboard]);

  const render = dt => {
    const { engine, fx, ctx, side } = run.current;
    if (!engine.dirty && !fx.active) return;
    engine.dirty = false;
    ctx.clearRect(0, 0, board.current.width, board.current.height);
    engine.draw(ctx);
    fx.draw(ctx, dt);
    if (side) {
      side.clearRect(0, 0, preview.current.width, preview.current.height);
      engine.preview(side);
    }
  };

  const start = (chosenModeId = live.current.modeId) => {
    audio.unlock();
    audio.play('ui');
    audio.setTempo(1);
    setPauseReason(null);
    setIsNewRecord(false);
    setCanSubmitTop(false);
    setSavedEntryId(null);
    setShowTopModal(false);

    const prevBest = best(game.id, chosenModeId);
    const fx = createParticles();
    const engine = game.create((event, arg) => {
      if (event === 'stats') {
        setStats({ ...engine.stats });
        audio.setTempo(engine.stats.level);
        return;
      }
      audio.play(event, arg);
      if (event === 'over') {
        const finalScore = engine.stats.score || 0;
        const top = saveBest(game.id, chosenModeId, finalScore);
        setRecord(top);
        setIsNewRecord(finalScore > prevBest && finalScore > 0);
        if (modes?.find(m => m.id === chosenModeId)?.leaderboard) {
          setLeaderboard(loadLeaderboard(game.id, chosenModeId));
          setCanSubmitTop(qualifiesForLeaderboard(game.id, chosenModeId, finalScore));
        }
        setStats({ ...engine.stats });
        setStatus('over');
        navigator.vibrate?.(180);
      }
    }, fx, chosenModeId);

    run.current = {
      engine,
      fx,
      ctx: setup(board.current, game.cols, game.rows),
      side: game.preview ? setup(preview.current, 5, 3) : null,
    };
    setStats({ ...engine.stats });
    setStatus('playing');
  };

  useEffect(() => {
    if (status !== 'playing') {
      run.current?.engine.resetInput?.();
      return;
    }
    let frame, last = performance.now();
    const loop = now => {
      const dt = Math.min(Math.max(now - last, 0), 100);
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

  // Auto-pausa al perder foco o cambiar de pestaña
  useEffect(() => {
    const autoPause = () => {
      run.current?.engine.resetInput?.();
      setStatus(s => {
        if (s === 'playing') {
          setPauseReason('focus');
          return 'paused';
        }
        return s;
      });
    };
    const onVisibility = () => { if (document.hidden) autoPause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', autoPause);
    window.addEventListener('pagehide', autoPause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', autoPause);
      window.removeEventListener('pagehide', autoPause);
    };
  }, []);

  const togglePause = () => {
    audio.unlock();
    setStatus(s => {
      if (s === 'playing') { setPauseReason('manual'); return 'paused'; }
      if (s === 'paused') { setPauseReason(null); return 'playing'; }
      return s;
    });
  };

  const act = action => {
    if (action === 'pause') {
      if (live.current.status === 'menu') return start();
      if (live.current.status === 'over') return !canSubmitTop && start();
      return togglePause();
    }
    if (live.current.status === 'playing') run.current.engine.act(action);
  };

  const hold = game.continuous
    ? (action, isDown) => {
        if (live.current.status === 'playing') run.current.engine.hold?.(action, isDown);
      }
    : null;

  const flip = key => { audio.unlock(); audio.toggle(key); audio.play('ui'); setSound({ ...audio.prefs }); };
  const selectMode = id => { audio.unlock(); audio.play('ui'); setModeId(id); setShowTopModal(false); };

  const submitTop5 = e => {
    e.preventDefault();
    if (!stats || !hasLeaderboard) return;
    const { list, savedId } = saveLeaderboardEntry(game.id, modeId, {
      name: alias,
      score: stats.score,
      level: stats.level,
      lines: stats.lines,
      durationSec: stats.durationSec,
    });
    audio.play('level');
    setLeaderboard(list);
    setSavedEntryId(savedId);
    setCanSubmitTop(false);
  };

  useKeys(act, hold);
  const swipe = useSwipe(game.swipe, act);

  const over = status === 'over';
  const paused = status === 'paused';
  const combo = stats?.combo || 0;
  const overdrive = Boolean(stats?.overdrive);
  const bombQueued = Boolean(stats?.bombQueued);
  const isBombActive = Boolean(stats?.isBombActive);
  const solarMax = stats?.solarMax || activeMode?.solarMax || 6;
  const accent = activeMode?.accent || game.accent || '#00f3ff';

  return html`
    <main className=${`screen game-screen mode-${modeId || 'default'} ${hasSolar ? 'has-solar' : ''}`} style=${{ '--accent': accent }}>
      <header className="bar glass">
        <${Button} className="icon-btn" onClick=${onExit} aria-label="Volver al menú">←<//>
        <div className="bar-title">
          <h1>${game.name}</h1>
          ${activeMode && html`<span className="mode-pill">${activeMode.name}</span>`}
        </div>
        <div className="bar-actions">
          <${Button} className="icon-btn" onClick=${() => flip('music')} aria-pressed=${sound.music} aria-label="Música">♫<//>
          <${Button} className="icon-btn" onClick=${() => flip('sfx')} aria-pressed=${sound.sfx} aria-label="Efectos">FX<//>
          <${Button} className="icon-btn" onClick=${togglePause} disabled=${status === 'menu' || status === 'over'} aria-label="Pausa">II<//>
        </div>
      </header>

      <div className="workspace">
        <div className="hud-primary">
          ${activeMode && html`
            <div className="panel-card glass mode-card desktop-only">
              <small>${activeMode.badge}</small>
              <strong>${activeMode.name}</strong>
              <span className="mode-desc">${activeMode.tagline}</span>
            </div>
          `}

          <div className="stats-grid">
            ${Object.entries(game.stats).map(([key, label]) => html`
              <div key=${key} className=${`stat glass ${key === 'score' ? 'stat-score' : ''}`}>
                <small>${label}</small>
                <b>${typeof stats?.[key] === 'number' ? stats[key].toLocaleString('es') : '0'}</b>
              </div>
            `)}
            <div className="stat glass stat-record">
              <small>Récord</small>
              <b>${record.toLocaleString('es')}</b>
            </div>
          </div>

          ${hasSolar && html`
            <div className=${`combo-card glass ${combo >= 2 ? 'is-hot' : ''} ${overdrive ? 'is-overdrive' : ''}`}>
              <div className="combo-head">
                <small>COMBO</small>
                <b>${combo}x</b>
              </div>
              <span className="combo-sub">
                ${overdrive
                  ? 'OVERDRIVE +20%'
                  : combo >= 2
                    ? (activeMode?.comboSlowdownMs
                        ? `ALIVIO +${stats?.reliefMs || 0}ms`
                        : `BONO +${stats?.comboBonus || 0}`)
                    : (activeMode?.dynamicPalette ? 'DINÁMICO' : 'MODO FOCUS')}
              </span>
            </div>
          `}
        </div>

        <section className="stage">
          <div className=${`board-shell ${isBombActive ? 'bomb-active' : combo >= 3 ? 'combo-blaze' : combo === 2 ? 'combo-warm' : ''}`}>
            <canvas ref=${board} className="board" style=${{ '--cols': game.cols, '--rows': game.rows }} ...${swipe}></canvas>

            ${status !== 'playing' && html`
              <div className="overlay">
                <div className="overlay-card glass">
                  ${status === 'menu' && html`
                    <span className="eyebrow">CYBER SYSTEM READY</span>
                    <h2>${game.name}</h2>

                    ${modes && html`
                      <div className="mode-switch" role="tablist" aria-label="Modo de juego">
                        ${modes.map(m => html`
                          <button key=${m.id} type="button" role="tab" aria-selected=${m.id === modeId}
                            className=${`mode-opt ${m.id === modeId ? 'active' : ''}`}
                            style=${{ '--m-accent': m.accent }}
                            onClick=${() => selectMode(m.id)}>
                            <strong>${m.name}</strong>
                            <span>${m.id === 'casual' ? '6 rayos · Dinámico' : '10 rayos · Top 5'}</span>
                          </button>
                        `)}
                      </div>
                    `}

                    ${hasLeaderboard && showTopModal
                      ? html`
                        <div className="lb-box">
                          <div className="lb-title">TOP 5 LOCAL · DESAFÍO</div>
                          <${Top5List} list=${leaderboard} />
                        </div>
                        <${Button} alt onClick=${() => setShowTopModal(false)}>Volver<//>
                      `
                      : html`
                        <div className="overlay-actions">
                          <${Button} onClick=${() => start(modeId)}>Iniciar ${activeMode ? activeMode.name : ''}<//>
                          ${hasLeaderboard && html`
                            <${Button} alt onClick=${() => setShowTopModal(true)}>Ver Top 5 Local<//>
                          `}
                        </div>
                      `}
                  `}

                  ${paused && html`
                    <span className="eyebrow">${pauseReason === 'focus' ? 'AUTO-PAUSA • VENTANA SIN FOCO' : 'SISTEMA EN ESPERA'}</span>
                    <h2 className="t-warn">PAUSA</h2>
                    <div className="overlay-actions">
                      <${Button} onClick=${togglePause}>Reanudar<//>
                      <${Button} alt onClick=${() => setStatus('menu')}>Cambiar modo<//>
                    </div>
                  `}

                  ${over && html`
                    <span className="eyebrow">${isNewRecord ? '★ NUEVO RÉCORD LOCAL ★' : 'FIN DE PARTIDA'}</span>
                    <h2 className="t-over">GAME OVER</h2>
                    <p className="final">${(stats?.score || 0).toLocaleString('es')}</p>
                    <div className="over-meta">
                      <span>Nivel ${stats?.level || 1}</span>
                      <span>${stats?.lines || 0} líneas</span>
                      ${stats?.durationSec > 0 && html`<span>${formatTime(stats.durationSec)}</span>`}
                    </div>

                    ${hasLeaderboard && canSubmitTop && html`
                      <form className="alias-form" onSubmit=${submitTop5}>
                        <label>¡ENTRASTE AL TOP 5! TU ALIAS</label>
                        <div className="alias-row">
                          <input type="text" maxLength="6" value=${alias} placeholder="CYB"
                            onInput=${e => setAlias(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} />
                          <${Button} type="submit">Guardar<//>
                        </div>
                      </form>
                    `}

                    ${hasLeaderboard && !canSubmitTop && html`
                      <div className="lb-box">
                        <div className="lb-title">TOP 5 LOCAL · DESAFÍO</div>
                        <${Top5List} list=${leaderboard} highlightId=${savedEntryId} />
                      </div>
                    `}

                    <div className="overlay-actions">
                      <${Button} onClick=${() => start(modeId)}>Jugar de nuevo<//>
                      <${Button} alt onClick=${() => setStatus('menu')}>Menú / Modo<//>
                    </div>
                  `}
                </div>
              </div>
            `}
          </div>
        </section>

        <div className="hud-secondary">
          ${game.preview && html`
            <div className=${`next-card glass ${bombQueued ? 'is-bomb' : ''}`}>
              <small>${bombQueued ? '⚡ BOMBA' : 'SIGUIENTE'}</small>
              <canvas ref=${preview} className="next-canvas" aria-label="Siguiente pieza"></canvas>
            </div>
          `}

          ${hasSolar && html`
            <${SolarReactor}
              solar=${stats?.solar || 0}
              max=${solarMax}
              ready=${Boolean(stats?.bombReady)}
              queued=${bombQueued}
              active=${isBombActive}
              canUse=${status === 'playing'}
              onTrigger=${() => act('bomb')} />
          `}

          ${hasLeaderboard && html`
            <div className="panel-card glass desktop-only">
              <small>TOP 5 LOCAL</small>
              <${Top5List} list=${leaderboard} highlightId=${savedEntryId} compact=${true} />
            </div>
          `}

          ${game.controls && html`
            <div className="panel-card glass controls-card desktop-only">
              <small>CONTROLES</small>
              <ul className="keys-list">
                ${game.controls.map(([k, d]) => html`<li key=${k}><kbd>${k}</kbd><span>${d}</span></li>`)}
              </ul>
            </div>
          `}
        </div>
      </div>

      <${Pad} buttons=${game.pad} act=${act} hold=${hold} />
    </main>`;
}
