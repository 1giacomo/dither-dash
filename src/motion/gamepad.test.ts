import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { together } from './controls';
import { Gamepads, labels, type PadState } from './gamepad';

const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const A = 0, B = 1, X = 2, Y = 3, LT = 6, RT = 7, VIEW = 8, MENU = 9, L3 = 10, R3 = 11, DOWN = 13, LEFT = 14, RIGHT = 15;

/** A gamepad on the table. */
class Fake {
  axes = [0, 0, 0, 0];
  on = new Set<number>();
  constructor(readonly index = 0, readonly id = XBOX, readonly mapping = 'standard') {}
  get buttons() { return Array.from({ length: 17 }, (_, i) => ({ pressed: this.on.has(i), value: +this.on.has(i) })); }
  stick(x: number, y = 0) { this.axes[0] = x; this.axes[1] = y; }
  right(x: number, y = 0) { this.axes[2] = x; this.axes[3] = y; }
}

let there: (PadState | null)[] | null, pad: Fake, pads: Gamepads, used: string[], lost: number, now: number;
beforeEach(() => {
  there = [pad = new Fake()]; used = []; lost = 0; now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  pads = new Gamepads({ source: () => there, onUse: id => used.push(id), onLost: () => lost++ });
  pads.read();
});
afterEach(() => { vi.restoreAllMocks(); });

const words = (f: object) => Object.entries(f).filter(([, v]) => v).map(([k]) => k).join(' ');
/** What is on in the next tick, as words. */
const on = () => { now += 1000 / 60; return words(pads.read()); };
const hold = (...buttons: number[]) => { pad.on = new Set(buttons); };

describe('playing with a gamepad', () => {
  it.each([
    [A, 'jump'], [Y, ''], [B, 'run'], [X, 'run'], [4, 'run'], [5, 'run'], [6, 'run'], [RT, 'run'],
    [LEFT, ''], [RIGHT, ''], [DOWN, ''], [VIEW, ''], [MENU, ''],
  ])('button %i means "%s"', (button, meaning) => {
    hold(button); expect(on()).toBe(meaning);
    hold(); expect(on()).toBe('');
  });
  it('takes a trigger that is only half pulled', () => {
    pad = new Fake();
    there = [{ ...pad, buttons: pad.buttons.map((b, i) => (i === RT ? { pressed: false, value: 0.6 } : b)) } as PadState];
    expect(on()).toBe('run');
  });
  it('does not flicker around one point of the stick', () => {
    const seen = [0.1, 0.35, 0.42, 0.35, 0.3, 0.2, 0.35].map(x => { pad.stick(x); return on(); });
    expect(seen).toEqual(['', '', 'right', 'right', 'right', '', '']);
  });
  it('ignores a stick that springs back past the middle, and turns at once when it is meant', () => {
    pad.stick(1); on();
    pad.stick(-0.3); expect(on()).toBe('');
    pad.stick(1); on();
    pad.stick(-0.9); expect(on()).toBe('left');
  });
  it('only drops when the stick is clearly down', () => {
    pad.stick(0.9, 0.4); expect(on()).toBe('right');
    pad.stick(0.75, 0.65); expect(on()).toBe('right');
    pad.stick(0.1, 0.95); expect(on()).toBe('down');
    pad.stick(0.5, 0.86); expect(on()).toBe('right down');
  });
  it('never jumps or walks with the buttons that say something else', () => {
    for (const b of [Y, 12, 13, LEFT, 15]) { hold(b); expect(on(), `button ${b}`).toBe(''); hold(); on(); }
  });
  it('sees a press that began and ended between two ticks', () => {
    hold(A); pads.pressed(); hold(); pads.pressed();
    expect([on(), on()]).toEqual(['jump', '']);
    hold(A); on(); hold(); pads.pressed(); hold(A); pads.pressed();
    expect([on(), on(), on()]).toEqual(['', 'jump', 'jump']);
  });
  it('does not jump because of the press that closed a menu, but runs on', () => {
    hold(A, RT); pad.stick(1); on();
    pads.release();
    expect(on()).toBe('right run');
    hold(RT); on();
    hold(A, RT); expect(on()).toBe('right jump run');
  });
  it('does not turn a press during a death into a new jump after it', () => {
    hold(A); on();
    hold(); pads.pressed(); hold(A); pads.pressed(); // nobody reads while the player is dead
    now += 650;
    expect([on(), on()], 'held all along, so the game waits for the next press').toEqual(['jump', 'jump']);
  });
  it('forgets a tap from long ago', () => {
    hold(A); pads.pressed(); hold(); pads.pressed();
    now += 500;
    expect(on()).toBe('');
  });
});

