import { capElement } from '../design/caps';
import { ditherPattern } from '../design/dither';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import type { CharacterDef } from '../core/types';
import type { CharacterSelect } from '../characters/select';
import type { MapSelect } from '../maps/select';
import { WIDTH } from '../core/constants';
import type { PadPress } from '../motion/gamepad';
import { capsFor, CONTROLS, padCap, type ControlName } from './controls';
import { menuSizes } from './menu-fit';
import { MODES, type ModeId } from './modes';

export interface MenuOptions {
  /** The game's picture. It stays in view behind the menu. */
  game: HTMLCanvasElement;
  /** Everybody who can be chosen, and how many there are in all. */
  people(): { mine: readonly CharacterDef[]; all: number };
  character(): CharacterDef;
  characters(root: HTMLElement, onPick: (c: CharacterDef) => void): CharacterSelect;
  maps(root: HTMLElement, on: { pick(): void; go(): void }): MapSelect;
  /** The chosen world is not the one behind the menu. */
  elsewhere(): boolean;
  /** Leave this level for the chosen world. */
  onGo(): void;
  /** What is being played. null = nothing yet. */
  current(): ModeId | null;
  /** Start this one. If it is being played, it goes on right where it was left. */
  onMode(id: ModeId): void;
  onDebug(): void;
  /** Back to where the menu was opened. */
  onClose(): void;
}

/** How much of the game the menu covers with darkness. */
const VEIL = 0.78;

/**
 * The pause menu. The game stands still behind it, under a dithered veil, and
 * goes on at the very same spot. Three rows: characters, worlds, ways to play.
 * Up and down goes from row to row, left and right moves the row.
 */
export class Menu {
  private box: HTMLElement;
  private who: CharacterSelect | null = null;
  private where: MapSelect | null = null;
  private pad: string | null = null;
  private coarse = matchMedia('(pointer: coarse)');
  open = false;

  constructor(private root: HTMLElement, private options: MenuOptions) {
    const leaf = (row: string, before: string, after: string) => `
      <div class="leaf">
        <button class="step" data-do="${row}-before" tabindex="-1" aria-label="${before}"></button>
        <h2 data-words="${row}"></h2>
        <button class="step" data-do="${row}-after" tabindex="-1" aria-label="${after}"></button>
      </div>`;
    root.innerHTML = `
      <div class="menu" role="dialog" aria-modal="true" aria-label="Menu" hidden>
        <header>
          <h1 data-words="title"></h1>
          <button class="button" data-do="controls" aria-expanded="false">Controls</button>
          <button class="button" data-do="debug">Debug mode</button>
        </header>
        <div class="rows" data-page="choose">
          <section aria-label="Character"><div data-slot="characters"></div>${leaf('who', 'Character before', 'Next character')}</section>
          <section aria-label="World">
            <div class="world"><div data-slot="maps"></div><button class="button" data-do="go" tabindex="-1" hidden></button></div>
            ${leaf('where', 'World before', 'Next world')}
          </section>
          <section class="modes" aria-label="Ways to play"></section>
        </div>
        <dl class="keys" data-page="controls" hidden></dl>
      </div>`;
    this.box = root.querySelector('.menu')!;
    this.button('controls').onclick = () => this.page(this.button('controls').ariaExpanded !== 'true');
    this.button('debug').onclick = () => { this.hide(); options.onDebug(); };
    this.button('go').onclick = () => this.go();
    for (const by of [-1, 1] as const) {
      const end = by < 0 ? 'before' : 'after';
      this.button(`who-${end}`).onclick = () => this.step(by);
      this.button(`where-${end}`).onclick = () => this.where?.step(by);
    }
    this.box.addEventListener('keydown', e => this.key(e));
    addEventListener('resize', () => this.fit());
    this.help(null);
  }
  private part(selector: string): HTMLElement { return this.root.querySelector(selector)!; }
  private button(name: string): HTMLButtonElement { return this.root.querySelector(`[data-do=${name}]`)!; }

