import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, toneAt } from '../frame';
import type { Gait } from '../pose';
import { COAT } from './coat';
import { chain, eye, fourLegs, layer, moodOf, now, slip, wave } from './kit';

/** An elephant with a perfect memory. The one thing it can't remember is how long its trunk is. */
const BODY = [
  '...aaaaaaaaa..',
  '.aaaaaaaaaaaa.',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'baaaaaaaaaaaab',
  '.cbbbbbbbbbbc.',
];
const WALK: Gait = { stride: 16, stance: 8, lift: 1 }, RUN: Gait = { stride: 28, stance: 10, lift: 3 };
/** Pixels from one piece of the trunk to the next. Each is at least as thick, so it never comes apart. */
const PIECE = 2;

export const meg: Creature = {
  id: 'meg', name: 'Meg', ...COAT.elephant, offset: 57.8, back: 4,
  dance: { tempo: 1.6, steps: ['stomp', 'step', 'chorus', 'sway'] },
  legs: { walk: WALK, run: RUN, front: 7, stand: [0, 6] },
  build(out, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', f = new Frame(), y = 2 - pose.bob + (pose.thud > 0.4 ? 2 : 0);
    fourLegs(f, pose, [-7, 1, -4, 4], y + 6, WALK, RUN, ['aaaa', 'aaaa', 'lala'], ['eeee', 'eeee', 'eeee'], 1);
    f.path(chain(-7, y + 2, 4, 1.4, i => -0.9 + 0.5 * wave(pose, 1, -i * 0.12)), 1, 'd');
    f.stamp(BODY, -8, y);
    const hy = y - 5 - pose.stretch;
    f.disc(6, hy + 4, 5.4, 'a', 'b');

    // Always in one piece. It only gets too long now and then, and then it rolls up: in front there is no room, that's where the walls are
    const loose = pose.clock > 0 && pose.glitch > 0.1 && move !== 'hurt';
    const raised = move === 'win' || (loose && move === 'idle' && now(pose, 5.7, 1.7));
    const count = loose || raised ? 6 + Math.round(pose.glitch * (3 + 2 * wave(pose, 0.21))) : 5;
    const curl = 0.62 + 0.2 * wave(pose, 0.35), sway = 0.12 * wave(pose, 0.6), trunk = new Frame();
    let x = raised ? 9 : 10, ty = hy + 4;
    for (let i = 0; i < count; i++) {
      // hanging: down, and what is too long goes back in and up. Raised: out, up, and the tip to the front
      const angle = raised ? (i < 1 ? 0 : i < 4 ? -1.5 : -1.1 + sway * 3) : (loose ? 1.4 : 1.35) + sway + Math.max(0, i - 3) * (loose ? curl : 0) - pose.rise * 0.1;
      const thick = raised ? (i < count - 2 ? 3 : 2) : i < 3 ? 4 : i < count - 2 ? 3 : 2;
      for (let k = 0; k < thick; k++) for (let j = 0; j < thick; j++) {
        const px = Math.round(x) + k, py = Math.min(13, Math.round(ty) + j);
        trunk.set(px, py, toneAt(i === count - 1 ? 'l' : i % 2 ? 'b' : 'a', px, py));
      }
      x += Math.cos(angle) * PIECE; ty += Math.sin(angle) * PIECE;
    }
    layer(f, trunk);
    // a small tusk, and an ear that hears yesterday
    f.stamp(['w.', 'ww'], 8, hy + 8);
    eye(f, 6, hy + 2, 3, 3, moodOf(pose, 'open'), { look: [move === 'idle' && now(pose, 4.9, 2) ? -1 : 1, air ? pose.rise : 0], pupil: [2, 2] });
    const flap = Math.round((air || move === 'win' ? 3 : 1) * wave(pose, air ? 4 : 0.7)), ex = -0.5 + slip(pose, 410, 3);
    f.path([[ex + 2, hy], [ex - flap, hy + 5]], 1, 'n');
    f.disc(ex - flap * 0.5, hy + 3, 5.2, 'n');
    f.disc(ex - flap * 0.5, hy + 3, 4.4, 'a', 'c');
    f.disc(ex + 0.5 - flap * 0.5, hy + 3.5, 2.4, 'e');
    // remembers exactly where it stood
    if (pose.clock && (move === 'walk' || move === 'run')) out.ghost(f, -5 - Math.round(noise(Math.floor(pose.clock * 3), 411) * 4), 0, pose.glitch * 0.35);
    out.add(sliding ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.7 ? Math.round(Math.sin((age / 0.7) * Math.PI) * 4) : 0, facing: 1, stretch: 0 }),
  // too heavy to fly: slumps
  scatter: (x, y, a) => ({ wait: Math.max(0, 13 - y) * 0.004, vx: (x - 1) * 2.2, vy: 0, fall: Math.max(0, 13 - y) * (14 + a * 10), stay: 0.15 }),
};
