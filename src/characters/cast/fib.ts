import { COLOR } from '../../design/palette';
import { leg, type Creature } from '../creature';
import { Frame, SHADE } from '../frame';
import { chain, eye, now, slip, wave } from './kit';

/** A smug fox. The tail is so big that it arrives late. */
const HEAD = [
  '.aa.....aa....',
  '.aea...aea....',
  '.aeea.aeea....',
  '.aaaaaaaaa....',
  'aaaaaaaaaaa...',
  'aaaaaaaaaaa...',
  'aaaaaaaaaaaa..',
  'laaaaaaaaaaaan',
  'wwlaaaalwwwww.',
  '.wwwwwwwwwwn..',
  '...wwwwwww....',
];
const BODY = ['..aaaa', '..aalw', '.aaalw', '.aaalw', '.baalw', '.bbaaa'];
const SOCK = ['eee', 'eee'];
const TAIL = [1, 1.7, 2.4, 2.9, 3, 2.7, 2, 1.1];

export const fib: Creature = {
  id: 'fib', name: 'Fib', color: COLOR.fox, shade: COLOR.foxShade, offset: 0.4, back: 2, onWall: 3,
  dance: { tempo: 1.9, steps: ['sway', 'spin', 'limbo', 'cheer'] },
  legs: { walk: { stride: 20, stance: 10, lift: 2 }, run: { stride: 32, stance: 10, lift: 3 }, front: 8, stand: [2, 6] },
  build(out, pose) {
    const sliding = pose.move === 'slide', f = sliding ? new Frame() : out;
    const fast = Math.abs(pose.speed), late = Math.round(pose.glitch * 5 * fast) - slip(pose, 3, 4);
    // on the wall it carries its tail in front of it, like a fur stole
    const tail = chain((sliding ? 5 : 0) - late, 11 - Math.round(pose.thud * pose.glitch * 9), TAIL.length, sliding ? 1.4 : 1.7, i =>
      (sliding ? 3.3 - i * 0.24 : -0.1 + pose.rise * 1.1 + i * 0.23 * (1 - fast)) + 0.2 * wave(pose, pose.move === 'win' ? 2 : 0.45 + fast, -i * 0.12));
    tail.slice(1).forEach(([x, y], i) => f.disc(x, y, TAIL[i]!, i > 5 ? 'w' : i > 4 ? 'l' : 'a', i > 4 ? 'w' : 'c'));

    const [back, front] = pose.feet;
    if (sliding) { back.x = 0; front.x = 5; front.lift = 0; }
    leg(f, 3, 9, back, SOCK, 1, SHADE);
    leg(f, 6, 9, front, SOCK, 1, SHADE);
    const b = new Frame();
    b.stamp(BODY, 2, 5);
    b.stamp(HEAD, -2, -5);
    const mood = pose.move === 'hurt' ? 'dead' : pose.move === 'win' ? 'happy' : pose.blink || (pose.move === 'walk' && now(pose, 2, 1)) ? 'shut' : 'half';
    const look: [number, number] = [pose.move === 'idle' ? (now(pose, 5, 1.4) ? -1 : 1) : 1, pose.move === 'jump' ? -1 : 1];
    b.stretch(9, pose.stretch);
    b.lean(10, pose.move === 'idle' || pose.move === 'walk' || sliding ? -1 : pose.lean);
    const dx = pose.move === 'run' ? 2 : pose.move === 'skid' ? 2 : 0;
    eye(b, 1 + dx, -1 - pose.stretch, 3, 3, mood, { look });
    // a wink every now and then
    eye(b, 5 + dx, -1 - pose.stretch, 3, 3, pose.move === 'win' && now(pose, 0.9, 0.5) ? 'half' : mood, { look });
    f.add(b, 0, -pose.bob);
    if (sliding) out.add(f.mirrored());
  },
};
