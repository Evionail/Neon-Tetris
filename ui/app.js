import { html, useState, useEffect, useCallback } from './dom.js';
import { GameScreen } from './GameScreen.js';
import { AchievementsScreen, AchievementToast } from './AchievementsScreen.js';
import { getAchievementsState, subscribeAchievements } from '../core/achievements.js';
import * as audio from '../core/audio.js';
import { registerUpdater, forceAppUpdate } from '../core/updater.js';
import tetris from '../games/tetris.js';
import snake from '../games/snake.js';
import minesweeper from '../games/minesweeper.js';

const GAMES = [tetris, snake, minesweeper];

const GameIcon = ({ type }) => {
  if (type === 'tetris') {
    return html`<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="13" width="6" height="6" rx="1"/><rect x="9" y="13" width="6" height="6" rx="1"/>
      <rect x="15" y="13" width="6" height="6" rx="1"/><rect x="9" y="7" width="6" height="6" rx="1"/>
    </svg>`;
  }
  if (type === 'minesweeper') {
    return html`<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5"/>
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M19.1 4.9l-2.8 2.8M7.7 16.3l-2.8 2.8"/>
    </svg>`;
  }
  return html`<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
  </svg>`;
};

function App() {
  const [game, setGame] = useState(null);
  const [achModalGame, setAchModalGame] = useState(null); // null | 'all' | 'minesweeper' | 'tetris'
  const [achSummary, setAchSummary] = useState(() => getAchievementsState());
  const [toastQueue, setToastQueue] = useState([]);

  const [updateReady, setUpdateReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');

  useEffect(() => registerUpdater(setUpdateReady), []);

  useEffect(() => subscribeAchievements(newly => {
    setAchSummary(getAchievementsState());
    if (newly?.length) {
      audio.play('achieve');
      setToastQueue(q => [...q, ...newly]);
    }
  }), []);

  const dismissToast = useCallback(id => {
    setToastQueue(q => q.filter(item => item.id !== id));
  }, []);

  const handleUpdate = async () => {
    if (updating) return;
    setUpdating(true);
    setUpdateMsg('');
    const res = await forceAppUpdate();
    if (!res.ok) {
      setUpdating(false);
      setUpdateMsg('Sin conexión para actualizar');
      setTimeout(() => setUpdateMsg(''), 3000);
    }
  };

  return html`
    <${AchievementToast} queue=${toastQueue} onDismiss=${dismissToast} />

    ${achModalGame && html`
      <${AchievementsScreen}
        initialGame=${achModalGame}
        onClose=${() => setAchModalGame(null)} />
    `}

    ${game
      ? html`
        <${GameScreen}
          key=${game.id}
          game=${game}
          externalModalOpen=${Boolean(achModalGame)}
          onOpenAchievements=${gId => setAchModalGame(gId || 'all')}
          onExit=${() => setGame(null)} />`
      : html`
        <main className="screen home">
          <div className="hero">
            <span className="hero-tag">CYBER ARCADE SYSTEM // V7</span>
            <h1 className="hero-title">NEON ARCADE</h1>
            <p className="hero-sub">SELECCIONA TU MÓDULO DE JUEGO</p>
          </div>

          <div className="cards-grid">
            ${GAMES.map((g, i) => {
              const accent = g.accent || (i % 2 === 0 ? '#ff00de' : '#00f3ff');
              return html`
                <button key=${g.id} type="button" className="game-card glass"
                  style=${{ '--card-accent': accent }} onClick=${() => setGame(g)}>
                  <div className="card-orb"><${GameIcon} type=${g.icon || g.id} /></div>
                  <h2>${g.name}</h2>
                  <p>${g.tagline || 'Arcade clásico neón'}</p>
                  <span className="card-cta">JUGAR →</span>
                </button>
              `;
            })}
          </div>

          <div className="home-footer">
            <div className="home-actions-row">
              <button type="button" className="ach-hub-pill glass"
                onClick=${() => { audio.unlock(); audio.play('ui'); setAchModalGame('all'); }}>
                <span>🏆</span>
                <span>SALA DE LOGROS</span>
                <b>${achSummary.unlockedCount}/${achSummary.totalCount}</b>
              </button>

              <button type="button"
                className=${`update-pill glass ${updateReady ? 'has-update' : ''}`}
                disabled=${updating}
                onClick=${handleUpdate}>
                <span className=${`update-spin ${updating ? 'spinning' : ''}`}>↻</span>
                ${updating
                  ? 'Actualizando…'
                  : updateReady
                    ? 'Nueva versión · Actualizar'
                    : 'Actualizar'}
              </button>
            </div>
            ${updateMsg && html`<span className="update-msg">${updateMsg}</span>`}
          </div>
        </main>`}
  `;
}

ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);