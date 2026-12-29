import '../design/ui.css';
import './game.css';
import type { CharacterDef } from '../core/types';
import { act, attentive, notice } from '../characters/idle';
import { mountCharacterSelect } from '../characters/select';
import { mountEditor } from '../editor';
import { mapById, MAPS } from '../maps';
import { mountMapSelect } from '../maps/select';
import { together } from '../motion/controls';
import { Gamepads } from '../motion/gamepad';
import { Keyboard } from '../motion/keyboard';
import { CloseCalls } from './close';
import { inHand } from './controls';
import { mountCompany } from './encounters/company';
import { Flow } from './flow';
import { Game } from './game';
import { Menu } from './menu';
import type { Mode, ModeId } from './modes';
import { drawOffscreen } from './offscreen';
import { Practice } from './practice';
import { roster } from './roster';
import { load, save } from './storage';
import { StoryMode } from './story';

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
  company.card.help(id);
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
const game = new Game(canvas, roster.mine().find(c => c.id === saved.character) ?? roster.mine()[0]!, attentive(together(keyboard, gamepads)));
const flow = new Flow(game, text => { $('#announce').textContent = text; });
flow.mapId = MAPS.some(m => m.id === saved.map) ? saved.map! : null;
const playAs = (c: CharacterDef) => { game.character = c; save({ character: c.id }); };
roster.onChange(() => { if (!roster.has(game.character.id)) playAs(roster.mine()[0]!); });
const company = mountCompany(game, $('#joined'), playAs);
mountEditor(game, $('#editor'));

const practice = new Practice(game, () => mode.restart(), text => { $('#announce').textContent = text; });
// only drawn: whoever waits looks around by themselves, and sparks fly when something deadly just misses
const closeCalls = new CloseCalls();
game.underlay(() => notice(game.mode === 'play' ? game.world : null));
game.overlay((g, view) => closeCalls.draw(g, game.world, view));
game.overlay((g, view) => { if (game.mode === 'play') drawOffscreen(g, game.world.player, game.character, view); });

/** Everything that can be played. A new mode goes in here, and loses its `soon` in modes.ts. */
const story = new StoryMode({ game, announce: text => { $('#announce').textContent = text; }, away: () => menu.open });
const modes: Partial<Record<ModeId, Mode>> = { infinite: flow, story };
let mode: Mode = flow;
const modeId = () => (Object.keys(modes) as ModeId[]).find(id => modes[id] === mode)!;
/** False when there is no such mode yet. */
const playMode = (id: ModeId): boolean => {
  const next = modes[id];
  if (!next) return false;
  if (next !== mode) {
    mode.leave(); mode = next; mode.enter();
    // it brings its own level, on the chosen map if it is Infinite
    started = true; mapChanged &&= mode !== flow;
  }
  company.encounters.on = id === 'infinite';
  save({ mode: id });
  if (!menu.open) void begin();
  return true;
};

/** started: there is a game to go back to. mapChanged: Infinite has to go somewhere else. */
let started = false, mapChanged = false;
const begin = async () => {
  const fresh = mode === flow && (!started || mapChanged);
  started = true; mapChanged &&= !fresh;
  gamepads.release();
  canvas.focus();
  if (fresh) void flow.skip();
  while (mode.pending) await mode.pending; // the picture stands still until the newest level is ready
  if (!menu.open) game.paused = mode.still ?? false;
};
const menu = new Menu($('#menu'), {
  people: () => ({ mine: roster.mine(), all: roster.all.length }),
  character: () => game.character,
  characters: (root, onPick) => mountCharacterSelect(root, {
    all: roster.all, mine: () => roster.mine(), current: game.character.id,
    onPick: c => { playAs(c); onPick(c); },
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
  current: () => (started ? { id: modeId(), stays: mode !== flow || !mapChanged } : null),
  onMode: id => { game.mode = 'play'; playMode(id); },
  onDebug: async () => { await begin(); if (!menu.open) game.mode = 'edit'; },
  onClose: () => closeMenu(),
});
const openMenu = () => { game.paused = true; gamepads.release(); menu.show(); };
const closeMenu = () => { if (started) { menu.hide(); void begin(); } };

roster.onChange(() => menu.update());

addEventListener('keydown', e => {
  if (!menu.open && game.mode === 'play' && !e.metaKey && !e.ctrlKey && !e.altKey && mode.key?.(e)) { e.preventDefault(); return; }
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape') menu.back(); return; }
  if (game.paused && mode.pending && e.code !== 'Escape') { if (e.code === 'Tab') e.preventDefault(); return; } // still loading
  // Tab still walks through the controls of the debug panel once one of them has the focus
  const free = document.activeElement === document.body || document.activeElement === canvas || !document.activeElement;
  if (e.code === 'Tab' && free) { e.preventDefault(); game.mode = game.mode === 'play' ? 'edit' : 'play'; return; }
  if (game.mode !== 'play') return;
  if (e.code === 'Escape') openMenu();
  if (e.code === 'KeyR') mode.restart();
  if (e.code === 'KeyN') mode.skip?.();
  if (e.code === 'KeyC') practice.press();
  if (e.key === 'Enter') company.card.accept();
  const pick = roster.mine()[Number(e.key) - 1];
  if (pick) playAs(pick);
});

// Any key or click: the keyboard is back in use. Capturing, because menus keep some keys to themselves.
addEventListener('keydown', () => usePad(null), true);
addEventListener('pointerdown', () => usePad(null), true);

// Gamepads send no events for their buttons, so they are asked once per picture
const askGamepads = () => {
  requestAnimationFrame(askGamepads);
  for (const what of gamepads.pressed()) {
    if (what === 'dance' || what === 'gesture') { act(what); continue; }
    if (what === 'flag') { practice.press(); continue; }
    if (menu.open) { menu.press(what); continue; }
    if (game.mode === 'play' && mode.press?.(what)) continue;
    if (what === 'start') { if (game.mode === 'edit') game.mode = 'play'; else openMenu(); }
    if (game.mode !== 'play' || (game.paused && mode.pending)) continue;
    if (what === 'select') mode.restart();
    if (what === 'l3') company.card.accept();
    if (what === 'r3') mode.skip?.();
  }
};

openMenu();
askGamepads();

// For trying things in the browser console, and for tests
Object.assign(window, {
  game, flow, story, playMode, encounters: company.encounters,
  everybody: () => roster.everybody(), nobody: () => roster.nobody(),
});
