import { html, useState, useEffect, useRef, Button, Pad, useSwipe, useBoardPointer, useKeys } from './dom.js';
import { setup, createParticles } from '../core/canvas.js';
import * as audio from '../core/audio.js';
import {
  best, saveBest, bestTime, saveBestTime,
  loadLeaderboard, qualifiesForLeaderboard, saveLeaderboardEntry, loadAlias,
} from '../core/storage.js';

const ZOOM_LEVELS = [
  { label: 'AUTO', cellPx: 0 },
  { label: '125%', cellPx: 40 },
  { label: '150%', cellPx: 48 },
  { label: '185%', cellPx: 58 },
];

const formatTime = sec => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const formatClockMs = ms => {
  if (!ms || ms <= 0) return '--:--';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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
  const statusLabel = active ? '¡IMPACTO 3×3!' : queued ? 'EN COLA' : ready ? '¡USAR BOMBA!' : `${solar} / ${max} RAYOS`;
  const subLabel = active ? 'Apunta y suelta' : queued ? 'Sale en Siguiente' : ready ? 'Pulsa [E] o toca' : '4 líneas = +5 rayos';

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

export function GameScreen({ game, onExit, onOpenAchievements, externalModalOpen = false }) {
  const modes = game.modes || null;
  const diffs = game.difficulties || null;
  const isPointer = game.inputMode === 'pointer';
  const isTimeRecord = game.recordType === 'time';

  const [modeId, setModeId] = useState(game.defaultMode || modes?.[0]?.id || null);
  const [diffId, setDiffId] = useState(game.defaultDiff || diffs?.[0]?.id || null);
  const activeMode = modes ? modes.find(m => m.id === modeId) || modes[0] : null;
  const activeDiff = diffs ? diffs.find(d => d.id === diffId) || diffs[0] : null;
  const hasLeaderboard = Boolean(activeMode?.leaderboard);
  const hasSolar = Boolean(game.hasSolar);
  const isEnhancedMines = isPointer && Boolean(activeMode?.enhanced);

  const defaultTrackForMode = activeMode?.musicTrack || game.musicTrack || 'arcade';
  const [trackId, setTrackId] = useState(defaultTrackForMode);
  const [zoomIdx, setZoomIdx] = useState(0);

  const [status, setStatus] = useState('menu'); // menu | playing | paused | over | win
  const [inspecting, setInspecting] = useState(false);
  const [pauseReason, setPauseReason] = useState(null);
  const [stats, setStats] = useState(null);
  const [touchFlagMode, setTouchFlagMode] = useState(false);
  const [record, setRecord] = useState(() => (isTimeRecord ? bestTime(game.id, modeId, diffId) : best(game.id, modeId)));
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [leaderboard, setLeaderboard] = useState(() => (hasLeaderboard ? loadLeaderboard(game.id, modeId) : []));
  const [canSubmitTop, setCanSubmitTop] = useState(false);
  const [alias, setAlias] = useState(loadAlias);
  const [savedEntryId, setSavedEntryId] = useState(null);
  const [showTopModal, setShowTopModal] = useState(false);
  const [sound, setSound] = useState({ ...audio.prefs });

  const board = useRef(), preview = useRef(), stageRef = useRef(), run = useRef(null), revealTimer = useRef(null);
  const live = useRef({ status, modeId, diffId, touchFlagMode, trackId, inspecting, externalModalOpen });
  live.current = { status, modeId, diffId, touchFlagMode, trackId, inspecting, externalModalOpen };

  const boardCols = activeDiff?.cols || game.cols;
  const boardRows = activeDiff?.rows || game.rows;
  const zoomSpec = ZOOM_LEVELS[zoomIdx] || ZOOM_LEVELS[0];
  const activeTrackObj = audio.TRACKS.find(t => t.id === trackId) || audio.TRACKS[0];

  useEffect(() => () => clearTimeout(revealTimer.current), []);

  useEffect(() => { setTrackId(defaultTrackForMode); }, [defaultTrackForMode]);
  useEffect(() => { audio.setTrack(trackId); }, [trackId]);
  useEffect(() => { setZoomIdx(0); }, [diffId]);

  // Si se abre la Sala de Logros con una partida activa, pausa limpiamente
  useEffect(() => {
    if (externalModalOpen) {
      run.current?.engine.resetInput?.();
      setStatus(s => (s === 'playing' ? 'paused' : s));
    }
  }, [externalModalOpen]);

  useEffect(() => {
    setRecord(isTimeRecord ? bestTime(game.id, modeId, diffId) : best(game.id, modeId));
    setLeaderboard(hasLeaderboard ? loadLeaderboard(game.id, modeId) : []);
  }, [game.id, modeId, diffId, hasLeaderboard, isTimeRecord]);

  useEffect(() => {
    const el = stageRef.current;
    if (!isPointer || !el) return;
    const onWheel = e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      clearTimeout(revealTimer.current);
      setZoomIdx(i => Math.max(0, Math.min(ZOOM_LEVELS.length - 1, i + (e.deltaY < 0 ? 1 : -1))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isPointer]);

  const render = dt => {
    if (!run.current) return;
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

  const scheduleEndReveal = () => {
    if (!isPointer) return;
    clearTimeout(revealTimer.current);
    setInspecting(true);
    revealTimer.current = setTimeout(() => setInspecting(false), 1150);
  };

  const start = (chosenModeId = live.current.modeId, chosenDiffId = live.current.diffId) => {
    clearTimeout(revealTimer.current);
    audio.unlock();
    audio.play('ui');
    audio.setTempo(1);
    audio.setTrack(live.current.trackId);
    setInspecting(false);
    setPauseReason(null);
    setIsNewRecord(false);
    setCanSubmitTop(false);
    setSavedEntryId(null);
    setShowTopModal(false);
    setTouchFlagMode(false);

    const prevBest = isTimeRecord ? bestTime(game.id, chosenModeId, chosenDiffId) : best(game.id, chosenModeId);
    const fx = createParticles();
    const engine = game.create((event, arg) => {
      if (event === 'stats') {
        setStats({ ...engine.stats });
        audio.setTempo(engine.stats.level || 1);
        return;
      }
      audio.play(event, arg);
      if (event === 'win') {
        if (isTimeRecord) {
          const { bestMs, isNew } = saveBestTime(game.id, chosenModeId, chosenDiffId, engine.stats.elapsedMs);
          setRecord(bestMs);
          setIsNewRecord(isNew);
        }
        setStats({ ...engine.stats });
        scheduleEndReveal();
        setStatus('win');
        navigator.vibrate?.([60, 40, 120]);
      } else if (event === 'over') {
        if (!isTimeRecord) {
          const finalScore = engine.stats.score || 0;
          const top = saveBest(game.id, chosenModeId, finalScore);
          setRecord(top);
          setIsNewRecord(finalScore > prevBest && finalScore > 0);
          if (modes?.find(m => m.id === chosenModeId)?.leaderboard) {
            setLeaderboard(loadLeaderboard(game.id, chosenModeId));
            setCanSubmitTop(qualifiesForLeaderboard(game.id, chosenModeId, finalScore));
          }
        }
        setStats({ ...engine.stats });
        scheduleEndReveal();
        setStatus('over');
        navigator.vibrate?.(180);
      }
    }, fx, chosenModeId, chosenDiffId);

    const cols = engine.cols || activeDiff?.cols || game.cols;
    const rows = engine.rows || activeDiff?.rows || game.rows;

    run.current = {
      engine,
      fx,
      ctx: setup(board.current, cols, rows),
      side: game.preview ? setup(preview.current, 5, 3) : null,
    };
    setStats({ ...engine.stats });
    setStatus('playing');
  };

  // Mantiene vivo el render tanto jugando como durante el revelado de minas / inspección post-partida
  useEffect(() => {
    if (status !== 'playing' && status !== 'over' && status !== 'win') {
      run.current?.engine.resetInput?.();
      return;
    }
    if (!run.current) return;

    let frame, last = performance.now();
    const loop = now => {
      const dt = Math.min(Math.max(now - last, 0), 100);
      last = now;
      if (status === 'playing') {
        run.current.engine.tick(dt);
      } else {
        run.current.engine.tickPostGame?.(dt);
      }
      render(dt);
      frame = requestAnimationFrame(loop);
    };
    run.current.engine.dirty = true;
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [status]);

  useEffect(() => {
    if (status !== 'playing' || !sound.music) return;
    audio.startMusic(live.current.trackId);
    return audio.stopMusic;
  }, [status, sound.music]);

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

  const stepZoom = delta => {
    clearTimeout(revealTimer.current);
    setZoomIdx(i => Math.max(0, Math.min(ZOOM_LEVELS.length - 1, i + delta)));
  };

  const act = action => {
    if (live.current.externalModalOpen) return;
    if (isPointer && action === 'zoomIn') return stepZoom(1);
    if (isPointer && action === 'zoomOut') return stepZoom(-1);
    if (isPointer && action === 'zoomReset') { clearTimeout(revealTimer.current); return setZoomIdx(0); }
    if (action === 'pause') {
      if (live.current.status === 'menu') return start();
      if (live.current.status === 'over' || live.current.status === 'win') {
        if (live.current.inspecting) return setInspecting(false);
        return !canSubmitTop && start();
      }
      return togglePause();
    }
    if (live.current.status === 'playing') run.current.engine.act?.(action);
  };

  const hold = game.continuous
    ? (action, isDown) => {
        if (!live.current.externalModalOpen && live.current.status === 'playing') {
          run.current.engine.hold?.(action, isDown);
        }
      }
    : null;

  const flip = key => { audio.unlock(); audio.toggle(key); audio.play('ui'); setSound({ ...audio.prefs }); };

  const cycleTrack = () => {
    audio.unlock();
    audio.play('ui');
    const idx = audio.TRACKS.findIndex(t => t.id === trackId);
    const nextTrack = audio.TRACKS[(idx + 1) % audio.TRACKS.length].id;
    setTrackId(nextTrack);
    audio.setTrack(nextTrack);
  };

  const selectMode = id => { audio.unlock(); audio.play('ui'); setModeId(id); setShowTopModal(false); };
  const selectDiff = id => { audio.unlock(); audio.play('ui'); setDiffId(id); };

  const openBoardInspector = () => {
    clearTimeout(revealTimer.current);
    audio.unlock();
    audio.play('ui');
    setInspecting(true);
  };

  const closeBoardInspector = () => {
    clearTimeout(revealTimer.current);
    audio.unlock();
    audio.play('ui');
    setInspecting(false);
  };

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
  const swipe = useSwipe(isPointer ? null : game.swipe, act);
  const pointer = useBoardPointer({
    enabled: isPointer,
    stageRef,
    getDims: () => ({ cols: run.current?.engine.cols || boardCols, rows: run.current?.engine.rows || boardRows }),
    onPrimary: (x, y) => {
      if (live.current.status !== 'playing') return;
      audio.unlock();
      run.current.engine.cellAction?.(live.current.touchFlagMode ? 'flag' : 'reveal', x, y);
    },
    onFlag: (x, y) => {
      if (live.current.status !== 'playing') return;
      audio.unlock();
      run.current.engine.cellAction?.('flag', x, y);
    },
    onHover: (x, y) => {
      if (live.current.status === 'playing' || live.current.inspecting) {
        run.current?.engine.hover?.(x, y);
      }
    },
  });

  const over = status === 'over';
  const won = status === 'win';
  const paused = status === 'paused';
  const showOverlay = status !== 'playing' && !((over || won) && isPointer && inspecting);
  const combo = stats?.combo || 0;
  const overdrive = Boolean(stats?.overdrive);
  const bombQueued = Boolean(stats?.bombQueued);
  const isBombActive = Boolean(stats?.isBombActive);
  const solarMax = stats?.solarMax || activeMode?.solarMax || 6;
  const accent = activeMode?.accent || game.accent || '#00f3ff';
  const isWideBoard = boardCols >= 20;
  const empPct = stats?.empMax ? Math.min(100, Math.round(((stats.empCharge || 0) / stats.empMax) * 100)) : 0;

  const boardStyle = {
    '--cols': boardCols,
    '--rows': boardRows,
    ...(zoomSpec.cellPx > 0 ? { '--zoom-cell': `${zoomSpec.cellPx}px` } : {}),
  };

  return html`
    <main className=${`screen game-screen mode-${modeId || 'default'} ${hasSolar ? 'has-solar' : ''} ${isPointer ? 'is-pointer' : ''} ${isWideBoard ? 'is-wide-board' : ''}`}
      style=${{ '--accent': accent }}>
      <header className="bar glass">
        <${Button} className="icon-btn" onClick=${onExit} aria-label="Volver al menú">←<//>
        <div className="bar-title">
          <h1>${game.name}</h1>
          ${activeMode && html`<span className="mode-pill">${activeMode.name}</span>`}
          ${activeDiff && html`<span className="mode-pill diff-pill">${activeDiff.short}</span>`}
        </div>
        <div className="bar-actions">
          ${(status === 'playing' || paused || over || won) && isPointer && html`
            <${Button} className="icon-btn" onClick=${() => start(modeId, diffId)} title="Reiniciar tablero" aria-label="Reiniciar partida">↻<//>
          `}
          ${onOpenAchievements && html`
            <${Button} className="icon-btn trophy-btn" onClick=${() => { audio.unlock(); audio.play('ui'); onOpenAchievements(game.id); }}
              title="Sala de Logros" aria-label="Ver logros">🏆<//>
          `}
          <${Button} className="icon-btn radio-btn" onClick=${cycleTrack}
            title=${`Radio Neón: ${activeTrackObj.name} (clic para cambiar)`}
            aria-label=${`Cambiar música, actual ${activeTrackObj.name}`}>♪ ${activeTrackObj.short}<//>
          <${Button} className="icon-btn" onClick=${() => flip('music')} aria-pressed=${sound.music} aria-label="Música">♫<//>
          <${Button} className="icon-btn" onClick=${() => flip('sfx')} aria-pressed=${sound.sfx} aria-label="Efectos">FX<//>
          <${Button} className="icon-btn" onClick=${togglePause} disabled=${status === 'menu' || over || won} aria-label="Pausa">II<//>
        </div>
      </header>

      <div className="workspace">
        <div className="hud-primary">
          ${activeMode && html`
            <div className="panel-card glass mode-card desktop-only">
              <small>${activeMode.badge}</small>
              <strong>${activeMode.name}${activeDiff ? ` · ${activeDiff.name}` : ''}</strong>
              <span className="mode-desc">${activeMode.tagline}</span>
            </div>
          `}

          <div className="stats-grid">
            ${Object.entries(game.stats).map(([key, label]) => html`
              <div key=${key} className=${`stat glass ${key === 'score' || key === 'minesLeft' ? 'stat-score' : ''}`}>
                <small>${label}</small>
                <b>${typeof stats?.[key] === 'number' ? stats[key].toLocaleString('es') : (stats?.[key] ?? (isTimeRecord && key === 'time' ? '00:00' : (activeDiff?.mines ?? '0')))}</b>
              </div>
            `)}
            <div className="stat glass stat-record">
              <small>${isTimeRecord ? 'Mejor tiempo' : 'Récord'}</small>
              <b>${isTimeRecord ? formatClockMs(record) : record.toLocaleString('es')}</b>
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
                    ? (activeMode?.comboSlowdownMs ? `ALIVIO +${stats?.reliefMs || 0}ms` : `BONO +${stats?.comboBonus || 0}`)
                    : (activeMode?.dynamicPalette ? 'DINÁMICO' : 'MODO FOCUS')}
              </span>
            </div>
          `}

          ${isPointer && html`
            <div className="mines-panel-stack">
              ${isEnhancedMines && html`
                <div className="mines-tools">
                  <button type="button"
                    className=${`emp-card glass ${stats?.empReady ? 'is-ready' : ''}`}
                    disabled=${!stats?.empReady || status !== 'playing'}
                    onClick=${e => { e.currentTarget.blur(); act('emp'); }}>
                    <div className="emp-head">
                      <small>EMP [E]</small>
                      <b>${stats?.empReady ? '⚡ LISTO' : `${empPct}%`}</b>
                    </div>
                    <div className="emp-bar"><span style=${{ width: `${empPct}%` }}></span></div>
                  </button>

                  <div className=${`shield-card glass ${(stats?.shieldCharges || 0) > 0 ? 'is-active' : 'is-spent'}`}>
                    <small>FIREWALL</small>
                    <b>${(stats?.shieldCharges || 0) > 0 ? '🛡 ACTIVO' : 'AGOTADO'}</b>
                    ${(stats?.streak || 0) >= 2 && html`<span className="streak-tag">OVERCLOCK x${stats.streak}</span>`}
                  </div>
                </div>
              `}

              <div className="zoom-bar glass" aria-label="Zoom del tablero">
                <span className="zoom-label">ZOOM</span>
                <div className="zoom-controls">
                  <button type="button" className="zoom-btn" disabled=${zoomIdx <= 0}
                    onClick=${e => { e.currentTarget.blur(); stepZoom(-1); }} aria-label="Alejar">−</button>
                  <button type="button" className=${`zoom-val ${zoomIdx > 0 ? 'is-zoomed' : ''}`}
                    onClick=${e => { e.currentTarget.blur(); clearTimeout(revealTimer.current); setZoomIdx(0); }}
                    title="Restablecer a vista ajustada">${zoomSpec.label}</button>
                  <button type="button" className="zoom-btn" disabled=${zoomIdx >= ZOOM_LEVELS.length - 1}
                    onClick=${e => { e.currentTarget.blur(); stepZoom(1); }} aria-label="Acercar">+</button>
                </div>
              </div>
            </div>
          `}
        </div>

        <section className="stage-frame">
          <div ref=${stageRef} className=${`stage ${isPointer ? 'stage-pointer' : ''} ${zoomSpec.cellPx > 0 ? 'has-zoom' : ''}`}>
            <div className=${`board-shell ${isBombActive ? 'bomb-active' : combo >= 3 ? 'combo-blaze' : combo === 2 ? 'combo-warm' : ''}`}>
              <canvas ref=${board} className=${`board ${zoomSpec.cellPx > 0 ? 'is-zoomed' : ''}`}
                style=${boardStyle}
                ...${swipe} ...${pointer}></canvas>
            </div>
          </div>

          ${showOverlay && html`
            <div className="overlay">
              <div className="overlay-card glass">
                ${status === 'menu' && html`
                  <span className="eyebrow">CYBER SYSTEM READY</span>
                  <h2>${game.name}</h2>

                  ${modes && html`
                    <div className=${`mode-switch cols-${modes.length}`} role="tablist" aria-label="Modo de juego">
                      ${modes.map(m => html`
                        <button key=${m.id} type="button" role="tab" aria-selected=${m.id === modeId}
                          className=${`mode-opt ${m.id === modeId ? 'active' : ''}`}
                          style=${{ '--m-accent': m.accent }}
                          onClick=${() => selectMode(m.id)}>
                          <strong>${m.name}</strong>
                          <span>${m.id === 'casual' ? '6 rayos · Dinámico' : m.id === 'challenge' ? '10 rayos · Top 5' : m.id === 'classic' ? 'Tradicional' : m.id === 'neon' ? 'EMP · Escudo' : 'Tiempo + EMP'}</span>
                        </button>
                      `)}
                    </div>
                  `}

                  ${diffs && html`
                    <div className="diff-switch" role="tablist" aria-label="Dificultad">
                      ${diffs.map(d => html`
                        <button key=${d.id} type="button" role="tab" aria-selected=${d.id === diffId}
                          className=${`diff-opt ${d.id === diffId ? 'active' : ''}`}
                          onClick=${() => selectDiff(d.id)}>
                          <strong>${d.name}</strong>
                          <span>${d.short} · ${d.mines}M</span>
                        </button>
                      `)}
                    </div>
                  `}

                  <div className="radio-picker" role="group" aria-label="Radio Neón">
                    <span className="radio-label">RADIO NEÓN</span>
                    <div className="radio-pills">
                      ${audio.TRACKS.map(t => html`
                        <button key=${t.id} type="button"
                          className=${`radio-pill ${trackId === t.id ? 'active' : ''}`}
                          onClick=${() => { audio.unlock(); audio.play('ui'); setTrackId(t.id); }}>
                          ${t.short}
                        </button>
                      `)}
                    </div>
                  </div>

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
                        <${Button} onClick=${() => start(modeId, diffId)}>Iniciar ${activeMode ? activeMode.name : ''}<//>
                        ${hasLeaderboard && html`
                          <${Button} alt onClick=${() => setShowTopModal(true)}>Ver Top 5 Local<//>
                        `}
                        ${onOpenAchievements && html`
                          <${Button} className="btn-ach-link" onClick=${() => onOpenAchievements(game.id)}>🏆 Ver Logros<//>
                        `}
                      </div>
                    `}
                `}

                ${paused && html`
                  <span className="eyebrow">${pauseReason === 'focus' ? 'AUTO-PAUSA • VENTANA SIN FOCO' : 'SISTEMA EN ESPERA'}</span>
                  <h2 className="t-warn">PAUSA</h2>
                  <div className="overlay-actions">
                    <${Button} onClick=${togglePause}>Reanudar<//>
                    <${Button} alt onClick=${() => start(modeId, diffId)}>Reiniciar<//>
                    <${Button} alt onClick=${() => setStatus('menu')}>Cambiar modo<//>
                  </div>
                `}

                ${won && html`
                  <span className="eyebrow">${isNewRecord ? '★ NUEVO MEJOR TIEMPO ★' : 'SECTOR DESPEJADO'}</span>
                  <h2 className="t-win">¡VICTORIA!</h2>
                  <p className="final">${formatClockMs(stats?.elapsedMs)}</p>
                  <div className="over-meta">
                    <span>${activeMode?.name}</span>
                    <span>${activeDiff?.name}</span>
                    ${(stats?.winStreak || 0) > 1 && html`<span>Racha ${stats.winStreak}🔥</span>`}
                  </div>
                  ${stats?.unlockedNow?.length > 0 && html`
                    <div className="ach-box">
                      <small>LOGROS DESBLOQUEADOS</small>
                      ${stats.unlockedNow.map(a => html`<span key=${a} className="ach-pill">★ ${a}</span>`)}
                    </div>
                  `}
                  <div className="overlay-actions">
                    <${Button} onClick=${() => start(modeId, diffId)}>Jugar de nuevo<//>
                    ${isPointer && html`<${Button} className="btn-inspect" onClick=${openBoardInspector}>👁 Ver tablero resuelto<//>`}
                    <${Button} alt onClick=${() => setStatus('menu')}>Menú / Dificultad<//>
                  </div>
                `}

                ${over && html`
                  <span className="eyebrow">${stats?.endReason === 'timeout' ? 'TIEMPO AGOTADO' : isNewRecord ? '★ NUEVO RÉCORD LOCAL ★' : 'FIN DE PARTIDA'}</span>
                  <h2 className="t-over">${isPointer ? 'DETONACIÓN' : 'GAME OVER'}</h2>
                  <p className="final">${isTimeRecord ? formatClockMs(stats?.elapsedMs) : (stats?.score || 0).toLocaleString('es')}</p>
                  <div className="over-meta">
                    ${isPointer
                      ? html`
                        <span>${activeDiff?.name}</span>
                        <span>Minas rest.: ${stats?.minesLeft ?? 0}</span>
                        ${(stats?.wrongFlagsCount || 0) > 0 && html`<span className="warn-chip">✕ ${stats.wrongFlagsCount} falsa${stats.wrongFlagsCount > 1 ? 's' : ''}</span>`}
                      `
                      : html`<span>Nivel ${stats?.level || 1}</span><span>${stats?.lines || 0} líneas</span>${stats?.durationSec > 0 && html`<span>${formatTime(stats.durationSec)}</span>`}`}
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
                    <${Button} onClick=${() => start(modeId, diffId)}>Reintentar<//>
                    ${isPointer && html`<${Button} className="btn-inspect" onClick=${openBoardInspector}>👁 Ver dónde estaban las minas<//>`}
                    <${Button} alt onClick=${() => setStatus('menu')}>Menú / Modo<//>
                  </div>
                `}
              </div>
            </div>
          `}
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

      ${game.pad?.length > 0 && html`<${Pad} buttons=${game.pad} act=${act} hold=${hold} />`}

      ${isPointer && status === 'playing' && html`
        <div className="mines-touch-bar">
          <button type="button" className=${`tool-btn glass ${!touchFlagMode ? 'active' : ''}`}
            onClick=${() => setTouchFlagMode(false)}>⛏ Revelar</button>
          <button type="button" className=${`tool-btn glass alt ${touchFlagMode ? 'active' : ''}`}
            onClick=${() => setTouchFlagMode(true)}>🚩 Bandera</button>
          ${isEnhancedMines && html`
            <button type="button" className=${`tool-btn glass emp ${stats?.empReady ? 'is-ready' : ''}`}
              disabled=${!stats?.empReady}
              onClick=${() => act('emp')}>⚡ EMP ${stats?.empReady ? 'YA' : `${empPct}%`}</button>
          `}
        </div>
      `}

      ${isPointer && (over || won) && inspecting && html`
        <div className="inspect-bar glass" role="region" aria-label="Inspección del tablero">
          <div className="inspect-legend">
            <strong className=${won ? 't-win' : 't-over'}>${won ? '★ VICTORIA' : '💥 REVISANDO MINAS'}</strong>
            <span><i className="lg-dot fatal"></i>Fatal</span>
            <span><i className="lg-dot mine"></i>Mina</span>
            <span><i className="lg-dot ok"></i>Bandera OK</span>
            <span><i className="lg-dot wrong"></i>✕ Falsa</span>
          </div>
          <div className="inspect-actions">
            <${Button} className="icon-btn" onClick=${closeBoardInspector}>📋 Resumen<//>
            <${Button} className="icon-btn" alt onClick=${() => start(modeId, diffId)}>↻ Reintentar<//>
          </div>
        </div>
      `}
    </main>`;
}