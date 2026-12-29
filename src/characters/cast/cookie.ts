import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { CLEAR, Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A cookie. Asks whether you accept it. You said yes yesterday, but it has forgotten. */
const CHIPS = [[-3, -5], [2, -4], [5, -1], [-6, 0], [-4, 4], [1, 5], [4, 3]] as const;

export const cookie: Creature = {
  id: 'cookie', name: 'Cookie', ...COAT.cookie, offset: 74.9, back: 2, onWall: 2,
  dance: { tempo: 2.1, steps: ['windmill', 'cheer', 'groove', 'squash'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 4 }, front: 7, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    const cy = 4 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 1 : 0), cx = 4, b = new Frame();
    leg(f, 2, 10, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 6, 10, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['eee'], 1, SHADE);
    b.disc(cx, cy, 7.2, 'a', 'b');
    // rolls a little when it runs
    const roll = move === 'run' || air ? pose.distance * 0.09 : 0;
    for (const [x, y] of CHIPS) {
      const px = Math.round(cx + x * Math.cos(roll) - y * Math.sin(roll)), py = Math.round(cy + x * Math.sin(roll) + y * Math.cos(roll));
      b.stamp(['ee', 'ee'], px, py);
    }
    // somebody has been here. Somewhere else every time
    const bite = (angle: number, size: number): void => {
      const bx = cx + Math.cos(angle) * 7.6, by = cy - Math.sin(angle) * 7.6;
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (Math.hypot(x, y) <= size) b.set(Math.round(bx + x), Math.round(by + y), CLEAR);
    };
    const beat = Math.floor(pose.clock * 0.8);
    bite(0.95, 2.8);
    if (pose.clock && pose.glitch > 0.1) {
      bite(1.7 + noise(beat, 510) * 1.2, 1 + pose.glitch * 1.6 * noise(beat, 511));
      if (pose.glitch > 0.5) bite(3.4 + noise(beat, 512) * 0.9, 1.6);
      // crumbs
      for (let i = 0; i < 2; i++) {
        const u = (pose.clock * 0.9 + i / 2) % 1;
        f.stamp([i % 2 ? 'a' : 'ee'], Math.round(-5 - i * 3 - pose.drag * u * 2), Math.round(cy + 4 + u * (9 - cy)));
      }
    }
    const asking = move === 'idle' && now(pose, 3.2, 1.4), look: [number, number] = [asking ? 0 : 1, asking ? -1 : air ? pose.rise : 0], mood = moodOf(pose, 'open');
    eye(b, 0 + slip(pose, 513, 2), cy - 2, 4, 4, mood, { look, pupil: [2, 2] }); eye(b, 6, cy - 2, 4, 4, mood, { look, pupil: [2, 2] });
    b.stamp(move === 'win' ? ['n..n', '.nn.'] : asking ? ['.nn.', '.nn.'] : ['nnn'], 3, cy + 3);
    f.add(b);
    // little arms, begging
    const beg = asking ? Math.round(wave(pose, 4)) : 0;
    f.path([[8, cy + 3], [10, cy + (asking || move === 'win' ? 0 + beg : 5)]], 2, 'c');
    f.set(cx - 7, cy, MAIN);
  },
  // crumbles
  scatter: (x, y, a, b) => ({ wait: a * 0.16, vx: (x - 4) * 1.6 + (b - 0.5) * 12, vy: 0, fall: 110 + b * 50 - y }),
};
