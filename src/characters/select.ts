import '../design/ui.css';
import './select.css';
import { PLAYER_H, PLAYER_W } from '../core/constants';
import type { CharacterDef, PlayerState, View } from '../core/types';
import { COLOR } from '../design/palette';
import { beside, slide, wayTo } from '../design/ring';
import { SUNSET, withTheme } from '../design/theme';
import { createPlayer } from '../sim/world';
import { drawWin } from '.';

/** Height of the row in pixels of the chosen one, and where its feet stand: room above them for ears and for jumping. */
export const HIGH = 32;
const FEET = HIGH - 2;
/** Room for one of the others, in pixels of theirs. */
const PITCH = 30;
const SPEED = 130;
/** How long a picked character celebrates, in seconds. */
const CHEER = 1.6;

const STANDING: PlayerState = { ...createPlayer({ x: -PLAYER_W / 2, y: -PLAYER_H }), grounded: true };

/**
 * Where somebody stands and how big, `away` places from the middle. All in
 * screen pixels: `big` and `small` are what one of their pixels takes. On the
 * way to the middle they grow in whole steps.
 */
export function spotAt(away: number, big: number, small: number): { x: number; size: number } {
  const far = Math.abs(away), near = Math.min(1, far);
  const x = near * (big * 13 + small * 12) + (far - near) * small * PITCH;
  return { x: Math.round(Math.sign(away) * x), size: Math.round(big + (small - big) * near) };
}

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
    character.draw(g, { ...STANDING, x: 0, y: 0 }, { time: 0, calm: true });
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
  /** CSS pixels for a pixel of the chosen one and of the others. Also after the window has changed. */
  fit(big: number, small: number): void;
  destroy(): void;
}

/**
 * Everybody in a ring: the chosen one big in the middle, the others smaller to
 * both sides. First whoever is there, then the dark shapes of the others. For
 * the keyboard it is one stop: Tab reaches the chosen one. What moves it is up
 * to whoever shows it, see `step`. Brings no title, and needs `fit` once.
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
  /** at: who is in the middle right now, also on the way from one to the next. big, small: in screen pixels. */
  let spots: Spot[] = [], mine = 0, chosen = 0, at = 0, time = 0, big = 0, small = 0;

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
    if (focus) { spot.button.hidden = false; spot.button.focus({ preventScroll: true }); }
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
      button.addEventListener('click', () => pick(spots.findIndex(s => s.button === button), true));
      return { character, button, travelled: 0, pickedAt: before.get(character.id)?.pickedAt ?? -Infinity };
    });
    group.replaceChildren(...spots.flatMap(s => (s.button ? [s.button] : [])));
    show(Math.max(0, spots.findIndex(s => s.character.id === current)));
    if (!before.size) at = chosen;
    if (had) spots[chosen]?.button?.focus({ preventScroll: true });
  }

  function drawOne(spot: Spot, x: number, size: number, passed: number, view: View): void {
    g.save();
    g.translate(x, FEET * big);
    g.scale(size, size);
    const cheering = time - spot.pickedAt;
    if (!spot.button) g.drawImage(shapeOf(spot.character), -PLAYER_W / 2 - SHAPE.x, -PLAYER_H - SHAPE.y);
    else if (cheering < CHEER) drawWin(g, spot.character, STANDING.x, STANDING.y, cheering, view);
    else {
      const running = !view.calm && spot.button.matches(':hover');
      if (running) spot.travelled += SPEED * passed;
      const far = Math.round(spot.travelled), x = STANDING.x + far;
      g.translate(-far, 0);
      spot.character.draw(g, running ? { ...STANDING, x, vx: SPEED, running: true } : { ...STANDING, x }, view);
    }
    g.restore();
  }

  function draw(passed: number): void {
    const wide = canvas.width, dpr = devicePixelRatio, view: View = { time, calm: calm.matches };
    at = slide(spots.length, at, chosen, passed, view.calm);
    g.clearRect(0, 0, wide, canvas.height);
    const seen = spots.map((spot, i) => ({ spot, away: wayTo(spots.length, at, i), ...spotAt(wayTo(spots.length, at, i), big, small) }))
      .filter(s => Math.abs(s.x) < wide / 2 + PITCH * s.size)
      // the one in the middle in front of everybody
      .sort((a, b) => Math.abs(b.away) - Math.abs(a.away));
    const there = new Set(seen.map(s => s.spot));
    for (const spot of spots) if (spot.button) spot.button.hidden = !there.has(spot);
    for (const { spot, x, size } of seen) {
      const middle = Math.round(wide / 2) + x;
      drawOne(spot, middle, size, passed, view);
      if (!spot.button) continue;
      const { style } = spot.button;
      style.left = `${(middle - 11 * size) / dpr}px`; style.top = `${(FEET * big - 20 * size) / dpr}px`;
      style.width = `${(22 * size) / dpr}px`; style.height = `${(21 * size) / dpr}px`;
    }
  }

  let last = performance.now(), request = 0;
  const frame = (now: number): void => {
    request = requestAnimationFrame(frame);
    const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!big || !row.getClientRects().length) return; // hidden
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
    fit(b, s) {
      const dpr = devicePixelRatio;
      big = Math.round(b * dpr); small = Math.round(s * dpr);
      row.style.height = `${(HIGH * big) / dpr}px`;
      canvas.width = Math.max(1, Math.round(row.clientWidth * dpr)); canvas.height = HIGH * big;
      canvas.style.width = `${canvas.width / dpr}px`; canvas.style.height = row.style.height;
      g.imageSmoothingEnabled = false;
    },
    destroy() { cancelAnimationFrame(request); row.remove(); },
  };
}
