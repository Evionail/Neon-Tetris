import { html, useState } from './dom.js';
import { GameScreen } from './GameScreen.js';
import tetris from '../games/tetris.js';
import snake from '../games/snake.js';

const GAMES = [tetris, snake];

const GameIcon = ({ type }) => type === 'tetris'
  ? html`<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="13" width="6" height="6" rx="1"/><rect x="9" y="13" width="6" height="6" rx="1"/>
      <rect x="15" y="13" width="6" height="6" rx="1"/><rect x="9" y="7" width="6" height="6" rx="1"/>
    </svg>`
  : html`<svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
    </svg>`;

function App() {
  const [game, setGame] = useState(null);
  if (game) return html`<${GameScreen} key=${game.id} game=${game} onExit=${() => setGame(null)} />`;

  return html`
    <main className="screen home">
      <div className="hero">
        <span className="hero-tag">CYBER ARCADE SYSTEM // V2</span>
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
    </main>`;
}

ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
