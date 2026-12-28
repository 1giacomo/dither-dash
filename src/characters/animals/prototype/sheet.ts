import { ANIMALS } from '..';
import { createPlayer } from '../../../sim/world';
import { ditherRamp } from '../../../design/dither';
import { COLOR } from '../../../design/palette';
import { frameOf, facingOf } from '../../creature';
import { poseOf } from '../../pose';
import { drawText } from '../../../design/text';
const q = new URLSearchParams(location.search);
const list = q.has('a') ? ANIMALS.filter(c => q.get('a')!.split(',').includes(c.id)) : ANIMALS;
const Z = Number(q.get('z') ?? 4), CW = 39, CH = 40, flat = q.has('flat');
const base = { ...createPlayer({ x: 0, y: 0 }), grounded: true };
const states: [string, any, any?][] = [
  ['idle', {}], ['walk', { vx: 96 }], ['run', { vx: 152, running: true }],
  ['jump', { grounded: false, vy: -230, vx: 90 }], ['fall', { grounded: false, vy: 230, vx: 90 }], ['slide', { grounded: false, vy: 60, wall: 1, sliding: true }],
  ['win', { finished: true }], ['land', {}, { landed: 0.05 }],
];
const film = q.get('film');
if (q.has('m')) { const want = q.get('m')!.split(','); states.splice(0, states.length, ...states.filter(x => want.includes(x[0]))); }
const cols = film ? 8 : states.length;
const c = document.createElement('canvas'); c.width = cols * CW; c.height = list.length * CH;
c.style.cssText = `display:block;image-rendering:pixelated;width:${c.width * Z}px;height:${c.height * Z}px`;
document.body.append(c);
const g = c.getContext('2d')!;
function draw(time: number) {
  if (flat) { g.fillStyle = COLOR.night; g.fillRect(0, 0, c.width, c.height); }
  else for (let r = 0; r < list.length; r++) ditherRamp(g, { x: 0, y: r * CH, w: c.width, h: CH }, [COLOR.night, COLOR.plum, COLOR.crimson]);
  list.forEach((a, r) => { for (let i = 0; i < cols; i++) {
    const [name, s, extra] = film ? states.find(x => x[0] === film)! : states[i]!;
    const t = film ? time + i * Number(q.get('dt') ?? 0.03) : time;
    const X = i * CW + 17, Y = r * CH + 21;
    const x = film ? Math.round(i * Number(q.get('dx') ?? 3)) : Math.round((s.vx ?? 0) * time);
    const p = { ...base, ...s, x: s.grounded === false ? 0 : x };
    const pose = poseOf(p, { time: t, calm: q.has('calm') }, a.legs, a.offset, { glitch: Number(q.get('g') ?? 0.35), age: t, ...extra });
    if (s.grounded !== false) { g.fillStyle = COLOR.gold; g.fillRect(i * CW + 2, Y + 14, CW - 4, 1); }
    if (s.wall) { g.fillStyle = COLOR.orange; g.fillRect(X + 10, r * CH + 2, 3, CH - 4); }
    const col = flat ? { color: COLOR.gold, shade: COLOR.gold } : a;
    const f = frameOf(a, pose);
    if (flat) f.each((x, y) => { g.fillStyle = COLOR.gold; g.fillRect(X + x, Y + y, 1, 1); }); else f.paint(g, X, Y, facingOf(p), col);
    if (r === list.length - 1) drawText(g, name, i * CW + 3, Y + 15, COLOR.ink);
  } });
}
if (q.has('t')) draw(Number(q.get('t')));
else (function f() { requestAnimationFrame(f); draw(performance.now() / 1000); })();
