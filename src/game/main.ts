import '../design/ui.css';
import './game.css';
import { CHARACTERS } from '../characters';
import { mountEditor } from '../editor';
import { Keyboard } from '../motion/keyboard';
import { Game } from './game';

const keyboard = new Keyboard();
const game = new Game(document.querySelector('canvas')!, CHARACTERS[0]!, () => keyboard.read());
mountEditor(game, document.querySelector('#editor')!);

addEventListener('keydown', e => {
  if (e.target instanceof HTMLElement && e.target.matches('input, textarea, select')) return;
  if (e.code === 'KeyR') game.restart();
  if (e.code === 'KeyN') game.newLevel();
  if (e.code === 'Tab') { e.preventDefault(); game.mode = game.mode === 'play' ? 'edit' : 'play'; }
  const pick = CHARACTERS[Number(e.key) - 1];
  if (pick) game.character = pick;
});

// Try again shortly after dying
game.on('status', status => {
  if (status === 'dead') setTimeout(() => { if (game.status === 'dead') game.restart(); }, 700);
  if (status === 'won') setTimeout(() => { if (game.status === 'won') game.newLevel(); }, 900);
});

// For trying things in the browser console, and for tests
Object.assign(window, { game });
