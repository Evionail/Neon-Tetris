import { load, save, best } from './storage.js';

export const TIERS = {
  common: { id: 'common', label: 'Común', color: '#00f3ff' },
  advanced: { id: 'advanced', label: 'Avanzado', color: '#bc13fe' },
  hard: { id: 'hard', label: 'Difícil', color: '#ff00de' },
  elite: { id: 'elite', label: 'Élite', color: '#ffee00' },
};

export const ACHIEVEMENTS = [
  // --- CYBER BUSCAMINAS (12) ---
  {
    id: 'first_clear',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'common',
    icon: '🔓',
    name: 'Sector Despejado',
    desc: 'Completa tu primer tablero en cualquier modo y dificultad.',
  },
  {
    id: 'medium_clear',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'common',
    icon: '🧩',
    name: 'Analista de Red',
    desc: 'Gana una partida en dificultad Intermedio (16×16).',
  },
  {
    id: 'iron_wall',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'advanced',
    icon: '🛡',
    name: 'Cortafuegos Intacto',
    desc: 'Gana en modo Neón o Contrarreloj sin consumir el Escudo Firewall.',
  },
  {
    id: 'no_flags',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'advanced',
    icon: '👁',
    name: 'Instinto Puro',
    desc: 'Gana una partida sin colocar ninguna bandera manual.',
  },
  {
    id: 'emp_tactician',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'advanced',
    icon: '⚡',
    name: 'Pulso Quirúrgico',
    desc: 'Activa el Escáner EMP 3 veces en una misma partida y gánala.',
  },
  {
    id: 'overclock_6',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'advanced',
    icon: '🔥',
    name: 'Sobrecarga Neural',
    desc: 'Alcanza una racha Overclock x6 revelando sectores seguidos.',
  },
  {
    id: 'hot_streak',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'advanced',
    icon: '🎯',
    name: 'Racha Imparable',
    desc: 'Consigue 3 victorias consecutivas en Buscaminas sin detonar.',
    progress: meta => ({ current: Math.min(3, meta.bestWinStreak || 0), target: 3, unit: 'victorias' }),
  },
  {
    id: 'speed_runner',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'hard',
    icon: '⏱',
    name: 'Velocista Cyber',
    desc: 'Gana en ≤ 25s (Principiante), ≤ 100s (Intermedio) o ≤ 220s (Experto).',
  },
  {
    id: 'expert_clear',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'hard',
    icon: '🌐',
    name: 'Maestro del Grid 30×16',
    desc: 'Despeja el tablero Experto de 99 minas en cualquier modo.',
  },
  {
    id: 'streak_5',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'hard',
    icon: '👑',
    name: 'Mente Infalible',
    desc: 'Alcanza una racha de 5 victorias consecutivas sin fallar.',
    progress: meta => ({ current: Math.min(5, meta.bestWinStreak || 0), target: 5, unit: 'victorias' }),
  },
  {
    id: 'no_flags_pro',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'elite',
    icon: '🧠',
    name: 'Lectura Cuántica',
    desc: 'Gana en Intermedio (16×16) o Experto (30×16) sin colocar banderas manuales.',
  },
  {
    id: 'timed_expert',
    game: 'minesweeper',
    gameLabel: 'Buscaminas',
    tier: 'elite',
    icon: '☢',
    name: 'Protocolo Cero',
    desc: 'Supera el modo Contrarreloj en dificultad Experto (30×16).',
  },

  // --- CYBER TETRIS (6) ---
  {
    id: 'tet_quad',
    game: 'tetris',
    gameLabel: 'Cyber Tetris',
    tier: 'common',
    icon: '💠',
    name: 'Impacto Tetris',
    desc: 'Limpia 4 líneas simultáneas en una sola jugada.',
  },
  {
    id: 'tet_cascade',
    game: 'tetris',
    gameLabel: 'Cyber Tetris',
    tier: 'advanced',
    icon: '☀',
    name: 'Reacción en Cadena',
    desc: 'Completa al menos 1 línea por cascada tras detonar la Bomba Solar.',
  },
  {
    id: 'tet_combo_4',
    game: 'tetris',
    gameLabel: 'Cyber Tetris',
    tier: 'advanced',
    icon: '⚡',
    name: 'Sincronía Neón',
    desc: 'Encadena un Combo x4 o superior limpiando líneas en turnos seguidos.',
  },
  {
    id: 'tet_overdrive_quad',
    game: 'tetris',
    gameLabel: 'Cyber Tetris',
    tier: 'hard',
    icon: '🔋',
    name: 'Riesgo Máximo',
    desc: 'Logra un Tetris (4 líneas) manteniendo el reactor lleno en Overdrive (+20%).',
  },
  {
    id: 'tet_challenge_10',
    game: 'tetris',
    gameLabel: 'Cyber Tetris',
    tier: 'hard',
    icon: '🚀',
    name: 'Velocidad Terminal',
    desc: 'Alcanza el Nivel 10 jugando en Modo Desafío.',
  },
  {
    id: 'tet_cyber_god',
    game: 'tetris',
    gameLabel: 'Cyber Tetris',
    tier: 'elite',
    icon: '👾',
    name: 'Cyber God',
    desc: 'Alcanza o supera los 50.000 puntos en Modo Desafío.',
    progress: () => ({ current: Math.min(50000, best('tetris', 'challenge')), target: 50000, unit: 'pts' }),
  },
];

