import { STEP, TILE } from '../core/constants';
import type { PieceRole, View } from '../core/types';
import { T, type Theme } from '../design/theme';
import { mapById, MAPS, worldOf } from '../maps';
import { PIECES, hasPiece, pieceDef } from '../pieces';
import { concerns, reachesOut, sentence } from './check';
import { limits, pieceById, withParam, withSize } from './edit';
import { button, copy, h, slider, tidy, toggle, type Part } from './dom';
import type { Editor, Tab } from './editor';
import { drawColliders } from './overlay';
import { dragOut } from './pointer';
import { deleteSlot, parseLevel, parseSeed, readSlots, saveSlot, writeLevel } from './saves';
import { thumb, THUMB, ticksIn } from './thumb';

const TABS: Record<Tab, string> = { level: 'Level', add: 'Add', piece: 'Piece', test: 'Test', saves: 'Saves' };
const ROLES: Record<PieceRole, string> = { support: 'To stand on', hazard: 'Hazards', gadget: 'Gadgets', power: 'Power-ups' };
const ORIGINS = { generated: 'placed by the game', helper: 'added to make it easier', edited: 'placed or changed by you' };

/** Several parts that are shown together. */
const group = (el: HTMLElement, parts: Part[]): Part => ({ el, sync: () => parts.forEach(p => p.sync()) });

/** After a mouse click the level gets the keys back. With the keyboard, the focus stays. */
function backToLevel(ed: Editor): void {
  if (ed.byMouse) ed.game.canvas.focus({ preventScroll: true });
}

interface Panel {
  el: HTMLElement;
  /** Something is open at the side and needs room. */
  docked(): boolean;
  /** Called with every picture the game draws. */
  frame(view: View): void;
}

export function buildPanel(ed: Editor): Panel {
  const { game } = ed;
  const undo = button('Undo', () => ed.undo(), { title: 'Ctrl or ⌘ + Z' }), redo = button('Redo', () => ed.redo(), { title: 'Shift + Ctrl or ⌘ + Z' });
  const hide = button('Hide', () => { ed.collapsed = true; ed.changed(); show.focus({ preventScroll: true }); }, { title: 'Hide the panel' });
  const show = button('Show panel', () => { ed.collapsed = false; ed.changed(); hide.focus({ preventScroll: true }); }, { class: 'button editor-show' });
  const shuffle = button('Shuffle', () => ed.shuffle(), { class: 'button primary', title: 'New seed, same map' });
  const play = button('Play from here', () => { game.mode = 'play'; }, { title: 'Tab' });
  const tabs = Object.entries(TABS).map(([tab, name]) => toggle(name, () => ed.tab === tab, () => ed.open(tab as Tab)));
  const pages: Record<Tab, Part> = { level: levelPage(ed), add: addPage(ed), piece: piecePage(ed), test: testPage(ed), saves: savesPage(ed) };
  const body = h('div', { class: 'body' }, ...Object.values(pages).map(p => p.el));
  const warning = h('p', { class: 'hint error' }), status = h('p', { class: 'hint', role: 'status' });

  const el = h('aside', { class: 'editor panel', 'aria-label': 'Debug mode' },
    h('div', { class: 'row' }, undo, redo, hide),
    h('div', { class: 'row' }, shuffle, play),
    h('div', { class: 'tabs', role: 'group', 'aria-label': 'Sections' }, ...tabs.map(t => t.el)),
    body, h('div', { class: 'foot' }, warning, status));

  // while playing, only what is needed to look closely
  const readout = playerReadout(ed), pause = pauseButton(ed);
  const watch = h('aside', { class: 'editor-watch panel', 'aria-label': 'Debug mode while playing' }, readout.el,
    h('div', { class: 'row' }, pause.el, button('Step', () => ed.step()), button('Edit', () => { game.mode = 'edit'; }, { title: 'Tab' })));
  // clicking here must not take the keys away from the game
  watch.addEventListener('pointerdown', e => e.preventDefault());
  watch.addEventListener('mousedown', e => e.preventDefault());

  let opened: Tab | null = null;
  function sync(): void {
    const editing = game.mode === 'edit';
    el.hidden = !editing || ed.collapsed;
    show.hidden = !editing || !ed.collapsed;
    watch.hidden = editing || !(ed.watchPlay || ed.bent);
    if (!watch.hidden) pause.sync();
    if (el.hidden) return;
    undo.disabled = !ed.history.canUndo;
    redo.disabled = !ed.history.canRedo;
    el.setAttribute('aria-busy', String(ed.working));
    tabs.forEach(t => t.sync());
    for (const [tab, page] of Object.entries(pages)) page.el.hidden = tab !== ed.tab;
    if (opened !== ed.tab) { opened = ed.tab; body.scrollTop = 0; }
    pages[ed.tab].sync();
    const [problem] = ed.problems, more = ed.problems.length - 1;
    warning.hidden = !problem;
    if (problem) {
      warning.textContent = `${sentence(ed.level, problem)}${more ? `, and ${more} more to look at` : ''}.`;
    }
    status.hidden = !ed.message.text;
    status.className = ed.message.bad ? 'hint error' : 'hint';
    if (status.textContent !== ed.message.text) status.textContent = ed.message.text;
  }
  ed.onChange(sync);
  sync();

  let last = 0, wait = 0;
  return {
    el: h('div', {}, el, show, watch),
    docked: () => !el.hidden || !watch.hidden,
    frame(view) {
      const passed = view.time - last;
      last = view.time;
      if (ed.tab === 'add' && !el.hidden) (pages.add as AddPage).frame(view, passed);
      if ((wait -= passed) > 0) return;
      wait = 0.1;
      if (!watch.hidden) readout.sync();
      if (!el.hidden && ed.tab === 'test') (pages.test as TestPage).frame();
    },
  };
}

