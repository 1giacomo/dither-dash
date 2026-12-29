import { capElement } from '../design/caps';
import { ditherRamp } from '../design/dither';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import type { CharacterDef, MapDef } from '../core/types';
import type { CharacterSelect } from '../characters/select';
import type { PadPress } from '../motion/gamepad';
import { capsFor, CONTROLS, padCap, type ControlName } from './controls';
import { nextTo } from './focus';
import { MenuScene } from './menu-scene';
import { MODES, type ModeId } from './modes';

export interface MenuOptions {
  /** Everybody who can be chosen, and how many there are in all. */
  people(): { mine: readonly CharacterDef[]; all: number };
  character(): CharacterDef;
  characters(root: HTMLElement, onPick: (c: CharacterDef) => void): CharacterSelect;
  maps(root: HTMLElement, onPick: (map: MapDef) => void, onLook: (name: string) => void): { destroy(): void };
  /** The world to stand in. */
  map(): MapDef;
  /** What is being played. stays: it goes on right where it was left. null = nothing yet. */
  current(): { id: ModeId; stays: boolean } | null;
  /** Start this one, or go on with it. */
  onMode(id: ModeId): void;
  onDebug(): void;
  /** Back to the game, if there is one. */
  onClose(): void;
}

/** The board is drawn in level pixels too. This many of them fit into the window. */
const ACROSS = 426, DOWN = 236;
/** Room below the board for whoever stands there, in pixels of the scene. */
const STAND = 44;

/**
 * Who, where and what: a board in front of a real world, with whoever is chosen
 * standing below it. Opens with Esc or Start, and the game waits behind it.
 */
export class Menu {
  private box: HTMLElement;
  private scene: MenuScene;
  private who: CharacterSelect | null = null;
  private where: { destroy(): void } | null = null;
  private pad: string | null = null;
  private time = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private coarse = matchMedia('(pointer: coarse)');
  open = false;

  constructor(private root: HTMLElement, private options: MenuOptions) {
    root.innerHTML = `
      <div class="menu" role="dialog" aria-modal="true" aria-label="Menu" hidden>
        <canvas class="scene" aria-hidden="true"></canvas>
        <div class="board">
          <header>
            <h1></h1>
            <div class="aside">
              <button class="button" data-do="controls" aria-expanded="false">Controls</button>
              <button class="button" data-do="debug">Debug mode</button>
            </div>
          </header>
          <div data-page="choose">
            <section aria-label="Who?">
              <h2 data-words="who"></h2>
              <div class="who">
                <button class="step" data-do="before" tabindex="-1" aria-label="Character before"></button>
                <div data-slot="characters"></div>
                <button class="step" data-do="after" tabindex="-1" aria-label="Next character"></button>
              </div>
            </section>
            <section aria-label="Where?"><h2 data-words="where"></h2><div data-slot="maps"></div></section>
            <section aria-label="What?"><h2 data-words="what"></h2><div class="modes"></div></section>
          </div>
          <dl class="keys" data-page="controls" hidden></dl>
        </div>
      </div>`;
    this.box = root.querySelector('.menu')!;
    this.scene = new MenuScene(root.querySelector('.scene')!, options.map(), options.character());
    logo(root.querySelector('h1')!);
    words(this.part('[data-words=what]'), [['What?', COLOR.dim]]);
    this.button('controls').onclick = () => this.page(this.button('controls').ariaExpanded !== 'true');
    this.button('debug').onclick = () => { this.hide(); options.onDebug(); };
    this.button('before').onclick = () => this.step(-1);
    this.button('after').onclick = () => this.step(1);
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
    this.steps();
  }
  /** What chooses the character, on both sides of the row. `pressed`: the one that was just used. */
  private steps(pressed = 0): void {
    const names = this.pad !== null ? [padCap('l2', this.pad), padCap('r2', this.pad)] : this.coarse.matches ? ['←', '→'] : ['Q', 'E'];
    [-1, 1].forEach((by, i) => this.button(by < 0 ? 'before' : 'after').replaceChildren(capElement(names[i]!, by === pressed)));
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
  }

  private key(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const way = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[e.key];
    if (way) { e.preventDefault(); this.press(way); return; }
    const pick = this.options.people().mine[Number(e.key) - 1];
    if (pick) this.who?.pick(pick.id);
    if (e.code === 'KeyQ') this.step(-1);
    if (e.code === 'KeyE') this.step(1);
  }

