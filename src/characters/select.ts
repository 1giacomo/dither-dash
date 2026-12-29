import '../design/ui.css';
import './select.css';
import { PLAYER_H, PLAYER_W } from '../core/constants';
import type { CharacterDef, PlayerState, View } from '../core/types';
import { COLOR } from '../design/palette';
import { SUNSET, withTheme } from '../design/theme';
import { createPlayer } from '../sim/world';
import { drawWin } from '.';

/** The row in level pixels: frames, the room above them for ears, and from one frame to the next. */
const FRAME = 20, ABOVE = 13, PITCH = 30, HIGH = ABOVE + FRAME + 1;
const FEET = ABOVE + FRAME - 2;
const SPEED = 130;
/** How long a picked character celebrates, in seconds. */
const CHEER = 1.6;
/** How fast the row slides: the share of the way that is left after a second. */
const GLIDE = 0.0002;

const STANDING: PlayerState = { ...createPlayer({ x: 0, y: FEET - PLAYER_H }), grounded: true };

/**
 * Where the row starts, so that the chosen one can be seen. A short row stands
 * in the middle and stays there. A long one slides, with the chosen one in its
 * middle, but never past its ends.
 */
export function rowStart(count: number, chosen: number, wide: number): number {
  const long = count * PITCH;
  if (long <= wide) return Math.floor((wide - long) / 2);
  return Math.round(Math.max(wide - long, Math.min(0, wide / 2 - (chosen + 0.5) * PITCH)));
}
/** The one before or after, round and round. */
export const beside = (count: number, chosen: number, by: number): number => (count ? (((chosen + by) % count) + count) % count : -1);

/** Whoever has not been met yet is only a dark shape. Drawn once: they stand still. */
const shapes = new Map<string, HTMLCanvasElement>();
const SHAPE = { w: 60, h: 42, x: 25, y: 20 };
function shapeOf(character: CharacterDef): HTMLCanvasElement {
  let done = shapes.get(character.id);
  if (!done) {
    shapes.set(character.id, done = document.createElement('canvas'));
    done.width = SHAPE.w; done.height = SHAPE.h;
    const g = done.getContext('2d')!;
    g.translate(SHAPE.x, SHAPE.y);
    character.draw(g, { ...STANDING, y: 0 }, { time: 0, calm: true });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = COLOR.line;
    g.fillRect(0, 0, SHAPE.w, SHAPE.h);
  }
  return done;
}

export interface CharacterSelectOptions {
  /** Everybody there is, in their order. */
  all: readonly CharacterDef[];
  /** Whoever can be chosen. */
  mine(): readonly CharacterDef[];
  current: string;
  onPick(character: CharacterDef): void;
}
export interface CharacterSelect {
  /** Chooses the one before (−1) or after (1), from wherever the focus is. */
  step(by: 1 | -1): void;
  /** Chooses this one, if it is there. */
  pick(id: string): void;
  /** Somebody new has arrived, or somebody was chosen elsewhere. */
  update(current: string): void;
  destroy(): void;
}

/**
 * Everybody in a row of small frames, big enough for ears and tails to stick
 * out. First whoever is there, then the dark shapes of the others. For the
 * keyboard the row is one stop: Tab reaches the chosen one, arrow keys, Home
 * and End choose. Brings no title. Set --u on something around it: the size of
 * one of its pixels.
 */
