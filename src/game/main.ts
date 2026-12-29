import '../design/ui.css';
import './game.css';
import type { CharacterDef } from '../core/types';
import { mountCharacterSelect } from '../characters/select';
import { mountEditor } from '../editor';
import { MAPS } from '../maps';
import { mountMapSelect } from '../maps/select';
import { together } from '../motion/controls';
import { Gamepads } from '../motion/gamepad';
import { Keyboard } from '../motion/keyboard';
import { inHand } from './controls';
import { Flow } from './flow';
import { Game } from './game';
import { Menu } from './menu';
import type { Mode, ModeId } from './modes';
import { readyLevels } from './ready';
import { roster } from './roster';
import { drawSign } from './signs';
import { Start } from './start';
import { load, save } from './storage';
import { iconPainter, Tab } from './tab';
import { Title, type Choice } from './title';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const saved = load();
const canvas = $<HTMLCanvasElement>('canvas'), keyboard = new Keyboard();
/** The gamepad that is being used, null = the keyboard. */
let padId: string | null = null;
/** Something on it was pressed or pushed since the last picture. */
let padTouched = false;
const usePad = (id: string | null) => {
  if (id === padId) return;
  padId = inHand.pad = id;
  document.body.classList.toggle('with-gamepad', id !== null);
  menu.help(id);
};
const gamepads = new Gamepads({
  onUse: id => { usePad(id); padTouched = true; },
  // its battery is empty, or somebody pulled the plug: nobody should die of that
  onLost: () => {
    const playing = padId !== null;
    usePad(null);
    if (playing && game.mode === 'play' && !menu.open) openMenu();
  },
});
const chosen = roster.mine().find(c => c.id === saved.character) ?? null;
const game = new Game(canvas, chosen ?? roster.mine()[0]!, together(keyboard, gamepads), readyLevels()[0]);
const flow = new Flow(game, text => { $('#announce').textContent = text; }, infinite => save({ infinite, mode: 'infinite' }));
flow.mapId = MAPS.some(m => m.id === saved.map) ? saved.map! : null;
const title = new Title(game, { onDemo: () => flow.effects.wipe(game.time) });
const start = new Start({
  game, flow, title, saved: saved.infinite, first: !Object.keys(saved).length, cast: () => roster.mine(), chosen,
  onCharacter: c => save({ character: c.id }),
});
const playAs = (c: CharacterDef) => { game.character = c; save({ character: c.id }); };
roster.onChange(() => { if (!roster.has(game.character.id)) playAs(roster.mine()[0]!); });
mountEditor(game, $('#editor'));

const tab = new Tab(document, iconPainter(document), () => game.calm);
game.overlay(() => tab.show(game.character));
game.underlay((g, view) => drawSign(g, game.level, view));

/** Everything that can be played. A new mode goes in here, and loses its `soon` in modes.ts. */
const modes: Partial<Record<ModeId, Mode>> = { infinite: start };
let mode: Mode = start;
/** False when there is no such mode yet. */
const playMode = (id: ModeId): boolean => {
  const next = modes[id];
  if (!next) return false;
  if (next !== mode) { mode.leave(); mode = next; mode.enter(); }
  save({ mode: id });
  return true;
};

let mapChanged = false;
const begin = async () => {
  const fresh = mapChanged;
  mapChanged = false;
  gamepads.release();
  canvas.focus();
  start.playFromMenu(); // when the title was still up
  if (fresh && mode === start) void start.skip();
  while (mode.pending) await mode.pending; // the picture stands still until the newest level is ready
  if (!menu.open) game.paused = false;
};
const menu = new Menu($('#menu'), {
  characters: root => mountCharacterSelect(root, {
    current: game.character.id,
    who: roster.mine(),
    onPick: playAs,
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
  onClose: () => closeMenu(),
});
const openMenu = () => { game.paused = true; gamepads.release(); menu.show(!title.on); };
const closeMenu = () => {
  menu.hide();
  // nobody has played yet: back to the title
  if (title.on && !mapChanged) { gamepads.release(); canvas.focus(); game.paused = false; } else void begin();
};
/** The first press of all, while the title is up. */
const choose = (what: Choice) => {
  if (what === 'menu') openMenu(); else if (what === 'play') start.play(); else if (title.leave()) start.again();
};
/** Keys that belong to the browser or the computer are not "any key". */
const isAnyKey = (e: KeyboardEvent) => !/^(Meta|Control|Alt|AltGraph|OS|Fn.*|CapsLock|NumLock|ScrollLock|F\d+|Audio.*|Media.*|Launch.*|Browser.*|Brightness.*|Unidentified)$/.test(e.key);

addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape') closeMenu(); return; }
  if (title.on) {
    if (e.code === 'Escape') { openMenu(); return; }
    if (!isAnyKey(e)) return;
    if (e.code === 'KeyN' && title.kind === 'back') { choose('new'); return; }
    choose('play'); // and whatever else this key does
    if (e.code === 'KeyN' || e.code === 'KeyR') return;
  }
  if (game.paused && mode.pending && e.code !== 'Escape') { if (e.code === 'Tab') e.preventDefault(); return; } // still loading
  // Tab still walks through the controls of the debug panel once one of them has the focus
  const free = document.activeElement === document.body || document.activeElement === canvas || !document.activeElement;
  if (e.code === 'Tab' && free) { e.preventDefault(); game.mode = game.mode === 'play' ? 'edit' : 'play'; return; }
  if (game.mode !== 'play') return;
  if (e.code === 'Escape') openMenu();
  if (e.code === 'KeyR') mode.restart();
  if (e.code === 'KeyN') mode.skip?.();
  if (e.code === 'KeyH') flow.choose();
  const pick = roster.mine()[Number(e.key) - 1];
  if (pick) playAs(pick);
});

// Any key or click: the keyboard is back in use. Capturing, because menus keep some keys to themselves.
addEventListener('keydown', () => usePad(null), true);
addEventListener('pointerdown', () => usePad(null), true);

$('#stage').addEventListener('pointerdown', e => {
  if (!title.on || menu.open || e.button) return;
  const { x, y } = game.toLevel(e.clientX, e.clientY);
  choose(title.at(x, y));
});

// Gamepads send no events for their buttons, so they are asked once per picture
const askGamepads = () => {
  requestAnimationFrame(askGamepads);
  const presses = gamepads.pressed(), touched = padTouched;
  padTouched = false;
  if (title.on && !menu.open) {
    if (touched) choose(presses.includes('start') ? 'menu' : presses.includes('r3') && title.kind === 'back' ? 'new' : 'play');
    return;
  }
  for (const what of presses) {
    if (menu.open) { if (what !== 'pad-up') menu.press(what); continue; }
    if (what === 'start') { if (game.mode === 'edit') game.mode = 'play'; else openMenu(); }
    if (game.mode !== 'play' || (game.paused && mode.pending)) continue;
    if (what === 'select') mode.restart();
    if (what === 'r3') mode.skip?.();
    if (what === 'pad-up') flow.choose();
  }
};

start.open();
canvas.focus();
askGamepads();

// For trying things in the browser console, and for tests
Object.assign(window, {
  game, flow, title, playMode,
  everybody: () => roster.everybody(), nobody: () => roster.nobody(),
});
