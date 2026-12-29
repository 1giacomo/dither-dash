import { ditherRamp } from '../design/dither';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { labels, type PadPress } from '../motion/gamepad';
import { nextTo } from './focus';

type Mounted = { destroy(): void };
export interface MenuOptions {
  characters(root: HTMLElement): Mounted;
  maps(root: HTMLElement): Mounted;
  onPlay(): void;
  onDebug(): void;
  /** Back to the game, if there is one. */
  onClose(): void;
}

const KEYS_HELP: [string, string][] = [
  ['A D or ← →', 'Move'], ['Space', 'Jump, hold for higher'], ['Shift', 'Run'], ['S or ↓', 'Drop through thin platforms'],
  ['R', 'Start again'], ['N', 'New scenario'], ['F', 'Dance'], ['Tab', 'Debug mode'], ['Esc', 'This menu'],
];
const padHelp = (id: string): [string, string][] => {
  const { jump, run, select, start } = labels(id);
  return [
    ['Stick, D-pad', 'Move'], [jump, 'Jump, hold for higher'], [run, 'Run'], ['Down', 'Drop through thin platforms'],
    [select, 'Start again'], ['R3', 'New scenario'], [start, 'This menu'],
  ];
};

/** The start screen, and the pause screen. */
export class Menu {
  private box: HTMLElement;
  private parts: Mounted[] = [];
  open = false;

  constructor(private root: HTMLElement, private options: MenuOptions) {
    root.innerHTML = `
      <div class="menu" role="dialog" aria-modal="true" aria-label="Dither Dash" hidden>
        <canvas class="logo" role="img" aria-label="Dither Dash"></canvas>
        <p class="hint">Get to the flag. Every win makes it harder, and if you get stuck you get help.</p>
        <section><h2>Who is running?</h2><div data-slot="characters"></div></section>
        <section><h2>Where?</h2><div data-slot="maps"></div></section>
        <div class="actions"><button class="button primary" data-do="play">Play</button><button class="button" data-do="debug">Debug mode</button></div>
        <dl class="keys"></dl>
      </div>`;
    this.box = root.querySelector('.menu')!;
    logo(root.querySelector('canvas')!);
    this.help(null);
    this.button('play').onclick = () => { this.hide(); options.onPlay(); };
    this.button('debug').onclick = () => { this.hide(); options.onDebug(); };
  }
  private button(name: string): HTMLButtonElement { return this.root.querySelector(`[data-do=${name}]`)!; }
  private slot(name: string): HTMLElement { return this.root.querySelector(`[data-slot=${name}]`)!; }

  /** Shows the keys, or the buttons of the gamepad with this name. */
  help(pad: string | null): void {
    this.root.querySelector('.keys')!.replaceChildren(...(pad === null ? KEYS_HELP : padHelp(pad)).map(([key, does]) => {
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = key; dd.textContent = does;
      row.append(dt, dd);
      return row;
    }));
  }

  /** What a gamepad does in here. */
  press(what: PadPress): void {
    if (what === 'start') { this.button('play').click(); return; }
    if (what === 'back') { this.options.onClose(); return; }
    const now = document.activeElement as HTMLElement | null, inside = !!now && this.box.contains(now);
    if (what === 'ok') { if (inside) now.click(); else this.focus(this.button('play')); return; }
    if (what === 'select' || what === 'l3' || what === 'r3') return;
    if (!inside) { this.focus(this.button('play')); return; }
    const all = [...this.box.querySelectorAll<HTMLElement>('button')].filter(b => b !== now && b.getClientRects().length);
    const box = (el: HTMLElement) => { const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, w: width, h: height }; };
    const next = all[nextTo(what, box(now), all.map(box))];
    if (next) this.focus(next);
  }
  /** Without a key press, browsers do not show by themselves where the focus is. */
  private focus(el: HTMLElement): void { el.focus({ focusVisible: true } as FocusOptions); }

  show(started = false): void {
    if (this.open) return;
    this.open = true;
    this.button('play').textContent = started ? 'Keep playing' : 'Play';
    this.box.hidden = false;
    this.parts = [this.options.characters(this.slot('characters')), this.options.maps(this.slot('maps'))];
    this.button('play').focus();
  }
  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.box.hidden = true;
    for (const part of this.parts) part.destroy();
    for (const name of ['characters', 'maps']) this.slot(name).replaceChildren();
    // otherwise Space would press the button that had the focus instead of jumping
    (document.activeElement as HTMLElement | null)?.blur();
  }
}

/** The name as a small sunset: pixel letters filled with the dithered palette. */
function logo(canvas: HTMLCanvasElement): void {
  const text = 'Dither Dash', scale = 6;
  canvas.width = textWidth(text, scale); canvas.height = 5 * scale;
  const g = canvas.getContext('2d')!;
  drawText(g, text, 0, 0, COLOR.gold, scale);
  g.globalCompositeOperation = 'source-atop';
  ditherRamp(g, { x: 0, y: 0, w: canvas.width, h: canvas.height }, [COLOR.gold, COLOR.gold, COLOR.orange, COLOR.red]);
}