const STORAGE_KEY = 'achievements:v1';
const listeners = new Set();

function readStore() {
  const store = load(STORAGE_KEY, { unlocked: {}, wins: 0, winStreak: 0, bestWinStreak: 0, migrated: false });

  // Migración automática desde versiones previas
  if (!store.migrated) {
    const legacy = load('minesweeper:profile', { wins: 0, winStreak: 0, bestWinStreak: 0, unlocked: [] });
    if (Array.isArray(legacy.unlocked)) {
      legacy.unlocked.forEach(id => {
        if (!store.unlocked[id]) store.unlocked[id] = Date.now();
      });
    }
    store.wins = Math.max(store.wins || 0, legacy.wins || 0);
    store.winStreak = Math.max(store.winStreak || 0, legacy.winStreak || 0);
    store.bestWinStreak = Math.max(store.bestWinStreak || 0, legacy.bestWinStreak || 0);
    if (best('tetris', 'challenge') >= 50000 && !store.unlocked.tet_cyber_god) {
      store.unlocked.tet_cyber_god = Date.now();
    }
    store.migrated = true;
    save(STORAGE_KEY, store);
  }
  return store;
}

const notify = newlyUnlocked => {
  listeners.forEach(fn => fn(newlyUnlocked));
};

export function subscribeAchievements(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function unlock(ids) {
  const list = Array.isArray(ids) ? ids : [ids];
  const store = readStore();
  const newly = [];
  const now = Date.now();

  list.forEach(id => {
    const def = ACHIEVEMENTS.find(a => a.id === id);
    if (def && !store.unlocked[id]) {
      store.unlocked[id] = now;
      newly.push({ ...def, unlockedAt: now });
    }
  });

  if (newly.length > 0) {
    save(STORAGE_KEY, store);
    notify(newly);
  }
  return newly;
}

export function recordMinesweeperWin({ diffId, modeId, enhanced, shieldUsed, manualFlags, empUses, elapsedSec, speedTargetSec }) {
  const store = readStore();
  store.wins = (store.wins || 0) + 1;
  store.winStreak = (store.winStreak || 0) + 1;
  store.bestWinStreak = Math.max(store.bestWinStreak || 0, store.winStreak);
  save(STORAGE_KEY, store);

  const toUnlock = ['first_clear'];
  if (diffId === 'medium') toUnlock.push('medium_clear');
  if (diffId === 'hard') toUnlock.push('expert_clear');
  if (enhanced && !shieldUsed) toUnlock.push('iron_wall');
  if (manualFlags === 0) {
    toUnlock.push('no_flags');
    if (diffId === 'medium' || diffId === 'hard') toUnlock.push('no_flags_pro');
  }
  if (empUses >= 3) toUnlock.push('emp_tactician');
  if (elapsedSec <= speedTargetSec) toUnlock.push('speed_runner');
  if (store.winStreak >= 3) toUnlock.push('hot_streak');
  if (store.winStreak >= 5) toUnlock.push('streak_5');
  if (modeId === 'timed' && diffId === 'hard') toUnlock.push('timed_expert');

  const newly = unlock(toUnlock);
  return { winStreak: store.winStreak, bestWinStreak: store.bestWinStreak, newly };
}

export function recordMinesweeperLoss() {
  const store = readStore();
  if (store.winStreak > 0) {
    store.winStreak = 0;
    save(STORAGE_KEY, store);
    notify([]);
  }
  return 0;
}

export const getMinesweeperStreak = () => readStore().winStreak || 0;

function getRankTitle(pct) {
  if (pct >= 100) return 'LEYENDA ARCADE';
  if (pct >= 75) return 'MAESTRO TÁCTICO';
  if (pct >= 45) return 'HACKER DE RED';
  if (pct >= 15) return 'OPERADOR NEÓN';
  return 'NOVATO CYBER';
}

export function getAchievementsState() {
  const store = readStore();
  const items = ACHIEVEMENTS.map(a => {
    const unlockedAt = store.unlocked[a.id] || null;
    const prog = a.progress ? a.progress(store) : null;
    return {
      ...a,
      tierInfo: TIERS[a.tier],
      isUnlocked: Boolean(unlockedAt),
      unlockedAt,
      prog,
    };
  });

  const unlockedCount = items.filter(i => i.isUnlocked).length;
  const totalCount = items.length;
  const pct = Math.round((unlockedCount / totalCount) * 100);

  return {
    items,
    unlockedCount,
    totalCount,
    pct,
    rankTitle: getRankTitle(pct),
    bestWinStreak: store.bestWinStreak || 0,
    wins: store.wins || 0,
  };
}