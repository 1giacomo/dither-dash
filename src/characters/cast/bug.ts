import type { Creature } from '../creature';
import { Frame } from '../frame';
import { footAt, type Gait } from '../pose';
import { COAT } from './coat';
import { arc, eye, now, slip, type Mood } from './kit';

/** A frog at peace with everything. Its eyes have stopped talking to each other. */
const BODY = [
  '...aaaaaaaa...',
  '.aaaaaaaaaaaa.',
  'aaaaaaaaaaaaaa',
  'anaaaaaaaaaana',
  'aannnnnnnnnnaa',
  '.alwwwwwwwwla.',
  '.blwwwwwwwwlb.',
  '..blwwwwwwlb..',
];
const HOP: Gait = { stride: 24, stance: 10, lift: 4 }, LEAP: Gait = { stride: 46, stance: 11, lift: 7 };

export const bug: Creature = {
  id: 'bug', name: 'Bug', ...COAT.frog, offset: 3.1, back: 2,
  dance: { tempo: 1.8, steps: ['hop', 'squash', 'sway', 'cheer'] },
  legs: { walk: HOP, run: LEAP, front: 6, stand: [0, 6] },
  build(out, pose) {
    const f = new Frame(), hopping = pose.move === 'walk' || pose.move === 'run';
    const gait = pose.move === 'run' ? LEAP : HOP, foot = hopping ? footAt(pose.distance, gait, 4) : { x: 0, lift: 0 };
    const air = pose.move === 'jump' ? 1 : pose.move === 'fall' ? -1 : 0, flying = foot.lift > 0 || air !== 0;
    const up = foot.lift + (air ? 3 : 0), croak = pose.move === 'win' ? (pose.clock ? arc((pose.age % 0.9) / 0.7, 4) : 1) : pose.move === 'idle' ? (now(pose, 2.6, 0.9) ? 1 : 0) : 0;
    const squash = pose.thud > 0.4 || (hopping && !flying) ? 1 : 0;

    // back legs: folded beside the body, long when it flies
    const heel = air ? [air > 0 ? -5 : -2, 13] : flying ? [foot.x - 4, 13 - Math.max(0, foot.lift - 2)] : [foot.x - 3, 13];
    if (flying) {
      f.path([[0, 8 - up + 2], [heel[0]! + 1, 11 - Math.floor(up / 2)], [heel[0]!, heel[1]!]], 2, 'c');
      f.path([[8, 8 - up + 2], [air ? 9 : Math.min(9, foot.x + 7), 12 - Math.floor(up / 2)]], 2, 'a');
    } else {
      f.disc(-1.5, 10.5, 2.6, 'a', 'c');
      f.disc(9, 10.5, 2.4, 'a', 'c');
      f.stamp(['aaaa'], foot.x - 4, 13);
      f.stamp(['aaaa'], Math.min(8, foot.x + 8), 13);
      f.stamp(['aa.aa', 'aa.aa'], 1 + Math.round(foot.x / 2), 12);
    }
    const b = new Frame(), y = 4 + squash - up - Math.floor(croak / 2);
    b.stamp(BODY, -2, y);
    // the throat blows up like a balloon
    if (croak) {
      b.disc(4.5, 13, croak > 1 ? 2.5 + croak : 3, 'w');
      b.stamp(['nnnnnnnnnn'], 0, y + 4);
    }

    const mood: Mood = pose.move === 'hurt' ? 'dead' : 'half';
    // each eye does what it likes
    const drift = pose.glitch * 1.6, l = slip(pose, 1, 3), r = slip(pose, 2, 3);
    b.disc(0.5, y - 1 + l, 2.6, 'a');
    b.disc(8.5, y - 1 + r, 2.6, 'a');
    const sleepy = pose.move === 'win' || (pose.clock ? pose.clock % 3.3 < 0.15 : false), late = (pose.clock + 3.3 - pose.glitch * 0.5) % 3.3 < 0.15 && pose.clock > 0;
    eye(b, -1, y - 2 + l, 3, 3, sleepy ? 'shut' : mood, { look: [Math.min(1, 1 - drift * (now(pose, 4, 2.6) ? 1 : 0)), 1], lid: 'b' });
    eye(b, 7, y - 2 + r, 3, 3, pose.move === 'win' || late ? 'shut' : mood, { look: [1, air ? -air : 1], lid: 'b' });
    // dinner flies by above
    if (pose.move === 'idle' && now(pose, 4.3, 0.22)) { b.path([[10, y + 4], [12, y - 9]], 1, 'l'); b.stamp(['nn', 'nn'], 12, y - 10); }
    if (air) b.pitch(air * 2);
    f.add(b);
    out.add(pose.move === 'slide' ? f.ontoWall() : f);
  },
  // does not get up for this, but it has something to say
  cheer: () => ({ up: 0, facing: 1, stretch: 0 }),
  // goes flat first, then drips away
  scatter: (x, y, a, b) => ({ wait: 0, vx: (x - 4.5) * 2.2 + (a - 0.5) * 6, vy: (13 - y) * 0.9, fall: b * 8 }),
};
