import { COLOR } from '../../design/palette';
import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { eye, now, slip, wave, type Mood } from './kit';

/** A bat for whom every step is a performance. Leaves copies of itself in the air. */
const HEAD = [
  'aa.........aa',
  'aea.......aea',
  'aeea.....aeea',
  'aeeea...aeeea',
  '.aeeaaaaaeea.',
  '..aaaaaaaaa..',
  '..aaaaaaaaa..',
  '..aaaaaaaaa..',
  '..aaaaaaaaa..',
  '...aaannaa...',
  '...aawaawa...',
];
const CAPE = ['...eeaaaee...', '..eeeaaaeee..', '..eeeeaeeee..', '..eeeeeeeee..', '.eeeedeeedee.', '.eeedeeedeee.', 'eeedeeedeeeee', 'e.eeee.eeee.e'];
const WING = [
  '............aa',
  '........aaaaee',
  '....aaaaeeeeee',
  '.aaaeeeedeeeee',
  'aeeeeedeeeeeee',
  'eeeeedeeeeeee.',
  'ee.eedeeeee...',
  'e...ee.eee....',
];

const FAR_WING = [
  'ee...........',
  'aeee.........',
  '.aeeee.......',
  '..aeeeee.....',
  '..aeeeeeee...',
  '...aeeeeeeee.',
  '....e.eeeeeee',
  '........eeeee',
];

export const echo: Creature = {
  id: 'echo', name: 'Echo', color: COLOR.bat, shade: COLOR.batShade, offset: 6.4, back: 1, onWall: 1,
  dance: { tempo: 1.7, steps: ['chorus', 'spin', 'sway', 'cheer'] },
  legs: { walk: { stride: 14, stance: 7, lift: 2 }, run: { stride: 26, stance: 8, lift: 3 }, front: 6, stand: [2, 5] },
  build(out, pose) {
    const hanging = pose.move === 'slide', f = new Frame(), air = pose.move === 'jump' || pose.move === 'fall';
    const flourish = pose.move === 'win' || (pose.move === 'idle' && now(pose, 5, 0.9, 1)), spread = air || flourish;
    leg(f, 4, 11, pose.feet[0], ['ee'], 0, SHADE);
    leg(f, 6, 11, pose.feet[1], ['ee'], 0, SHADE);
    const b = new Frame();
    if (spread) {
      const flap = pose.move === 'jump' ? 2 : pose.move === 'fall' ? -3 : Math.round(wave(pose, 3));
      const wing = new Frame();
      wing.stamp(WING, -11, 2 + flap);
      if (pose.move === 'win') wing.each((x, y, value) => b.set(9 - x, y, value));
      // the far wing beats against the near one, so both stay behind
      else b.stamp(FAR_WING, -10, air ? -2 - flap : -5 + flap);
      b.add(wing);
      b.stamp(['..aaaaa..', '.aaaaaaa.', '.baaaaab.', '..baaab..', '...ccc...'], 0, 5);
    } else if (pose.move === 'run') {
      // the cape streams out behind
      for (let i = 0; i < 13; i++) {
        const y = 6 + Math.round(i * 0.12 + Math.sin(pose.clock * 26 - i * 0.7) * (i / 9));
        for (let j = 0; j < 6 - Math.floor(i / 4); j++) b.set(4 - i, y + j, SHADE);
      }
      b.stamp(['.aaaaa.', 'eaaaaaa', 'eeaaaaa', '.eaaaa.', '..eee..'], 2, 6);
    } else {
      b.stamp(CAPE, -2, 5);
      if (pose.move === 'walk') b.slip(10, 12, -1);
    }
    b.stretch(9, pose.stretch);
    const top = -5 - pose.stretch, ear = slip(pose, 6, 3);
    b.stamp(HEAD, -2, top);
    if (ear) { b.stamp(['xx', 'xxx', 'xxxx'], -2, top); b.stamp(['aa', 'aea', 'aeea'], -2 + ear, top - 1); }
    const mood: Mood = pose.move === 'hurt' ? 'wide' : pose.move === 'win' ? 'happy' : pose.blink ? 'shut' : spread ? 'open' : 'angry';
    const look: [number, number] = [pose.move === 'idle' ? (now(pose, 3, 1.4) ? -1 : 1) : 1, 0];
    eye(b, 1, top + 5, 3, 3, mood, { look, pupil: [1, 2], nose: 1 });
    eye(b, 6, top + 5, 3, 3, mood, { look, pupil: [1, 2], nose: -1 });
    // standing still it hides behind its cape, only the eyes show
    if (pose.move === 'idle' && !spread) b.stamp(['eeeeeeeeeee', 'eeeeeeeeeee', 'eedeeeeedee', '.eeeeeeeee.'], -1 + (now(pose, 3, 1.4) ? -1 : 0), top + 8);
    b.lean(11, pose.lean);
    f.add(b, 0, -pose.bob);

    const whole = hanging ? f.flipped() : f;
    if (hanging) whole.path([[5, -1], [9, -3]], 2, 'e'); // one claw in the wall
    out.add(whole);
    // the same moment again, and again
    const far = pose.glitch * (pose.move === 'idle' ? 1.2 + wave(pose, 0.3) : 5);
    if (pose.clock && far >= 1) {
      const dy = -Math.round(pose.rise * far);
      out.ghost(whole, -Math.round(far) * (air ? 0 : 1), dy, 0.5);
      if (pose.glitch > 0.3) out.ghost(whole, -Math.round(far * 2) * (air ? 0 : 1), dy * 2, 0.22);
    }
  },
  // goes up in smoke, slowly, so that everyone can see it
  scatter: (_x, y, a, b) => ({ wait: (13 - y) * 0.008, vx: Math.sin(y * 0.8 + a * 2) * 9, vy: -10 - b * 18, fall: -10 }),
};
