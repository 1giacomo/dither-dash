import { vi } from 'vitest';
import { checkLevels } from './levels';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));
checkLevels(1, 3, 1, 2);
