import './collection.css';
import type { View } from '../../core/types';
import { capTextSize, drawCapText } from '../../design/caps';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { SUNSET, withTheme } from '../../design/theme';
import { labels, type PadPress } from '../../motion/gamepad';
import { inHand, padCap } from '../controls';
import { Choice } from './choice';
import type { Part } from './groups';
import { house } from './house';
import { px, type Look, type Scene } from './look';
import { Camera, type Spot } from './plan';
import { site } from './site';
import { newFrame, thingOf, type How } from './things';

export interface CollectionOptions {
  /** Ids of whoever and whatever is there: the first ones, then the others in the order in which they came. */
  mine(part: Part): readonly string[];
  /** Whom one plays as. */
  playing(): string;
  onPlay(id: string): void;
  calm(): boolean;
  /** Back to where it was opened. */
  onBack(): void;
  /** On with the game. */
  onClose(): void;
}

const NAMES: Record<Part, string> = { people: 'Characters', pieces: 'Pieces' };
const LOOKS: Record<Part, Look> = { people: house, pieces: site };
/** Rows for the names of the two parts, and for what the buttons do. */
const TOP = 24, BOTTOM = 22;
/** Seconds somebody is happy to be picked. */
const CHEER = 0.9;
const WAYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' } as const;

/** One pixel of the picture is a whole number of the screen's: as many as leave room for a building and the words. `w`, `h`: the window in screen pixels. */
export function unitFor(w: number, h: number): number {
  const [wide, high] = h > w ? [200, 330] : [400, 226];
  return Math.max(1, Math.floor(Math.min(w / wide, h / high)));
}

/** What to press, as it is called on what is in hand. */
function cap(what: 'ok' | 'back' | Part): string {
  const { pad } = inHand;
  if (pad === null) return `[${{ ok: 'Enter', back: 'Esc', people: 'Q', pieces: 'E' }[what]}]`;
  return `[${padCap(what === 'people' ? 'l2' : what === 'pieces' ? 'r2' : what === 'ok' ? (labels(pad).ok === 'right' ? 'right' : 'bottom') : labels(pad).back === 'bottom' ? 'bottom' : 'right', pad)}]`;
}

/**
 * Everybody and everything one has collected, over the paused game. The
 * characters live in a house, the pieces are a building site. Only collections
 * one has somebody of are there, with dark shapes for whoever is missing.
 * Arrows or the stick choose, Enter or A plays as the chosen character.
 */
export class Collection {
  open = false;
  private readonly box: HTMLElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly choice: Choice;
  private readonly camera = new Camera();
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private spots: Spot[] = [];
  private unit = 1;
  private dpr = 0;
  private time = 0;
  private last = 0;
  private request = 0;
  /** When somebody was picked to play as. */
  private picked = -Infinity;

