import './sheet.css';
import type { Spot } from './plan';
import type { G } from './things';

/** One pixel of the picture is a whole number of the screen's: as many as leave room for a building and the words. `w`, `h`: the window in screen pixels. */
export function unitFor(w: number, h: number): number {
  const [wide, high] = h > w ? [200, 330] : [400, 226];
  return Math.max(1, Math.floor(Math.min(w / wide, h / high)));
}

export interface Drawn {
  /** Paints all of it, and says what can be pressed. `passed`: seconds since the last picture. */
  draw(g: G, passed: number): readonly Spot[];
  onClick(id: string): void;
  /** For screen readers. */
  label(id: string): string;
  /** The chosen one, and the part one is in. They keep their button when they are out of sight. */
  current(id: string): boolean;
  /** Where Tab stops, in that order. It never leaves for the game behind it. */
  stops(): readonly string[];
  onKey?(e: KeyboardEvent): void;
  /** One of the buttons has the focus now. */
  onFocus?(id: string): void;
  /** px of the picture. */
  onWheel?(by: number): void;
}

/** A picture over the whole window, with real buttons on it for the mouse, fingers and screen readers. */
export class Sheet {
  open = false;
  /** Seconds it has been open, all in all. */
  time = 0;
  private readonly box: HTMLElement;
  private readonly g: G;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private unit = 1;
  private dpr = 0;
  private last = 0;
  private request = 0;
  /** Gets the focus as soon as it is there. */
  private wanted: string | null = null;

  constructor(root: HTMLElement, name: string, label: string, private readonly drawn: Drawn) {
    root.innerHTML = `<div class="sheet ${name}" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1" hidden><canvas aria-hidden="true"></canvas></div>`;
    this.box = root.querySelector('.sheet')!;
    this.g = root.querySelector('canvas')!.getContext('2d')!;
    this.box.addEventListener('keydown', e => this.key(e));
    this.box.addEventListener('mousedown', e => { if (e.target === this.box) e.preventDefault(); }); // a click beside everything leaves the keys where they are
    this.box.addEventListener('focusin', e => { const { id } = (e.target as HTMLElement).dataset; if (id) drawn.onFocus?.(id); });
    this.box.addEventListener('wheel', e => { e.preventDefault(); drawn.onWheel?.((e.deltaY * devicePixelRatio) / this.unit); }, { passive: false });
    addEventListener('resize', () => { if (this.open) this.fit(); });
  }

  /** `label`: what it shows this time. When it is open already, it goes on with that. */
  show(label?: string): void {
    if (label !== undefined) this.box.ariaLabel = label;
    if (!this.open) {
      this.open = true;
      this.box.hidden = false;
      this.fit();
      this.last = performance.now();
      this.frame(this.last);
    }
    this.box.focus({ preventScroll: true });
  }
  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.box.hidden = true;
    this.wanted = null;
    cancelAnimationFrame(this.request);
  }
  /** Something has changed: paint it now. */
  refresh(): void { this.draw(0); }
  focus(id: string): void { this.wanted = id; this.give(); }
  private give(): void {
    const button = this.wanted !== null && this.buttons.get(this.wanted);
    if (!button) return;
    this.wanted = null;
    button.focus({ preventScroll: true });
  }

  private key(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const stops = this.drawn.stops().filter(id => this.buttons.has(id)), at = stops.indexOf((document.activeElement as HTMLElement | null)?.dataset.id ?? '');
      if (stops.length) this.focus(stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]!);
      return;
    }
    // the key that opened it is still down: that picks nobody
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    this.drawn.onKey?.(e);
  }

  private fit(): void {
    const { canvas } = this.g, dpr = this.dpr = devicePixelRatio, w = this.box.clientWidth * dpr, h = this.box.clientHeight * dpr;
    this.unit = unitFor(w, h);
    canvas.width = Math.ceil(w / this.unit); canvas.height = Math.ceil(h / this.unit);
    canvas.style.width = `${(canvas.width * this.unit) / dpr}px`; canvas.style.height = `${(canvas.height * this.unit) / dpr}px`;
  }
  private readonly frame = (now: number): void => {
    const passed = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.time += passed;
    // another monitor may have other pixels, and moving there is no `resize`
    if (this.dpr !== devicePixelRatio) this.fit();
    this.request = requestAnimationFrame(this.frame); // first, because the last picture may close it
    this.draw(passed);
  };
  private draw(passed: number): void {
    const { g } = this;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    this.place(this.drawn.draw(g, passed));
    this.give();
  }
  private place(spots: readonly Spot[]): void {
    const css = this.unit / this.dpr, { height } = this.g.canvas, there = new Set<string>(), { drawn } = this;
    for (const s of spots) {
      const current = drawn.current(s.id);
      if ((s.y > height || s.y + s.h < 0) && !current) continue;
      there.add(s.id);
      let b = this.buttons.get(s.id);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.tabIndex = -1; // see `stops`
        b.dataset.id = s.id;
        b.addEventListener('click', () => drawn.onClick(s.id));
        this.buttons.set(s.id, b);
        this.box.append(b);
      }
      const at = `left:${s.x * css}px;top:${s.y * css}px;width:${s.w * css}px;height:${s.h * css}px`;
      if (b.dataset.at !== at) { b.dataset.at = at; b.style.cssText = at; }
      const label = drawn.label(s.id);
      if (b.ariaLabel !== label) b.ariaLabel = label;
      b.ariaCurrent = String(current);
    }
    for (const [id, b] of this.buttons) if (!there.has(id)) { b.remove(); this.buttons.delete(id); }
  }
}
