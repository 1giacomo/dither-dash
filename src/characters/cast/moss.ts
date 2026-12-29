import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { now, slip, wave } from './kit';
import { bend, leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';

/** A mop of fur with eyes. Nobody has seen what is underneath, or how many. */
const FUR = [
  '.....aaaaaa.....',
  '...aaeaaaaaaa...',
  '..aaeaaaaaeaaa..',
  '.a.aeaaaaaaeaaa.',
  '..aaeaaaaaaaeaa.',
  '.aaeaaaaaaaaeaa.',
  'a.aeaaaaaaaaaea.',
  '.aaeaaaaaaaaae.a',
  'aaeaaaaaaaaaaeaa',
  '.aeaaeaaeaaeaaea',
  'aaebaebaeabeabea',
  'baecbecbecbecbe.',
];
/** The loose ends, one pattern per step so they swing. */
const FRINGE = ['c.ec.de.dd.ec.e.', '.ce.cd.ed.de.ce.'];
/** The cowlick, blown about by whatever Moss is doing. */
const TUFT = {
  still: ['..a..aa...', '..aa.a..a.', '...aaaaaa.'],
  back: ['aa..a.....', '.aaaa.aa..', '...aaaaaaa'],
  forward: ['....a..aa.', '..aa.aaa..', '...aaaaa..'],
};
/** Where more eyes sometimes open. */
const MORE: readonly [number, number][] = [[-1, 7], [8, 8], [4, 8], [0, 0], [10, 1], [1, 9]];
const SOLE = ['aaa', 'aba'], FAR_SOLE = ['eee', 'eee'];
const FACE = {
  open: ['wn...wn', 'nn...nn', 'nn.e.nn'],
  shut: ['.......', 'nn...nn', '...e...'],
  happy: ['wn...wn', 'nn...nn', '..nnn..', '...n...'],
  hurt: ['n.n.n.n', '.n...n.', 'n.n.n.n'],
};

export const moss: Creature = {
  id: 'moss', name: 'Moss', color: COLOR.moss, shade: COLOR.mossShade,
  dance: { tempo: 2.2, steps: ['squash', 'groove', 'shuffle', 'hop'] },
  offset: 1.3, back: 2, onWall: 2,
  legs: {
    walk: { stride: 12, stance: 6, lift: 1 },
    run: { stride: 24, stance: 8, lift: 2 },
    front: 6, stand: [1, 6],
  },
  build(f, pose) {
    leg(f, 3, 10, pose.feet[0], FAR_SOLE, 1, SHADE);
    leg(f, 6, 10, pose.feet[1], SOLE, 1, MAIN);

    const b = new Frame(), back = -Math.sign(pose.drag);
    b.stamp(FUR, -3, -1);
    b.stamp([FRINGE[pose.feet[0].lift > 0 ? 1 : 0]!], -3 + back, 11);
    const tuft = back < 0 ? TUFT.back : back > 0 ? TUFT.forward : TUFT.still;
    b.stamp(tuft, 0, pose.lift < 0 ? -2 : pose.lift > 0 ? -4 : -3);

    const face = pose.move === 'win' ? FACE.happy : pose.move === 'hurt' ? FACE.hurt : pose.blink ? FACE.shut : FACE.open;
    const look = pose.move === 'jump' ? -1 : pose.move === 'fall' ? 1 : 0;
    // falling along a wall blows the fur up
    if (pose.move === 'slide' || pose.move === 'fall') {
      for (let i = 0; i < 6; i++) b.path([[-1 + i * 2, 0], [-1 + i * 2 + Math.round(wave(pose, 2, i * 0.2)), -4 - (i % 3)]], 1, i % 2 ? 'a' : 'c');
    }
    if (pose.clock && pose.move !== 'hurt') for (const [i, [x, y]] of MORE.entries()) {
      const beat = Math.floor(pose.clock * 0.8 + i * 0.37), open = (pose.clock * 0.8 + i * 0.37) % 1;
      if (noise(beat, i + 40) < pose.glitch * 0.75 && open < 0.7) b.stamp(open < 0.08 || open > 0.62 ? ['nn'] : i % 2 ? ['nw', 'nn'] : ['wn', 'nn'], x, y);
    }
    const drift = slip(pose, 44, 3);
    bend(b, pose, 9, 10, face, 3 + drift, 3 + look + (now(pose, 3.1, 0.2) && pose.glitch > 0.4 ? 2 : 0));
    // the fur is not all in the same place yet
    const late = pose.glitch * 3.4 * pose.speed;
    if (pose.clock && late > 0.4) for (let y = -3; y < 10; y += 2) b.slip(y, y + 1, -Math.round(noise(y + 20, Math.floor(pose.clock * 7)) * late));
    f.add(b, 0, -pose.bob);
  },
  // the fur drops, the eyes stay a little longer
  scatter: (x, y, a, b) => (y >= 3 && y <= 6 && ((x >= 3 && x <= 4) || (x >= 8 && x <= 9))
    ? { wait: 9, vx: 0, vy: 0, fall: 0, stay: 0.5 }
    : { wait: a * 0.15, vx: (x - 4.5) * (0.5 + b), vy: 0, fall: Math.max(0, 13 - y) * 5 }),
};