  constructor(root: HTMLElement, private readonly options: CollectionOptions) {
    root.innerHTML = '<div class="collection" role="dialog" aria-modal="true" aria-label="Collection" hidden><canvas aria-hidden="true"></canvas></div>';
    this.box = root.querySelector('.collection')!;
    this.g = root.querySelector('canvas')!.getContext('2d')!;
    this.choice = new Choice(options.mine);
    this.box.addEventListener('keydown', e => this.key(e));
    this.box.addEventListener('mousedown', e => { if (e.target === this.box) e.preventDefault(); }); // a click beside everything leaves the keys where they are
    this.box.addEventListener('focusin', e => this.focused((e.target as HTMLElement).dataset.id));
    this.box.addEventListener('wheel', e => { e.preventDefault(); this.camera.push((e.deltaY * devicePixelRatio) / this.unit); }, { passive: false });
    addEventListener('resize', () => { if (this.open) this.fit(); });
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.box.hidden = false;
    this.choice.begin(this.options.playing());
    this.camera.jump();
    this.picked = -Infinity;
    this.fit();
    this.last = performance.now();
    this.frame(this.last);
    this.focus();
  }
  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.box.hidden = true;
    cancelAnimationFrame(this.request);
  }
  back(): void { this.hide(); this.options.onBack(); }

  // ── What one can do ─────────────────────────────────────────────────────

  /** What a gamepad does in here. Esc is left to whoever shows it. */
  press(what: PadPress): void {
    const { choice } = this;
    if (what === 'start') { this.hide(); this.options.onClose(); return; }
    if (what === 'back') { this.back(); return; }
    if (what === 'l2' || what === 'r2') this.part(what === 'l2' ? 'people' : 'pieces');
    if (what === 'ok') { if (choice.onTabs) choice.onTabs = false; else this.play(); }
    if (what === 'left' || what === 'right' || what === 'up' || what === 'down') {
      const before = choice.part;
      choice.go(what, this.spots);
      if (choice.part !== before) this.camera.jump(); else this.camera.settle();
    }
    this.focus();
  }
  private key(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Tab') { e.preventDefault(); this.next(e.shiftKey ? -1 : 1); return; }
    const way = (WAYS as Partial<Record<string, 'left' | 'right' | 'up' | 'down'>>)[e.code];
    if (way) { e.preventDefault(); this.press(way); return; }
    // the key that opened it is still down: that picks nobody
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    if (e.code === 'KeyQ' || e.code === 'KeyE') this.press(e.code === 'KeyQ' ? 'l2' : 'r2');
  }
  private part(part: Part): void {
    if (part === this.choice.part) return;
    this.choice.show(part);
    this.camera.jump();
  }
  /** Play as the chosen one. A piece is only to look at. */
  private play(): void {
    const { choice } = this, { id } = choice;
    if (choice.part !== 'people' || !choice.has(id)) return;
    this.options.onPlay(id);
    this.picked = this.time;
  }
  private click(id: string): void {
    const { choice } = this;
    if (id === '@back') { this.back(); return; }
    if (id === '@people' || id === '@pieces') { choice.onTabs = false; this.part(id === '@people' ? 'people' : 'pieces'); }
    else if (id === '@ok' || id === choice.id) { choice.onTabs = false; this.play(); }
    else { choice.pick(id); this.camera.settle(); }
    this.focus();
  }

  // ── Real buttons over the pixels, for the mouse, fingers and screen readers ─

  /** Tab has come to one of them. */
  private focused(id: string | undefined): void {
    if (id === '@people' || id === '@pieces') this.choice.onTabs = true; else if (id === this.choice.id) this.choice.onTabs = false;
  }
  /** Tab has three stops and never leaves for the game behind it: the part, the chosen one, and back. */
  private next(by: number): void {
    const { choice } = this, stops = [`@${choice.part}`, choice.id, '@back'], at = stops.indexOf((document.activeElement as HTMLElement | null)?.dataset.id ?? '');
    this.buttons.get(stops[(at + by + 3) % 3]!)?.focus({ preventScroll: true });
  }
  private focus(): void {
    if (!this.open) return;
    this.draw(0); // whoever was chosen has to be there first
    this.buttons.get(this.choice.onTabs ? `@${this.choice.part}` : this.choice.id)?.focus({ preventScroll: true });
  }
  private labelOf(id: string): string {
    const { choice } = this;
    if (id === '@back') return 'Back';
    if (id === '@ok') return 'Play as this one';
    if (id === '@people' || id === '@pieces') return NAMES[id === '@people' ? 'people' : 'pieces'];
    const group = choice.groups.find(({ who }) => who.includes(id))!, where = group.name ? `, ${group.name}, ${group.who.filter(one => choice.has(one)).length} of ${group.who.length}` : '';
    return `${choice.has(id) ? thingOf(choice.part, id).name : 'Missing'}${where}${choice.part === 'people' && id === this.options.playing() ? ', you play as them' : ''}`;
  }
  private place(): void {
    const css = this.unit / this.dpr, { choice } = this, { height } = this.g.canvas, there = new Set<string>();
    for (const s of this.spots) {
      if ((s.y > height || s.y + s.h < 0) && s.id !== choice.id) continue;
      there.add(s.id);
      let b = this.buttons.get(s.id);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.tabIndex = -1; // see `next`
        b.dataset.id = s.id;
        b.addEventListener('click', () => this.click(s.id));
        this.buttons.set(s.id, b);
        this.box.append(b);
      }
      const at = `left:${s.x * css}px;top:${s.y * css}px;width:${s.w * css}px;height:${s.h * css}px`;
      if (b.dataset.at !== at) { b.dataset.at = at; b.style.cssText = at; }
      const label = this.labelOf(s.id);
      if (b.ariaLabel !== label) b.ariaLabel = label;
      b.ariaCurrent = String(s.id === choice.id || s.id === `@${choice.part}`);
    }
    for (const [id, b] of this.buttons) if (!there.has(id)) { b.remove(); this.buttons.delete(id); }
  }

  // ── The picture ─────────────────────────────────────────────────────────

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
    this.draw(passed);
    this.request = requestAnimationFrame(this.frame);
  };
  private draw(passed: number): void {
    const { g, choice, options, camera, time } = this, { width: w, height } = g.canvas, { part, groups, id } = choice, view: View = { time, calm: options.calm() };
    const cheering = time - this.picked, me = options.playing(), how = (one: string): How => (part === 'people' && one === me && cheering < CHEER ? cheering : 'idle');
    const scene: Scene = {
      part, groups, chosen: thingOf(part, id), marked: !choice.onTabs, thing: one => thingOf(part, one), has: one => choice.has(one), how,
      w, top: TOP, bottom: height - BOTTOM, view, passed, camera,
    };
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, w, height);
    newFrame();
    withTheme(SUNSET, () => { this.spots = [...LOOKS[part](g, scene), ...this.drawParts(w), ...this.drawHints(w, height, scene, me)]; });
    this.place();
  }
  /** The names of the two parts, and what switches between them on both sides. */
  private drawParts(w: number): Spot[] {
    const { g, choice } = this, gap = 18, parts = ['people', 'pieces'] as const, all = parts.reduce((sum, part) => sum + textWidth(NAMES[part]), gap), from = Math.round((w - all) / 2);
    px(g, COLOR.night, from - 9, 3, all + 18, 17);
    let x = from;
    const spots = parts.map((part): Spot => {
      const wide = textWidth(NAMES[part]), on = part === choice.part, at = x;
      drawText(g, NAMES[part], x, 9, on ? COLOR.gold : COLOR.dim);
      if (on) px(g, COLOR.gold, x, 16, wide, 1);
      if (on && choice.onTabs) for (const [side, to] of [[x - 4, 1], [x + wide + 3, -1]] as const) { px(g, COLOR.ink, side, 5, 1, 13); for (const y of [5, 17]) px(g, COLOR.ink, to > 0 ? side : side - 3, y, 4, 1); }
      x += wide + gap;
      return { id: `@${part}`, x: at - 8, y: 0, w: wide + 16, h: 22 };
    });
    this.write(cap('people'), from - 18, 5);
    this.write(cap('pieces'), from + all + 18, 5);
    return spots;
  }
  /** What Enter and Esc do, or the buttons of the gamepad. */
  private drawHints(w: number, height: number, { part, chosen, has }: Scene, me: string): Spot[] {
    const { g, choice } = this, can = part === 'people' && has(chosen.id) && !choice.onTabs, y = height - BOTTOM;
    const ok = !can ? '' : chosen.id === me ? `You are ${chosen.name}` : `${cap('ok')} Play as ${chosen.name}`, back = `${cap('back')} Back`;
    const gap = ok ? 14 : 0, first = ok ? capTextSize(ok).w : 0, second = capTextSize(back).w, x = Math.round((w - first - gap - second) / 2);
    px(g, COLOR.night, x - 6, y + 2, first + gap + second + 12, 17);
    if (ok) this.write(ok, x + first / 2, y + 4 + (chosen.id === me ? 4 : 0));
    this.write(back, x + first + gap + second / 2, y + 4);
    const spot = (id: string, from: number, wide: number): Spot => ({ id, x: from - 4, y, w: wide + 8, h: BOTTOM });
    return [...(ok && chosen.id !== me ? [spot('@ok', x, first)] : []), spot('@back', x + first + gap, second)];
  }
  /** Words and caps, with the middle at x. */
  private write(text: string, x: number, y: number): void {
    const { g } = this;
    drawCapText(g, text, Math.round(x), y, (t, tx, ty) => drawText(g, t, tx, ty, COLOR.dim), 'center');
  }
}
