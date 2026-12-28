import type { CharacterDef } from '../core/types';
import { noise } from '../design/glitch';
import { DUST, Frame, tilt, type Tint } from './frame';
import { poseOf, type Foot, type Legs, type Pose } from './pose';

/** How one character is put together. All three move the same way, only the drawing differs. */
export interface Creature extends Tint {
  id: string;
  name: string;
  legs: Legs;
  /** Keeps blinking and breathing out of step with the others. */
  offset: number;
  /** Draw the pose into an empty frame. The rim is added afterwards. */
  build(f: Frame, pose: Pose): void;
}

/** A leg from the hip to the foot, and the foot itself. (x, y) of the hip is a pixel. */
export function leg(f: Frame, hipX: number, hipY: number, foot: Foot, sole: readonly string[], ankle: number, value: number): void {
  const top = 14 - sole.length - foot.lift;
  if (top > hipY) f.line(hipX, hipY, foot.x + ankle, top, value);
  f.stamp(sole, foot.x, top);
}

/**
 * Bend a finished body to the pose, then put the face on in one piece, so
 * leaning never tears the eyes. `belly` is the row that stretches.
 */
export function bend(b: Frame, pose: Pose, belly: number, pivot: number, face: readonly string[], x: number, y: number): void {
  b.stretch(belly, pose.stretch);
  b.lean(pivot, pose.lean);
  b.stamp(face, x + tilt(y - pose.stretch + 1, pivot, pose.lean), y - pose.stretch);
}

export function frameOf(c: Creature, pose: Pose): Frame {
  const f = new Frame();
  c.build(f, pose);
  f.outline();
  // the feet kick up dust on the side they slide to
  if (pose.dust) for (let i = 0; i < 5; i++) {
    f.set(pose.feet[0].x - 1 - Math.floor(noise(pose.dust, i) * 4), 13 - Math.floor(noise(i, pose.dust) * 4), DUST);
  }
  return f;
}

/** Turn a creature into what the game draws. */
export const character = (c: Creature): CharacterDef => ({
  id: c.id, name: c.name, color: c.color, shade: c.shade,
  draw(g, player, view) {
    frameOf(c, poseOf(player, view, c.legs, c.offset)).paint(g, Math.round(player.x), Math.round(player.y), player.facing, c);
  },
});
