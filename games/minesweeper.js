import { CELL } from '../core/canvas.js';
import {
  unlock,
  recordMinesweeperWin,
  recordMinesweeperLoss,
  getMinesweeperStreak,
} from '../core/achievements.js';

export const MINESWEEPER_MODES = {
  classic: {
    id: 'classic',
    name: 'Clásico',
    badge: 'MODO TRADICIONAL',
    tagline: 'Sin modificadores • Deducción pura • Primer clic seguro',
    accent: '#00f3ff',
    musicTrack: 'ambient',
    enhanced: false,
    timed: false,
  },
  neon: {
    id: 'neon',
    name: 'Neón',
    badge: 'CYBER MEJORADO',
    tagline: 'Escáner EMP • Escudo Firewall • Overclock y Logros',
    accent: '#ff00de',
    musicTrack: 'synthwave',
    enhanced: true,
    timed: false,
  },
  timed: {
    id: 'timed',
    name: 'Contrarreloj',
    badge: 'NEÓN CONTRARRELOJ',
    tagline: 'Presión de tiempo + Bonos por cascada • EMP y Firewall',
    accent: '#00ff66',
    musicTrack: 'stealth',
    enhanced: true,
    timed: true,
  },
};

export const MINESWEEPER_DIFFICULTIES = [
  { id: 'easy', name: 'Principiante', short: '9×9', cols: 9, rows: 9, mines: 10, timeLimitSec: 90, empMax: 16, speedTargetSec: 25 },
  { id: 'medium', name: 'Intermedio', short: '16×16', cols: 16, rows: 16, mines: 40, timeLimitSec: 240, empMax: 24, speedTargetSec: 100 },
  { id: 'hard', name: 'Experto', short: '30×16', cols: 30, rows: 16, mines: 99, timeLimitSec: 480, empMax: 32, speedTargetSec: 220 },
];

const NUM_COLORS = ['', '#00f3ff', '#00ff66', '#ff00de', '#a855f7', '#ffaa00', '#2dd4bf', '#fb7185', '#f8fafc'];
const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export const formatClock = ms => {
  const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

function createEmptyGrid(cols, rows) {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      exploded: false,
      disarmed: false,
      verified: false,
      wrongFlag: false,
      adj: 0,
      anim: 0,
      delay: 0,
    }))
  );
}

function populateMines(grid, cols, rows, mines, safeX, safeY) {
  const candidates = [];
  const canClearHalo = cols * rows - 9 >= mines;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const isSafe = canClearHalo
        ? Math.abs(x - safeX) <= 1 && Math.abs(y - safeY) <= 1
        : x === safeX && y === safeY;
      if (!isSafe) candidates.push([x, y]);
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (let i = 0; i < Math.min(mines, candidates.length); i++) {
    const [mx, my] = candidates[i];
    grid[my][mx].mine = true;
  }

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (grid[y][x].mine) continue;
      let count = 0;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && grid[ny][nx].mine) count++;
      }
      grid[y][x].adj = count;
    }
  }
}

