import type { View } from '../../core/types';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { SUNSET, withTheme } from '../../design/theme';
import type { PadPress } from '../../motion/gamepad';
import { PIECE_LEVELS } from '../stock';
import { Choice } from './choice';
import type { Part } from './groups';
import { house } from './house';
import { cap, drawHint, drawHints, HINTS, px, type Look, type Scene } from './look';
import { Camera, type Spot } from './plan';
import { Sheet } from './sheet';
import { site } from './site';
import { newFrame, thingOf, type G, type How } from './things';

export interface CollectionOptions {
  /** Ids of whoever and whatever is there: the first ones, then the others in the order in which they came. */
  mine(part: Part): readonly string[];
  /** The best level so far. */
  reached(): number;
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
/** Rows for the names of the two parts. */
const TOP = 24;
/** Seconds somebody is happy to be picked. */
const CHEER = 0.9;
const WAYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' } as const;

/**
 * Everybody and everything one has collected, over the paused game. The
 * characters live in a house: only collections one has somebody of are there, with
 * dark shapes for whoever is missing. The pieces are a building site with all of
 * them, and the plans of those that are still to come say at which level.
 * Arrows or the stick choose, Enter or A plays as the chosen character.
 */
export class Collection {
  private readonly sheet: Sheet;
  private readonly choice: Choice;
  private readonly camera = new Camera();
  private spots: readonly Spot[] = [];
  /** When somebody was picked to play as. */
  private picked = -Infinity;

  constructor(root: HTMLElement, private readonly options: CollectionOptions) {
    const choice = this.choice = new Choice(options.mine);
    this.sheet = new Sheet(root, 'collection', 'Collection', {
      draw: (g, passed) => this.spots = this.draw(g, passed),
      label: id => this.labelOf(id),
      current: id => id === choice.id || id === `@${choice.part}`,
      stops: () => [`@${choice.part}`, choice.id, '@back'],
      onClick: id => this.click(id),
      onKey: e => this.key(e),
      onFocus: id => { if (id === '@people' || id === '@pieces') choice.onTabs = true; else if (id === choice.id) choice.onTabs = false; },
      onWheel: by => this.camera.push(by),
    });
  }

  get open(): boolean { return this.sheet.open; }
  show(): void {
    if (this.open) return;
    this.choice.begin(this.options.playing());
    this.camera.jump();
    this.picked = -Infinity;
    this.sheet.show();
    this.focus();
  }
  hide(): void { this.sheet.hide(); }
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
    const way = (WAYS as Partial<Record<string, 'left' | 'right' | 'up' | 'down'>>)[e.code];
    if (way) { e.preventDefault(); this.press(way); }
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
    this.picked = this.sheet.time;
  }
  private click(id: string): void {
    const { choice } = this;
    if (id === '@back') { this.back(); return; }
    if (id === '@people' || id === '@pieces') { choice.onTabs = false; this.part(id === '@people' ? 'people' : 'pieces'); }
    else if (id === '@ok' || id === choice.id) { choice.onTabs = false; this.play(); }
    else { choice.pick(id); this.camera.settle(); }
    this.focus();
  }

  private focus(): void {
    if (!this.open) return;
    this.sheet.refresh(); // whoever was chosen has to be there first
    this.sheet.focus(this.choice.onTabs ? `@${this.choice.part}` : this.choice.id);
  }
  private labelOf(id: string): string {
    const { choice } = this;
    if (id === '@back') return 'Back';
    if (id === '@ok') return 'Play as this one';
    if (id === '@people' || id === '@pieces') return NAMES[id === '@people' ? 'people' : 'pieces'];
    const group = choice.groups.find(({ who }) => who.includes(id))!, where = group.name ? `, ${group.name}, ${group.who.filter(one => choice.has(one)).length} of ${group.who.length}` : '';
    const name = choice.part === 'people' && !choice.has(id) ? 'Missing' : thingOf(choice.part, id).name, when = choice.part === 'pieces' && !choice.has(id) ? `, comes at level ${PIECE_LEVELS[id]}` : '';
    return `${name}${when}${where}${choice.part === 'people' && id === this.options.playing() ? ', you play as them' : ''}`;
  }

  // ── The picture ─────────────────────────────────────────────────────────

  private draw(g: G, passed: number): Spot[] {
    const { choice, options, camera, sheet: { time } } = this, { width: w, height } = g.canvas, { part, groups, id } = choice, view: View = { time, calm: options.calm() };
    const cheering = time - this.picked, me = options.playing(), how = (one: string): How => (part === 'people' && one === me && cheering < CHEER ? cheering : 'idle');
    const scene: Scene = {
      part, groups, chosen: thingOf(part, id), marked: !choice.onTabs, thing: one => thingOf(part, one), has: one => choice.has(one), how, reached: options.reached(),
      w, top: TOP, bottom: height - HINTS, view, passed, camera,
    };
    newFrame();
    return withTheme(SUNSET, () => [...LOOKS[part](g, scene), ...this.drawParts(g, w), ...this.drawButtons(g, w, height, scene, me)]);
  }
  /** The names of the two parts, and what switches between them on both sides. */
  private drawParts(g: G, w: number): Spot[] {
    const { choice } = this, gap = 18, parts = ['people', 'pieces'] as const, all = parts.reduce((sum, part) => sum + textWidth(NAMES[part]), gap), from = Math.round((w - all) / 2);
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
    drawHint(g, cap('people'), from - 18, 5);
    drawHint(g, cap('pieces'), from + all + 18, 5);
    return spots;
  }
  /** What Enter and Esc do, or the buttons of the gamepad. */
  private drawButtons(g: G, w: number, height: number, { part, chosen, has }: Scene, me: string): Spot[] {
    const can = part === 'people' && has(chosen.id) && !this.choice.onTabs;
    const ok = !can ? [] : chosen.id === me ? [{ text: `You are ${chosen.name}` }] : [{ id: '@ok', text: `${cap('ok')} Play as ${chosen.name}` }];
    return drawHints(g, w, height - HINTS, [...ok, { id: '@back', text: `${cap('back')} Back` }]);
  }
}
