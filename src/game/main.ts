import '../design/ui.css';
import './game.css';
import { CHARACTERS } from '../characters';
import { mountCharacterSelect } from '../characters/select';
import { mountEditor } from '../editor';
import { MAPS } from '../maps';
import { mountMapSelect } from '../maps/select';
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

let started = false, mapChanged = false;
const begin = async () => {
  const fresh = !started || mapChanged;
  started = true; mapChanged = false;
  canvas.focus();
  if (fresh) void flow.skip();
  while (flow.pending) await flow.pending; // the picture stands still until the newest level is ready
  if (!menu.open) game.paused = false;
};
const menu = new Menu($('#menu'), {
  characters: root => mountCharacterSelect(root, {
    current: game.character.id,
    onPick: c => { game.character = c; save({ character: c.id }); },
  }),
  maps: root => mountMapSelect(root, {
    current: flow.mapId,
    onPick: id => {
      mapChanged = id !== null && (!!flow.pending || id !== game.level.mapId);
      flow.mapId = id;
      save({ map: id });
    },
  }),
  onPlay: () => { game.mode = 'play'; void begin(); },
  onDebug: async () => { await begin(); if (!menu.open) game.mode = 'edit'; },
});
const openMenu = () => { game.paused = true; menu.show(started); };

addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape' && started) { menu.hide(); void begin(); } return; }
  if (game.paused && flow.pending && e.code !== 'Escape') { if (e.code === 'Tab') e.preventDefault(); return; } // still loading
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
