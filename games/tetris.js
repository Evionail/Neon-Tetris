import { CELL, block } from '../core/canvas.js';

const COLS = 10, ROWS = 20;
const PIECES = [ // strings: cada spawn crea una matriz nueva, nunca se muta el original
  ['#00f3ff', ['0000', '1111', '0000', '0000']],
  ['#0051ff', ['100', '111', '000']],
  ['#ff8800', ['001', '111', '000']],
  ['#ffee00', ['11', '11']],
  ['#00ff41', ['011', '110', '000']],
  ['#bc13fe', ['010', '111', '000']],
  ['#ff003c', ['110', '011', '000']],
];
const POINTS = [0, 40, 100, 300, 1200];
const rotate = m => m[0].map((_, i) => m.map(row => row[i]).reverse());

function createBag() { // 7-bag con Fisher-Yates
  let bag = [];
  return () => {
    if (!bag.length) {
      bag = [...PIECES.keys()];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    const [color, shape] = PIECES[bag.pop()];
    const m = shape.map(row => [...row].map(Number));
    return { m, color, x: (COLS - m.length) >> 1, y: 0 };
  };
}

function create(emit, fx) {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  const draw7 = createBag();
  const stats = { score: 0, lines: 0, level: 1 };
  let piece = draw7(), next = draw7(), acc = 0;

  const hits = (p, dx = 0, dy = 0, m = p.m) => m.some((row, y) => row.some((v, x) => {
    if (!v) return false;
    const cx = p.x + x + dx, cy = p.y + y + dy;
    return cx < 0 || cx >= COLS || cy >= ROWS || (cy >= 0 && board[cy][cx] !== 0);
  }));
  const each = (p, fn) => p.m.forEach((row, y) => row.forEach((v, x) => v && fn(p.x + x, p.y + y)));

  function sweep(hard) {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (!board[y].every(Boolean)) continue;
      board[y].forEach((color, x) => fx.burst((x + 0.5) * CELL, (y + 0.5) * CELL, color, 3));
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(0));
      cleared++;
      y++;
    }
    if (!cleared) { if (!hard) emit('lock'); return; }
    stats.score += POINTS[cleared] * stats.level;
    stats.lines += cleared;
    const level = Math.floor(stats.lines / 10) + 1;
    emit(level > stats.level ? 'level' : 'clear', cleared);
    stats.level = level;
  }

  function lock(hard) {
    each(piece, (x, y) => { board[y][x] = piece.color; });
    sweep(hard); // limpiar ANTES de generar la siguiente evita falsos game over
    piece = next;
    next = draw7();
    acc = 0;
    emit('stats');
    if (hits(piece)) { engine.over = true; emit('over'); }
  }

  function fall() {
    acc = 0;
    if (hits(piece, 0, 1)) lock(false);
    else piece.y++;
    engine.dirty = true;
  }

  const engine = {
    stats, over: false, dirty: true,
    act(a) {
      if (engine.over) return;
      if (a === 'left' || a === 'right') {
        const dx = a === 'left' ? -1 : 1;
        if (hits(piece, dx)) return;
        piece.x += dx;
        emit('move');
      } else if (a === 'up') {
        const m = rotate(piece.m);
        const kick = [0, -1, 1, -2, 2].find(dx => !hits(piece, dx, 0, m));
        if (kick === undefined) return;
        piece = { ...piece, m, x: piece.x + kick };
        emit('rotate');
      } else if (a === 'down') {
        if (!hits(piece, 0, 1)) { stats.score++; emit('stats'); }
        fall();
      } else if (a === 'drop') {
        while (!hits(piece, 0, 1)) { piece.y++; stats.score += 2; }
        emit('drop');
        lock(true);
      }
      engine.dirty = true;
    },
    tick(dt) {
      acc += dt;
      if (!engine.over && acc >= Math.max(100, 1100 - stats.level * 100)) fall();
    },
    draw(ctx) {
      board.forEach((row, y) => row.forEach((color, x) => color && block(ctx, x, y, color)));
      if (engine.over) return;
      let depth = 0;
      while (!hits(piece, 0, depth + 1)) depth++;
      if (depth) {
        ctx.strokeStyle = piece.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.35;
        each(piece, (x, y) => ctx.strokeRect(x * CELL + 2, (y + depth) * CELL + 2, CELL - 4, CELL - 4));
        ctx.globalAlpha = 1;
      }
      each(piece, (x, y) => block(ctx, x, y, piece.color));
    },
    preview(ctx) {
      const rows = next.m.filter(row => row.some(Boolean));
      const cols = rows[0].map((_, i) => i).filter(i => rows.some(row => row[i]));
      rows.forEach((row, y) => cols.forEach((c, x) =>
        row[c] && block(ctx, x + (5 - cols.length) / 2, y + (3 - rows.length) / 2, next.color)));
    },
  };
  return engine;
}

export default {
  id: 'tetris', name: 'TETRIS', cols: COLS, rows: ROWS, preview: true, create,
  stats: { score: 'Puntos', lines: 'Líneas', level: 'Nivel' },
  pad: [['◀', 'left', true], ['⟳', 'up'], ['▼', 'down', true], ['⤓', 'drop'], ['▶', 'right', true]],
  swipe: { tap: 'up', up: null },
};
