import { leg, type Creature } from '../creature';
import { CLEAR, Frame, INK, MAIN } from '../frame';
import { COAT } from './coat';
import { chain, eye, now, slip, wave, type Mood } from './kit';

/** An owl that is up far too early. Its face does not always turn together with its head. */
const HEAD = [
  'a...........a',
  'aaa.......aaa',
  '.aaaaaaaaaaa.',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  'aaaaaaaaaaaaa',
  '.aaaaaaaaaaa.',
];
const BODY = [
  '.eaaaaaaaaaaae.',
  'eeaaaaaaaaaaaee',
  'eealwlwlwlwlaee',
  'eeawlwlwlwlwaee',
  'eealwlwlwlwlaee',
  '.eealwlwlwlaee.',
  '...aaaaaaaaa...',
];
const CLAW = ['a.a'];

export const doze: Creature = {
  id: 'doze', name: 'Doze', ...COAT.owl, offset: 5.2, back: 3, onWall: 3,
  dance: { tempo: 1.2, steps: ['sway', 'twist', 'float', 'squash'] },
  legs: { walk: { stride: 12, stance: 6, lift: 1 }, run: { stride: 20, stance: 7, lift: 2 }, front: 6, stand: [1, 6] },
  build(out, pose) {
    const sliding = pose.move === 'slide', f = sliding ? new Frame() : out;
    const air = pose.move === 'jump' || pose.move === 'fall', shocked = air || pose.thud > 0.3;
    leg(f, 3, 11, pose.feet[0], CLAW, 1, MAIN);
    leg(f, 6, 11, pose.feet[1], CLAW, 1, MAIN);

    const b = new Frame();
    b.stamp(BODY, -3, 5);
    // wings: folded, trailing, or beating for dear life
    if (air || pose.move === 'win') {
      const beat = pose.clock ? Math.sin(pose.clock * (pose.move === 'win' ? 34 : 40)) * 0.7 : 0.2;
      // in the air both wings are behind, one up when the other is down
      for (const side of [-1, 1]) for (const [i, [x, y]] of chain(side < 0 || air ? -2 : 11, side < 0 || !air ? 8 : 6, 5, 1.6, () => (side < 0 ? beat : air ? 0.6 - beat : Math.PI - beat)).entries()) b.disc(x, y + i * 0.3, 2.2 - i * 0.2, 'c', 'e');
    } else if (pose.move === 'run') b.path([[-2, 7], [-5, 9 + Math.round(wave(pose, 5) * 0.8)]], 3, 'e');

    // the head sinks, sinks … and jerks up again
    const drowsy = pose.move === 'idle' && pose.clock ? pose.clock % 4 : 0;
    const nod = sliding ? 3 : drowsy > 3.7 ? -1 : Math.floor(drowsy * 0.95);
    const asleep = sliding || pose.move === 'hurt' || (pose.move === 'idle' && drowsy > 1.4 && drowsy < 3.7) || (pose.move === 'walk' && !now(pose, 3, 0.4));
    const head = new Frame(), top = -4 + nod - pose.stretch;
    head.stamp(HEAD, -2, top);
    const mood: Mood = shocked ? 'wide' : pose.move === 'win' ? 'open' : asleep ? 'shut' : 'half';
    const face = new Frame();
    for (const x of [-1, 5]) {
      if (!asleep) face.disc(x + 1.5, top + 4.5, 2.7, 'd');
      eye(face, x, top + 3, 4, 4, mood, { look: [1, 0], lid: 'c', pupil: [2, 2] });
      if (pose.move === 'run' && x > 0) eye(face, x, top + 3, 4, 4, 'open', { pupil: [1, 2] });
    }
    face.stamp(['ww', 'ww', '.w'], 4, top + 5);
    if (pose.thud || air) face.stamp(['nn'], 4, top + 8);
    // turn the face around the head, in at the other side
    const spin = pose.glitch > 0.1 && now(pose, 5.5 - pose.glitch * 3, 0.55, 2) ? Math.round((((pose.clock + 2) % (5.5 - pose.glitch * 3)) / 0.55) * 13) : slip(pose, 4, 4);
    face.each((x, y, value) => {
      const at = ((((x + 2 + spin) % 13) + 13) % 13) - 2;
      if (head.get(at, y) !== CLEAR) head.set(at, y, value);
    });
    b.add(head);
    b.lean(11, pose.move === 'walk' ? (pose.feet[0].lift ? 2 : -2) : pose.lean);
    f.add(b, 0, -pose.bob);

    // z … Z
    if (asleep && pose.move !== 'hurt' && pose.clock) {
      const t = (pose.clock * 0.55) % 1, big = t > 0.4, rows = big ? [15, 2, 4, 15] : [7, 2, 7];
      const zx = 11 + Math.round(t * 3 + Math.sin(t * 7)), zy = -4 - Math.round(t * 8);
      if (t > 0.08 && t < 0.9) rows.forEach((row, j) => {
        for (let k = 0; k < 4; k++) if (row & ((big ? 8 : 4) >> k)) f.set(zx + k, zy + j, INK);
      });
    }
    if (sliding) out.add(f.mirrored());
  },
  cheer: age => ({ up: age < 0.7 ? Math.round(Math.abs(Math.sin(age * 9)) * 6) : 0, facing: 1, stretch: 0 }),
  // drifts apart like a pillow. Did not wake up.
  scatter: (x, _y, a, b) => ({ wait: 0.05 + a * 0.12, vx: (a - 0.5) * 16 + (x - 4.5) * 0.8, vy: -4 - b * 6, fall: 14 + a * 14 }),
};
