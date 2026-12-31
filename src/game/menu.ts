import { capElement } from '../design/caps';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import type { CharacterDef } from '../core/types';
import type { CharacterSelect } from '../characters/select';
import type { PadPress } from '../motion/gamepad';
import { capsFor, CONTROLS, padCap, type ControlName } from './controls';
import { menuSizes } from './menu-fit';

export interface MenuOptions {
  /** The game stays in view behind the menu, but this much of it lies in the dark. */
  dim(amount: number): void;
  /** Everybody who can be chosen, and how many there are in all. */
  people(): { mine: readonly CharacterDef[]; all: number };
  character(): CharacterDef;
  characters(root: HTMLElement, onPick: (c: CharacterDef) => void): CharacterSelect;
  /** Is there a game behind it already? */
  playing(): boolean;
  /** On with it, right where it was left. Or begin. */
  onPlay(): void;
  /** Everything that was collected, in place of the menu. `covered(false)` brings the menu back. */
  onCollection(): void;
  onDebug(): void;
  /** Back to where the menu was opened. */
  onClose(): void;
}

/** How much of the game the menu covers with darkness. */
const VEIL = 0.78;

/**
 * The pause menu. The game stands still behind it, under a dithered veil, and
 * goes on at the very same spot. One thing is huge: whoever you play as. Left and
 * right changes that, and the golden button goes on. All else is small at the top.
 */
export class Menu {
  private box: HTMLElement;
  private who: CharacterSelect | null = null;
  private pad: string | null = null;
  private coarse = matchMedia('(pointer: coarse)');
  open = false;

  constructor(private root: HTMLElement, private options: MenuOptions) {
    root.innerHTML = `
      <div class="menu" role="dialog" aria-modal="true" aria-label="Menu" hidden>
        <header>
          <h1 data-words="title"></h1>
          <button class="button" data-do="collection">Collection</button>
          <button class="button" data-do="controls" aria-expanded="false">Controls</button>
          <button class="button" data-do="debug">Debug mode</button>
        </header>
        <section data-page="choose" aria-label="Character">
          <div data-slot="characters"></div>
          <div class="leaf">
            <button class="step" data-do="before" tabindex="-1" aria-label="Character before"></button>
            <h2 data-words="who"></h2>
            <button class="step" data-do="after" tabindex="-1" aria-label="Next character"></button>
          </div>
          <button class="button primary" data-do="play"></button>
        </section>
        <dl class="keys" data-page="controls" hidden></dl>
      </div>`;
    this.box = root.querySelector('.menu')!;
    this.button('collection').onclick = () => { this.covered(true); options.onCollection(); };
    this.button('controls').onclick = () => this.page(this.button('controls').ariaExpanded !== 'true');
    this.button('debug').onclick = () => { this.hide(); options.onDebug(); };
    this.button('play').onclick = () => { this.hide(); options.onPlay(); };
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
  /** What changes the character, on both sides of its name. `pressed`: the one that was just used. */
  private steps(pressed = 0): void {
    const names = this.pad !== null ? [padCap('l2', this.pad), padCap('r2', this.pad)] : this.coarse.matches ? ['←', '→'] : ['Q', 'E'];
    this.button('before').replaceChildren(capElement(names[0]!, pressed < 0));
    this.button('after').replaceChildren(capElement(names[1]!, pressed > 0));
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
    const now = document.activeElement as HTMLElement | null, inside = !!now && this.box.contains(now), choosing = !this.part('[data-page=choose]').hidden;
    if (what === 'ok') { if (inside) now.click(); else this.focus(this.home); return; }
    if (what === 'up') this.focus(this.button('collection'));
    if (what === 'down' && choosing) this.focus(this.main);
    if (what !== 'left' && what !== 'right') return;
    const by = what === 'left' ? -1 : 1, top = [...this.part('header').querySelectorAll('button')], at = top.indexOf(now as HTMLButtonElement);
    if (at >= 0) this.focus(top[at + by] ?? top[at]!); else if (choosing) this.step(by);
  }
  /** One step back: out of the controls, else out of the menu. */
  back(): void {
    if (this.part('[data-page=choose]').hidden) { this.page(false); this.focus(this.button('controls')); } else this.options.onClose();
  }
  /** Without a key press, browsers do not show by themselves where the focus is. */
  private focus(el: HTMLElement): void { el.focus({ focusVisible: true } as FocusOptions); }
  /** The golden button: going on, or beginning. */
  private get main(): HTMLButtonElement { return this.button('play'); }
  /** Where the focus belongs when it is nowhere. */
  private get home(): HTMLButtonElement { return this.part('[data-page=choose]').hidden ? this.button('controls') : this.main; }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.options.dim(VEIL);
    this.box.hidden = false;
    const { options } = this, playing = options.playing();
    words(this.part('[data-words=title]'), [[playing ? 'Paused' : 'Menu', COLOR.dim]]);
    this.main.textContent = playing ? 'Keep playing' : 'Play';
    this.who = options.characters(this.part('[data-slot=characters]'), c => this.name(c));
    this.name(options.character());
    this.page(false);
    this.main.focus();
  }
  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.options.dim(0);
    this.box.hidden = true;
    this.who?.destroy();
    this.who = null;
    // otherwise Space would press the button that had the focus instead of jumping
    (document.activeElement as HTMLElement | null)?.blur();
  }
  /** The collection is in front of it, or gone again. */
  covered(on: boolean): void {
    this.box.hidden = on;
    if (on) return;
    this.update();
    this.fit();
    this.focus(this.button('collection'));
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
    if (!this.open || !this.who || this.part('[data-page=choose]').hidden) return;
    const slot = this.part('[data-slot=characters]'), section = this.part('section');
    // the name and the button are as high as they are, and what is left belongs to them
    slot.style.display = 'none';
    const used = this.main.getBoundingClientRect().bottom - this.part('.leaf').getBoundingClientRect().top + 2 * parseFloat(getComputedStyle(section).rowGap);
    const { big, small } = menuSizes(this.box.clientWidth, section.clientHeight - used, devicePixelRatio);
    slot.style.display = '';
    this.who.fit(big, small);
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
