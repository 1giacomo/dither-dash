import '../design/ui.css';
import './game.css';
import { PLAYER_H, TILE } from '../core/constants';
import { standIn } from '../core/geometry';
import type { CharacterDef } from '../core/types';
import { act, attentive, notice } from '../characters/idle';
import { Build } from '../build/build';
import { mountCharacterSelect } from '../characters/select';
import { mountEditor } from '../editor';
import { lessonOf } from '../maps/lessons';
import { together } from '../motion/controls';
import { Gamepads } from '../motion/gamepad';
import { Keyboard } from '../motion/keyboard';
import { onwardAsync } from '../generator';
import { pieceDef } from '../pieces';
import { meterRoom } from '../pieces/powers/aura';
import { CloseCalls } from './close';
import { Collection } from './collection';
import { knownOf, type Part } from './collection/groups';
import { Moment } from './collection/moment';
import { capsFor, inHand } from './controls';
import { mountCompany } from './encounters/company';
import { Flow } from './flow';
import { Game } from './game';
import { Hints } from './hints';
import { drawHold, Hold } from './hold';
import { Menu } from './menu';
import { drawOffscreen } from './offscreen';
import { POLE, Practice } from './practice';
import { readyLevels } from './ready';
import { roster } from './roster';
import { isEdited } from './rounds';
import { drawSigns } from './signs';
import { isFirstVisit, Start } from './start';
import { stock } from './stock';
import { load, save } from './storage';
import { Stuck } from './stuck';
import { Stumbles } from './stumbles';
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
    if (playing && game.mode === 'play' && !menu.open) { moment.hide(); openMenu(); }
  },
});
const chosen = roster.mine().find(c => c.id === saved.character) ?? null;
const game = new Game(canvas, chosen ?? roster.mine()[0]!, attentive(together(keyboard, gamepads)), readyLevels()[0]);
const flow = new Flow(game, text => { $('#announce').textContent = text; }, infinite => save({ infinite }));
const title = new Title(game, { onDemo: () => flow.effects.wipe(game.time), covered: () => menu.open });
const start = new Start({
  game, flow, title, saved: saved.infinite, first: isFirstVisit(saved), cast: () => roster.mine(), chosen,
  onCharacter: c => save({ character: c.id }),
});
const playAs = (c: CharacterDef) => { game.character = c; save({ character: c.id }); };
roster.onChange(() => { if (!roster.has(game.character.id)) playAs(roster.mine()[0]!); });
// Strangers turn up in the rounds of Infinite: not while the title plays itself, and not in a lesson.
// Asked before they look at the game themselves, so these two lines come first.
const visitors = () => { encounters.on = flow.active && !lessonOf(game.level.mapId); };
game.on('level', visitors); game.on('tick', visitors);
const encounters = mountCompany(game, id => moment.add('people', id));
visitors();
mountEditor(game, $('#editor'));

const tab = new Tab(document, iconPainter(document), () => game.calm);
game.overlay(() => tab.show(game.character));
const stuck = new Stuck(game, () => !title.on && !menu.open && game.mode === 'play' && (!game.practising || game.given));
game.underlay((g, view) => drawSigns(g, game.level, view));
/** Somebody wants to begin this level again. */
const again = () => { build.stop(); start.restart(); };

const practice = new Practice(game, () => { flow.effects.hush(); start.restart(); }, text => { $('#announce').textContent = text; });
/** The first time somebody keeps falling at the same place, they get a flag there. Not in a lesson, and not on a level that somebody tries out. */
const stumbles = new Stumbles(game, {
  known: saved.flag ?? false, onKnown: () => save({ flag: true }),
  counts: () => flow.active && !flow.pending && game.mode === 'play' && !lessonOf(game.level.mapId) && !isEdited(game.level),
  onward: onwardAsync,
  say: (text, more) => flow.say(text, more),
  onFlag: at => flow.effects.gain(at, game.time),
});
// only drawn: whoever waits looks around by themselves, and sparks fly when something deadly just misses
const closeCalls = new CloseCalls();
game.underlay(() => notice(game.mode === 'play' ? game.world : null));
game.overlay((g, view) => closeCalls.draw(g, game.world, view));
game.overlay((g, view) => { if (game.mode === 'play') drawOffscreen(g, game.world.player, game.character, view); });