export function mountCharacterSelect(root: HTMLElement, options: CharacterSelectOptions): CharacterSelect {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const row = document.createElement('div'), canvas = document.createElement('canvas'), group = document.createElement('div');
  row.className = 'character-row';
  canvas.setAttribute('aria-hidden', 'true');
  group.className = 'character-buttons';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Character');
  row.append(canvas, group);
  const g = canvas.getContext('2d')!;

  interface Spot { character: CharacterDef; button: HTMLButtonElement | null; travelled: number; pickedAt: number }
  let spots: Spot[] = [], mine = 0, chosen = 0, start: number | null = null, time = 0;

  const show = (index: number) => {
    chosen = index;
    spots.forEach((s, i) => {
      s.button?.setAttribute('aria-checked', String(i === index));
      if (s.button) s.button.tabIndex = i === index ? 0 : -1;
    });
  };
  const pick = (index: number, focus = false) => {
    const spot = spots[index];
    if (!spot?.button) return;
    show(index);
    spot.pickedAt = time;
    if (focus) spot.button.focus({ preventScroll: true });
    options.onPick(spot.character);
  };
  const focused = () => spots.findIndex(s => s.button !== null && s.button === document.activeElement);

  function update(current: string): void {
    const there = options.mine(), had = focused() >= 0, before = new Map(spots.map(s => [s.character.id, s]));
    const rest = options.all.filter(c => !there.some(m => m.id === c.id));
    mine = there.length;
    spots = [...there, ...rest].map((character, i): Spot => {
      if (i >= mine) return { character, button: null, travelled: 0, pickedAt: -Infinity };
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-label', character.name);
      button.title = character.name;
      button.addEventListener('click', () => pick(spots.findIndex(s => s.button === button)));
      return { character, button, travelled: 0, pickedAt: before.get(character.id)?.pickedAt ?? -Infinity };
    });
    group.replaceChildren(...spots.flatMap(s => (s.button ? [s.button] : [])));
    row.style.setProperty('--long', String(spots.length * PITCH));
    show(Math.max(0, spots.findIndex(s => s.character.id === current)));
    if (had) spots[chosen]?.button?.focus({ preventScroll: true });
  }

  group.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const to = { ArrowLeft: beside(mine, chosen, -1), ArrowRight: beside(mine, chosen, 1), Home: 0, End: mine - 1 }[e.key];
    if (to === undefined) return;
    // while the row has the focus these keys belong to it, not to the game behind
    e.preventDefault();
    e.stopPropagation();
    pick(to, true);
  });

  function drawOne(spot: Spot, x: number, passed: number, view: View): void {
    const left = x + (FRAME - PLAYER_W) / 2;
    if (!spot.button) { g.drawImage(shapeOf(spot.character), left - SHAPE.x, FEET - PLAYER_H - SHAPE.y); return; }
    const cheering = time - spot.pickedAt;
    if (cheering < CHEER) { drawWin(g, spot.character, left, FEET - PLAYER_H, cheering, view); return; }
    const running = !view.calm && spot.button.matches(':hover');
    if (running) spot.travelled += SPEED * passed;
    const far = Math.round(spot.travelled);
    g.save();
    g.translate(left - far, 0);
    spot.character.draw(g, running ? { ...STANDING, x: far, vx: SPEED, running: true } : { ...STANDING, x: far }, view);
    g.restore();
  }

  function draw(passed: number): void {
    const u = parseFloat(getComputedStyle(row).getPropertyValue('--u')) || 2, wide = Math.floor(row.clientWidth / u);
    if (!wide) return;
    if (canvas.width !== wide || canvas.height !== HIGH) { canvas.width = wide; canvas.height = HIGH; start = null; }
    const goal = rowStart(spots.length, chosen, wide), view: View = { time, calm: calm.matches };
    start = start === null || view.calm || Math.abs(goal - start) < 0.5 ? goal : goal + (start - goal) * GLIDE ** passed;
    const from = Math.round(start), at = (i: number) => from + i * PITCH + (PITCH - FRAME) / 2;
    g.clearRect(0, 0, wide, HIGH);
    // whoever is a little outside may still have a tail that isn't
    const seen = spots.map((_, i) => i).filter(i => at(i) > -PITCH && at(i) < wide + PITCH);
    for (const i of seen) {
      const spot = spots[i]!, x = at(i);
      g.fillStyle = i === chosen ? COLOR.gold : spot.button ? COLOR.line : COLOR.panel;
      g.fillRect(x, ABOVE, FRAME, FRAME);
      g.fillStyle = spot.button ? COLOR.panel : COLOR.night;
      g.fillRect(x + 1, ABOVE + 1, FRAME - 2, FRAME - 2);
      if (spot.button) spot.button.style.left = `${x * u}px`;
    }
    for (const i of seen) if (i !== chosen) drawOne(spots[i]!, at(i), passed, view);
    if (spots[chosen]) drawOne(spots[chosen]!, at(chosen), passed, view);
    for (let i = 0; i < mine; i++) spots[i]!.button!.hidden = !seen.includes(i);
  }

  let last = performance.now(), request = 0;
  const frame = (now: number): void => {
    request = requestAnimationFrame(frame);
    const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!row.getClientRects().length) return; // hidden
    time += passed;
    withTheme(SUNSET, () => draw(passed));
  };

  update(options.current);
  root.append(row);
  request = requestAnimationFrame(frame);
  return {
    step: by => pick(beside(mine, chosen, by), focused() >= 0),
    pick: id => pick(spots.findIndex(s => s.character.id === id), focused() >= 0),
    update,
    destroy() { cancelAnimationFrame(request); row.remove(); },
  };
}
