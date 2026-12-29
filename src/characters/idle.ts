import { PLAYER_H, PLAYER_W } from '../core/constants';
import type { InputFrame, PlayerState, View, World } from '../core/types';
import { T } from '../design/theme';
import { isFrozen } from '../pieces/powers/act';
import { gaze } from './cast/kit';
import { frameOf, type Creature } from './creature';
import { drawDanceOf, moved, knees, rows } from './dance';
import { gestureAt, gestureOf, headBack, lengthOf, type GestureName } from './gesture';
import type { Frame } from './frame';
import { moveOf, poseOf } from './pose';

/**
 * What somebody does who has nothing to do: dance, small gestures, and what they do
 * by themselves. Drawing only. The simulation never hears of any of it, and the first
 * key that moves the player ends it in the same tick.
 */

/** The physical keys that start the dance and the next gesture. */
export const DANCE_KEY = 'KeyF', GESTURE_KEY = 'KeyG';

/** Seconds on a clock of its own: menus and the game each have another one. */
const clock = (): number => performance.now() / 1000;

/** What was asked for. */
export const doing = {
  dance: false,
  /** The nth gesture, since when. 0 = none. */
  gesture: 0, since: 0,
};
/** How many there have been, so that the next one is another one. */
let count = 0;
/** When somebody last touched a key or a button. */
let touched = clock();

/** F or the right stick up, G or the right stick any other way. */
export function act(what: 'dance' | 'gesture'): void {
  const dance = what === 'dance' && !doing.dance;
  rest();
  if (what === 'dance') doing.dance = dance;
  else { doing.gesture = ++count; doing.since = clock(); }
}
/** There is something better to do. */
export function rest(): void {
  doing.dance = false;
  doing.gesture = 0;
  touched = clock();
}

/** Any other key ends what these two started. */
export function idleKeys(target: Pick<Window, 'addEventListener'>): void {
  target.addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target as Partial<HTMLElement> | null;
    if (el?.matches?.('input:not([type=range], [type=checkbox], [type=radio]), textarea, select') || el?.isContentEditable) return; // typing
    if (e.code === DANCE_KEY) act('dance'); else if (e.code === GESTURE_KEY) act('gesture'); else rest();
  });
}

/** Passes on what the player wants, untouched, and ends everything the moment they want something. */
export const attentive = (read: () => InputFrame) => (): InputFrame => {
  const input = read();
  if (input.left || input.right || input.up || input.down || input.jump || input.run) rest();
  return input;
};

// ── By themselves ─────────────────────────────────────────────────────────

/** The world somebody plays in. Portraits in menus have none. */
let around: World | null = null;
/** Tell the player's creature what is around it. Once per picture. null = they are not to do anything by themselves. */
export function notice(world: World | null): void { around = world; }

/** Seconds without a key until they look around, shiver, yawn, and sit down. */
const LOOK = 0.5, COLD = 2, YAWN = 9, YAWN_AGAIN = 14, SIT = 32;
/** How far away a blade still deserves a look, in px. */
const WARY = 96;

export interface Mood {
  /** Towards the nearest blade, from the middle of the player, in px. */
  look: { x: number; y: number } | null;
  shiver: boolean;
  gesture: { name: GestureName; t: number } | null;
}

/** What they do on their own after `idle` seconds without a key. Pure. */
export function moodIn(world: World, idle: number, cold: boolean): Mood {
  const yawned = (idle - YAWN) % YAWN_AGAIN, gesture = idle >= SIT ? { name: 'sit' as const, t: idle - SIT }
    : idle >= YAWN && yawned < lengthOf('yawn') ? { name: 'yawn' as const, t: yawned } : null;
  return { gesture, look: idle >= LOOK ? nearestBlade(world) : null, shiver: cold && idle >= COLD && (idle - COLD) % 3.4 < 1.1 };
}

function nearestBlade(world: World): Mood['look'] {
  if (isFrozen(world.player)) return null; // nothing to be wary of
  const { x, y } = world.player, cx = x + PLAYER_W / 2, cy = y + PLAYER_H / 2;
  let least = WARY, found: Mood['look'] = null;
  for (const rt of world.pieces) {
    if (rt.def.role !== 'hazard') continue;
    for (const c of rt.def.colliders(rt)) {
      if (c.kind !== 'hazard') continue;
      const dx = Math.max(c.x - cx, 0, cx - c.x - c.w), dy = Math.max(c.y - cy, 0, cy - c.y - c.h), far = Math.hypot(dx, dy);
      if (far >= least) continue;
      least = far;
      found = { x: c.x + c.w / 2 - cx, y: c.y + c.h / 2 - cy };
    }
  }
  return found;
}

/** Eyes and head follow it. */
function looking(c: Creature, player: Readonly<PlayerState>, view: View, mood: Mood): Frame {
  const { look } = mood, ahead = look ? look.x * player.facing : 0, behind = ahead < -PLAYER_W / 2;
  const steep = look ? look.y / Math.max(1, Math.hypot(look.x, look.y)) : 0; // -1 = right above, 1 = right below
  const jitter = mood.shiver && !view.calm ? Math.floor(view.time * 22) % 2 : 0;
  if (look) gaze.at = [Math.min(1, Math.abs(ahead) / 12), steep];
  try {
    return frameOf(c, poseOf(player, view, c.legs, c.offset), f => {
      let out = behind ? headBack(f) : f;
      if (look) out = rows(out, y => (y < 5 ? steep * (behind ? -1 : 1) * Math.min(2, (7 - y) * 0.2) : 0));
      if (mood.shiver) out = moved(knees(out, 1), -jitter);
      return out;
    });
  } finally { gaze.at = null; }
}

// ── Drawing ───────────────────────────────────────────────────────────────

/** Draws somebody who stands still, if there is anything to see. False = nothing special, draw them as always. */
export function drawIdle(g: CanvasRenderingContext2D, c: Creature, player: Readonly<PlayerState>, view: View): boolean {
  if (moveOf(player) !== 'idle') return false;
  if (doing.dance) { drawDanceOf(g, c, player.x, player.y, player.facing, view); return true; }
  const now = clock(), x = Math.round(player.x), y = Math.round(player.y);
  const asked = doing.gesture ? gestureAt(c, gestureOf(c, doing.gesture), now - doing.since, view) : null;
  const mood = !asked && around?.player === player ? moodIn(around, now - touched, T.id === 'snow') : null;
  const shown = asked ?? (mood?.gesture ? gestureAt(c, mood.gesture.name, mood.gesture.t, view) : null);
  if (shown) { shown.frame.paint(g, x, y - shown.up, (player.facing * shown.facing) as 1 | -1, c); return true; }
  if (!mood || (!mood.look && !mood.shiver)) return false;
  looking(c, player, view, mood).paint(g, x, y, player.facing, c);
  return true;
}