/** Let go at once: new pieces. Held: another map. */
const shuffle = new Hold({ short: () => flow.shuffle('pieces'), long: () => flow.shuffle('map') });
/** Let go at once: yes to help. Held: no. */
const answer = new Hold({ short: () => { flow.takeHelp(); }, long: () => { flow.refuseHelp(); } });
const holds = [shuffle, answer], letGo = () => { for (const h of holds) h.cancel(); };
game.on('mode', letGo);
/** The very first piece is mentioned at the start, and not any more once they are on their way. */
const toTry = (): string | null => {
  const { level, world: { player } } = game, start = standIn(level.start);
  return flow.toTry && Math.hypot(player.x - start.x, player.y - start.y) < 6 * TILE ? pieceDef(flow.toTry).name : null;
};
/** Over the player's head: the key that is being held, or else the one that is of use right now. */
const hints = new Hints(text => { $('#announce').textContent = text; });
game.overlay((g, view) => {
  const playing = game.mode === 'play' && !title.on && !menu.open && !moment.open && !build.open;
  // whoever picks something up should read what that is first
  hints.look(playing && game.status === 'playing' && !flow.effects.explains(view.time) ? { offer: flow.offer, stuck: stuck.now, given: stumbles.here, flag: stumbles.tells, toTry: toTry() } : null, view.time);
  if (game.mode !== 'play') return;
  const { waits } = flow, { player } = game.world, no = answer.far;
  if (shuffle.far !== null || waits) drawHold(g, capsFor('shuffle')[0]!, shuffle.far === null && waits === 'pieces' ? 'shuffling' : 'skip map', shuffle.far, player, view);
  else if (no !== null && flow.offers) drawHold(g, capsFor('help')[0]!, 'no thanks', no, player, view);
  else hints.draw(g, player, view, Math.max(meterRoom(player), stumbles.here ? POLE - PLAYER_H : 0));
});

/** Changing the level in the middle of a run: the ideas of the engine, or the pieces one has. */
const build = new Build(game, {
  shelf: () => stock.mine(),
  begin: () => { if (title.on || menu.open || !flow.beginBuilding()) return false; letGo(); title.close(true); return true; },
  idea: (level, kind, falls) => flow.idea(level, kind, falls),
  falls: () => flow.falls,
  onDone: (changed, idea) => { if (changed) flow.built(idea); gamepads.release(); canvas.focus(); },
  announce: text => { $('#announce').textContent = text; },
});
flow.building = () => build.open;
game.overlay((g, view) => build.draw(g, view));
game.on('level', () => build.stop());
game.on('mode', () => build.stop());

/** Whatever was in front is gone, and the game goes on where it stood still. */
const resume = () => { gamepads.release(); canvas.focus(); game.paused = false; };
/** Out of the menu, and on with the game. */
const begin = async () => {
  gamepads.release();
  canvas.focus();
  start.playFromMenu(); // when the title was still up
  while (start.pending) await start.pending; // the picture stands still until the newest level is ready
  if (!menu.open) game.paused = false;
};
/** The menu shows dark shapes only for whoever is missing in a collection one knows about. */
const known = () => { const ids = knownOf('people', roster.mine().map(c => c.id)); return roster.all.filter(c => ids.includes(c.id)); };
const menu = new Menu($('#menu'), {
  dim: amount => { game.dim = amount; },
  people: () => ({ mine: roster.mine(), all: known().length }),
  character: () => game.character,
  characters: (root, onPick) => mountCharacterSelect(root, {
    all: known(), mine: () => roster.mine(), current: game.character.id,
    onPick: c => { playAs(c); onPick(c); },
  }),
  playing: () => !title.on,
  onPlay: () => void begin(),
  onCollection: () => collection.show(),
  onDebug: async () => { await begin(); if (!menu.open) game.mode = 'edit'; },
  onClose: () => closeMenu(),
});
/** What both of them need to know about whoever and whatever one has collected. */
const collected = {
  mine: (part: Part) => (part === 'people' ? roster.mine().map(c => c.id) : stock.mine()),
  onPlay: (id: string) => playAs(roster.mine().find(c => c.id === id)!),
  calm: () => game.calm,
};
const collection = new Collection($('#collection'), {
  ...collected,
  reached: () => start.best,
  playing: () => game.character.id,
  onBack: () => menu.covered(false),
  onClose: () => closeMenu(),
});
const moment = new Moment($('#moment'), {
  ...collected,
  dim: amount => { game.dim = amount; },
  onOpen: () => { letGo(); game.paused = true; gamepads.release(); },
  onClose: () => resume(),
});
flow.onPiece = type => moment.add('pieces', type);
game.overlay((_, view) => { if (!game.paused && !build.open && game.mode === 'play') moment.look(game.status === 'won', view.time); });
const openMenu = () => { letGo(); build.stop(); game.paused = true; gamepads.release(); menu.show(); };
const closeMenu = () => {
  menu.hide();
  // nobody has played yet: back to the title
  if (title.on) resume(); else void begin();
};
/** The first press of all, while the title is up. */
const choose = (what: Choice) => {
  if (what === 'menu') openMenu(); else if (what === 'play') start.play(); else if (title.leave()) start.again();
};
/** Keys that belong to the browser or the computer are not "any key". */
const isAnyKey = (e: KeyboardEvent) => !/^(Meta|Control|Alt|AltGraph|OS|Fn.*|CapsLock|NumLock|ScrollLock|F\d+|Audio.*|Media.*|Launch.*|Browser.*|Brightness.*|Unidentified)$/.test(e.key);

