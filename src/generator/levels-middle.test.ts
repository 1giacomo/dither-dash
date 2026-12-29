import { vi } from 'vitest';
import { checkLevels } from './levels';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));
checkLevels(0.5, 3, 0, 2);
