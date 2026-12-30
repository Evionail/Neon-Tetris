const read = key => { try { return localStorage.getItem(key); } catch { return null; } };

export const load = (key, fallback) => {
  try {
    const raw = read('neon:' + key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback;
    return typeof value === typeof fallback ? value : fallback;
  } catch { return fallback; }
};

export const save = (key, value) => {
  try { localStorage.setItem('neon:' + key, JSON.stringify(value)); } catch { /* modo privado o sin espacio */ }
};

export const best = (id, modeId) => {
  const legacy = load(id + ':best', id === 'tetris' ? Number(read('tetrisHighScore')) || 0 : 0);
  if (!modeId) return legacy;
  return load(`${id}:${modeId}:best`, modeId === 'casual' ? legacy : 0);
};

export const saveBest = (id, modeId, score) => {
  const clean = Math.max(0, Math.floor(Number(score) || 0));
  const current = best(id, modeId);
  const top = Math.max(current, clean);
  if (modeId) save(`${id}:${modeId}:best`, top);
  if (!modeId || modeId === 'casual') save(id + ':best', Math.max(load(id + ':best', 0), top));
  return top;
};

// Récords de menor tiempo (ms) aislados por juego, modo y dificultad
export const bestTime = (id, modeId, diffId) => {
  const val = load(`${id}:${modeId || 'default'}:${diffId || 'default'}:bestTime`, 0);
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
};

export const saveBestTime = (id, modeId, diffId, timeMs) => {
  const clean = Math.max(100, Math.round(Number(timeMs) || 0));
  const current = bestTime(id, modeId, diffId);
  const next = current === 0 || clean < current ? clean : current;
  save(`${id}:${modeId || 'default'}:${diffId || 'default'}:bestTime`, next);
  return { bestMs: next, isNew: current === 0 || clean < current };
};

export const loadLeaderboard = (id, modeId) => {
  const list = load(`${id}:${modeId}:top5`, []);
  return list
    .filter(e => e && typeof e.score === 'number' && Number.isFinite(e.score) && e.score > 0)
    .sort((a, b) => b.score - a.score || (b.lines || 0) - (a.lines || 0) || (a.date || 0) - (b.date || 0))
    .slice(0, 5);
};

export const qualifiesForLeaderboard = (id, modeId, score, limit = 5) => {
  if (!score || score <= 0) return false;
  const list = loadLeaderboard(id, modeId);
  return list.length < limit || score > list[list.length - 1].score;
};

export const saveLeaderboardEntry = (id, modeId, entry, limit = 5) => {
  const cleanName = (entry.name || 'CYB').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 6) || 'CYB';
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    score: Math.max(0, Math.floor(entry.score || 0)),
    level: Math.max(1, Math.floor(entry.level || 1)),
    lines: Math.max(0, Math.floor(entry.lines || 0)),
    durationSec: Math.max(0, Math.floor(entry.durationSec || 0)),
    date: Date.now(),
  };
  const next = [...loadLeaderboard(id, modeId), item]
    .sort((a, b) => b.score - a.score || b.lines - a.lines || a.date - b.date)
    .slice(0, limit);
  save(`${id}:${modeId}:top5`, next);
  saveAlias(cleanName);
  const rank = next.findIndex(e => e.id === item.id);
  return { list: next, rank: rank >= 0 ? rank + 1 : -1, savedId: item.id };
};

export const loadAlias = () => load('player:alias', 'CYB');
export const saveAlias = name => save('player:alias', (name || 'CYB').toUpperCase().slice(0, 6));
