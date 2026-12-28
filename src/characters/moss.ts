import { COLOR } from '../design/palette';
import { bend, leg, type Creature } from './creature';
import { Frame, MAIN, SHADE } from './frame';

/** A mop of fur with eyes. Nobody has seen what is underneath. */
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
const SOLE = ['aaa', 'aba'], FAR_SOLE = ['eee', 'eee'];
const FACE = {
  open: ['wn...wn', 'nn...nn', 'nn.e.nn'],
  shut: ['.......', 'nn...nn', '...e...'],
  happy: ['wn...wn', 'nn...nn', '..nnn..', '...n...'],
  hurt: ['n.n.n.n', '.n...n.', 'n.n.n.n'],
};

export const moss: Creature = {
  id: 'moss', name: 'Moss', color: COLOR.mint, shade: COLOR.mintShade,
  offset: 1.3,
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
    bend(b, pose, 9, 10, face, 3, 3 + look);
    f.add(b, 0, -pose.bob);
  },
};
