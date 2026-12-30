const read = key => { try { return localStorage.getItem(key); } catch { return null; } };

export const load = (key, fallback) => {
  try {
    const value = JSON.parse(read('neon:' + key));
    return typeof value === typeof fallback ? value : fallback;
  } catch { return fallback; }
};

export const save = (key, value) => {
  try { localStorage.setItem('neon:' + key, JSON.stringify(value)); } catch { /* modo privado o sin espacio */ }
};

// Conserva el récord de la versión anterior; un valor corrupto cuenta como 0
export const best = id => load(id + ':best', id === 'tetris' ? Number(read('tetrisHighScore')) || 0 : 0);