describe('the right stick', () => {
  const flick = (x: number, y: number) => { pad.right(0); pads.pressed(); pad.right(x, y); return pads.pressed(); };
  it('up dances, any other way is a gesture', () => {
    expect(flick(0, -1)).toEqual(['dance']);
    expect(flick(0.3, -0.9)).toEqual(['dance']);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0.8, -0.6]] as const) expect(flick(x, y)).toEqual(['gesture']);
  });
  it('counts once until it comes back, and not for a thumb that only rests on it', () => {
    expect(flick(0, -1)).toEqual(['dance']);
    expect([0.9, 0.5, 0.8, 1].flatMap(y => { pad.right(0, -y); return pads.pressed(); })).toEqual([]);
    expect(flick(0.4, 0.3)).toEqual([]);
  });
  it('never moves the player', () => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { pad.right(x, y); expect(on()).toBe(''); pad.right(0); on(); }
  });
  it('makes this the gamepad in use', () => { flick(1, 0); expect(used).toEqual([XBOX]); });
  it('says nothing where nobody knows what these axes are, or while it was pushed all along', () => {
    const odd = new Fake(1, 'Some wheel', ''); there = [odd];
    odd.right(0); pads.pressed(); odd.right(1, 1); expect(pads.pressed()).toEqual([]);
    const held = new Fake(2); held.right(0, -1); there = [held];
    expect(pads.pressed()).toEqual([]);
  });
});

describe('the buttons that answer', () => {
  it('start again on top, and build, say yes or shuffle on the d-pad, once per press', () => {
    for (const [button, what] of [[Y, 'again'], [12, 'build'], [LEFT, 'yes'], [RIGHT, 'shuffle']] as const) {
      hold(button); expect(pads.pressed()[0]).toBe(what);
      now += 1000; expect(pads.pressed()).not.toContain(what);
      hold(); pads.pressed();
    }
  });
  it('put the practice flag down on the d-pad', () => { hold(DOWN); expect(pads.pressed()).toContain('flag'); expect(pads.pressed()).not.toContain('flag'); });
  it('can be asked whether they are still held', () => {
    expect(pads.holds('shuffle')).toBe(false);
    hold(RIGHT); pads.pressed();
    expect([pads.holds('shuffle'), pads.holds('yes')]).toEqual([true, false]);
    hold(RIGHT, A); on();
    expect(pads.holds('shuffle')).toBe(true);
    hold(); pads.pressed();
    expect(pads.holds('shuffle')).toBe(false);
  });
  it('are never the stick', () => {
    for (const [x, y] of [[0, -1], [0, 1], [1, 0], [-1, 0]] as const) { pad.stick(x, y); expect(pads.pressed()).toHaveLength(1); pad.stick(0, 0); pads.pressed(); }
  });
});

describe('which gamepad', () => {
  it('is the one that was used last', () => {
    const other = new Fake(2, 'DualSense Wireless Controller');
    there = [pad, null, other];
    pad.stick(1); expect(on()).toBe('right');
    other.on.add(A); expect(on()).toBe('jump');
    other.on.clear(); on();
    pad.stick(0); on(); pad.stick(-1); expect(on()).toBe('left');
    expect(used).toEqual([XBOX, other.id, XBOX]);
  });
  it('none, while another window is in front, and what was held then has to be pressed again', () => {
    hold(A); pad.stick(1); expect(on()).toBe('right jump');
    const pad0 = there;
    there = null; expect(on()).toBe('');
    there = pad0; expect(on()).toBe('right');
    expect(pads.pressed()).not.toContain('ok');
    hold(); on(); hold(A); expect(on()).toBe('right jump');
    expect(lost).toBe(0);
  });
  it('says when the one in use is gone, and only then', () => {
    const idle = new Fake(1);
    there = [pad, idle]; pad.stick(1); on();
    there = [pad]; on(); expect(lost).toBe(0);
    there = []; expect(on()).toBe(''); expect(lost).toBe(1);
    on(); expect(lost).toBe(1);
  });
  it('is not a device whose axes rest at the end, or whose buttons are always on', () => {
    const odd = new Fake(1, 'Some headset', '');
    odd.stick(-1, 1); odd.on.add(A);
    there = [odd];
    expect([on(), on()]).toEqual(['', '']);
    expect(used).toEqual([]);
    odd.stick(0); odd.on.clear(); on();
    odd.stick(-1); odd.on.add(A); expect(on()).toBe('left jump');
  });
});

