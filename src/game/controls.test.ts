import { describe, expect, it } from 'vitest';
import { capArt, capWord } from '../design/caps';
import { labels } from '../motion/gamepad';
import { POWERS } from '../pieces/powers/kinds';
import { capsFor, CONTROLS, controlsOf, padCap, partOf, withJumpCap, type Control, type ControlName } from './controls';

const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', SENSE = 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)';
const SHOCK = 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', SWITCH = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';

describe('the controls that are shown', () => {
  it('shows what is printed on the gamepad in hand', () => {
    expect([XBOX, SENSE, SHOCK, SWITCH, 'Some gamepad'].map(id => capsFor('jump', id)[0])).toEqual(['xbox bottom', 'dualsense bottom', 'dualshock bottom', 'nintendo bottom', 'xbox bottom']);
    // the names in src/motion/gamepad.ts say the same
    for (const id of [XBOX, SENSE, SHOCK, SWITCH]) {
      const { select, start, jump } = labels(id), word = (part: Parameters<typeof padCap>[0]) => capWord(padCap(part, id));
      expect(word('select').replace('Minus', '−')).toBe(select);
      expect(word('start').replace('Plus', '+')).toBe(start);
      expect(word('bottom').replace('Cross', '✕')).toBe(jump);
    }
  });
  it('has a picture for every control', () => {
    for (const name of Object.keys(CONTROLS) as ControlName[]) {
      expect(capsFor(name, null).length).toBeGreaterThan(0);
      for (const cap of [...capsFor(name, null), ...capsFor(name, XBOX)]) expect(capArt(cap).w).toBeGreaterThan(0);
    }
  });
  it('has the d-pad up for building, left for yes and no, right for shuffling, and down for the flag', () => {
    const pad = (name: ControlName) => CONTROLS[name].pad.join();
    expect([pad('build'), pad('help'), pad('answer'), pad('shuffle'), pad('practice')]).toEqual(['up', 'west', 'west', 'east', 'down']);
  });
  it('never has two things on one button, neither while running nor while building', () => {
    for (const mode of ['run', 'build'] as const) for (const id of [XBOX, SENSE, SHOCK, SWITCH, null]) {
      const all = controlsOf(mode).flatMap(name => (id === null ? CONTROLS[name].keys : CONTROLS[name].pad.map(p => partOf(p, id))) as string[]);
      expect(new Set(all).size, `${mode} ${id}`).toBe(all.length);
    }
  });
  it('is short, and keeps the dance and the gestures to itself', () => {
    const shown = [...controlsOf('run'), ...controlsOf('build')];
    expect(shown).not.toContain('dance');
    expect(shown).not.toContain('gesture');
    for (const name of shown) { const { does, more = '' }: Control = CONTROLS[name]; expect(Math.max(does.length, more.length), name).toBeLessThanOrEqual(14); }
  });
  it('puts the jump key into the hints of the power-ups', () => {
    expect(withJumpCap('Hold jump in the air', null)).toBe('Hold [Space] in the air');
    expect(withJumpCap('Jump in the air', SWITCH)).toBe('[nintendo bottom] in the air');
    for (const { how } of POWERS) if (how) expect(withJumpCap(how, null), how).toContain('[Space]');
  });
});
