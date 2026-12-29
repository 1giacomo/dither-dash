import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, now, slip, wave, type Mood } from './kit';

/** A jellyfish with its head in the clouds. Its arms arrive out of order. */
const BELL = [
  '....aaaaaa....',
  '..aaaaaaaaaa..',
  '.aaaaaaaaaaaa.',
  'aaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaa',
  'baaaaaaaaaaaab',
  'cbbaaaaaaaabbc',
  '.dd.dccccd.dd.',
];
const THIN = ['...aaaa...', '..aaaaaa..', '.aaaaaaaa.', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', 'baaaaaaaab', '.cbbaabbc.', '..dd.ddd..'];
const WIDE = ['.....aaaaaaaa.....', '..aaaaaaaaaaaaaa..', 'aaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaa', 'abaaaaaaaaaaaaaaba', 'cc.bbaaaaaaaabb.cc', 'd...ddccccccdd...d'];

export const drift: Creature = {
  id: 'drift', name: 'Drift', ...COAT.jelly, offset: 15.1, back: 3, onWall: 1,
  dance: { tempo: 1.3, steps: ['float', 'wave', 'squash', 'spin'] },
  legs: { walk: { stride: 16, stance: 8, lift: 2 }, run: { stride: 30, stance: 9, lift: 3 }, front: 7, stand: [2, 6] },
  build(f, pose) {
    const { move } = pose, up = move === 'jump', down = move === 'fall', sliding = move === 'slide', still = move === 'idle';
    const pulse = pose.clock && !up && !down ? Math.round(0.5 + 0.5 * wave(pose, 0.45)) : 0;
    const bell = up ? THIN : down ? WIDE : BELL, dx = sliding ? -3 : 0;
    const left = 5 - bell[0]!.length / 2 + dx, top = (up ? -6 : down ? -4 : -4 + (pose.thud > 0.4 ? 2 : 0)) - pulse - pose.bob - pose.stretch;
    const hem = top + bell.length - 1;

    // four arms; a planted tip stays planted, the loose ones wave
    for (let i = 0; i < 4; i++) {
      const foot = i === 1 ? pose.feet[0] : i === 2 ? pose.feet[1] : null, root = i * 3 + dx;
      const end = foot && !up && !down && !sliding ? 13 - foot.lift : up ? 13 + (i % 2) : down ? hem + 6 : 11 + (i % 2);
      const tip = foot && !up && !down && !sliding ? foot.x : root + (down ? Math.round((i - 1.5) * 3) : up ? 0 : -pose.drag);
      for (let y = hem; y <= end; y++) {
        const t = (y - hem) / Math.max(1, end - hem), sway = Math.sin(pose.clock * 5 + i * 1.3 - y * 0.7) * (foot && y > end - 2 ? 0 : 1.1) * (pose.clock ? 1 : 0);
        // pieces of arm that were delivered to the wrong place, never the tip
        const beat = Math.floor(pose.clock * 5 + i * 0.4), lost = pose.clock && y < end - 1 && noise(beat + (y >> 1) * 7, i + 5) < pose.glitch * 0.16;
        const x = Math.round(root + (tip - root) * t + sway) + (lost ? (noise(beat, y >> 1) < 0.5 ? -3 : 3) : 0);
        f.set(x, y, i % 2 ? MAIN : SHADE);
      }
      if (foot && end === 13 - foot.lift) f.stamp([i === 2 ? 'aa' : 'ee'], tip, end);
    }
    if (sliding) for (const y of [2, 6]) f.path([[6, y + 1], [9, y - 1 + Math.round(wave(pose, 2, y * 0.1))]], 2, 'c');

    const b = new Frame();
    b.stamp(bell, left, top);
    // the lid does not always know where the pot is
    b.slip(top, top + 2, slip(pose, 90, 5));
    b.stamp(['ll', 'l.'], left + (down ? 4 : 3), top + 1);
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : up || down ? 'open' : 'half';
    // looking at something nice, up there
    const look: [number, number] = [still && now(pose, 6, 2.6) ? -1 : 1, down ? 1 : -1], ey = top + (up ? 3 : down ? 1 : 2);
    for (const [i, x] of [0, 5].entries()) eye(b, x + dx + (still && look[0] < 0 ? -1 : 0), ey + (pose.glitch > 0.3 && now(pose, 2.9, 0.5, i * 0.2) ? 1 : 0), 4, 4, mood, { look: mood === 'half' ? [look[0], 1] : look, pupil: [2, 2], lid: 'd' });
    b.stamp(move === 'win' ? ['n.n', '.n.'] : ['nn'], 4 + dx - (still && look[0] < 0 ? 1 : 0), ey + 4);
    b.lean(12, pose.lean);
    f.add(b);
  },
  // forgets to fall down afterwards
  cheer: age => ({ up: Math.round(6 * Math.sin(Math.min(1, age / 0.9) * Math.PI)), facing: 1, stretch: 0 }),
  // floats off, still thinking about something else
  scatter: (x, y, a, b) => ({ wait: a * 0.12, vx: Math.sin(y * 0.9) * 10 + 4, vy: -14 - b * 12 - (x & 1) * 4, fall: -14 }),
};
