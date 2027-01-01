/** Characters that belong together, for the player to fill one after the other. */
export interface Collection {
  id: string;
  name: string;
  /** Ids of characters: first the ordinary ones, the strangest last. */
  who: readonly string[];
}

/**
 * Everybody in the game, in collections of 3 to 6. The rule: an animal and all
 * its odd versions (bones, a ghost, a balloon) are always in the same one. The
 * others are together because of where they live or where one finds them.
 */
export const COLLECTIONS: readonly Collection[] = [
  { id: 'dogs', name: 'Foxes and dogs', who: ['fib', 'lag', 'pop', 'fetch', 'daemon'] },
  { id: 'cats', name: 'Cats', who: ['null', 'raw', 'retry', 'tty'] },
  { id: 'birds', name: 'Birds', who: ['paste', 'boot', 'wrap', 'freeze'] },
  { id: 'burrow', name: 'Burrow', who: ['zip', 'lint', 'root', 'zed', 'bare'] },
  { id: 'zoo', name: 'Zoo', who: ['meg', 'skew', 'jitter', 'ping', 'mono', 'trace'] },
  { id: 'herd', name: 'Herd', who: ['crash', 'heap', 'fork', 'bot'] },
  { id: 'night', name: 'Up all night', who: ['echo', 'doze', 'swipe', 'crawl'] },
  { id: 'cold', name: 'Cold blood', who: ['bug', 'alpha', 'undo', 'bit'] },
  { id: 'fish', name: 'Fish', who: ['spike', 'leak', 'phish'] },
  { id: 'seaside', name: 'Seaside', who: ['clip', 'sync', 'drift', 'sprite'] },
  { id: 'dinosaurs', name: 'Dinosaurs', who: ['beta', 'rex', 'tar'] },
  { id: 'garden', name: 'Garden', who: ['moss', 'buffer', 'pin', 'caps'] },
  { id: 'kitchen', name: 'Kitchen', who: ['cookie', 'java', 'kernel', 'toast'] },
  { id: 'home', name: 'At home', who: ['blip', 'socket', 'tick', 'volt'] },
  { id: 'desktop', name: 'Desktop', who: ['floppy', 'cursor', 'draft'] },
  { id: 'dungeon', name: 'Dungeon', who: ['cache', 'brick', 'burn', 'hex', 'stack'] },
  { id: 'sky', name: 'Sky', who: ['float', 'cloud', 'graph'] },
];

/** The collection somebody belongs to. */
export const collectionOf = (id: string): Collection | undefined => COLLECTIONS.find(c => c.who.includes(id));
