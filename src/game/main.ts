import '../design/ui.css';
import './game.css';
import { CHARACTERS } from '../characters';
import { mountCharacterSelect } from '../characters/select';
import { mountEditor } from '../editor';
import { mapById, MAPS } from '../maps';
import { mountMapSelect } from '../maps/select';
import { together } from '../motion/controls';
import { Gamepads } from '../motion/gamepad';
import { Keyboard } from '../motion/keyboard';
import { inHand } from './controls';
import { Flow } from './flow';
import { Game } from './game';
import { Menu } from './menu';
import { load, save } from './storage';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const saved = load();
const canvas = $<HTMLCanvasElement>('canvas'), keyboard = new Keyboard();
/** The gamepad that is being used, null = the keyboard. */
let padId: string | null = null;
const usePad = (id: string | null) => {
  if (id === padId) return;
  padId = inHand.pad = id;
  document.body.classList.toggle('with-gamepad', id !== null);
  menu.help(id);
};
const gamepads = new Gamepads({
  onUse: usePad,
  // its battery is empty, or somebody pulled the plug: nobody should die of that
  onLost: () => {
    const playing = padId !== null;
    usePad(null);
    if (playing && game.mode === 'play' && !menu.open) openMenu();
  },
});
const game = new Game(canvas, CHARACTERS.find(c => c.id === saved.character) ?? CHARACTERS[0]!, together(keyboard, gamepads));
const flow = new Flow(game, text => { $('#announce').textContent = text; });
flow.mapId = MAPS.some(m => m.id === saved.map) ? saved.map! : null;
mountEditor(game, $('#editor'));

let started = false, mapChanged = false;
const begin = async () => {
  const fresh = !started || mapChanged;
  started = true; mapChanged = false;
  gamepads.release();
  canvas.focus();
  if (fresh) void flow.skip();
  while (flow.pending) await flow.pending; // the picture stands still until the newest level is ready
  if (!menu.open) game.paused = false;
};
const MODES = [
  { id: 'infinite', name: 'Infinite', does: '' }, { id: 'story', name: 'Story', does: '' },
  { id: 'gallery', name: 'Gallery', does: '', later: true }, { id: 'multiplayer', name: 'Multiplayer', does: '', later: true },
];
const menu = new Menu($('#menu'), {
  people: () => ({ mine: CHARACTERS, all: CHARACTERS.length }),
  character: () => game.character,
  characters: (root, onPick) => mountCharacterSelect(root, {
    all: CHARACTERS, mine: () => CHARACTERS, current: game.character.id,
    onPick: c => { game.character = c; save({ character: c.id }); onPick(c); },
  }),
  maps: (root, onPick, onLook) => mountMapSelect(root, {
    current: flow.mapId, onLook,
    onPick: id => {
      mapChanged = id !== null && (!!flow.pending || id !== game.level.mapId);
      flow.mapId = id;
      save({ map: id });
      onPick(mapById(id ?? game.level.mapId));
    },
  }),
  map: () => mapById(flow.mapId ?? game.level.mapId),
  modes: MODES,
  onMode: () => { game.mode = 'play'; void begin(); },
  onDebug: async () => { await begin(); if (!menu.open) game.mode = 'edit'; },
  onClose: () => closeMenu(),
});
const openMenu = () => { game.paused = true; gamepads.release(); menu.show(started); };
const closeMenu = () => { if (started) { menu.hide(); void begin(); } };

addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape') menu.back(); return; }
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

// Any key or click: the keyboard is back in use. Capturing, because menus keep some keys to themselves.
addEventListener('keydown', () => usePad(null), true);
addEventListener('pointerdown', () => usePad(null), true);

// Gamepads send no events for their buttons, so they are asked once per picture
const askGamepads = () => {
  requestAnimationFrame(askGamepads);
  for (const what of gamepads.pressed()) {
    if (menu.open) { menu.press(what); continue; }
    if (what === 'start') { if (game.mode === 'edit') game.mode = 'play'; else openMenu(); }
    if (game.mode !== 'play' || (game.paused && flow.pending)) continue;
    if (what === 'select') flow.restart();
    if (what === 'r3') void flow.skip();
  }
};

openMenu();
askGamepads();

// For trying things in the browser console, and for tests
Object.assign(window, { game, flow });