  /** Shows the keys, or the buttons of the gamepad with this name. */
  help(pad: string | null): void {
    this.pad = pad;
    this.part('.keys').replaceChildren(...(Object.keys(CONTROLS) as ControlName[]).flatMap(name => {
      const caps = capsFor(name, pad);
      if (!caps.length) return [];
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.append(...caps.map(cap => capElement(cap))); dd.textContent = CONTROLS[name].does;
      row.append(dt, dd);
      return [row];
    }));
    const press = pad !== null ? [capElement(padCap('bottom', pad)), ' '] : this.coarse.matches ? [] : [capElement('Enter'), ' '];
    this.button('go').replaceChildren(...press, 'Play here');
    this.steps();
  }
  /** What moves the characters and the worlds, on both sides of their names. `pressed`: the one that was just used. */
  private steps(pressed = 0): void {
    const names = this.pad !== null ? [padCap('l2', this.pad), padCap('r2', this.pad)] : this.coarse.matches ? ['←', '→'] : ['Q', 'E'];
    [-1, 1].forEach((by, i) => {
      const end = by < 0 ? 'before' : 'after';
      this.button(`who-${end}`).replaceChildren(capElement(names[i]!, by === pressed));
      this.button(`where-${end}`).replaceChildren(capElement(by < 0 ? '←' : '→'));
    });
  }

  /** The character before or after this one, wherever the focus is. */
  step(by: 1 | -1): void {
    this.who?.step(by);
    this.steps(by);
    setTimeout(() => this.steps(), 130);
  }
  /** Shows what the keys do instead of what there is to choose. */
  private page(controls: boolean): void {
    this.button('controls').ariaExpanded = String(controls);
    this.part('[data-page=choose]').hidden = controls;
    this.part('[data-page=controls]').hidden = !controls;
    this.fit();
  }