// ==========================================
// RENDERIZADO HTML5 CANVAS
// ==========================================
function drawFlag(ctx, px, py, size, greenState, pulse) {
  const cx = px + size / 2;
  const cy = py + size / 2;
  const color = greenState ? '#00ff66' : '#ff00de';

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 7 + pulse * 4;
  ctx.lineWidth = Math.max(1.7, size * 0.085);
  ctx.lineCap = 'round';

  const mastX = cx - size * 0.14;
  ctx.beginPath();
  ctx.moveTo(mastX, cy - size * 0.28);
  ctx.lineTo(mastX, cy + size * 0.27);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - size * 0.26, cy + size * 0.27);
  ctx.lineTo(cx + size * 0.2, cy + size * 0.27);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(mastX, cy - size * 0.28);
  ctx.lineTo(cx + size * 0.26, cy - size * 0.1);
  ctx.lineTo(mastX, cy + size * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMine(ctx, px, py, size, exploded, disarmed, pulse, alpha = 1) {
  const cx = px + size / 2;
  const cy = py + size / 2;
  const r = size * 0.24;
  const color = disarmed ? '#00ff66' : exploded ? '#ffee00' : '#ff004c';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = exploded ? '#ff004c' : '#1b0713';
  ctx.shadowColor = color;
  ctx.shadowBlur = exploded ? 16 : 9 + pulse * 4;
  ctx.lineWidth = Math.max(1.5, size * 0.075);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    const sp = size * 0.36;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * sp, cy - Math.sin(a) * sp);
    ctx.lineTo(cx + Math.cos(a) * sp, cy + Math.sin(a) * sp);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = exploded ? '#ffffff' : color;
  ctx.beginPath();
  ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWrongFlagCell(ctx, px, py, size, pulse) {
  // Muestra mina tenue debajo + gran X neón tachándola (bandera errónea clásica)
  drawMine(ctx, px, py, size, false, false, pulse, 0.32);
  const m = size * 0.2;
  ctx.save();
  ctx.strokeStyle = '#ff5500';
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = 10;
  ctx.lineWidth = Math.max(2.2, size * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px + m, py + m);
  ctx.lineTo(px + size - m, py + size - m);
  ctx.moveTo(px + size - m, py + m);
  ctx.lineTo(px + m, py + size - m);
  ctx.stroke();
  ctx.restore();
}

function drawReticleCorners(ctx, px, py, size, color) {
  const m = 2.5, len = Math.max(4, size * 0.22);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + m, py + m + len); ctx.lineTo(px + m, py + m); ctx.lineTo(px + m + len, py + m);
  ctx.moveTo(px + size - m - len, py + m); ctx.lineTo(px + size - m, py + m); ctx.lineTo(px + size - m, py + m + len);
  ctx.moveTo(px + m, py + size - m - len); ctx.lineTo(px + m, py + size - m); ctx.lineTo(px + m + len, py + size - m);
  ctx.moveTo(px + size - m - len, py + size - m); ctx.lineTo(px + size - m, py + size - m); ctx.lineTo(px + size - m, py + size - m - len);
  ctx.stroke();
  ctx.restore();
}

