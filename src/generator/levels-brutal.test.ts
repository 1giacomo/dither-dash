import { expect, it, vi } from 'vitest';
import { mapById } from '../maps';
import { generate } from './index';
import { checkLevels, wallJumps } from './levels';
import { canClimb } from './walls';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));
checkLevels(1, 3, 0, 2);

// only once the movement has wall jumps
it.skipIf(!canClimb)('ask for a climb now and then', { timeout: 60_000 }, () => {
  const jumps = Array.from({ length: 12 }, (_, i) => wallJumps(generate({ map: mapById('fake-leftwards'), seed: i + 1, difficulty: 0.8 })));
  expect(jumps.filter(n => n > 0).length).toBeGreaterThanOrEqual(2);
});