  private key(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const way = ({ ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' } as const)[e.code];
    if (way) { e.preventDefault(); this.press(way); return; }
    const pick = this.options.people().mine[Number(e.key) - 1];
    if (pick) this.who?.pick(pick.id);
    if (e.code === 'KeyQ') this.step(-1);
    if (e.code === 'KeyE') this.step(1);
  }

  /** What a gamepad does in here. */
  press(what: PadPress): void {
    if (what === 'l2' || what === 'r2') { this.step(what === 'l2' ? -1 : 1); return; }
    if (what === 'start') { this.options.onClose(); return; }
    if (what === 'back') { this.back(); return; }
    const now = document.activeElement as HTMLElement | null, inside = !!now && this.box.contains(now);
    if (what === 'ok') { if (inside) now.click(); else this.focus(this.main); return; }
    if (what !== 'left' && what !== 'right' && what !== 'up' && what !== 'down') return;
    if (!inside) { this.focus(this.main); return; }
    const by = what === 'left' || what === 'up' ? -1 : 1, rows = this.rows(), at = Math.max(0, rows.findIndex(row => row.box.contains(now)));
    if (what === 'up' || what === 'down') { const to = rows[at + by]; if (to) this.focus(to.home); return; }
    const row = rows[at]!;
    if (row.step) { this.focus(row.home); row.step(by); return; }
    const all = [...row.box.querySelectorAll('button')].filter(b => !b.disabled), next = all[all.indexOf(now as HTMLButtonElement) + by];
    if (next) this.focus(next);
  }
  /** What is on the screen from top to bottom: where the focus lands, and what left and right do if they don't move it. */
  private rows(): { box: HTMLElement; home: HTMLElement; step?: (by: 1 | -1) => void }[] {
    const top = { box: this.part('header'), home: this.button('controls') };
    if (this.part('[data-page=choose]').hidden) return [top];
    const chosen = (slot: string) => this.part(`[data-slot=${slot}] [aria-checked=true]`);
    return [
      top,
      { box: this.part('section'), home: chosen('characters'), step: by => this.step(by) },
      { box: this.part('section:nth-of-type(2)'), home: chosen('maps'), step: by => this.where?.step(by) },
      { box: this.part('.modes'), home: this.main },
    ];
  }
  /** One step back: out of the controls, else out of the menu. */
  back(): void {
    if (this.part('[data-page=choose]').hidden) { this.page(false); this.focus(this.button('controls')); } else this.options.onClose();
  }
  /** Without a key press, browsers do not show by themselves where the focus is. */
  private focus(el: HTMLElement): void { el.focus({ focusVisible: true } as FocusOptions); }
  /** The golden button: going on, or beginning. */
  private get main(): HTMLButtonElement { return this.root.querySelector('.modes .primary')!; }
  /** To the world in the middle. When that is where one is already, the game just goes on. */
  private go(): void {
    if (!this.options.elsewhere()) { this.main.click(); return; }
    this.hide();
    this.options.onGo();
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.box.hidden = false;
    const { options } = this, now = options.current();
    words(this.part('[data-words=title]'), [[now ? 'Paused' : 'Menu', COLOR.dim]]);
    this.part('.modes').replaceChildren(...MODES.map(mode => {
      const el = document.createElement('button'), main = mode.id === (now ?? MODES[0]!.id), stays = mode.id === now;
      el.dataset.mode = mode.id;
      el.className = main ? 'button primary' : 'button';
      el.title = mode.text;
      el.disabled = !!mode.soon;
      el.textContent = stays ? 'Keep playing' : mode.name;
      const more = mode.soon ? 'later' : stays ? mode.name : '';
      if (more) { const small = document.createElement('small'); small.textContent = more; el.append(' ', small); }
      el.onclick = () => { this.hide(); options.onMode(mode.id); };
      return el;
    }));
    this.who = options.characters(this.part('[data-slot=characters]'), c => this.name(c));
    this.name(options.character());
    const world = () => {
      words(this.part('[data-words=where]'), [[this.where!.name, COLOR.gold]]);
      this.button('go').hidden = !options.elsewhere();
    };
    this.where = options.maps(this.part('[data-slot=maps]'), { pick: world, go: () => this.go() });
    world();
    this.page(false);
    this.main.focus();
  }
  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.box.hidden = true;
    this.who?.destroy(); this.where?.destroy();
    this.who = this.where = null;
    // otherwise Space would press the button that had the focus instead of jumping
    (document.activeElement as HTMLElement | null)?.blur();
  }
  /** Somebody new can be chosen, or somebody was chosen elsewhere. */
  update(): void {
    if (!this.open) return;
    const c = this.options.character();
    this.who?.update(c.id);
    this.name(c);
  }

  private name(c: CharacterDef): void {
    const { mine, all } = this.options.people(), some = mine.length < all;
    words(this.part('[data-words=who]'), [[c.name, COLOR.gold], ...(some ? [[`${mine.length}/${all}`, COLOR.dim] as const] : [])],
      some ? `${c.name}. You have ${mine.length} of ${all}.` : undefined);
  }
  private fit(): void {
    if (!this.open) return;
    this.veil();
    if (!this.who || !this.where || this.part('[data-page=choose]').hidden) return;
    const { box } = this, slots = ['characters', 'maps'].map(name => this.part(`[data-slot=${name}]`));
    // everything else is as high as it is, and what is left belongs to these two
    for (const slot of slots) slot.style.display = 'none';
    const { paddingTop, paddingBottom } = getComputedStyle(box), used = this.part('.rows').getBoundingClientRect().bottom - this.part('header').getBoundingClientRect().top;
    const room = box.clientHeight - used - parseFloat(paddingTop) - parseFloat(paddingBottom);
    for (const slot of slots) slot.style.display = '';
    const { map, big, small } = menuSizes(box.clientWidth, Math.max(240, room), devicePixelRatio);
    this.where.fit(map);
    // both rows end where the pictures end, so more of the game can be seen beside them
    slots[0]!.style.width = `${slots[1]!.firstElementChild!.clientWidth}px`;
    this.who.fit(big, small);
  }
  /** Darkness in the pixels of the game: most of them night, the rest untouched. */
  private veil(): void {
    const { left, top, width } = this.options.game.getBoundingClientRect(), tile = document.createElement('canvas'), g = tile.getContext('2d')!;
    tile.width = tile.height = 8;
    g.fillStyle = ditherPattern(g, COLOR.night, VEIL);
    g.fillRect(0, 0, 8, 8);
    const { style } = this.box;
    style.backgroundImage = `url(${tile.toDataURL()})`;
    style.backgroundSize = `${(8 * width) / WIDTH}px`;
    style.backgroundPosition = `${left}px ${top}px`;
  }
}

/** Pixel letters on the page: words in their colors, next to each other. Screen readers get the text. */
function words(el: HTMLElement, parts: readonly (readonly [string, string])[], spoken = parts.map(p => p[0]).join(' ')): void {
  const GAP = 6, canvas = document.createElement('canvas'), text = document.createElement('span');
  canvas.width = Math.max(1, parts.reduce((sum, [t]) => sum + textWidth(t) + GAP, -GAP)); canvas.height = 5;
  canvas.style.setProperty('--w', String(canvas.width));
  canvas.setAttribute('aria-hidden', 'true');
  let x = 0;
  for (const [t, color] of parts) { drawText(canvas.getContext('2d')!, t, x, 0, color); x += textWidth(t) + GAP; }
  text.className = 'sr-only';
  text.textContent = spoken;
  el.classList.add('pixel-words');
  el.replaceChildren(canvas, text);
}