// ── Level ─────────────────────────────────────────────────────────────────

function levelPage(ed: Editor): Part {
  const map = h('select', { class: 'select', id: 'editor-map', onchange: () => { ed.build({ mapId: map.value }); backToLevel(ed); } },
    ...MAPS.map(m => h('option', { value: m.id }, m.name)));
  const difficulty = slider({
    label: 'Difficulty', min: 0, max: 100, step: 1, read: () => ed.level.difficulty * 100, format: v => `${Math.round(v)}%`,
    done: v => ed.build({ difficulty: v / 100 }),
  });
  const setSeed = () => {
    const n = parseSeed(seed.value);
    if (n === null) { ed.say('A seed is a whole number from 0 to 4294967295.', true); return; }
    if (n !== ed.level.seed) ed.build({ seed: n });
  };
  const seed = h('input', { class: 'input', id: 'editor-seed', inputMode: 'numeric', autocomplete: 'off', spellcheck: false, onchange: setSeed });
  const copySeed = button('Copy', async () => {
    if (await copy(String(ed.level.seed))) ed.say('Copied the seed.');
    else { seed.value = String(ed.level.seed); seed.select(); ed.say('The browser blocked copying. The seed is selected, so you can copy it yourself.'); }
  }, { 'aria-label': 'Copy the seed' });
  const clear = button('Clear pieces', () => ed.clear());
  return {
    el: h('section', {},
      h('h2', {}, 'Scenario'),
      h('label', { class: 'above', htmlFor: 'editor-map' }, 'Map'), map,
      button('New map', () => ed.otherMap(), { title: 'Another map with a new seed' }),
      difficulty.el,
      h('label', { class: 'above', htmlFor: 'editor-seed' }, 'Seed'), h('div', { class: 'row' }, seed, copySeed),
      h('p', { class: 'hint' }, 'The same map, difficulty and seed always build the same level.'),
      h('h2', {}, 'Change this level'),
      h('div', { class: 'row' }, button('Easier', () => ed.evolve('easier')), button('Harder', () => ed.evolve('harder'))),
      clear),
    sync() {
      map.value = worldOf(ed.level.mapId);
      difficulty.sync();
      if (document.activeElement !== seed || !ed.message.bad) seed.value = String(ed.level.seed);
      clear.disabled = !ed.level.pieces.length;
    },
  };
}

