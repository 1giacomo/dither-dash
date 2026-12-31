import '../design/ui.css';
import './game.css';
import type { CharacterDef } from '../core/types';
import { act, attentive, notice } from '../characters/idle';
import { mountCharacterSelect } from '../characters/select';
import { mountEditor } from '../editor';
import { worldOf } from '../maps';
import { lessonOf } from '../maps/lessons';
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
import { readyLevels } from './ready';
import { roster } from './roster';
import { drawSigns } from './signs';
import { isFirstVisit, Start } from './start';
import { stock } from './stock';
import { load, save } from './storage';
import { StoryMode } from './story';
import { Stuck } from './stuck';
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
  company.card.help(id);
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
const game = new Game(canvas, chosen ?? roster.mine()[0]!, attentive(together(keyboard, gamepads)), readyLevels()[0]);
const flow = new Flow(game, text => { $('#announce').textContent = text; }, infinite => save({ infinite, mode: 'infinite' }));
const title = new Title(game, { onDemo: () => flow.effects.wipe(game.time), covered: () => menu.open });
const start = new Start({
  game, flow, title, saved: saved.infinite, first: isFirstVisit(saved), cast: () => roster.mine(), chosen,
  onCharacter: c => save({ character: c.id }),
});
const playAs = (c: CharacterDef) => { game.character = c; save({ character: c.id }); };
roster.onChange(() => { if (!roster.has(game.character.id)) playAs(roster.mine()[0]!); });
// Strangers turn up in the rounds of Infinite: not while the title plays itself, and not in a lesson.
// Asked before they look at the game themselves, so these two lines come first.
const visitors = () => { company.encounters.on = flow.active && !lessonOf(game.level.mapId); };
game.on('level', visitors); game.on('tick', visitors);
const company = mountCompany(game, $('#joined'), playAs);
visitors();
mountEditor(game, $('#editor'));

const tab = new Tab(document, iconPainter(document), () => game.calm);
game.overlay(() => tab.show(game.character));
const stuck = new Stuck(game, saved.restarted === true, {
  learned: () => save({ restarted: true }),
  counts: () => !title.on && !menu.open && game.mode === 'play' && !game.practising,
  announce: text => { $('#announce').textContent = text; },
});
game.underlay((g, view) => drawSigns(g, game.level, view, stuck.trapped));
game.overlay(g => stuck.draw(g));
/** Somebody wants to begin this level again. */
const again = () => { stuck.used(); mode.restart(); };

const practice = new Practice(game, () => mode.restart(), text => { $('#announce').textContent = text; });
// only drawn: whoever waits looks around by themselves, and sparks fly when something deadly just misses
const closeCalls = new CloseCalls();
game.underlay(() => notice(game.mode === 'play' ? game.world : null));
game.overlay((g, view) => closeCalls.draw(g, game.world, view));
game.overlay((g, view) => { if (game.mode === 'play') drawOffscreen(g, game.world.player, game.character, view); });

/** Everything that can be played. A new mode goes in here, and loses its `soon` in modes.ts. */
const story = new StoryMode({ game, announce: text => { $('#announce').textContent = text; }, away: () => menu.open });
const modes: Partial<Record<ModeId, Mode>> = { infinite: start, story };
let mode: Mode = start;
const modeId = () => (Object.keys(modes) as ModeId[]).find(id => modes[id] === mode)!;
/** False when there is no such mode yet. */
const playMode = (id: ModeId): boolean => {
  const next = modes[id];
  if (!next) return false;
  if (next !== mode) {
    mode.leave(); mode = next; mode.enter();
    // Infinite goes on where it was, unless another world was chosen meanwhile
    if (mode === start) mapChanged = flow.mapId !== null && flow.mapId !== worldOf(game.level.mapId);
  }
  visitors();
  save({ mode: id });
  if (!menu.open) void begin();
  return true;
};

