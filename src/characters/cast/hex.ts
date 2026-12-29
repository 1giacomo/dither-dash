import { COAT } from './coat';
import { slip, wave } from './kit';
import { bend, leg, type Creature } from '../creature';
import { Frame, MAIN, SHADE } from '../frame';

/** A cut stone on long legs that is not sure it wants to stay one piece. */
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
  id: 'hex', name: 'Hex', ...COAT.amethyst,
  dance: { tempo: 2.0, steps: ['windmill', 'robot', 'shuffle', 'headstand'] },
  offset: 2.9, back: 0,
  legs: {
    walk: { stride: 20, stance: 10, lift: 2 },
    run: { stride: 36, stance: 11, lift: 4 },
    front: 7, stand: [1, 5],
  },
  build(f, pose) {
    leg(f, 4, 7, pose.feet[0], FAR_SOLE, 0, SHADE);
    leg(f, 6, 7, pose.feet[1], SOLE, 0, MAIN);

    const b = new Frame();
    b.stamp(STONE, -1, -4);
    const face = pose.move === 'win' ? FACE.happy : pose.move === 'hurt' ? FACE.hurt : pose.blink ? FACE.shut : FACE.open;
    const look = pose.move === 'jump' ? -1 : pose.move === 'fall' ? 1 : 0;
    bend(b, pose, 6, 8, face, 3, 1 + look);
    // the dark half and the light half have their differences
    const apart = Math.max(0, Math.round((0.6 + wave(pose, 0.5)) * pose.glitch * 1.6)) + Math.abs(slip(pose, 21, 2));
    if (apart && pose.clock) {
      const split = new Frame();
      b.each((x, y, value) => split.set(x < 4 + Math.round((pose.lean * (8 - y)) / 14) ? x - apart : x, y + (x < 4 ? Math.floor(apart / 2) : 0), value));
      f.add(split, 0, -pose.bob);
    } else f.add(b, 0, -pose.bob);
    // chips circle behind and above it, trailing when it runs
    const chips = 1 + Math.round(pose.glitch * 3);
    for (let i = 0; i < chips; i++) {
      const a = pose.clock * 2.2 + (i / chips) * Math.PI * 2 + 2.5;
      const x = Math.round(2 + Math.cos(a) * (6 + (i % 2))) - pose.drag, y = Math.round(-1 + Math.sin(a) * 4) - pose.lift;
      if (Math.sin(a) > -0.3 || !f.get(x, y)) f.stamp(i % 2 ? ['ae'] : ['.a', 'ae'], x, y);
    }
  },
  // shatters into its facets
  scatter: (x, y) => ({ wait: 0, vx: (Math.floor((x + 2) / 3) - 2) * 9, vy: (Math.floor((y + 4) / 4) - 2) * 7 - 8, fall: 70 }),
};
