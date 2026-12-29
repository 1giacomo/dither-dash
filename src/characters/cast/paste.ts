import { noise } from '../../design/glitch';
import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { footAt } from '../pose';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A proud mother duck. The little ones are copies, and not every copy went well. */
const BODY = [
  'a...........',
  'aa...aaaaa..',
  '.aaaaaaaaaaa',
  '.aaaallllaaa',
  '..aaaallaaaa',
  '..aaaaaaaaa.',
  '....aaaaa...',
];
const HEAD = [
  '..aaaa...',
  '.aaaaaa..',
  'aaaaaaaa.',
  'aaaaaaaaa',
  'aaaaaaeee',
  'aaaaaaaee',
  '.aaaaaa..',
];
const SMALL = [
  '..aaa.',
  '.aaaa.',
  '.aanae',
  'aaaaa.',
  '.aaa..',
];

export const paste: Creature = {
  id: 'paste', name: 'Paste', ...COAT.duck, offset: 29.7, back: 2, onWall: 2,
  dance: { tempo: 2.1, steps: ['chorus', 'groove', 'step', 'chorus'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 22, stance: 7, lift: 3 }, front: 6, stand: [2, 5] },
  build(out, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', f = new Frame();
    leg(f, 3, 11, sliding ? { x: 7, lift: 1 } : pose.feet[0], ['eee'], 1, SHADE);
    leg(f, 5, 11, sliding ? { x: 7, lift: 5 } : pose.feet[1], ['eee'], 1, SHADE);
    const b = new Frame(), y = 5 - pose.bob + (pose.thud > 0.4 ? 1 : 0);
    b.stamp(BODY, -4, y);
    if (air || move === 'win') b.path([[3, y + 3], [-1, y + 1 + Math.round(wave(pose, 7) * 3)], [-5, y + Math.round(wave(pose, 7) * 6)]], 3, 'l');
    // counts them, and gets a different number every time
    const back = move === 'idle' && now(pose, 4.4, 1.7), hx = 2, hy = y - 7 - pose.stretch + (move === 'run' ? 1 : 0) + (move === 'walk' && pose.feet[0].lift ? 1 : 0);
    b.stamp(['aaaaa', 'aaaaa'], hx + 1, hy + 6);
    b.stamp(back ? HEAD.map(row => [...row].reverse().join('')) : HEAD, back ? hx - 3 : hx, hy);
    for (const x of back ? [hx - 1, hx + 2] : [hx + 1, hx + 4]) eye(b, x, hy + 1, 3, 3, moodOf(pose, 'open'), { look: [back ? -1 : 1, air ? pose.rise : 0], pupil: [1, 2] });
    f.add(b);

    // each one does what she did a moment ago
    const beat = Math.floor(pose.clock * 2.3), gait = move === 'run' ? { stride: 12, stance: 4, lift: 3 } : { stride: 8, stance: 4, lift: 1 };
    for (let i = 2; i >= 0; i--) {
      const going = move === 'walk' || move === 'run', odd = pose.clock ? noise(beat + i * 3, 300 + i) : 1;
      if (odd < pose.glitch * 0.16) continue;
      const foot = footAt(pose.distance + i * 3, gait, 3), hop = going ? (foot.lift ? 1 : 0) : 0, lag = Math.round((i + 1) * pose.rise * 5);
      const x = -11 - i * 7 - Math.round(Math.max(0, pose.speed) * i) + slip(pose, 310 + i, 3), ground = 13 - Math.max(0, air || sliding ? -lag - (sliding ? 3 * i + 3 : 0) + 2 : 0) + (air || sliding ? Math.min(6, Math.max(0, lag)) : 0);
      const wrong = odd < pose.glitch * 0.42;
      const rows = wrong ? [...SMALL].reverse() : SMALL;
      f.stamp(rows, x, ground - 5 - hop);
      f.stamp([wrong ? '.....' : foot.lift && going ? '.e...' : '.e.e.'], x, ground);
      if (wrong) f.stamp(['.a.a.'], x, ground);
    }
    out.add(f);
  },
  // she goes, the copies wait for instructions
  scatter: (x, y, a, b) => (x < -6 ? { wait: 0.2 + Math.floor((-6 - x) / 7) * 0.06, vx: 0, vy: -20, fall: 80, stay: 0.3 } : { wait: 0, vx: (x - 4) * 3 + (a - 0.5) * 10, vy: -20 - b * 14, fall: 60 - y }),
};
