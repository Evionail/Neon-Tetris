import { CELL, block } from '../core/canvas.js';

const N = 20;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

function create(emit, fx) {
  const snake = [[10, 10], [9, 10], [8, 10]]; // cabeza primero
  const stats = { score: 0, length: 3, level: 1 };
  const queue = []; // evita el giro de 180° con dos teclas en el mismo paso
  let dir = DIRS.right, acc = 0;

  const spawn = () => { // solo celdas libres: nunca entra en bucle infinito
    const used = new Set(snake.map(([x, y]) => y * N + x));
    const free = [...Array(N * N).keys()].filter(i => !used.has(i));
    if (!free.length) return null;
    const i = free[Math.floor(Math.random() * free.length)];
    return [i % N, Math.floor(i / N)];
  };
  let food = spawn();

  const end = () => { engine.over = true; emit('over'); };

  const engine = {
    stats, over: false, dirty: true,
    act(a) {
      const d = DIRS[a], last = queue[queue.length - 1] || dir;
      if (engine.over || !d || queue.length > 1 || same(d, last) || (d[0] === -last[0] && d[1] === -last[1])) return;
      queue.push(d);
      emit('move');
    },
    tick(dt) {
      const interval = Math.max(60, 160 - stats.level * 10);
      acc += dt;
      if (engine.over || acc < interval) return;
      acc -= interval;
      dir = queue.shift() || dir;
      const head = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
      const eats = food && same(head, food);
      const body = eats ? snake : snake.slice(0, -1); // la cola se libera si no come
      if (head.some(v => v < 0 || v >= N) || body.some(s => same(s, head))) return end();
      snake.unshift(head);
      engine.dirty = true;
      if (!eats) return void snake.pop();
      stats.score += 10;
      stats.length = snake.length;
      const level = Math.floor(stats.score / 50) + 1;
      emit(level > stats.level ? 'level' : 'eat', stats.score / 10);
      stats.level = level;
      fx.burst((head[0] + 0.5) * CELL, (head[1] + 0.5) * CELL, '#ff00de', 14);
      food = spawn();
      emit('stats');
      if (!food) end();
    },
    draw(ctx) {
      if (food) block(ctx, food[0], food[1], '#ff00de');
      snake.forEach(([x, y], i) => block(ctx, x, y, i ? '#00ff41' : '#00f3ff'));
    },
  };
  return engine;
}

export default {
  id: 'snake', name: 'SNAKE', cols: N, rows: N, create,
  stats: { score: 'Puntos', length: 'Largo', level: 'Nivel' },
  pad: [['◀', 'left'], ['▲', 'up'], ['▼', 'down'], ['▶', 'right']],
  swipe: {},
};
