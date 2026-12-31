import { describe, expect, it } from 'vitest';
import { capArt, capWord } from '../design/caps';
import { labels } from '../motion/gamepad';
import { POWERS } from '../pieces/powers/kinds';
import { capsFor, CONTROLS, padCap, withJumpCap, type ControlName } from './controls';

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
  it('has a picture for every control, and leaves out what a gamepad can not do', () => {
    for (const name of Object.keys(CONTROLS) as ControlName[]) {
      expect(capsFor(name, null).length).toBeGreaterThan(0);
      for (const cap of [...capsFor(name, null), ...capsFor(name, XBOX)]) expect(capArt(cap).w).toBeGreaterThan(0);
    }
    expect(capsFor('practice', XBOX)).toEqual([]);
  });
  it('has the d-pad up for building, left for yes and no, right for shuffling, and down for nothing', () => {
    const pad = (name: ControlName) => CONTROLS[name].pad.join();
    expect([pad('build'), pad('help'), pad('answer'), pad('shuffle')]).toEqual(['up', 'west', 'west', 'east']);
    for (const { pad } of Object.values(CONTROLS)) expect(pad).not.toContain('down');
  });
  it('puts the jump key into the hints of the power-ups', () => {
    expect(withJumpCap('Hold jump in the air', null)).toBe('Hold [Space] in the air');
    expect(withJumpCap('Jump in the air', SWITCH)).toBe('[nintendo bottom] in the air');
    for (const { how } of POWERS) if (how) expect(withJumpCap(how, null), how).toContain('[Space]');
  });
});