// ── Add ───────────────────────────────────────────────────────────────────

interface AddPage extends Part { frame(view: View, passed: number): void }

function addPage(ed: Editor): AddPage {
  const cards = PIECES.map(def => {
    const picture = thumb(def, THUMB.w, THUMB.h);
    const el = h('button', { class: 'button card', type: 'button', onclick: (e: MouseEvent) => {
      if (!e.detail) ed.addSomewhere(def.type); // Enter or Space
      else ed.startAdding(ed.adding === def.type ? null : def.type);
    } }, picture.canvas, h('span', {}, def.name));
    dragOut(ed, el, def.type);
    return { def, el, picture };
  });
  const groups = (Object.keys(ROLES) as PieceRole[]).map(role => ({ role, mine: cards.filter(c => c.def.role === role) })).filter(g => g.mine.length);
  let drawn: Theme | null = null;
  return {
    el: h('section', {},
      h('p', { class: 'hint' }, 'Click a piece, then click in the level. Or drag it in. Hold Shift to place several.'),
      ...groups.flatMap(g => [h('h2', {}, ROLES[g.role]), h('div', { class: 'cards' }, ...g.mine.map(c => c.el))])),
    sync() { for (const c of cards) c.el.setAttribute('aria-pressed', String(ed.adding === c.def.type)); },
    frame(view, passed) {
      // called right after the level was drawn, so T is its theme
      if (view.calm && drawn === T) return;
      drawn = T;
      for (const c of cards) c.picture.draw(view, view.calm ? 0 : ticksIn(passed));
    },
  };
}

// ── Piece ─────────────────────────────────────────────────────────────────

/** Built again for every kind of selection, and kept up to date in between. */
function piecePage(ed: Editor): Part {
  const el = h('section');
  let shown = '', parts: Part[] = [];
  const keys = h('details', {}, h('summary', {}, 'Keyboard'), h('dl', { class: 'keys' }, ...[
    ['Arrows', 'Move'], ['Q E', 'Turn'], ['D', 'Duplicate'], ['Delete', 'Delete'], ['Ctrl or ⌘ Z', 'Undo'], ['Shift Ctrl or ⌘ Z', 'Redo'],
    ['Esc', 'Deselect'], ['Shift Tab', 'Into the panel'], ['Tab', 'Play'],
  ].flatMap(([key, does]) => [h('dt', {}, key), h('dd', {}, does)])));

  return {
    el,
    sync() {
      const { piece, selection, level } = ed;
      const key = piece ? `${piece.id} ${piece.type} ${piece.rot % 2}` : String(selection ?? JSON.stringify([level.pieces, ed.problems]));
      if (key !== shown) {
        shown = key;
        const next = piece ? pieceControls(ed, piece.id) : selection ? markerText(selection as string) : pieceList(ed);
        parts = next.parts;
        el.replaceChildren(...next.nodes, keys);
      }
      parts.forEach(p => p.sync());
    },
  };
}

const markerText = (which: string) => ({
  parts: [], nodes: [h('h2', {}, which === 'start' ? 'Start' : 'Goal'), h('p', { class: 'hint' }, 'Drag it, or use the arrow keys. It jumps to the closest spot with ground.')],
});

