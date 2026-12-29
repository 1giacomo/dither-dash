import { leg, type Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, mod, moodOf, now, slip, wave } from './kit';

/** A mushroom. SPEAKS VERY LOUDLY. The key is stuck. */
export const caps: Creature = {
  id: 'caps', name: 'Caps', ...COAT.toadstool, offset: 81.5, back: 4, onWall: 4,
  dance: { tempo: 2.0, steps: ['stomp', 'squash', 'twist', 'headbang'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 24, stance: 8, lift: 3 }, front: 6, stand: [1, 5] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide';
    // small letters, small letters, CAPITALS
    const loud = move === 'win' || air ? 1 : pose.clock && pose.glitch > 0.1 && mod(pose.clock, 2.6) > 1.7 && move !== 'hurt' ? 1 : 0;
    const y = 4 - pose.bob + (pose.thud > 0.4 ? 1 : 0), b = new Frame(), wide = 7 + loud * 2.4, tall = 6 + loud * 3 + pose.stretch;
    leg(f, 2, 11, sliding ? { x: 7, lift: 0 } : pose.feet[0], ['lll'], 1, INK);
    leg(f, 6, 11, sliding ? { x: 7, lift: 4 } : pose.feet[1], ['www'], 1, INK);
    for (let row = 0; row < 8; row++) b.stamp([row > 5 ? 'lwwwwwwl' : 'wwwwwwww'], 1, y + row);
    b.stamp(['llllllll'], 1, y);
    // the cap comes down over the eyes when it lands
    const cy = y + 1 + (pose.thud > 0.4 ? 1 : 0) - (move === 'fall' ? 2 : 0), sway = Math.round(pose.drag * -0.6 + wave(pose, 0.5) * 0.5) + slip(pose, 530, 4);
    for (let row = 0; row < tall; row++) {
      const half = wide * Math.sqrt(1 - ((row + 0.3) / tall) ** 2);
      for (let x = Math.round(4.5 - half); x <= Math.round(4.5 + half); x++) b.stamp([row < 1 ? 'e' : row < 2 ? 'c' : 'a'], x + Math.round((sway * row) / tall), cy - row);
    }
    const spots: [number, number][] = loud ? [[-2, -3], [3, -7], [8, -4], [2, -3], [-1, -6]] : [[-1, -2], [4, -4], [8, -2]];
    for (const [x, dy] of spots) b.stamp(loud ? ['.ww', 'www', 'ww.'] : ['ww', 'ww'], x + sway, cy + dy);
    const mood = moodOf(pose, loud ? 'angry' : 'open', 'angry'), look: [number, number] = [1, air ? pose.rise : 0];
    eye(b, 2, y + 2, 3, 3, mood, { look, pupil: [2, 2], nose: 1, lid: 'l' }); eye(b, 6, y + 2, 3, 3, mood, { look, pupil: [2, 2], nose: -1, lid: 'l' });
    b.stamp(['n', 'n', 'n'], 1, y + 2);
    // the mouth is mostly open
    const talk = Math.floor(pose.clock * 7) % 2;
    b.stamp(loud ? (talk ? ['nnnn', 'neen', 'nnnn'] : ['nnnn', 'neen']) : ['.nn.'], 3, y + 5);
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
    // an exclamation mark, or three
    if (loud && pose.clock && !now(pose, 0.5, 0.2)) for (let i = 0; i < 1 + Math.round(pose.glitch * 2); i++) f.stamp(['w', 'w', 'w', '.', 'w'], -8 - i * 3, y - 6 - i);
    if (sliding) f.set(9, y + 3, SHADE);
  },
  // shouts until the end
  scatter: (x, y, a, b) => (y < 6 ? { wait: 0, vx: (x - 4) * 3, vy: -46 - a * 10, fall: 100 } : { wait: 0.12, vx: (x - 4) * 2, vy: 0, fall: 60 + b * 40 }),
};