/** Infinite has to go somewhere else. */
let mapChanged = false;
const begin = async () => {
  const elsewhere = mode === start && mapChanged;
  mapChanged &&= !elsewhere;
  gamepads.release();
  canvas.focus();
  start.playFromMenu(); // when the title was still up
  if (elsewhere) void start.skip();
  while (mode.pending) await mode.pending; // the picture stands still until the newest level is ready
  if (!menu.open) game.paused = mode.still ?? false;
};
/** The world in the middle of the menu is not the one of this level. */
const elsewhere = () => flow.mapId !== null && flow.mapId !== worldOf(game.level.mapId);
const menu = new Menu($('#menu'), {
  dim: amount => { game.dim = amount; },
  people: () => ({ mine: roster.mine(), all: roster.all.length }),
  character: () => game.character,
  characters: (root, onPick) => mountCharacterSelect(root, {
    all: roster.all, mine: () => roster.mine(), current: game.character.id,
    onPick: c => { playAs(c); onPick(c); },
  }),
  maps: (root, on) => mountMapSelect(root, { current: flow.mapId, onPick: id => { flow.mapId = id; on.pick(); }, onGo: on.go }),
  elsewhere,
  onGo: () => { mapChanged = true; game.mode = 'play'; playMode('infinite'); },
  current: () => (title.on ? null : modeId()),
  // whoever goes on stays right there, and finds the chosen world in the next level
  onMode: id => { mapChanged = title.on && elsewhere(); game.mode = 'play'; playMode(id); },
  onDebug: async () => { await begin(); if (!menu.open) game.mode = 'edit'; },
  onClose: () => closeMenu(),
});
const openMenu = () => { game.paused = true; gamepads.release(); menu.show(); };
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

roster.onChange(() => menu.update());

addEventListener('keydown', e => {
  if (!menu.open && game.mode === 'play' && !e.metaKey && !e.ctrlKey && !e.altKey && mode.key?.(e)) { e.preventDefault(); return; }
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape') menu.back(); return; }
  if (title.on) {
    if (e.code === 'Escape') { openMenu(); return; }
    if (!isAnyKey(e)) return;
    if (e.code === 'KeyN' && title.kind === 'back') { choose('new'); return; }
    choose('play'); // and whatever else this key does
    if (['KeyN', 'KeyR', 'KeyC'].includes(e.code)) return;
  }
  if (game.paused && mode.pending && e.code !== 'Escape') { if (e.code === 'Tab') e.preventDefault(); return; } // still loading
  // Tab still walks through the controls of the debug panel once one of them has the focus
  const free = document.activeElement === document.body || document.activeElement === canvas || !document.activeElement;
  if (e.code === 'Tab' && free) { e.preventDefault(); game.mode = game.mode === 'play' ? 'edit' : 'play'; return; }
  if (game.mode !== 'play') return;
  if (e.code === 'Escape') openMenu();
  if (e.code === 'KeyR') again();
  if (e.code === 'KeyN') mode.skip?.();
  if (e.code === 'KeyH') flow.choose();
  if (e.code === 'KeyC') practice.press();
  if (e.key === 'Enter') company.card.accept();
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

/** The buttons that are only there for the game itself. */
const answer = (what: 'flag' | 'again' | 'yes' | 'no' | 'other') => {
  if (game.mode !== 'play' || (game.paused && mode.pending)) return;
  if (what === 'flag') practice.press();
  else if (what === 'again') again();
  // the newcomer first, then the help, and only then another level
  else if ((what === 'yes' && company.card.accept()) || (what === 'no' && company.card.decline()) || flow.answer(what)) return;
  else if (what === 'other') void mode.skip?.();
};

// Gamepads send no events for their buttons, so they are asked once per picture
const askGamepads = () => {
  requestAnimationFrame(askGamepads);
  const presses = gamepads.pressed(), touched = padTouched;
  padTouched = false;
  if (title.on && !menu.open) {
    if (touched) choose(presses.includes('start') ? 'menu' : presses.includes(title.asks ? 'yes' : 'other') && title.kind === 'back' ? 'new' : 'play');
    return;
  }
  for (const what of presses) {
    if (what === 'dance' || what === 'gesture') { act(what); continue; }
    if (what === 'flag' || what === 'again' || what === 'yes' || what === 'no' || what === 'other') { if (!menu.open) answer(what); continue; }
    if (menu.open) { menu.press(what); continue; }
    if (game.mode === 'play' && mode.press?.(what)) continue;
    if (what === 'start') { if (game.mode === 'edit') game.mode = 'play'; else openMenu(); }
  }
};

start.open();
canvas.focus();
askGamepads();

// For trying things in the browser console, and for tests
Object.assign(window, {
  game, flow, title, story, playMode, encounters: company.encounters,
  everybody: () => roster.everybody(), nobody: () => roster.nobody(), stock,
});