/** Nothing is selected: everything there is to select. */
function pieceList(ed: Editor) {
  const row = (text: string, what: number | 'start' | 'goal') => button(`${ed.problems.some(p => concerns(p, what)) ? '! ' : ''}${text}`, () => ed.select(what), {
    onpointerenter: () => { ed.hover = what; }, onpointerleave: () => { ed.hover = null; },
  });
  return {
    parts: [] as Part[],
    nodes: [
      h('h2', {}, 'Nothing selected'), h('p', { class: 'hint' }, 'Click something in the level, or pick it here.'),
      h('div', { class: 'list' }, row('Start', 'start'), row('Goal', 'goal'), ...ed.level.pieces.map(p => row(`${pieceDef(p.type).name}, column ${p.col}, row ${p.row}`, p.id))),
    ],
  };
}

function pieceControls(ed: Editor, id: number) {
  const piece = () => pieceById(ed.level, id)!, { type, rot } = piece(), def = pieceDef(type), { min, max } = limits(def, rot);
  const parts: Part[] = [], nodes: Node[] = [];
  const done = () => ed.settle();

  const where = h('p', { class: 'hint' }), wrong = h('p', { class: 'hint error' });
  parts.push({ el: where, sync() {
    const p = piece(), found = ed.problems.filter(x => concerns(x, id));
    where.textContent = `Column ${p.col}, row ${p.row}, ${ORIGINS[p.origin]}. Danger ${Math.round(def.danger * 100)}%.${reachesOut(p) ? ' It reaches past the border.' : ''}`;
    wrong.hidden = !found.length;
    wrong.textContent = found.map(x => `${sentence(ed.level, x, id, 'This piece')}.`).join(' ');
  } });
  nodes.push(h('h2', {}, def.name), where, wrong);

  for (const spec of def.params ?? []) {
    parts.push(slider({
      ...spec, read: () => piece().params[spec.key] ?? spec.default, format: v => `${tidy(v)}${spec.unit ? ` ${spec.unit}` : ''}`,
      input: v => ed.edit(withParam(ed.level, id, spec.key, v), `param ${spec.key}`), done,
    }));
    nodes.push(parts.at(-1)!.el);
  }
  for (const [key, label] of [['cols', 'Width'], ['rows', 'Height']] as const) if (max[key] > min[key]) {
    parts.push(slider({
      label, min: min[key], max: max[key], step: 1, read: () => piece()[key], format: v => `${v} ${v === 1 ? 'tile' : 'tiles'}`,
      input: v => ed.edit(withSize(ed.level, id, { [key]: v }), key), done,
    }));
    nodes.push(parts.at(-1)!.el);
  }
  if ((def.rotations?.length ?? 1) > 1) {
    const angle = h('output');
    parts.push({ el: angle, sync: () => { angle.textContent = `${piece().rot * 90}°`; } });
    nodes.push(h('div', { class: 'field' }, h('span', {}, 'Rotation'), angle),
      h('div', { class: 'row' }, button('Turn left', () => ed.rotate(-1), { title: 'Q' }), button('Turn right', () => ed.rotate(1), { title: 'E' })));
  }

  const same = PIECES.filter(d => d.role === def.role);
  const swap = h('select', { class: 'select', id: 'editor-swap', onchange: () => { ed.swap(swap.value); backToLevel(ed); } }, ...same.map(d => h('option', { value: d.type }, d.name)));
  swap.disabled = same.length < 2;
  parts.push({ el: swap, sync: () => { swap.value = piece().type; } });
  nodes.push(h('label', { class: 'above', htmlFor: 'editor-swap' }, 'Swap for another'), swap,
    h('div', { class: 'row end' }, button('Duplicate', () => ed.duplicate(), { title: 'D' }), button('Delete', () => ed.remove(), { title: 'Delete' })));
  return { parts, nodes };
}

// ── Test ──────────────────────────────────────────────────────────────────

const pauseButton = (ed: Editor): Part => toggle('Pause', () => ed.game.paused, on => { ed.held = ed.game.paused = on; ed.changed(); });

