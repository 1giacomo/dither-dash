import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, now, slip, wave, type Mood } from './kit';

/** A snail that is still loading. It has been for years, and it is fine with that. */
export const buffer: Creature = {
  id: 'buffer', name: 'Buffer', ...COAT.snail, offset: 9.3, back: 6,
  dance: { tempo: 1.1, steps: ['wave', 'robot', 'moonwalk'] },
  legs: { walk: { stride: 16, stance: 8, lift: 1 }, run: { stride: 28, stance: 10, lift: 1 }, front: 6, stand: [0, 6] },
  build(out, pose) {
    const f = new Frame(), { move } = pose, moving = move === 'walk' || move === 'run', air = move === 'jump' || move === 'fall';
    const long = move === 'run' ? 3 : move === 'walk' ? 1 : air ? 2 : 0, tail = -6 - long, nose = 11 + long;
    // the foot: its arches stay where they are on the ground while the body passes over them
    for (let x = tail; x <= nose; x++) {
      const arch = moving && (((x + pose.distance) % 8) + 8) % 8 < 3;
      for (let y = x < tail + 3 ? 13 : 11; y < 14; y++) if (!(arch && y === 13)) f.set(x, y, y === 13 ? SHADE : MAIN);
    }
    const nod = pose.stretch + (pose.thud > 0.4 ? -2 : 0), hy = 3 - nod;
    f.path([[nose - 3, 10], [nose - 1, hy]], 3, 'a');
    f.disc(nose, hy + 1, 2.7, 'a', 'b');
    f.stamp(move === 'win' ? ['n.n', '.n.'] : ['nn'], nose + (move === 'win' ? 0 : 1), hy + 2);
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : air ? 'wide' : 'half';
    for (const [i, x] of [nose - 3, nose + 2].entries()) {
      const dx = slip(pose, 50 + i, 3) - Math.round(pose.speed * 2), dy = hy - 5 + Math.round(wave(pose, 0.4, i * 0.4)) + Math.round(pose.rise * 2);
      f.path([[x, hy], [x + dx, dy + 2]], 1, 'c');
      f.disc(x + dx, dy, 2, 'a');
      eye(f, x + dx - 1, dy - 1, 3, 3, mood, { look: [1, 0], pupil: [1, 2], lid: 'a' });
    }

    // the shell arrives when it has loaded
    const s = new Frame(), late = Math.round(pose.speed * (1 + pose.glitch * 6)), hover = pose.clock ? Math.round(pose.glitch * (1.4 + wave(pose, 0.5)) + pose.rise * 3) : 0;
    const cx = 1 - late, cy = 5 - Math.max(-1, hover);
    s.disc(cx, cy, 6.6, 'e');
    s.path([[cx - 4, cy - 5], [cx, cy - 6], [cx + 3, cy - 5]], 1, 'a');
    if (move === 'win') s.path([[cx - 3, cy], [cx - 1, cy + 2], [cx + 3, cy - 3]], 2, 'w');
    else {
      // the wheel turns, sticks, and starts again
      const beat = Math.floor(pose.clock * 7), at = pose.clock ? beat - (noise(Math.floor(beat / 5), 7) < pose.glitch * 0.5 ? beat % 5 : 0) : 0;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, behind = (((at - i) % 6) + 6) % 6;
        s.stamp(behind === 0 ? ['ww', 'ww'] : behind === 1 ? ['wl', 'lw'] : behind === 2 ? ['aa', 'aa'] : ['nn', 'nn'], Math.round(cx - 0.5 + Math.cos(a) * 4), Math.round(cy - 0.5 + Math.sin(a) * 4));
      }
    }
    const torn = now(pose, 1.9, 0.35) ? slip(pose, 57, 5) : 0;
    s.slip(cy - 2, cy + 1, torn);
    s.outline(99);
    f.add(s);
    if (air) f.pitch(-pose.rise * 2);
    out.add(move === 'slide' ? f.ontoWall() : f);
  },
  cheer: age => ({ up: age < 0.4 ? 1 : 0, facing: 1, stretch: 0 }),
  // unloads from top to bottom, a row at a time
  scatter: (_x, y) => ({ wait: Math.max(0, y + 6) * 0.018, vx: y % 2 ? 26 : -26, vy: 0, fall: 0 }),
};
