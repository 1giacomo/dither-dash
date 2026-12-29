import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { now, slip } from './kit';
import { bend, leg, type Creature } from '../creature';
import { Frame, INK, MAIN, NIGHT, SHADE } from '../frame';

/** A round little receiver with very bad reception. */
const BODY = [
  '...aaaaaa...',
  '.aaaaaaaaaa.',
  '.awaannnnna.',
  'aawannnnnnna',
  'aaaannnnnnna',
  'bbaannnnnnna',
  'cbbaannnnnab',
  '.dcbbaaaabb.',
  '...edcccc...',
];
const SOLE = ['aaa', 'aaa'], FAR_SOLE = ['eee', 'eee'];
const FACE = {
  open: ['.w..w..', '.w..w..', '.w..w..'],
  shut: ['.......', '.w..w..', '.......'],
  happy: ['.w...w.', '.......', '.w...w.', '..www..'],
  hurt: ['w.w.w.w', '.w...w.', 'w.w.w.w'],
};

export const blip: Creature = {
  id: 'blip', name: 'Blip', color: COLOR.radio, shade: COLOR.radioShade,
  dance: { tempo: 2.1, steps: ['robot', 'shuffle', 'groove', 'spin'] },
  offset: 0, back: 1, onWall: 1,
  legs: {
    walk: { stride: 16, stance: 8, lift: 2 },
    run: { stride: 28, stance: 9, lift: 3 },
    front: 7, stand: [1, 6],
  },
  build(f, pose) {
    leg(f, 3, 9, pose.feet[0], FAR_SOLE, 1, SHADE);
    leg(f, 6, 9, pose.feet[1], SOLE, 1, MAIN);

    const b = new Frame();
    const tipX = 3 - pose.drag, tipY = -3 - pose.lift + Math.floor(Math.abs(pose.drag) / 2);
    b.line(4, 2, 4, 0, SHADE);
    b.line(4, 0, tipX, tipY, SHADE);
    b.stamp(pose.clock % 1.4 < 0.9 ? ['aw', 'aa'] : ['ww', 'ww'], tipX - 1, tipY - 1);
    b.stamp(BODY, -1, 2);

    const look = pose.move === 'jump' ? -1 : pose.move === 'fall' ? 1 : 0;
    const squeezed = pose.stretch < 0 && pose.move === 'win';
    const face = pose.move === 'win' && !squeezed ? FACE.happy : pose.move === 'hurt' ? FACE.hurt : pose.blink || squeezed ? FACE.shut : FACE.open;
    // the picture jumps, rolls and drowns in snow
    const gone = pose.move !== 'hurt' && now(pose, 3.4 - pose.glitch * 2, 0.1 + pose.glitch * 0.3, 0.8);
    const roll = pose.glitch > 0.3 && now(pose, 4.7 - pose.glitch * 2, 0.3) ? Math.floor(pose.clock * 16) % 4 : 0;
    bend(b, pose, 9, 10, gone ? [] : face, 3 + slip(pose, 12, 2), 5 + look + (roll > 1 ? -1 : roll));
    if (gone) {
      const beat = Math.floor(pose.clock * 18);
      b.each((x, y, value) => {
        if (value === NIGHT) b.set(x, y, noise(x * 3 + beat, y * 7 + beat) < 0.42 ? INK : noise(y, x + beat) < 0.3 ? MAIN : NIGHT);
      });
    }
    f.add(b, 0, -pose.bob);
  },
  // switched off: collapses into a line, like an old screen
  scatter: (x, y) => ({ wait: 0, vx: (x - 4.5) * 2.6, vy: 6 - y, fall: 0 }),
};