  /** What a gamepad does in here. */
  press(what: PadPress): void {
    if (what === 'l2' || what === 'r2') { this.step(what === 'l2' ? -1 : 1); return; }
    if (what === 'start') { this.main.click(); return; }
    if (what === 'back') { this.back(); return; }
    const now = document.activeElement as HTMLElement | null, inside = !!now && this.box.contains(now);
    if (what === 'ok') { if (inside) now.click(); else this.focus(this.main); return; }
    if (what === 'select' || what === 'l3' || what === 'r3') return;
    if (!inside) { this.focus(this.main); return; }
    // along the characters, moving is choosing
    if (now.role === 'radio' && (what === 'left' || what === 'right')) { this.who?.step(what === 'left' ? -1 : 1); return; }
    const all = [...this.box.querySelectorAll<HTMLButtonElement>('button')].filter(b => b !== now && b.tabIndex >= 0 && !b.disabled && b.getClientRects().length);
    const box = (el: HTMLElement) => { const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, w: width, h: height }; };
    const next = all[nextTo(what, box(now), all.map(box))];
    if (next) this.focus(next);
  }
  /** One step back: out of the controls, else out of the menu. */
  back(): void {
    if (this.part('[data-page=choose]').hidden) { this.page(false); this.focus(this.button('controls')); } else this.options.onClose();
  }
  /** Without a key press, browsers do not show by themselves where the focus is. */
  private focus(el: HTMLElement): void { el.focus({ focusVisible: true } as FocusOptions); }
  /** What Start does: the golden button. */
  private get main(): HTMLButtonElement { return this.root.querySelector('.modes .primary')!; }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.box.hidden = false;
    this.page(false);
    this.fit();
    const { options, scene } = this;
    scene.map = options.map(); scene.character = options.character();
    this.part('.modes').replaceChildren(...MODES.map(mode => {
      const el = document.createElement('button');
      el.dataset.mode = mode.id;
      el.title = mode.text;
      el.disabled = !!mode.soon;
      el.onclick = () => { this.hide(); options.onMode(mode.id); };
      return el;
    }));
    this.what();
    this.who = options.characters(this.part('[data-slot=characters]'), c => { scene.pick(c, this.time); this.name(c); });
    this.name(options.character());
    this.where = options.maps(this.part('[data-slot=maps]'), map => { scene.map = map; this.what(); },
      name => words(this.part('[data-words=where]'), [['Where?', COLOR.dim], [name, COLOR.gold]]));
    this.main.focus();
    let last = performance.now();
    const frame = (now: number) => {
      if (!this.open) return;
      requestAnimationFrame(frame);
      this.time += Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      scene.draw({ time: this.time, calm: this.calm.matches });
    };
    requestAnimationFrame(frame);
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
    if (c !== this.scene.character) this.scene.pick(c, this.time);
    this.who?.update(c.id);
    this.name(c);
  }

  /** The ways to play. Gold is what goes on, or what to begin with. */
  private what(): void {
    const now = this.options.current();
    for (const mode of MODES) {
      const el = this.part(`[data-mode=${mode.id}]`), main = mode.id === (now?.id ?? MODES[0]!.id);
      el.className = main ? 'button primary' : 'button';
      el.textContent = main && now?.stays ? 'Keep playing' : mode.name;
      const more = mode.soon ? 'later' : main && now?.stays ? mode.name : '';
      if (more) { const small = document.createElement('small'); small.textContent = more; el.append(' ', small); }
    }
  }
  private name(c: CharacterDef): void {
    const { mine, all } = this.options.people();
    words(this.part('[data-words=who]'), [['Who?', COLOR.dim], [c.name, COLOR.gold], ...(mine.length < all ? [[`${mine.length}/${all}`, COLOR.dim] as const] : [])],
      mine.length < all ? `Who? ${c.name}. You have ${mine.length} of ${all}.` : undefined);
  }
  private fit(): void {
    if (!this.open) return;
    const { clientWidth: w, clientHeight: h } = document.documentElement;
    const u = Math.max(2, Math.floor(Math.min(w / ACROSS, h / DOWN) * devicePixelRatio) / devicePixelRatio);
    this.scene.resize(w, h);
    this.box.style.setProperty('--u', `${u}px`);
    this.box.style.setProperty('--stand', `${Math.round(STAND * this.scene.scale)}px`);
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

/** The name as a small sunset: pixel letters filled with the dithered palette. */
function logo(el: HTMLElement): void {
  const scale = 6;
  words(el, [['Dither Dash', COLOR.gold]]);
  const canvas = el.querySelector('canvas')!, g = canvas.getContext('2d')!;
  canvas.width = textWidth('Dither Dash', scale); canvas.height = 5 * scale;
  canvas.style.setProperty('--w', String(canvas.width));
  drawText(g, 'Dither Dash', 0, 0, COLOR.gold, scale);
  g.globalCompositeOperation = 'source-atop';
  ditherRamp(g, { x: 0, y: 0, w: canvas.width, h: canvas.height }, [COLOR.gold, COLOR.gold, COLOR.orange, COLOR.red]);
}
