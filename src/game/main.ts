import '../design/ui.css';
import './game.css';
import { CHARACTERS } from '../characters';
import { mountEditor } from '../editor';
import { MAPS } from '../maps';
import { Keyboard } from '../motion/keyboard';
import { Flow } from './flow';
import { Game } from './game';
import { Menu } from './menu';
import { load, save } from './storage';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const saved = load();
const canvas = $<HTMLCanvasElement>('canvas'), keyboard = new Keyboard();
const game = new Game(canvas, CHARACTERS.find(c => c.id === saved.character) ?? CHARACTERS[0]!, () => keyboard.read());
const flow = new Flow(game, text => { $('#announce').textContent = text; });
flow.mapId = MAPS.some(m => m.id === saved.map) ? saved.map! : null;
mountEditor(game, $('#editor'));

/** Plain buttons to choose from. Replaced by the picture pickers of src/characters and src/maps. */
function choices<T>(root: HTMLElement, items: [string, T][], current: T, onPick: (value: T) => void) {
  const row = document.createElement('div');
  row.className = 'choices';
  for (const [label, value] of items) {
    const b = document.createElement('button');
    b.className = 'button'; b.textContent = label;
    b.setAttribute('aria-pressed', String(value === current));
    b.onclick = () => { row.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', String(o === b))); onPick(value); };
    row.append(b);
  }
  root.append(row);
  return { destroy: () => row.remove() };
}

let started = false, mapChanged = false;
const begin = () => {
  if (!started || mapChanged) void flow.skip();
  started = true; mapChanged = false;
  game.paused = false;
  canvas.focus();
};
const menu = new Menu($('#menu'), {
  characters: root => choices(root, CHARACTERS.map(c => [c.name, c]), game.character, c => { game.character = c; save({ character: c.id }); }),
  maps: root => choices<string | null>(root, [['Surprise me', null], ...MAPS.map(m => [m.name, m.id] as [string, string])], flow.mapId, id => {
    mapChanged ||= id !== flow.mapId && id !== null && id !== game.level.mapId;
    flow.mapId = id;
    save({ map: id });
  }),
  onPlay: () => { game.mode = 'play'; begin(); },
  onDebug: () => { begin(); game.mode = 'edit'; },
});
const openMenu = () => { game.paused = true; menu.show(started); };

addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape' && started) { menu.hide(); begin(); } return; }
  // Tab still walks through the controls of the debug panel once one of them has the focus
  const free = document.activeElement === document.body || document.activeElement === canvas || !document.activeElement;
  if (e.code === 'Tab' && free) { e.preventDefault(); game.mode = game.mode === 'play' ? 'edit' : 'play'; return; }
  if (game.mode !== 'play') return;
  if (e.code === 'Escape') openMenu();
  if (e.code === 'KeyR') flow.restart();
  if (e.code === 'KeyN') void flow.skip();
  const pick = CHARACTERS[Number(e.key) - 1];
  if (pick) { game.character = pick; save({ character: pick.id }); }
});

openMenu();

// For trying things in the browser console, and for tests
Object.assign(window, { game, flow });
