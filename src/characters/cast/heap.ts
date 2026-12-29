import { noise } from '../../design/glitch';
import type { Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, now, slip, wave, type Mood } from './kit';

/** An enormous, shy yak. The hair keeps coming and there is nowhere left to put it. */
const HAIR = [
  '......aaaaaa......',
  '....aaaaaaaaaa....',
  '...aaaaaaaaaaaa...',
  '..aaaaaaaaaaaaaa..',
  '..aaaaaaaaaaaaaa..',
  '.aaabaaaaaaaabaaa.',
  '.aabaaabaabaaabaa.',
  '.abaabaabaabaabab.',
  'abaabbabaabbabaaba',
  'abbabbabbabbabbabb',
  'bcabbcabbcabbcabbc',
  'bcbccbccbccbccbccb',
  'cdccdccdccdccdccdc',
  'd.dd.ddd.dd.ddd.dd',
];

export const heap: Creature = {
  id: 'heap', name: 'Heap', ...COAT.yak, offset: 23.4, back: 5,
  dance: { tempo: 1.6, steps: ['headbang', 'sway', 'stomp', 'shuffle'] },
  legs: { walk: { stride: 16, stance: 8, lift: 2 }, run: { stride: 30, stance: 10, lift: 3 }, front: 8, stand: [0, 7] },
  build(f, pose) {
    const { move } = pose, up = move === 'jump', down = move === 'fall', going = move === 'walk' || move === 'run';
    const lift = pose.bob + (up || down ? 1 : 0) + pose.stretch - (pose.thud > 0.4 ? 2 : 0), dx = move === 'slide' ? -4 : 0;
    // four small legs that nobody was meant to see
    for (const [i, foot] of pose.feet.entries()) for (const x of [foot.x - 2, foot.x + 2]) {
      f.line(x + dx, 9, x + dx, 12 - foot.lift, i ? MAIN : SHADE);
      f.stamp(['nn'], x + dx, 13 - foot.lift);
    }
    const b = new Frame(), top = -lift;
    b.stamp(HAIR, -4 + dx, top);
    // falling blows it all up; now everybody can see the legs
    if (down) { b.stamp(Array.from({ length: 4 }, () => 'x'.repeat(24)), -7 + dx, top + 10); for (let i = 0; i < 9; i++) b.path([[-4 + i * 2 + dx, top + 8], [-5 + i * 2.3 + dx, top + 4 - (i % 3) - Math.round(pose.rise * 2)]], 1, i % 2 ? 'c' : 'a'); }
    if (!down) for (let i = 0; i < 5; i++) b.slip(top + 9 + i, top + 9 + i, Math.round(-pose.drag * i * 0.4 + (pose.clock ? wave(pose, 0.5, i * 0.12) * i * 0.3 : 0)));

    // strands that did not stop at the end
    if (pose.clock) for (let i = 0; i < 18; i++) {
      const beat = Math.floor(pose.clock * 1.5 + i * 0.31), run = (pose.clock * 1.5 + i * 0.31) % 1;
      if (noise(beat, i + 130) > pose.glitch * 0.5) continue;
      const x = -4 + i + dx, from = 3 + Math.floor(noise(beat, i + 150) * 5), by = Math.round(run * 6);
      for (let y = 13; y > from + by; y--) b.set(x, top + y, b.get(x, top + y - by));
      for (let y = from; y <= from + by; y++) b.set(x, top + y, i % 2 ? MAIN : SHADE);
    }
    // and what does not fit lies on the floor
    if (!up && !down && move !== 'slide') {
      const spill = Math.round(pose.glitch * (going ? 6 : 4 + 1.4 * wave(pose, 0.3)));
      for (let i = 0; i < spill; i++) { b.set(-5 - i, 13, i % 3 === 1 ? SHADE : MAIN); if (i < spill / 2) b.set(-5 - i, 12, SHADE); if (!going && i < spill - 1) b.set(14 + i, 13, i % 2 ? SHADE : MAIN); }
    }

    // horns, the only part that is in order
    const horn = slip(pose, 140, 2);
    b.path([[0 + dx, top + 1], [-3 + dx, top], [-5 + dx, top - 2], [-5 + dx, top - 4]], 2, 'l');
    b.path([[8 + dx + horn, top + 1], [11 + dx + horn, top], [13 + dx + horn, top - 2], [13 + dx + horn, top - 4]], 2, 'l');
    b.stamp(['w'], -4 + dx, top - 5); b.stamp(['w'], 13 + dx + horn, top - 5);

    // it blows its hair away to see who is there, regrets it, and hides again
    const peek = move === 'idle' ? now(pose, 5, 1.6) : move !== 'walk', sorry = move === 'idle' ? -1 : 1;
    const mood: Mood = move === 'hurt' ? 'dead' : move === 'win' ? 'happy' : pose.blink ? 'shut' : up || down || move === 'slide' ? 'wide' : 'open';
    if (peek) for (const x of [2, 8]) eye(b, x + dx, top + 3, 3, 3, mood, { look: [sorry, down ? 1 : 0], pupil: [2, 2] });
    else for (const x of [2, 5, 8]) b.path([[x + dx, top + 3], [x + 1 + dx, top + 6]], 1, 'd');
    if (move === 'idle' && now(pose, 5, 0.3, 0.3)) b.path([[7 + dx, top + 3], [9 + dx, top - 2]], 1, 'a');
    b.stamp(['.lwwwl.', 'lwnwnwl', '.lwwwl.'], 3 + dx, top + 7);
    if (move === 'win') b.stamp(['n.n', '.n.'], 5 + dx, top + 8);
    b.lean(12, Math.min(2, pose.lean));
    f.add(b);
  },
  cheer: age => ({ up: age < 0.7 ? Math.round(Math.abs(Math.sin(age * 9)) * 2) : 0, facing: 1, stretch: 0 }),
  // comes down like curtains, one strand after the other
  scatter: (x, y, a) => ({ wait: (((x * 5) % 7) + 7) % 7 * 0.03, vx: 0, vy: 6 + a * 4, fall: y < 12 ? 40 : 0 }),
};
