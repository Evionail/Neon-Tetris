import { CELL, block } from '../core/canvas.js';

const COLS = 10, ROWS = 20;

// Paleta fija canónica (Modo Desafío)
const PIECES = [
  { type: 0, color: '#00f3ff', shape: ['0000', '1111', '0000', '0000'] }, // I
  { type: 1, color: '#2979ff', shape: ['100', '111', '000'] },           // J
  { type: 2, color: '#ff8800', shape: ['001', '111', '000'] },           // L
  { type: 3, color: '#ffee00', shape: ['11', '11'] },                    // O
  { type: 4, color: '#00ff66', shape: ['011', '110', '000'] },           // S
  { type: 5, color: '#bc13fe', shape: ['010', '111', '000'] },           // T
  { type: 6, color: '#ff004c', shape: ['110', '011', '000'] },           // Z
];

// Paleta dinámica neón (Modo Casual)
const DYNAMIC_PALETTE = [
  '#00f3ff', '#2979ff', '#ff8800', '#ffee00', '#00ff66', '#bc13fe',
  '#ff004c', '#ff00de', '#00ffaa', '#ff5500', '#8c33ff', '#38bdf8',
];

// Configuración modular de modos (M1 + M3 + Bomba Solar Táctica)
export const TETRIS_MODES = {
  casual: {
    id: 'casual',
    name: 'Casual',
    badge: 'RELAX NEÓN',
    tagline: 'Paleta dinámica • Bomba 6 rayos • Alivio combo',
    accent: '#00f3ff',
    baseDropMs: 1000,
    stepDropMs: 50,
    minDropMs: 150,
    comboSlowdownMs: 50,
    maxComboSlowdownMs: 150,
    comboScoreBonus: 0,
    lockDelayMs: 600,
    minLockDelayMs: 500,
    maxLockResets: 15,
    dasMs: 170,
    arrMs: 45,
    softDropMs: 50,
    solarMax: 6,
    overdriveMult: 1.2,
    dynamicPalette: true,
    leaderboard: false,
  },
  challenge: {
    id: 'challenge',
    name: 'Desafío',
    badge: 'RANKING TOP 5',
    tagline: 'Colores fijos • Bomba 10 rayos • Velocidad pro',
    accent: '#ff00de',
    baseDropMs: 900,
    stepDropMs: 75,
    minDropMs: 80,
    comboSlowdownMs: 0,
    maxComboSlowdownMs: 0,
    comboScoreBonus: 50,
    lockDelayMs: 500,
    minLockDelayMs: 350,
    maxLockResets: 15,
    dasMs: 140,
    arrMs: 35,
    softDropMs: 40,
    solarMax: 10,
    overdriveMult: 1.2,
    dynamicPalette: false,
    leaderboard: true,
  },
};

const BASE_POINTS = [0, 40, 100, 300, 1200];

// Tablas de Wall & Floor Kicks (SRS simplificado)
const KICKS_DEFAULT = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -2]];
const KICKS_I = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1], [0, -2]];

const getDropInterval = (level, combo, cfg) => {
  const base = Math.max(cfg.minDropMs, cfg.baseDropMs - (level - 1) * cfg.stepDropMs);
  const relief = combo > 1 ? Math.min(cfg.maxComboSlowdownMs, (combo - 1) * cfg.comboSlowdownMs) : 0;
  return { interval: base + relief, relief };
};

const getLockDelay = (level, cfg) => {
  const reduction = cfg.id === 'challenge'
    ? Math.max(0, level - 11) * 25
    : Math.max(0, level - 10) * 10;
  return Math.max(cfg.minLockDelayMs, cfg.lockDelayMs - reduction);
};