function playerReadout(ed: Editor): Part {
  const cells = { Player: h('dd'), Position: h('dd'), Tile: h('dd'), Speed: h('dd'), Grounded: h('dd'), Time: h('dd') };
  return {
    el: h('dl', { class: 'readout' }, ...Object.entries(cells).flatMap(([name, dd]) => [h('dt', {}, name), dd])),
    sync() {
      const { world } = ed.game, run = ed.runner, p = run ?? world.player, ground = pieceById(ed.level, p.groundPiece);
      const set = (dd: HTMLElement, text: string) => { if (dd.textContent !== text) dd.textContent = text; };
      set(cells.Player, run ? 'the solver’s run' : p.dead ? 'dead' : p.finished ? 'at the goal' : 'you');
      set(cells.Position, `${p.x.toFixed(1)}, ${p.y.toFixed(1)} px`);
      set(cells.Tile, `${Math.floor((p.x + 5) / TILE)}, ${Math.floor((p.y + 13) / TILE)}`);
      set(cells.Speed, `${Math.round(p.vx)}, ${Math.round(p.vy)} px/s`);
      set(cells.Grounded, !p.grounded ? 'no' : ground && hasPiece(ground.type) ? pieceDef(ground.type).name : 'yes');
      set(cells.Time, `${(world.tick * STEP).toFixed(2)} s, tick ${world.tick}`);
    },
  };
}

interface TestPage extends Part { frame(): void }

function testPage(ed: Editor): TestPage {
  const { game } = ed, pause = pauseButton(ed), readout = playerReadout(ed);
  const speed = slider({ label: 'Speed', min: 0.1, max: 2, step: 0.05, read: () => game.speed, format: v => `${tidy(v)}×`, input: v => { game.speed = v; } });
  const god = toggle('Hazards don’t kill', () => game.god, on => { game.god = on; ed.changed(); });
  const colliders = toggle('Show colliders', () => ed.showColliders, on => { ed.showColliders = on; ed.changed(); });
  const route = toggle('Show path', () => ed.showRoute, on => { ed.showRoute = on; ed.changed(); });
  const watch = toggle('Keep numbers while playing', () => ed.watchPlay, on => { ed.watchPlay = on; ed.changed(); });
  const legend = h('div', { class: 'legend' }, ...([['solid', 'Solid'], ['oneway', 'Only from above'], ['hazard', 'Deadly']] as const).map(([kind, name]) => {
    const c = h('canvas', { width: 24, height: 12 });
    drawColliders(c.getContext('2d')!, [{ kind, x: 1, y: 1, w: 22, h: 10, part: 0, vx: 0, vy: 0 }]);
    return h('p', { class: 'hint' }, c, name);
  }));
  const result = h('p', { class: 'hint' }), again = button('Watch again', () => ed.watchRun());
  const check = button('Check if it can be beaten', () => ed.check());
  const parts = [pause, speed, god, colliders, route, watch];
  return {
    ...group(h('section', {},
      h('h2', {}, 'Time'), h('div', { class: 'row' }, pause.el, button('Step one tick', () => ed.step())), speed.el,
      h('h2', {}, 'Can it be beaten?'), check, result, h('div', { class: 'row' }, route.el, again),
      h('h2', {}, 'Look closer'), colliders.el, legend, god.el, watch.el,
      h('h2', {}, 'Player'), readout.el), parts),
    sync() {
      parts.forEach(p => p.sync());
      readout.sync();
      legend.hidden = !ed.showColliders;
      check.disabled = ed.working;
      result.textContent = ed.solution?.text ?? 'Not checked since the last change.';
      result.className = ed.solution && !ed.solution.solved ? 'hint error' : 'hint';
      route.el.parentElement!.hidden = !ed.solution?.path.length && !ed.solution?.run.length;
      again.hidden = !ed.solution?.run.length;
    },
    frame() { readout.sync(); pause.sync(); },
  };
}

// ── Saves ─────────────────────────────────────────────────────────────────

