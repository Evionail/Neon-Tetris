import { html, useState, useEffect, Button } from './dom.js';
import * as audio from '../core/audio.js';
import { getAchievementsState, subscribeAchievements, TIERS } from '../core/achievements.js';

const formatDate = ts => {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleDateString('es', { day: '2-digit', month: 'short' });
  } catch { return ''; }
};

export function AchievementToast({ queue, onDismiss }) {
  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => onDismiss(current.id), 3100);
    return () => clearTimeout(t);
  }, [current, onDismiss]);

  if (!current) return null;
  const tier = TIERS[current.tier] || TIERS.common;

  return html`
    <div className="ach-toast glass" style=${{ '--t-color': tier.color }} role="status" aria-live="polite">
      <div className="ach-toast-icon">${current.icon}</div>
      <div className="ach-toast-body">
        <small>★ LOGRO DESBLOQUEADO · ${tier.label.toUpperCase()}</small>
        <strong>${current.name}</strong>
      </div>
    </div>`;
}

export function AchievementsScreen({ initialGame = 'all', onClose }) {
  const [data, setData] = useState(() => getAchievementsState());
  const [gameTab, setGameTab] = useState(initialGame === 'minesweeper' || initialGame === 'tetris' ? initialGame : 'all');
  const [statusTab, setStatusTab] = useState('all'); // all | pending | unlocked

  useEffect(() => subscribeAchievements(() => setData(getAchievementsState())), []);

  const filtered = data.items.filter(item => {
    if (gameTab !== 'all' && item.game !== gameTab) return false;
    if (statusTab === 'unlocked' && !item.isUnlocked) return false;
    if (statusTab === 'pending' && item.isUnlocked) return false;
    return true;
  });

  const switchTab = (setter, val) => {
    audio.unlock();
    audio.play('ui');
    setter(val);
  };

  return html`
    <div className="ach-backdrop">
      <section className="screen ach-screen" aria-label="Sala de Logros">
        <header className="bar glass">
          <${Button} className="icon-btn" onClick=${() => { audio.unlock(); audio.play('ui'); onClose(); }} aria-label="Cerrar logros">←<//>
          <div className="bar-title">
            <h1>SALA DE LOGROS</h1>
            <span className="mode-pill">${data.rankTitle}</span>
          </div>
          <div className="ach-counter-pill">${data.unlockedCount} / ${data.totalCount}</div>
        </header>

        <div className="ach-summary glass">
          <div className="ach-summary-top">
            <div>
              <small>PROGRESO GLOBAL DEL SISTEMA</small>
              <strong>${data.pct}% COMPLETADO</strong>
            </div>
            <div className="ach-summary-stats">
              <span>Victorias Buscaminas: <b>${data.wins}</b></span>
              <span>Mejor racha: <b>${data.bestWinStreak}🔥</b></span>
            </div>
          </div>
          <div className="ach-master-bar">
            <span style=${{ width: `${data.pct}%` }}></span>
          </div>

          <div className="ach-filters">
            <div className="ach-tab-group" role="tablist" aria-label="Filtrar por juego">
              ${[['all', 'Todos'], ['minesweeper', 'Buscaminas'], ['tetris', 'Cyber Tetris']].map(([id, label]) => html`
                <button key=${id} type="button" role="tab" aria-selected=${gameTab === id}
                  className=${`ach-tab ${gameTab === id ? 'active' : ''}`}
                  onClick=${() => switchTab(setGameTab, id)}>${label}</button>
              `)}
            </div>

            <div className="ach-tab-group" role="tablist" aria-label="Filtrar por estado">
              ${[['all', 'Todos'], ['pending', 'Qué me falta'], ['unlocked', 'Obtenidos']].map(([id, label]) => html`
                <button key=${id} type="button" role="tab" aria-selected=${statusTab === id}
                  className=${`ach-tab alt ${statusTab === id ? 'active' : ''}`}
                  onClick=${() => switchTab(setStatusTab, id)}>${label}</button>
              `)}
            </div>
          </div>
        </div>

        <div className="ach-grid-wrap">
          ${filtered.length === 0
            ? html`
              <div className="ach-empty glass">
                <p>${statusTab === 'pending' ? '¡Increíble! No te falta ningún logro en esta categoría.' : 'Aún no hay logros en este filtro.'}</p>
              </div>`
            : html`
              <div className="ach-grid">
                ${filtered.map(item => {
                  const pct = item.prog ? Math.min(100, Math.round((item.prog.current / item.prog.target) * 100)) : 0;
                  return html`
                    <article key=${item.id}
                      className=${`ach-card glass ${item.isUnlocked ? 'is-unlocked' : 'is-locked'} tier-${item.tier}`}
                      style=${{ '--t-color': item.tierInfo.color }}>
                      <div className="ach-icon-box">
                        <span>${item.isUnlocked ? item.icon : '🔒'}</span>
                      </div>
                      <div className="ach-content">
                        <div className="ach-card-head">
                          <span className="ach-tier-badge">${item.tierInfo.label}</span>
                          <span className="ach-game-tag">${item.gameLabel}</span>
                        </div>
                        <h3>${item.name}</h3>
                        <p>${item.desc}</p>

                        ${!item.isUnlocked && item.prog && html`
                          <div className="ach-prog-wrap">
                            <div className="ach-prog-bar"><span style=${{ width: `${pct}%` }}></span></div>
                            <small>${item.prog.current.toLocaleString('es')} / ${item.prog.target.toLocaleString('es')} ${item.prog.unit}</small>
                          </div>
                        `}

                        <div className="ach-status-line">
                          ${item.isUnlocked
                            ? html`<span className="ach-done">✓ DESBLOQUEADO ${formatDate(item.unlockedAt) && `· ${formatDate(item.unlockedAt)}`}</span>`
                            : html`<span className="ach-todo">PENDIENTE</span>`}
                        </div>
                      </div>
                    </article>
                  `;
                })}
              </div>
            `}
        </div>
      </section>
    </div>`;
}