roster.onChange(() => menu.update());

addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu.open) { if (e.code === 'Escape') (collection.open ? collection : menu).back(); return; }
  if (moment.open) { if (e.code === 'Escape') moment.press('back'); return; }
  if (title.on) {
    if (e.code === 'Escape') { openMenu(); return; }
    if (!isAnyKey(e)) return;
    if (e.code === 'KeyN' && title.kind === 'back') { choose('new'); return; }
    choose('play'); // and whatever else this key does
    if (['KeyN', 'KeyR', 'KeyC'].includes(e.code)) return;
  }
  if (game.paused && start.pending && e.code !== 'Escape') { if (e.code === 'Tab') e.preventDefault(); return; } // still loading
  // Tab still walks through the controls of the debug panel once one of them has the focus
  const free = document.activeElement === document.body || document.activeElement === canvas || !document.activeElement;
  if (e.code === 'Tab' && free) { e.preventDefault(); if (game.mode === 'edit') game.mode = 'play'; else build.show(flow.toTry); return; }
  if (game.mode !== 'play') return;
  if (e.code === 'Escape') openMenu();
  if (e.code === 'KeyR') again();
  const held = e.code === 'KeyN' ? shuffle : e.code === 'KeyH' ? answer : null;
  if (held) { down.add(e.code); held.begin(() => down.has(e.code)); }
  if (e.code === 'KeyC') practice.press();
  const pick = roster.mine()[Number(e.key) - 1];
  if (pick) playAs(pick);
});

/** Keys that do something else when they are held. */
const down = new Set<string>();
addEventListener('keyup', e => down.delete(e.code));
// what is let go in another window is not let go here
addEventListener('blur', () => { down.clear(); letGo(); });

// Any key or click: the keyboard is back in use. Capturing, because menus keep some keys to themselves.
addEventListener('keydown', () => usePad(null), true);
addEventListener('pointerdown', () => usePad(null), true);
// While somebody builds, every key is for that
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || menu.open || !build.key(e.code, e.repeat)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

const stage = $('#stage'), under = (e: PointerEvent) => game.toLevel(e.clientX, e.clientY);
stage.addEventListener('pointermove', e => build.move(under(e)));
stage.addEventListener('pointerleave', () => build.move(null));
stage.addEventListener('pointerdown', e => { if (!title.on && !menu.open && (e.button === 0 || e.button === 2)) build.down(under(e), e.button === 2); });
addEventListener('pointerup', e => { if (e.button === 0) build.let(under(e)); });
stage.addEventListener('contextmenu', e => { if (build.open) e.preventDefault(); });
stage.addEventListener('wheel', e => {
  if (!build.open) return;
  e.preventDefault();
  build.wheel(Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX);
}, { passive: false });

stage.addEventListener('pointerdown', e => {
  if (!title.on || menu.open || e.button) return;
  const { x, y } = game.toLevel(e.clientX, e.clientY);
  choose(title.at(x, y));
});

/** The buttons that are only there for the game itself. */
const play = (what: 'build' | 'again' | 'yes' | 'shuffle' | 'flag') => {
  if (game.mode !== 'play' || (game.paused && start.pending)) return;
  if (what === 'again') again();
  if (what === 'shuffle' || what === 'yes') (what === 'yes' ? answer : shuffle).begin(() => gamepads.holds(what));
  if (what === 'build') build.show(flow.toTry);
  if (what === 'flag') practice.press();
};

// Gamepads send no events for their buttons, so they are asked once per picture
let asked = 0;
const askGamepads = (now = 0) => {
  requestAnimationFrame(askGamepads);
  const passed = Math.min(0.05, (now - asked) / 1000);
  asked = now;
  if (build.open) { build.pad(gamepads.building(), passed); padTouched = false; return; }
  if (build.resting) build.wake(game.readInput());
  const presses = gamepads.pressed(), touched = padTouched;
  padTouched = false;
  if (title.on && !menu.open) {
    if (touched) choose(presses.includes('start') ? 'menu' : presses.includes(title.asks ? 'yes' : 'shuffle') && title.kind === 'back' ? 'new' : 'play');
    return;
  }
  for (const what of presses) {
    if (moment.open) { moment.press(what); continue; }
    if (what === 'dance' || what === 'gesture') { act(what); continue; }
    if (what === 'build' || what === 'again' || what === 'yes' || what === 'shuffle' || what === 'flag') { if (!menu.open) play(what); continue; }
    if (menu.open) { (collection.open ? collection : menu).press(what); continue; }
    if (what === 'start') { if (game.mode === 'edit') game.mode = 'play'; else openMenu(); }
  }
  for (const h of holds) h.look();
};

start.open();
canvas.focus();
askGamepads();

// For trying things in the browser console, and for tests
Object.assign(window, {
  game, flow, title, build, stock, encounters,
  everybody: () => roster.everybody(), nobody: () => roster.nobody(),
});