/** localStorage can be switched off, and then even looking at it fails. */
const nowhere = { getItem: () => null, setItem() { throw new Error('No storage'); } };
const store = (): Pick<Storage, 'getItem' | 'setItem'> => { try { return localStorage; } catch { return nowhere; } };

function savesPage(ed: Editor): Part {
  const name = h('input', { class: 'input', id: 'editor-name', maxLength: 40, autocomplete: 'off', placeholder: 'My level' });
  const list = h('div', { class: 'saved' }), sure = { name: '' };
  const save = (e: Event) => {
    e.preventDefault();
    const clean = name.value.trim(), old = readSlots(store()).slots.some(s => s.name === clean), error = saveSlot(store(), clean, ed.level);
    if (!error) name.value = '';
    draw();
    ed.say(error ?? (old ? `Saved. The old "${clean}" was replaced.` : `Saved as "${clean}".`), !!error);
  };
  function draw(): void {
    const { slots, unreadable } = readSlots(store());
    list.replaceChildren(
      ...slots.map(slot => h('div', { class: 'slot' },
        h('p', {}, slot.name), h('p', { class: 'hint' }, `${mapById(slot.level.mapId).name}, ${slot.level.pieces.length} pieces`),
        h('div', { class: 'row' },
          button('Load', () => { if (ed.edit(slot.level)) { ed.select(null); ed.say(`Loaded "${slot.name}". Undo brings back the level before.`); } }, { 'aria-label': `Load ${slot.name}` }),
          button(sure.name === slot.name ? 'Yes, delete' : 'Delete', () => {
            // there is no undo for this, so ask once
            if (sure.name !== slot.name) {
              sure.name = slot.name;
              redraw();
              setTimeout(() => { if (sure.name === slot.name) { sure.name = ''; redraw(); } }, 4000);
              return;
            }
            sure.name = '';
            const error = deleteSlot(store(), slot.name);
            redraw();
            ed.say(error ?? `Deleted "${slot.name}".`, !!error);
          }, { 'aria-label': sure.name === slot.name ? `Yes, delete ${slot.name}` : `Delete ${slot.name}` })))),
      ...(slots.length ? [] : [h('p', { class: 'hint' }, 'Nothing saved yet. Levels are kept in this browser.')]),
      ...(unreadable ? [h('p', { class: 'hint' }, `${unreadable} more can't be opened in this version: the maps have changed since.`)] : []));
  }
  /** Keeps the focus where it was, for people without a mouse. */
  function redraw(): void {
    const at = [...list.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    draw();
    if (at >= 0) (list.querySelectorAll('button')[at] ?? name).focus({ preventScroll: true });
  }
  draw();

  const text = h('textarea', { class: 'input', id: 'editor-json', rows: 5, spellcheck: false });
  const copyLevel = button('Copy level', async () => {
    const json = writeLevel(ed.level);
    if (await copy(json)) { ed.say('Copied the level. Paste it anywhere to keep or share it.'); return; }
    text.value = json;
    text.select();
    ed.say('The browser blocked copying. The level is selected in the box below, so you can copy it yourself.');
  });
  const load = () => {
    const read = parseLevel(text.value);
    if ('error' in read) { ed.say(read.error, true); return; }
    if (!ed.edit(read.level)) return;
    text.value = '';
    ed.select(null);
    ed.say(`Loaded the level.${read.fixed ? ` ${read.fixed} ${read.fixed === 1 ? 'value was' : 'values were'} missing or out of range and got fixed.` : ''}`);
  };
  return {
    el: h('section', {},
      h('h2', {}, 'In this browser'),
      h('form', { onsubmit: save }, h('label', { class: 'above', htmlFor: 'editor-name' }, 'Name'), h('div', { class: 'row' }, name, h('button', { class: 'button', type: 'submit' }, 'Save'))),
      list,
      h('h2', {}, 'As text'), copyLevel,
      h('label', { class: 'above', htmlFor: 'editor-json' }, 'Paste a level here'), text, button('Load it', load)),
    sync() {},
  };
}