describe('a gamepad in menus', () => {
  it('says every press once', () => {
    for (const [button, what] of [[A, 'ok'], [B, 'back'], [MENU, 'start'], [VIEW, 'select'], [L3, 'l3'], [R3, 'r3'], [LT, 'l2'], [RT, 'r2']] as const) {
      hold(button); expect(pads.pressed()).toEqual([what]); expect(pads.pressed()).toEqual([]);
      hold(); expect(pads.pressed()).toEqual([]);
    }
  });
  it('does not take running, still going on when the menu opens, for a wish for somebody else', () => {
    hold(RT); expect(on()).toBe('run');
    pads.release(); expect(pads.pressed()).toEqual([]);
    expect(on()).toBe('run');
    hold(); pads.pressed(); hold(RT); expect(pads.pressed()).toEqual(['r2']);
  });
  it('counts the very first press, which is also what makes browsers show the gamepad', () => {
    const fresh = new Fake(3); fresh.on.add(A);
    there = [fresh];
    expect(pads.pressed()).toEqual(['ok']);
  });
  it('repeats a direction that is held, after a moment', () => {
    pad.stick(0.2, 0.9);
    let steps = 0;
    for (let t = 0; t < 700; t += 10) { now += 10; steps += pads.pressed().filter(p => p === 'down').length; }
    expect(steps).toBe(4);
    pad.stick(0, 0); expect(pads.pressed()).toEqual([]);
  });
  it('goes one of four ways, never two at once', () => {
    pad.stick(0.7, 0.71); expect(pads.pressed()).toEqual(['down']);
    pad.stick(0.71, 0.7); expect(pads.pressed(), 'a trembling thumb').toEqual([]);
    pad.stick(0.9, 0.4); expect(pads.pressed()).toEqual(['right']);
    pad.stick(0.7, 0.71); expect(pads.pressed()).toEqual([]);
  });
  it('does not move because the player was running when it opened', () => {
    pad.stick(1); pads.pressed();
    pads.release();
    now += 5000; expect(pads.pressed()).toEqual([]);
    pad.stick(0); pads.pressed(); pad.stick(1);
    expect(pads.pressed()).toEqual(['right']);
  });
  it('says yes with the button that means yes on that gamepad', () => {
    const pro = new Fake(1, 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)');
    there = [pro];
    pro.on.add(1); expect(pads.pressed()).toEqual(['ok']);
    pro.on = new Set([0]); expect(pads.pressed()).toEqual(['back']);
    expect(words(pads.read())).toBe('jump');
  });
  it('knows what is printed on the buttons', () => {
    expect(labels(XBOX)).toMatchObject({ jump: 'A', start: 'Menu' });
    expect(labels('DUALSHOCK 4 (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toMatchObject({ jump: '✕', select: 'Share' });
    expect(labels('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)').select).toBe('Create');
    expect(labels('057e-2009-Pro Controller')).toMatchObject({ jump: 'B', start: '+' });
    expect(labels('')).toMatchObject({ jump: 'A' });
  });
});

describe('keyboard and gamepad together', () => {
  const frame = (what = '') => ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...Object.fromEntries(what.split(' ').filter(Boolean).map(k => [k, true])) });
  it('add up, and the newest of two opposite directions wins', () => {
    let a = frame(), b = frame();
    const read = together({ read: () => a }, { read: () => b }), seen = () => words(read());
    a = frame('right run'); expect(seen()).toBe('right run');
    b = frame('jump'); expect(seen()).toBe('right jump run');
    b = frame('left'); expect(seen()).toBe('left run');
    b = frame(); expect(seen()).toBe('right run');
    b = frame('left'); seen(); a = frame(); seen(); a = frame('right'); expect(seen()).toBe('right');
  });
});

describe('building with a gamepad', () => {
  const next = () => { now += 1000 / 60; return pads.building(); };
  it('says where each button is, and what it means on this gamepad', () => {
    hold(A); expect(next().pressed).toEqual(['bottom', 'ok']);
    hold(A); expect(next().pressed).toEqual([]);
    hold(B); expect(next().pressed).toEqual(['right', 'back']);
    hold(X, 5); expect([...next().pressed].sort()).toEqual(['left', 'r1']);
    there = [pad = new Fake(1, 'Nintendo Switch Pro Controller (Vendor: 057e)')];
    hold(A); expect(next().pressed).toEqual(['bottom', 'back']);
  });
  it('the left stick and the cross choose, again and again while they are held', () => {
    const times = (n: number) => Array.from({ length: n }, () => next().ways).flat();
    pad.stick(1); expect(times(10)).toEqual(['right']);
    expect(times(40).length).toBeGreaterThan(1);
    pad.stick(0); next();
    hold(LEFT); expect(times(10)).toEqual(['left']);
  });
  it('tells the cross, which goes step by step, from the stick, which goes anywhere', () => {
    pad.stick(0.1, -0.1); expect(next()).toMatchObject({ stick: { x: 0, y: 0 }, cross: false });
    pad.stick(0, -1); expect(next().stick.y).toBeCloseTo(-1);
    pad.stick(0.5, 0);
    const { stick: { x }, cross } = next();
    expect([x > 0.05, x < 0.3, cross]).toEqual([true, true, false]);
    pad.stick(0); next();
    hold(LEFT); expect(next()).toMatchObject({ ways: ['left'], cross: true, stick: { x: 0, y: 0 } });
  });
  it('the right stick turns once for every push to the side', () => {
    const turns = () => Array.from({ length: 12 }, () => next().turn).filter(Boolean);
    next();
    pad.right(1, 0); expect(turns()).toEqual([1]);
    pad.right(0, 0); expect(turns()).toEqual([]);
    pad.right(-1, 0.2); expect(turns()).toEqual([-1]);
    pad.right(0, 0); next();
    pad.right(0, 1); expect(turns()).toEqual([]);
  });
  it('what was pressed before building does not count', () => {
    hold(A); now += 16; pads.read(); pads.release();
    expect(next().pressed).toEqual([]);
  });
});
