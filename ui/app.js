import { html, useState, Button } from './dom.js';
import { GameScreen } from './GameScreen.js';
import tetris from '../games/tetris.js';
import snake from '../games/snake.js';

const GAMES = [tetris, snake]; // agregar un juego = un archivo en games/ y sumarlo aquí

function App() {
  const [game, setGame] = useState(null);
  if (game) return html`<${GameScreen} key=${game.id} game=${game} onExit=${() => setGame(null)} />`;
  return html`<main className="screen home">
    <h1>NEON ARCADE</h1>
    ${GAMES.map((g, i) => html`<${Button} key=${g.id} alt=${i % 2 === 1} onClick=${() => setGame(g)}>${g.name}<//>`)}
  </main>`;
}

ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
