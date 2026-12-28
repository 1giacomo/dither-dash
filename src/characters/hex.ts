import { COLOR } from '../design/palette';
import { bend, leg, type Creature } from './creature';
import { Frame, MAIN, SHADE } from './frame';

/** A cut stone on long legs, with a chip that never quite came off. */
const STONE = [
  '.....w.....',
  '.....a.....',
  '....eaa....',
  '...eeaaa...',
  '..eddaaaa..',
  '.edddaaaaa.',
  'edddaaaaaaa',
  'eddcaaaaaaa',
  'eddcaaaaaab',
  '.edcaaaabb.',
  '..edcaabb..',
  '...edcbb...',
  '....edc....',
];
const SOLE = ['aaa'], FAR_SOLE = ['eee'];
const FACE = {
  open: ['.wn.wn.', '.wn.wn.', '.wn.wn.'],
  shut: ['.......', '.nn.nn.', '.......'],
  happy: ['.wn.wn.', '.wn.wn.', '.......', '..nnn..', '...n...'],
  hurt: ['n.n.n.n', '.n...n.', 'n.n.n.n'],
};

export const hex: Creature = {
  id: 'hex', name: 'Hex', color: COLOR.violet, shade: COLOR.violetShade,
  offset: 2.9,
  legs: {
    walk: { stride: 20, stance: 10, lift: 2 },
    run: { stride: 36, stance: 11, lift: 4 },
    front: 8, stand: [1, 5],
  },
  build(f, pose) {
    leg(f, 4, 7, pose.feet[0], FAR_SOLE, 0, SHADE);
    leg(f, 6, 7, pose.feet[1], SOLE, 0, MAIN);

    const b = new Frame();
    b.stamp(STONE, -1, -4);
    const face = pose.move === 'win' ? FACE.happy : pose.move === 'hurt' ? FACE.hurt : pose.blink ? FACE.shut : FACE.open;
    const look = pose.move === 'jump' ? -1 : pose.move === 'fall' ? 1 : 0;
    bend(b, pose, 6, 8, face, 3, 1 + look);
    // the chip floats next to its gap
    const hover = Math.sin(pose.clock * 2.6) > 0 ? 1 : 0;
    b.stamp(['.a', 'ae'], -1 - pose.drag, -4 - pose.lift + hover);
    f.add(b, 0, -pose.bob);
  },
};