const calculateClearScore = (cleared, level, combo, cfg, isOverdrive, fromCascade) => {
  const base = cleared <= 4 ? BASE_POINTS[cleared] : 1200 + (cleared - 4) * 400;
  const comboBonus = combo > 1 && cfg.comboScoreBonus ? cfg.comboScoreBonus * (combo - 1) * level : 0;
  const cascadeBonus = fromCascade ? 150 * cleared * level : 0;
  const raw = base * level + comboBonus + cascadeBonus;
  const total = isOverdrive ? Math.round(raw * cfg.overdriveMult) : raw;
  return { total, comboBonus, cascadeBonus, overdriveBonus: total - raw };
};

const rotateMatrix = (m, dir) => (
  dir > 0
    ? m[0].map((_, i) => m.map(row => row[i]).reverse())
    : m[0].map((_, i) => m.map(row => row[m[0].length - 1 - i]))
);

const createBombPiece = () => ({
  type: 'bomb',
  isBomb: true,
  m: [[1]],
  color: '#ffee00',
  x: (COLS >> 1) - 1,
  y: 0,
});

function drawBombCell(ctx, gx, gy, timeMs) {
  const px = gx * CELL;
  const py = gy * CELL;
  const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.015);

  ctx.save();
  // Carcasa energética exterior
  ctx.shadowColor = '#ff004c';
  ctx.shadowBlur = 12 + pulse * 10;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);

  // Cámara oscura interior
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#180614';
  ctx.fillRect(px + 6, py + 6, CELL - 12, CELL - 12);

  // Núcleo de plasma pulsante
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;
  ctx.fillStyle = pulse > 0.55 ? '#ffee00' : '#ff004c';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(3, CELL * 0.14 + pulse * 2.2), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function createBag(cfg) {
  let bag = [];
  let lastColor = '';
  const pickColor = fixedColor => {
    if (!cfg.dynamicPalette) return fixedColor;
    let color = DYNAMIC_PALETTE[Math.floor(Math.random() * DYNAMIC_PALETTE.length)];
    if (color === lastColor) {
      color = DYNAMIC_PALETTE[(DYNAMIC_PALETTE.indexOf(color) + 3) % DYNAMIC_PALETTE.length];
    }
    lastColor = color;
    return color;
  };
  return () => {
    if (!bag.length) {
      bag = [...PIECES.keys()];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    const spec = PIECES[bag.pop()];
    const m = spec.shape.map(row => [...row].map(Number));
    return {
      type: spec.type,
      isBomb: false,
      m,
      color: pickColor(spec.color),
      x: (COLS - m[0].length) >> 1,
      y: 0,
    };
  };
}

function create(emit, fx, modeId = 'casual') {
  const cfg = TETRIS_MODES[modeId] || TETRIS_MODES.casual;
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const draw7 = createBag(cfg);

  const stats = {
    score: 0,
    lines: 0,
    level: 1,
    combo: 0,
    maxCombo: 0,
    reliefMs: 0,
    comboBonus: 0,
    solar: 0,
    solarMax: cfg.solarMax,
    bombReady: false,
    bombQueued: false,
    isBombActive: false,
    overdrive: false,
    durationSec: 0,
    modeId: cfg.id,
  };

  let piece = draw7();
  let next = draw7();
  let stashedNext = null; // Guarda la pieza normal desplazada al invocar la bomba
  let cascade = null;     // { timer, bx, by } durante la pausa de explosión
  let acc = 0;
  let elapsedMs = 0;

  // Estado Lock Delay (M3)
  let grounded = false;
  let lockTimer = 0;
  let lockResets = 0;

  // Estado DAS / ARR (M3)
  const held = { left: false, right: false, down: false };
  let moveDir = 0;
  let dasTimer = 0;
  let arrTimer = 0;
  let softTimer = 0;

  // Efectos visuales en canvas
  const dropTrails = [];
  const clearFlashes = [];
  const floatTexts = [];
  const shockwaves = [];
  let boardFlash = 0;

  const syncSolarStats = () => {
    stats.bombReady = stats.solar >= cfg.solarMax;
    stats.isBombActive = Boolean(piece?.isBomb);
    stats.bombQueued = Boolean(next?.isBomb);
    stats.overdrive = stats.bombReady && !stats.bombQueued && !stats.isBombActive;
  };

  const hits = (p, dx = 0, dy = 0, m = p.m) => m.some((row, y) => row.some((v, x) => {
    if (!v) return false;
    const cx = p.x + x + dx;
    const cy = p.y + y + dy;
    return cx < 0 || cx >= COLS || cy >= ROWS || (cy >= 0 && board[cy][cx] !== 0);
  }));

  const each = (p, fn) => p.m.forEach((row, y) => row.forEach((v, x) => v && fn(p.x + x, p.y + y)));

  const addFloat = (text, yRow, color, scale = 1) => {
    floatTexts.push({
      text,
      x: (COLS * CELL) / 2,
      y: Math.max(CELL * 2.2, Math.min((ROWS - 2) * CELL, yRow * CELL)),
      color,
      scale,
      life: 1,
    });
  };

  const onManipulate = () => {
    const nowGrounded = hits(piece, 0, 1);
    if (grounded && nowGrounded) {
      if (lockResets < cfg.maxLockResets) {
        lockTimer = 0;
        lockResets++;
      }
    } else if (!nowGrounded) {
      grounded = false;
      lockTimer = 0;
    }
    engine.dirty = true;
  };

  const stepHorizontal = dir => {
    if (engine.over || cascade || hits(piece, dir, 0)) return false;
    piece.x += dir;
    onManipulate();
    emit('move');
    return true;
  };

  const tryRotate = dir => {
    if (engine.over || cascade || piece.type === 3 || piece.isBomb) return false;
    const rotated = rotateMatrix(piece.m, dir);
    const kicks = piece.type === 0 ? KICKS_I : KICKS_DEFAULT;
    const found = kicks.find(([dx, dy]) => !hits(piece, dx, dy, rotated));
    if (!found) return false;
    piece = { ...piece, m: rotated, x: piece.x + found[0], y: piece.y + found[1] };
    onManipulate();
    emit(dir > 0 ? 'rotate' : 'rotateCCW');
    return true;
  };

  const activateBomb = () => {
    if (engine.over || cascade || !stats.bombReady || stats.bombQueued || piece?.isBomb) return false;
    stats.solar = 0;
    stashedNext = next;
    next = createBombPiece();
    syncSolarStats();
    addFloat('¡BOMBA EN COLA!', 4.5, '#ffee00', 1.05);
    emit('bombQueue');
    emit('stats');
    engine.dirty = true;
    return true;
  };

  const stepSoftDrop = (fromTap = false) => {
    if (engine.over || cascade) return;
    if (!hits(piece, 0, 1)) {
      piece.y++;
      acc = 0;
      stats.score += 1;
      grounded = hits(piece, 0, 1);
      if (grounded) lockTimer = 0;
      emit('stats');
      engine.dirty = true;
    } else if (fromTap) {
      grounded = true;
      lockTimer += 180;
      if (lockTimer >= getLockDelay(stats.level, cfg)) lock(false);
      engine.dirty = true;
    }
  };

  function applyGravity() {
    const movedCols = [];
    for (let x = 0; x < COLS; x++) {
      let writeY = ROWS - 1;
      let minFromY = ROWS;
      let maxToY = 0;
      let colMoved = false;
      for (let y = ROWS - 1; y >= 0; y--) {
        const color = board[y][x];
        if (color !== 0) {
          if (y !== writeY) {
            board[writeY][x] = color;
            board[y][x] = 0;
            minFromY = Math.min(minFromY, y);
            maxToY = Math.max(maxToY, writeY + 1);
            colMoved = true;
          }
          writeY--;
        }
      }
      if (colMoved) movedCols.push({ x, fromY: minFromY, toY: maxToY });
    }
    movedCols.forEach(c => {
      dropTrails.push({
        cols: [c.x],
        fromY: c.fromY,
        toY: c.toY,
        color: '#ffee00',
        life: 0.9,
      });
    });
  }

  function sweep(hard, fromCascade = false) {
    const clearedRows = [];
    for (let y = ROWS - 1; y >= 0; y--) {
      if (!board[y].every(Boolean)) continue;
      clearedRows.push(y);
      board[y].forEach((color, x) => fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, color, 4));
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(0));
      y++;
    }

    const cleared = clearedRows.length;
    if (!cleared) {
      stats.combo = 0;
      stats.reliefMs = 0;
      stats.comboBonus = 0;
      if (!hard && !fromCascade) emit('lock');
      return;
    }

    const wasOverdrive = stats.overdrive;
    stats.combo += 1;
    if (stats.combo > stats.maxCombo) stats.maxCombo = stats.combo;

    const { total, comboBonus, cascadeBonus, overdriveBonus } = calculateClearScore(
      cleared, stats.level, stats.combo, cfg, wasOverdrive, fromCascade
    );
    stats.score += total;
    stats.lines += cleared;
    stats.comboBonus = comboBonus;

    const nextLevel = Math.floor(stats.lines / 10) + 1;
    const leveledUp = nextLevel > stats.level;
    stats.level = nextLevel;
    stats.reliefMs = getDropInterval(stats.level, stats.combo, cfg).relief;

    // Carga de Energía Solar (las cascadas de la propia bomba no auto-recargan el reactor)
    let justFilledSolar = false;
    if (!fromCascade && !stats.bombQueued && !piece?.isBomb && stats.solar < cfg.solarMax) {
      const charge = cleared >= 4 ? 5 : cleared;
      const prev = stats.solar;
      stats.solar = Math.min(cfg.solarMax, stats.solar + charge);
      justFilledSolar = prev < cfg.solarMax && stats.solar >= cfg.solarMax;
    }
    syncSolarStats();

    clearFlashes.push({ rows: clearedRows, isTetris: cleared >= 4 || fromCascade, life: 1 });

    const midRow = clearedRows[Math.floor(clearedRows.length / 2)] || 10;
    if (fromCascade) {
      addFloat(`¡CASCADA +${cascadeBonus}!`, midRow, '#ffee00', 1.18);
      emit('cascade');
    } else if (cleared >= 4) {
      addFloat('TETRIS!', midRow, '#00f3ff', 1.25);
    } else if (cleared === 3) {
      addFloat('TRIPLE!', midRow, '#bc13fe', 1.05);
    }

    if (wasOverdrive && overdriveBonus > 0) {
      addFloat(`OVERDRIVE +${overdriveBonus}`, midRow + 1.3, '#00ff66', 0.92);
    }

    if (stats.combo >= 2) {
      const tag = stats.combo >= 5 ? `CYBER x${stats.combo}!` : `COMBO x${stats.combo}!`;
      addFloat(tag, midRow - 1.4, '#ffee00', 1.04);
      emit('combo', stats.combo);
    }

    if (justFilledSolar) {
      addFloat('¡SOLAR LISTO!', Math.max(3, midRow - 2.7), '#ffee00', 1.08);
      emit('solarReady');
    }

    if (leveledUp) {
      addFloat(`NIVEL ${stats.level}`, 6, '#00ff66', 1.15);
    }

    emit(leveledUp ? 'level' : 'clear', cleared);
  }

  function advancePiece() {
    piece = next;
    if (stashedNext) {
      next = stashedNext;
      stashedNext = null;
    } else {
      next = draw7();
    }
    acc = 0;
    grounded = false;
    lockTimer = 0;
    lockResets = 0;
    syncSolarStats();
    stats.durationSec = Math.floor(elapsedMs / 1000);
    emit('stats');
    engine.dirty = true;
    if (hits(piece)) {
      engine.over = true;
      engine.resetInput();
      emit('over');
    }
  }

  function detonateBomb(bx, by) {
    boardFlash = 1;
    shockwaves.push({ x: (bx + 0.5) * CELL, y: (by + 0.5) * CELL, life: 1 });
    fx.burst((bx + 0.5) * CELL, (by + 0.5) * CELL, '#ffee00', 10);
    fx.burst((bx + 0.5) * CELL, (by + 0.5) * CELL, '#ff004c', 8);

    for (let y = by - 1; y <= by + 1; y++) {
      for (let x = bx - 1; x <= bx + 1; x++) {
        if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
          const oldColor = board[y][x];
          if (oldColor !== 0) {
            board[y][x] = 0;
            fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, oldColor, 5);
            fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, '#ffffff', 3);
          }
        }
      }
    }

    emit('explode');
    // Micro-pausa cinemática antes de aplicar la gravedad por columna
    cascade = { timer: 165, bx, by };
    grounded = false;
    lockTimer = 0;
    engine.dirty = true;
  }

  function lock(hard) {
    if (piece.isBomb) {
      detonateBomb(piece.x, piece.y);
      return;
    }

    let lockOut = false;
    each(piece, (x, y) => {
      if (y < 0) lockOut = true;
      else if (y < ROWS && x >= 0 && x < COLS) board[y][x] = piece.color;
    });

    if (lockOut) {
      engine.over = true;
      engine.resetInput();
      emit('over');
      return;
    }

    sweep(hard, false);
    advancePiece();
  }

  function hardDrop() {
    if (engine.over || cascade) return;
    const startY = piece.y;
    let dist = 0;
    while (!hits(piece, 0, 1)) {
      piece.y++;
      dist++;
      stats.score += 2;
    }
    if (dist > 0) {
      const cols = [];
      each(piece, x => { if (!cols.includes(x)) cols.push(x); });
      dropTrails.push({
        cols,
        fromY: startY,
        toY: piece.y + piece.m.length,
        color: piece.isBomb ? '#ff004c' : piece.color,
        life: 1,
      });
      if (!piece.isBomb) {
        each(piece, (x, y) => fx.burst((x + 0.5) * CELL, (y + 0.85) * CELL, piece.color, 2));
      }
    }
    if (!piece.isBomb) emit('drop');
    lock(true);
  }

  const engine = {
    stats,
    over: false,
    dirty: true,

    resetInput() {
      held.left = held.right = held.down = false;
      moveDir = 0;
      dasTimer = 0;
      arrTimer = 0;
      softTimer = 0;
    },

    hold(action, isDown) {
      if (engine.over) { engine.resetInput(); return; }
      if (action === 'left' || action === 'right') {
        const dir = action === 'left' ? -1 : 1;
        if (isDown) {
          if (!held[action]) {
            held[action] = true;
            moveDir = dir;
            dasTimer = 0;
            arrTimer = 0;
            stepHorizontal(dir);
          }
        } else {
          held[action] = false;
          if (held.left && !held.right) { moveDir = -1; dasTimer = 0; arrTimer = 0; }
          else if (held.right && !held.left) { moveDir = 1; dasTimer = 0; arrTimer = 0; }
          else { moveDir = 0; dasTimer = 0; arrTimer = 0; }
        }
      } else if (action === 'down') {
        if (isDown) {
          if (!held.down) {
            held.down = true;
            softTimer = 0;
            stepSoftDrop(true);
          }
        } else {
          held.down = false;
          softTimer = 0;
        }
      } else if (isDown) {
        engine.act(action);
      }
    },

    act(a) {
      if (engine.over) return;
      if (a === 'bomb') { activateBomb(); return; }
      if (cascade) return;
      if (a === 'left') stepHorizontal(-1);
      else if (a === 'right') stepHorizontal(1);
      else if (a === 'up' || a === 'cw') tryRotate(1);
      else if (a === 'ccw') tryRotate(-1);
      else if (a === 'down') stepSoftDrop(true);
      else if (a === 'drop') hardDrop();
    },

    tick(dt) {
      if (engine.over) return;
      elapsedMs += dt;
      stats.durationSec = Math.floor(elapsedMs / 1000);

      let animating = Boolean(piece?.isBomb || next?.isBomb);

      if (boardFlash > 0) {
        boardFlash = Math.max(0, boardFlash - dt / 360);
        animating = true;
      }
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        shockwaves[i].life -= dt / 320;
        if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
        else animating = true;
      }
      for (let i = dropTrails.length - 1; i >= 0; i--) {
        dropTrails[i].life -= dt / 220;
        if (dropTrails[i].life <= 0) dropTrails.splice(i, 1);
        else animating = true;
      }
      for (let i = clearFlashes.length - 1; i >= 0; i--) {
        clearFlashes[i].life -= dt / 260;
        if (clearFlashes[i].life <= 0) clearFlashes.splice(i, 1);
        else animating = true;
      }
      for (let i = floatTexts.length - 1; i >= 0; i--) {
        floatTexts[i].y -= dt * 0.045;
        floatTexts[i].life -= dt / 950;
        if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
        else animating = true;
      }

      // Fase de pausa tras explosión antes de caer bloques por gravedad
      if (cascade) {
        cascade.timer -= dt;
        engine.dirty = true;
        if (cascade.timer <= 0) {
          cascade = null;
          applyGravity();
          sweep(true, true);
          advancePiece();
        }
        return;
      }

      // DAS / ARR lateral
      if (moveDir !== 0) {
        dasTimer += dt;
        if (dasTimer >= cfg.dasMs) {
          arrTimer += dt;
          while (arrTimer >= cfg.arrMs) {
            arrTimer -= cfg.arrMs;
            if (!stepHorizontal(moveDir)) break;
          }
        }
      }

      // Soft Drop continuo
      if (held.down) {
        softTimer += dt;
        while (softTimer >= cfg.softDropMs) {
          softTimer -= cfg.softDropMs;
          if (!hits(piece, 0, 1)) stepSoftDrop(false);
          else break;
          if (engine.over || cascade) return;
        }
      }

      // Gravedad + Lock Delay (M3)
      const touching = hits(piece, 0, 1);
      if (touching) {
        grounded = true;
        acc = 0;
        const speedMult = held.down ? 2.4 : 1;
        lockTimer += dt * speedMult;
        animating = true;
        if (lockTimer >= getLockDelay(stats.level, cfg)) {
          lock(false);
          return;
        }
      } else {
        grounded = false;
        lockTimer = 0;
        acc += dt;
        const { interval } = getDropInterval(stats.level, stats.combo, cfg);
        while (acc >= interval && !engine.over) {
          acc -= interval;
          if (hits(piece, 0, 1)) {
            grounded = true;
            acc = 0;
            break;
          }
          piece.y++;
          animating = true;
          if (hits(piece, 0, 1)) {
            grounded = true;
            acc = 0;
            break;
          }
        }
      }

      if (animating) engine.dirty = true;
    },

    draw(ctx) {
      ctx.save();

      // Estelas luminosas de Hard Drop y de gravedad post-bomba
      dropTrails.forEach(t => {
        const y0 = Math.max(0, t.fromY) * CELL;
        const y1 = Math.min(ROWS, t.toY) * CELL;
        const grad = ctx.createLinearGradient(0, y0, 0, y1);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, t.color);
        ctx.globalAlpha = t.life * 0.3;
        ctx.fillStyle = grad;
        t.cols.forEach(x => ctx.fillRect(x * CELL + 2, y0, CELL - 4, Math.max(0, y1 - y0)));
      });
      ctx.globalAlpha = 1;

      // Bloques fijados
      board.forEach((row, y) => row.forEach((color, x) => color && block(ctx, x, y, color)));

      // Pieza fantasma + Pieza activa
      if (!engine.over && !cascade) {
        let depth = 0;
        while (!hits(piece, 0, depth + 1)) depth++;

        if (piece.isBomb) {
          // Retícula táctica 3×3 en la zona exacta de impacto
          const gx = piece.x;
          const gy = piece.y + depth;
          const x0 = Math.max(0, gx - 1);
          const x1 = Math.min(COLS - 1, gx + 1);
          const y0 = Math.max(0, gy - 1);
          const y1 = Math.min(ROWS - 1, gy + 1);
          const rx = x0 * CELL + 1;
          const ry = y0 * CELL + 1;
          const rw = (x1 - x0 + 1) * CELL - 2;
          const rh = (y1 - y0 + 1) * CELL - 2;

          ctx.save();
          ctx.fillStyle = 'rgba(255, 0, 76, 0.14)';
          ctx.fillRect(rx, ry, rw, rh);

          // Resaltar bloques que serán destruidos
          for (let ty = y0; ty <= y1; ty++) {
            for (let tx = x0; tx <= x1; tx++) {
              if (board[ty]?.[tx]) {
                ctx.strokeStyle = '#ffee00';
                ctx.lineWidth = 1.5;
                ctx.globalAlpha = 0.75;
                ctx.strokeRect(tx * CELL + 2, ty * CELL + 2, CELL - 4, CELL - 4);
              }
            }
          }

          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = '#ff004c';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.setLineDash([]);

          if (depth > 0) {
            ctx.strokeStyle = '#ffee00';
            ctx.lineWidth = 2;
            ctx.strokeRect(gx * CELL + 3, gy * CELL + 3, CELL - 6, CELL - 6);
          }
          ctx.restore();
        } else if (depth > 0) {
          ctx.save();
          ctx.fillStyle = piece.color;
          ctx.strokeStyle = piece.color;
          ctx.lineWidth = 1.75;
          each(piece, (x, y) => {
            ctx.globalAlpha = 0.12;
            ctx.fillRect(x * CELL + 2, (y + depth) * CELL + 2, CELL - 4, CELL - 4);
            ctx.globalAlpha = 0.48;
            ctx.strokeRect(x * CELL + 2, (y + depth) * CELL + 2, CELL - 4, CELL - 4);
          });
          ctx.restore();
        }

        const lockMax = getLockDelay(stats.level, cfg);
        const lockRatio = grounded ? Math.min(1, lockTimer / lockMax) : 0;

        ctx.save();
        if (grounded) {
          const pulse = 0.65 + 0.35 * Math.cos(lockRatio * Math.PI * 5);
          ctx.globalAlpha = Math.max(0.45, 1 - lockRatio * 0.35) * pulse;
        }
        if (piece.isBomb) {
          if (piece.y >= 0) drawBombCell(ctx, piece.x, piece.y, elapsedMs);
        } else {
          each(piece, (x, y) => { if (y >= 0) block(ctx, x, y, piece.color); });
        }

        if (grounded && lockRatio > 0.05) {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = lockRatio > 0.72 ? '#ff004c' : '#ffffff';
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = 8;
          each(piece, (x, y) => {
            if (y >= 0 && (y + 1 >= ROWS || !piece.m[y - piece.y + 1]?.[x - piece.x])) {
              ctx.fillRect(x * CELL + 2, (y + 1) * CELL - 3, (CELL - 4) * (1 - lockRatio), 2.5);
            }
          });
        }
        ctx.restore();
      }

      // Ondas expansivas de la Bomba Solar
      shockwaves.forEach(sw => {
        ctx.save();
        const progress = 1 - sw.life;
        const radius = CELL * (0.4 + progress * 2.3);
        ctx.globalAlpha = sw.life * 0.95;
        ctx.strokeStyle = sw.life > 0.5 ? '#ffee00' : '#ff004c';
        ctx.lineWidth = 3 + sw.life * 4;
        ctx.shadowColor = '#ffee00';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Destello dorado de impacto en el marco del tablero
      if (boardFlash > 0) {
        ctx.save();
        ctx.globalAlpha = boardFlash * 0.75;
        ctx.strokeStyle = '#ffee00';
        ctx.lineWidth = 6;
        ctx.shadowColor = '#ffee00';
        ctx.shadowBlur = 24;
        ctx.strokeRect(3, 3, COLS * CELL - 6, ROWS * CELL - 6);
        ctx.restore();
      }

      // Destellos de limpieza de líneas
      clearFlashes.forEach(f => {
        ctx.save();
        ctx.globalAlpha = f.life * (f.isTetris ? 0.85 : 0.6);
        ctx.fillStyle = f.isTetris ? '#00f3ff' : '#ffffff';
        ctx.shadowColor = f.isTetris ? '#00f3ff' : '#ff00de';
        ctx.shadowBlur = f.isTetris ? 20 : 12;
        f.rows.forEach(r => ctx.fillRect(0, r * CELL + 2, COLS * CELL, CELL - 4));
        ctx.restore();
      });

      // Textos flotantes neón
      floatTexts.forEach(ft => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life * 1.3);
        ctx.font = `900 ${Math.round(CELL * 0.68 * ft.scale)}px Orbitron, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = ft.color;
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 14;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      });

      ctx.restore();
    },

    preview(ctx) {
      ctx.save();
      if (next.isBomb) {
        // Mini retícula 3×3 + Bomba 1×1 centrada en el canvas 5×3
        ctx.fillStyle = 'rgba(255, 0, 76, 0.16)';
        ctx.fillRect(1 * CELL + 2, 0 * CELL + 2, 3 * CELL - 4, 3 * CELL - 4);
        ctx.strokeStyle = 'rgba(255, 0, 76, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(1 * CELL + 2, 0 * CELL + 2, 3 * CELL - 4, 3 * CELL - 4);
        ctx.setLineDash([]);
        drawBombCell(ctx, 2, 1, elapsedMs || performance.now());
      } else {
        const rows = next.m.filter(row => row.some(Boolean));
        const cols = rows[0].map((_, i) => i).filter(i => rows.some(row => row[i]));
        rows.forEach((row, y) => cols.forEach((c, x) =>
          row[c] && block(ctx, x + (5 - cols.length) / 2, y + (3 - rows.length) / 2, next.color)));
      }
      ctx.restore();
    },
  };

  return engine;
}

export default {
  id: 'tetris',
  name: 'CYBER TETRIS',
  shortName: 'TETRIS',
  tagline: 'Bomba Solar • Casual Dinámico • Desafío Top 5',
  accent: '#ff00de',
  icon: 'tetris',
  cols: COLS,
  rows: ROWS,
  preview: true,
  hasSolar: true,
  continuous: true,
  defaultMode: 'casual',
  modes: [TETRIS_MODES.casual, TETRIS_MODES.challenge],
  create,
  stats: { score: 'Puntos', level: 'Nivel', lines: 'Líneas' },
  controls: [
    ['← → / A D', 'Mover (DAS)'],
    ['↑ / W / X', 'Rotar horario'],
    ['Z / Q', 'Antihorario'],
    ['↓ / S', 'Caída suave'],
    ['Espacio', 'Caída instant.'],
    ['E / C / Shift', 'Bomba Solar'],
    ['P / Esc', 'Pausa'],
  ],
  pad: [
    ['◀', 'left', true, 'move'],
    ['▼', 'down', true, 'move'],
    ['▶', 'right', true, 'move'],
    ['⟲', 'ccw', false, 'rot'],
    ['⟳', 'up', false, 'rot'],
    ['⤓', 'drop', false, 'drop'],
  ],
  swipe: { tap: 'up', up: null },
};
