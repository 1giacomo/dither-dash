import { bayer } from '../../design/dither';
import { leg, type Creature } from '../creature';
import { Frame, INK, SHADE } from '../frame';
import { COAT } from './coat';
import { eye, moodOf, now, slip, wave } from './kit';

/** A very dignified penguin. Restarts in the middle of a sentence, from the top. */
const BODY = [
  '...aaaaaa...',
  '..aaaaaaaa..',
  '.aaaaaaaaaa.',
  '.aaaaaaaaaa.',
  '.aaawwwwwwa.',
  '.aaaawwwwwa.',
  '.aaaaawwwaa.',
  'aaaaaaaaaaaa',
  'aaaaaawwwwaa',
  'aaaaawwwwwwa',
  'aaaaawwwwwwa',
  'aaaaawwwwwwa',
  'aaaaawwwwwwa',
  '.aaaawwwwww.',
  '.baaaawwwwb.',
  '..cbbbbbbc..',
];
/** On its belly. Only when nobody important is looking. */
const FLAT = [
  '.........aaaaaa..',
  '...aaaaaaaaaaaaa.',
  '.aaaaaaaaaaaaaaaa',
  'aaaaaaaaaaaaaaaaa',
  'eaaaaaaaaaaaawwww',
  '.eaawwwwwwwwwwww.',
  '...wwwwwwwwwww...',
];

export const boot: Creature = {
  id: 'boot', name: 'Boot', ...COAT.penguin, offset: 51.2, back: 2, onWall: 3,
  dance: { tempo: 1.8, steps: ['step', 'spin', 'sway', 'robot'] },
  legs: { walk: { stride: 10, stance: 5, lift: 1 }, run: { stride: 30, stance: 10, lift: 1 }, front: 6, stand: [1, 6] },
  build(f, pose) {
    const { move } = pose, air = move === 'jump' || move === 'fall', sliding = move === 'slide', b = new Frame();
    const look: [number, number] = [move === 'idle' && now(pose, 5.5, 1.4) ? -1 : 1, air ? pose.rise : 0];
    let top = -4 - pose.bob - pose.stretch + (pose.thud > 0.4 ? 2 : 0);
    if (move === 'run') {
      top = 6 + (Math.floor(pose.distance / 6) % 2 ? 1 : 0);
      b.stamp(FLAT, -6, top);
      b.path([[-6, top + 4], [-9, top + 2]], 2, 'e');
      b.path([[0, top + 3], [-4, top + 1 + Math.round(wave(pose, 3) * 1.5)]], 2, 'e');
      eye(b, 6, top + 1, 3, 3, moodOf(pose, 'half'), { look, pupil: [1, 2], lid: 'c' });
      b.stamp(['nn'], 10, top + 3);
      for (let i = 0; i < 4; i++) f.set(-8 - ((i * 5 + pose.distance) % 9), 13 - ((i * 3 + Math.floor(pose.distance / 3)) % 3), INK);
    } else {
      leg(f, 2, 12, sliding ? { x: 8, lift: 0 } : pose.feet[0], ['lll'], 1, SHADE);
      leg(f, 6, 12, sliding ? { x: 8, lift: 4 } : pose.feet[1], ['lll'], 1, SHADE);
      b.stamp(BODY, -1, top);
      if (pose.stretch > 0) b.stamp([BODY[13]!], -1, top + 16);
      const flap = air || move === 'win' ? Math.round(wave(pose, 6) * 3) - 3 : 0;
      b.path([[-1, top + 8], [-3, top + 11 + flap], [-3 - (flap ? 2 : 0), top + 13 + flap * 2]], 2, 'e');
      eye(b, 2, top + 2, 3, 3, moodOf(pose, 'half'), { look, pupil: [1, 2], lid: 'c' });
      eye(b, 7, top + 2, 3, 3, moodOf(pose, 'half'), { look, pupil: [1, 2], lid: 'c' });
      b.stamp(move === 'win' || (move === 'idle' && now(pose, 5.5, 0.5, 2)) ? ['nnnn', '.nn.', 'nnn.'] : ['nnnn', '.nn.'], 5, top + 5);
      // a bow tie, because of the occasion
      b.stamp(['e.e', 'eee', 'e.e'], 5, top + 8);
      b.lean(12, move === 'walk' ? (pose.feet[0].lift ? 2 : -2) : Math.min(2, pose.lean));
    }
    // starting up: what has not been drawn yet is only noise
    const t = (pose.clock + 1) % 3.8, start = 0.35 + pose.glitch * 0.75;
    if (pose.clock && pose.glitch > 0.1 && t < start) {
      const height = move === 'run' ? 8 : 17, at = top + Math.floor((t / start) * height);
      b.each((x, y) => { if (y > at && bayer(x & 7, (y + Math.floor(pose.clock * 20)) & 7) < 0.62) b.set(x, y, 0); });
      for (let x = -6; x < 12; x++) if (b.get(x, at)) b.set(x, at, INK);
      b.slip(at + 1, at + 3, slip(pose, 390, 5));
    }
    f.add(b);
  },
  // bows
  cheer: age => ({ up: 0, facing: 1, stretch: age > 0.15 && age < 0.55 ? -3 : age < 0.7 && age > 0.6 ? 1 : 0 }),
  // shuts down: two halves close to a line, and the line goes out
  scatter: (_x, y, a) => ({ wait: a * 0.02, vx: 0, vy: (5 - y) * 1.02, fall: 0, stay: Math.abs(y - 5) < 3 ? 0.35 : 0 }),
};