function renderBoard(ctx, state, cfg) {
  const { grid, cols, rows, hover, timeMs, effects, won, over } = state;
  const W = cols * CELL;
  const H = rows * CELL;
  const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.008);
  const hasHover = hover.x >= 0 && hover.y >= 0;
  const canTarget = !over && !won && hasHover;
  const hoverCell = hasHover ? grid[hover.y]?.[hover.x] : null;
  const highlightNeighbors = Boolean(hoverCell && hoverCell.revealed && !hoverCell.mine && hoverCell.adj > 0);

  ctx.save();

  if (effects.glitchMs > 0) {
    const mag = (effects.glitchMs / 360) * 5;
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag);
  }

  ctx.fillStyle = '#050811';
  ctx.fillRect(0, 0, W, H);

  const pad = 1.5;
  const inner = CELL - pad * 2;
  const fontSize = Math.round(CELL * 0.6);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = grid[y][x];
      const px = x * CELL;
      const py = y * CELL;
      const isHover = hasHover && hover.x === x && hover.y === y;
      const isCrossAxis = canTarget && (hover.x === x || hover.y === y);
      const isNeighborOfNumber = highlightNeighbors
        && Math.abs(x - hover.x) <= 1 && Math.abs(y - hover.y) <= 1 && !isHover;

      if (cell.revealed) {
        const t = Math.min(1, cell.anim);

        // Fondo diferenciado según resultado: mina fatal, bandera falsa, mina oculta o celda segura
        ctx.fillStyle = cell.exploded
          ? 'rgba(255, 0, 76, 0.45)'
          : cell.wrongFlag
            ? 'rgba(255, 85, 0, 0.22)'
            : cell.mine
              ? 'rgba(255, 0, 76, 0.15)'
              : cell.disarmed
                ? 'rgba(0, 255, 102, 0.14)'
                : isHover
                  ? '#0c1528'
                  : '#060a14';
        ctx.fillRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);

        ctx.strokeStyle = cell.exploded
          ? '#ffee00'
          : cell.wrongFlag
            ? 'rgba(255, 102, 0, 0.8)'
            : cell.mine
              ? 'rgba(255, 0, 76, 0.5)'
              : isHover || isNeighborOfNumber
                ? 'rgba(0, 243, 255, 0.55)'
                : 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = cell.exploded ? 2 : 1;
        ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);

        if (t < 1 && !cell.mine && !cell.wrongFlag) {
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.42;
          ctx.fillStyle = cfg.accent;
          ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
          ctx.restore();
        }

        if (cell.wrongFlag) {
          drawWrongFlagCell(ctx, px, py, CELL, pulse);
        } else if (cell.mine) {
          const alpha = cell.exploded ? 1 : 0.25 + 0.75 * t;
          drawMine(ctx, px, py, CELL, cell.exploded, cell.disarmed, pulse, alpha);
        } else if (cell.adj > 0) {
          const color = NUM_COLORS[cell.adj] || '#fff';
          ctx.save();
          ctx.globalAlpha = 0.35 + t * 0.65;
          ctx.font = `900 ${fontSize}px Orbitron, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 8;
          ctx.fillText(String(cell.adj), px + CELL / 2, py + CELL / 2 + 1);
          ctx.restore();
        }
      } else {
        // Casilla cerrada (o con bandera válida al terminar la partida)
        const greenFlag = cell.disarmed || cell.verified;
        ctx.fillStyle = greenFlag
          ? '#102a25'
          : isHover && canTarget
            ? '#1e335c'
            : isNeighborOfNumber
              ? '#192b4f'
              : isCrossAxis
                ? '#162545'
                : '#13203d';
        ctx.fillRect(px + pad, py + pad, inner, inner);

        // Bisel táctil
        ctx.fillStyle = isHover && canTarget ? 'rgba(165, 243, 252, 0.28)' : 'rgba(165, 243, 252, 0.14)';
        ctx.fillRect(px + pad, py + pad, inner, 2);
        ctx.fillStyle = 'rgba(165, 243, 252, 0.07)';
        ctx.fillRect(px + pad, py + pad, 2, inner);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
        ctx.fillRect(px + pad, py + CELL - pad - 2, inner, 2);

        // Glow sutil en los bordes de celdas sin abrir
        ctx.strokeStyle = greenFlag
          ? 'rgba(0, 255, 102, 0.3)'
          : cell.flagged
            ? 'rgba(255, 0, 222, 0.22)'
            : isNeighborOfNumber
              ? 'rgba(0, 243, 255, 0.26)'
              : 'rgba(0, 243, 255, 0.11)';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(px + pad + 1, py + pad + 1, inner - 2, inner - 2);

        ctx.strokeStyle = greenFlag
          ? 'rgba(0, 255, 102, 0.88)'
          : cell.flagged
            ? 'rgba(255, 0, 222, 0.78)'
            : isHover && canTarget
              ? '#ffffff'
              : isNeighborOfNumber
                ? 'rgba(0, 243, 255, 0.72)'
                : 'rgba(0, 243, 255, 0.36)';
        ctx.lineWidth = (isHover && canTarget) || isNeighborOfNumber || greenFlag ? 1.4 : 1;
        ctx.strokeRect(px + pad + 0.5, py + pad + 0.5, inner - 1, inner - 1);

        if (isHover && canTarget) drawReticleCorners(ctx, px, py, CELL, cfg.accent);
        if (cell.flagged) {
          if (cell.verified && over) drawMine(ctx, px, py, CELL, false, true, pulse, 0.25);
          drawFlag(ctx, px, py, CELL, greenFlag, pulse);
        }
      }
    }
  }

  if (canTarget) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 243, 255, 0.032)';
    ctx.fillRect(0, hover.y * CELL, W, CELL);
    ctx.fillRect(hover.x * CELL, 0, CELL, H);
    ctx.restore();
  }

  effects.ripples.forEach(r => {
    ctx.save();
    const prog = 1 - r.life;
    ctx.globalAlpha = r.life * 0.85;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2 + r.life * 2.5;
    ctx.shadowColor = r.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(r.x, r.y, CELL * (0.4 + prog * r.maxR), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  if (effects.glitchMs > 0) {
    ctx.save();
    ctx.globalAlpha = (effects.glitchMs / 360) * 0.32;
    for (let i = 0; i < 4; i++) {
      const gy = Math.random() * H;
      const gh = 4 + Math.random() * 14;
      ctx.fillStyle = i % 2 === 0 ? '#ff00de' : '#00f3ff';
      ctx.fillRect(0, gy, W, gh);
    }
    ctx.restore();
  }

  if (cfg.timed && state.started && !over && !won && state.timeLeftMs <= 15000) {
    ctx.save();
    ctx.globalAlpha = 0.25 + pulse * 0.45;
    ctx.strokeStyle = '#ff004c';
    ctx.lineWidth = 5;
    ctx.shadowColor = '#ff004c';
    ctx.shadowBlur = 18;
    ctx.strokeRect(2.5, 2.5, W - 5, H - 5);
    ctx.restore();
  }

  effects.floats.forEach(ft => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life * 1.3);
    ctx.font = `900 ${Math.round(CELL * 0.52)}px Orbitron, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ft.color;
    ctx.shadowColor = ft.color;
    ctx.shadowBlur = 12;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });

  ctx.restore();
}

