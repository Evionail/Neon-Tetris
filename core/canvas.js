export const CELL = 30;
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const PAD = 8;
const sprites = new Map();

// El glow (shadowBlur) se paga una vez por color; después solo es drawImage
function sprite(color) {
  if (!sprites.has(color)) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = (CELL + PAD * 2) * DPR;
    g.scale(DPR, DPR);
    g.fillStyle = g.shadowColor = color;
    g.shadowBlur = 8 * DPR;
    g.fillRect(PAD + 2, PAD + 2, CELL - 4, CELL - 4);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.4)';
    g.fillRect(PAD + 4, PAD + 4, CELL - 8, CELL - 8);
    g.fillStyle = color;
    g.fillRect(PAD + 8, PAD + 8, CELL - 16, CELL - 16);
    sprites.set(color, c);
  }
  return sprites.get(color);
}

export const block = (ctx, x, y, color) =>
  ctx.drawImage(sprite(color), x * CELL - PAD, y * CELL - PAD, CELL + PAD * 2, CELL + PAD * 2);

export function setup(canvas, cols, rows) {
  canvas.width = cols * CELL * DPR;
  canvas.height = rows * CELL * DPR;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  return ctx;
}

export function createParticles() {
  let list = [];
  return {
    get active() { return list.length > 0; },
    burst(x, y, color, n) {
      for (let i = 0; i < n; i++)
        list.push({ x, y, color, vx: (Math.random() - 0.5) * 0.9, vy: (Math.random() - 0.5) * 0.9, life: 1 });
    },
    draw(ctx, dt) { // basado en tiempo: igual a 60 o 120 Hz
      list = list.filter(p => (p.life -= dt / 420) > 0);
      for (const p of list) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.life * 5, p.life * 5);
      }
      ctx.globalAlpha = 1;
    },
  };
}