// ==========================================
// FÁBRICA DEL MOTOR
// ==========================================
function create(emit, fx, modeId = 'classic', diffId = 'easy') {
  const cfg = MINESWEEPER_MODES[modeId] || MINESWEEPER_MODES.classic;
  const diff = MINESWEEPER_DIFFICULTIES.find(d => d.id === diffId) || MINESWEEPER_DIFFICULTIES[0];
  const { cols, rows, mines } = diff;

  const state = {
    cols,
    rows,
    mines,
    grid: createEmptyGrid(cols, rows),
    started: false,
    over: false,
    won: false,
    elapsedMs: 0,
    timeLeftMs: diff.timeLimitSec * 1000,
    timeMs: 0,
    lastSecSent: -1,
    lastWarnSec: 16,
    flagsUsed: 0,
    manualFlagsPlaced: 0,
    empUses: 0,
    revealedCount: 0,
    safeTotal: cols * rows - mines,
    shieldCharges: cfg.enhanced ? 1 : 0,
    shieldUsed: false,
    empCharge: 0,
    empMax: diff.empMax,
    streak: 0,
    streakTimer: 0,
    hover: { x: -1, y: -1 },
    effects: { ripples: [], floats: [], glitchMs: 0 },
  };

  const stats = {
    minesLeft: mines,
    time: cfg.timed ? formatClock(state.timeLeftMs) : '00:00',
    elapsedMs: 0,
    level: 1,
    score: 0,
    shieldCharges: state.shieldCharges,
    empCharge: 0,
    empMax: state.empMax,
    empReady: false,
    streak: 0,
    winStreak: getMinesweeperStreak(),
    unlockedNow: [],
    wrongFlagsCount: 0,
    endReason: '',
    modeId: cfg.id,
    diffId: diff.id,
  };

  const syncStats = () => {
    stats.minesLeft = mines - state.flagsUsed;
    stats.elapsedMs = Math.round(state.elapsedMs);
    stats.time = cfg.timed ? formatClock(state.timeLeftMs) : formatClock(state.elapsedMs);
    stats.shieldCharges = state.shieldCharges;
    stats.empCharge = state.empCharge;
    stats.empReady = cfg.enhanced && state.empCharge >= state.empMax && !state.over && !state.won;
    stats.streak = state.streak;
    const progress = state.revealedCount / Math.max(1, state.safeTotal);
    const urgency = cfg.timed && state.timeLeftMs < 20000 ? 4 : 0;
    stats.level = Math.min(10, 1 + Math.floor(progress * 5) + urgency);
  };

  const addFloat = (text, gx, gy, color) => {
    const cx = Math.max(CELL * 2.2, Math.min((cols - 2.2) * CELL, (gx + 0.5) * CELL));
    const cy = Math.max(CELL * 1.4, Math.min((rows - 1.2) * CELL, (gy + 0.5) * CELL));
    state.effects.floats.push({ text, x: cx, y: cy, color, life: 1 });
  };

  const addRipple = (gx, gy, color, maxR = 3.2) => {
    state.effects.ripples.push({ x: (gx + 0.5) * CELL, y: (gy + 0.5) * CELL, color, maxR, life: 1 });
  };

  const inBounds = (x, y) => x >= 0 && x < cols && y >= 0 && y < rows;

  function checkVictory() {
    if (state.over || state.won || state.revealedCount < state.safeTotal) return false;
    state.won = true;
    engine.over = true;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = state.grid[y][x];
        if (c.mine) {
          if (!c.flagged) state.flagsUsed++;
          c.flagged = true;
          c.verified = true;
          fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, '#00ff66', 4);
        }
      }
    }

    addRipple(cols / 2 - 0.5, rows / 2 - 0.5, '#00ff66', Math.max(cols, rows) * 0.7);
    addFloat('¡SECTOR SEGURO!', cols / 2 - 0.5, rows / 2 - 0.5, '#00ff66');

    const { winStreak, newly } = recordMinesweeperWin({
      diffId: diff.id,
      modeId: cfg.id,
      enhanced: cfg.enhanced,
      shieldUsed: state.shieldUsed,
      manualFlags: state.manualFlagsPlaced,
      empUses: state.empUses,
      elapsedSec: state.elapsedMs / 1000,
      speedTargetSec: diff.speedTargetSec,
    });
    stats.winStreak = winStreak;
    stats.unlockedNow = newly.map(a => a.name);

    syncStats();
    emit('stats');
    emit('win');
    engine.dirty = true;
    return true;
  }

  function triggerLoss(reason, hitX = -1, hitY = -1) {
    state.over = true;
    engine.over = true;
    stats.endReason = reason;
    state.effects.glitchMs = 360;
    stats.winStreak = recordMinesweeperLoss();

    const originX = hitX >= 0 ? hitX : cols / 2;
    const originY = hitY >= 0 ? hitY : rows / 2;
    let wrongFlags = 0;

    // Revelado clásico completo: mina fatal, minas ocultas en onda, banderas OK y banderas falsas (✕)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = state.grid[y][x];
        if (c.mine) {
          if (x === hitX && y === hitY) {
            c.revealed = true;
            c.exploded = true;
            c.anim = 1;
            c.delay = 0;
          } else if (c.disarmed) {
            c.verified = true;
          } else if (c.flagged) {
            // Bandera correcta: se conserva marcada y se verifica en verde
            c.verified = true;
          } else {
            // Mina oculta no marcada: se revela con onda progresiva
            c.revealed = true;
            c.delay = Math.min(360, Math.hypot(x - originX, y - originY) * 20);
            c.anim = 0;
          }
        } else if (c.flagged) {
          // Bandera errónea en celda sin mina: se tacha con ✕
          c.wrongFlag = true;
          c.revealed = true;
          c.anim = 1;
          c.delay = 0;
          wrongFlags++;
        }
      }
    }
    stats.wrongFlagsCount = wrongFlags;

    if (hitX >= 0) {
      fx.burst((hitX + 0.5) * CELL, (hitY + 0.5) * CELL, '#ff004c', 18);
      fx.burst((hitX + 0.5) * CELL, (hitY + 0.5) * CELL, '#ffee00', 10);
      addRipple(hitX, hitY, '#ff004c', Math.max(cols, rows) * 0.55);
    }

    syncStats();
    emit('stats');
    emit('over');
    engine.dirty = true;
  }

  function hitMine(x, y) {
    const cell = state.grid[y][x];
    if (cfg.enhanced && state.shieldCharges > 0) {
      state.shieldCharges--;
      state.shieldUsed = true;
      state.streak = 0;
      state.streakTimer = 0;
      cell.disarmed = true;
      if (!cell.flagged) {
        cell.flagged = true;
        state.flagsUsed++;
      }
      if (cfg.timed) {
        state.timeLeftMs = Math.max(1500, state.timeLeftMs - 10000);
        addFloat('FIREWALL (-10s)', x, y, '#00ff66');
      } else {
        addFloat('FIREWALL ACTIVO!', x, y, '#00ff66');
      }
      state.effects.glitchMs = 320;
      addRipple(x, y, '#00ff66', 3.4);
      fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, '#00ff66', 14);
      fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, '#00f3ff', 8);
      syncStats();
      emit('shield');
      emit('stats');
      engine.dirty = true;
      return;
    }
    triggerLoss('mine', x, y);
  }

  function floodReveal(startX, startY) {
    const queue = [[startX, startY, 0]];
    const opened = [];

    while (queue.length) {
      const [x, y, dist] = queue.shift();
      const cell = state.grid[y][x];
      if (cell.revealed || cell.flagged || cell.mine) continue;
      cell.revealed = true;
      cell.delay = Math.min(200, dist * 16);
      cell.anim = cell.delay === 0 ? 0.15 : 0;
      state.revealedCount++;
      opened.push([x, y]);

      if (cell.adj === 0) {
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (inBounds(nx, ny) && !state.grid[ny][nx].revealed && !state.grid[ny][nx].flagged) {
            queue.push([nx, ny, dist + 1]);
          }
        }
      }
    }
    return opened;
  }

  function rewardEnhanced(openedCount, gx, gy) {
    if (!cfg.enhanced || openedCount <= 0) return;

    state.streak = Math.min(12, state.streak + 1);
    state.streakTimer = 3600;
    if (state.streak >= 6) unlock('overclock_6');

    const prevReady = state.empCharge >= state.empMax;
    const bonusStreak = state.streak >= 3 ? 1 : 0;
    const cascadeCharge = openedCount >= 8 ? 3 : openedCount >= 4 ? 2 : 1;
    state.empCharge = Math.min(state.empMax, state.empCharge + cascadeCharge + bonusStreak);

    if (!prevReady && state.empCharge >= state.empMax) {
      addFloat('¡EMP LISTO!', gx, gy - 0.7, '#00f3ff');
      emit('solarReady');
    }

    if (cfg.timed) {
      let bonusSec = 0;
      if (openedCount >= 12) bonusSec += 5;
      else if (openedCount >= 6) bonusSec += 3;
      if (state.streak > 0 && state.streak % 5 === 0) bonusSec += 3;

      if (bonusSec > 0) {
        state.timeLeftMs += bonusSec * 1000;
        addFloat(`+${bonusSec}s`, gx, gy, '#00ff66');
      }
    }
  }

  function revealAt(x, y) {
    if (state.over || state.won || !inBounds(x, y)) return;
    const cell = state.grid[y][x];
    if (cell.flagged) return;

    if (!state.started) {
      populateMines(state.grid, cols, rows, mines, x, y);
      state.started = true;
    }

    if (cell.revealed) {
      if (cell.adj === 0) return;
      let adjFlags = 0;
      const hiddenNeighbors = [];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!inBounds(nx, ny)) continue;
        const n = state.grid[ny][nx];
        if (n.flagged) adjFlags++;
        else if (!n.revealed) hiddenNeighbors.push([nx, ny]);
      }
      if (adjFlags !== cell.adj || !hiddenNeighbors.length) return;

      let totalOpened = 0;
      for (const [nx, ny] of hiddenNeighbors) {
        if (state.over || state.won) break;
        const n = state.grid[ny][nx];
        if (n.revealed || n.flagged) continue;
        if (n.mine) hitMine(nx, ny);
        else totalOpened += floodReveal(nx, ny).length;
      }
      if (totalOpened > 0 && !state.over) {
        fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, cfg.accent, Math.min(14, 3 + totalOpened));
        if (totalOpened >= 5) addRipple(x, y, cfg.accent, 3.2);
        rewardEnhanced(totalOpened, x, y);
        emit(totalOpened >= 4 ? 'cascade' : 'reveal', totalOpened);
        syncStats();
        emit('stats');
        checkVictory();
      }
      engine.dirty = true;
      return;
    }

    if (cell.mine) {
      hitMine(x, y);
      return;
    }

    const opened = floodReveal(x, y);
    if (opened.length > 0) {
      fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, cfg.accent, Math.min(14, 3 + opened.length));
      if (opened.length >= 6) addRipple(x, y, cfg.accent, Math.min(5, 2 + opened.length * 0.1));
      rewardEnhanced(opened.length, x, y);
      emit(opened.length >= 4 ? 'cascade' : 'reveal', opened.length);
      syncStats();
      emit('stats');
      checkVictory();
    }
    engine.dirty = true;
  }

  function flagAt(x, y) {
    if (state.over || state.won || !inBounds(x, y)) return;
    const cell = state.grid[y][x];
    if (cell.revealed || cell.disarmed) return;

    cell.flagged = !cell.flagged;
    state.flagsUsed += cell.flagged ? 1 : -1;
    if (cell.flagged) state.manualFlagsPlaced++;

    fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, cell.flagged ? '#ff00de' : '#64748b', 5);
    emit(cell.flagged ? 'flag' : 'unflag');
    syncStats();
    emit('stats');
    engine.dirty = true;
  }

  function activateEmp() {
    if (!cfg.enhanced || state.over || state.won || !state.started || state.empCharge < state.empMax) return;

    const frontierMines = [];
    const frontierSafe = [];
    const anyMines = [];
    const anySafe = [];

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = state.grid[y][x];
        if (c.revealed || c.flagged) continue;
        const nearOpen = DIRS.some(([dx, dy]) => inBounds(x + dx, y + dy) && state.grid[y + dy][x + dx].revealed);
        if (c.mine) {
          anyMines.push([x, y]);
          if (nearOpen) frontierMines.push([x, y]);
        } else {
          anySafe.push([x, y]);
          if (nearOpen) frontierSafe.push([x, y]);
        }
      }
    }

    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    const mineTarget = frontierMines.length ? pick(frontierMines) : (anyMines.length ? pick(anyMines) : null);

    state.empCharge = 0;
    state.empUses += 1;
    emit('scan');

    if (mineTarget) {
      const [mx, my] = mineTarget;
      const cell = state.grid[my][mx];
      cell.flagged = true;
      cell.disarmed = true;
      state.flagsUsed++;
      addRipple(mx, my, '#00f3ff', 4);
      fx.burst((mx + 0.5) * CELL, (my + 0.5) * CELL, '#00f3ff', 14);
      addFloat('EMP: MINA FIJADA', mx, my, '#00f3ff');
    } else if (frontierSafe.length || anySafe.length) {
      const [sx, sy] = frontierSafe.length ? pick(frontierSafe) : pick(anySafe);
      const opened = floodReveal(sx, sy);
      addRipple(sx, sy, '#00f3ff', 4);
      fx.burst((sx + 0.5) * CELL, (sy + 0.5) * CELL, '#00f3ff', 12);
      addFloat(`EMP: +${opened.length}`, sx, sy, '#00f3ff');
      checkVictory();
    }

    syncStats();
    emit('stats');
    engine.dirty = true;
  }

  function stepVisuals(dt) {
    state.timeMs += dt;
    let animating = false;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = state.grid[y][x];
        if (c.revealed && c.anim < 1) {
          if (c.delay > 0) c.delay = Math.max(0, c.delay - dt);
          else c.anim = Math.min(1, c.anim + dt / 180);
          animating = true;
        }
      }
    }

    if (state.effects.glitchMs > 0) {
      state.effects.glitchMs = Math.max(0, state.effects.glitchMs - dt);
      animating = true;
    }

    for (let i = state.effects.ripples.length - 1; i >= 0; i--) {
      state.effects.ripples[i].life -= dt / 460;
      if (state.effects.ripples[i].life <= 0) state.effects.ripples.splice(i, 1);
      else animating = true;
    }

    for (let i = state.effects.floats.length - 1; i >= 0; i--) {
      state.effects.floats[i].y -= dt * 0.038;
      state.effects.floats[i].life -= dt / 1000;
      if (state.effects.floats[i].life <= 0) state.effects.floats.splice(i, 1);
      else animating = true;
    }

    if (animating) engine.dirty = true;
    return animating;
  }

  const engine = {
    cols,
    rows,
    stats,
    over: false,
    dirty: true,

    cellAction(type, x, y) {
      if (type === 'reveal') revealAt(x, y);
      else if (type === 'flag') flagAt(x, y);
    },

    hover(x, y) {
      const nx = inBounds(x, y) ? x : -1;
      const ny = inBounds(x, y) ? y : -1;
      if (state.hover.x !== nx || state.hover.y !== ny) {
        state.hover.x = nx;
        state.hover.y = ny;
        engine.dirty = true;
      }
    },

    act(action) {
      if (action === 'emp' || action === 'bomb') activateEmp();
    },

    tickPostGame(dt) {
      stepVisuals(dt);
    },

    tick(dt) {
      let animating = stepVisuals(dt);

      if (state.started && !state.over && !state.won) {
        state.elapsedMs += dt;

        if (state.streak > 0) {
          state.streakTimer -= dt;
          if (state.streakTimer <= 0) {
            state.streak = 0;
            syncStats();
            emit('stats');
          }
        }

        if (cfg.timed) {
          state.timeLeftMs = Math.max(0, state.timeLeftMs - dt);
          if (state.timeLeftMs <= 15000) {
            animating = true;
            const secLeft = Math.ceil(state.timeLeftMs / 1000);
            if (secLeft < state.lastWarnSec && secLeft > 0) {
              state.lastWarnSec = secLeft;
              emit('tickWarn');
            }
          }
          if (state.timeLeftMs <= 0) {
            triggerLoss('timeout');
            return;
          }
        }

        const displaySec = cfg.timed ? Math.floor(state.timeLeftMs / 1000) : Math.floor(state.elapsedMs / 1000);
        if (displaySec !== state.lastSecSent) {
          state.lastSecSent = displaySec;
          syncStats();
          emit('stats');
        }
      }

      if (animating) engine.dirty = true;
    },

    draw(ctx) {
      renderBoard(ctx, state, cfg);
    },
  };

  return engine;
}

export default {
  id: 'minesweeper',
  name: 'CYBER BUSCAMINAS',
  shortName: 'BUSCAMINAS',
  tagline: 'Clásico • Neón EMP & Escudo • Contrarreloj',
  accent: '#00ff66',
  icon: 'minesweeper',
  cols: 9,
  rows: 9,
  preview: false,
  inputMode: 'pointer',
  recordType: 'time',
  defaultMode: 'classic',
  defaultDiff: 'easy',
  modes: [MINESWEEPER_MODES.classic, MINESWEEPER_MODES.neon, MINESWEEPER_MODES.timed],
  difficulties: MINESWEEPER_DIFFICULTIES,
  create,
  stats: { minesLeft: 'Minas', time: 'Tiempo' },
  controls: [
    ['Clic Izq.', 'Revelar / Chording'],
    ['Clic Der.', 'Marcar bandera'],
    ['+ / - / 0', 'Zoom tablero'],
    ['Espacio+Drag', 'Mover con zoom'],
    ['Tecla E', 'Activar EMP (Neón)'],
    ['P / Esc', 'Pausa'],
  ],
};