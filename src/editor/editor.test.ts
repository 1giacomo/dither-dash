import { describe, expect, it } from 'vitest';
import type { InputFrame, Level } from '../core/types';
import type { GameApi } from '../game/api';
import { MAPS } from '../maps';
import { makePiece } from '../pieces';
import { createWorld, stepPieces, stepWorld } from '../sim/world';
import { replay } from './check';
import { Editor } from './editor';

const map = MAPS[0]!, IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

describe('the solver’s run in debug mode', () => {
  it('has the pieces where they were, also after a freeze', () => {
    const start = map.starts[0]!, right = start.col < 16;
    const level: Level = {
      mapId: map.id, seed: 1, difficulty: 0, start, goal: map.goals[0]!,
      pieces: [{ ...makePiece('power.freeze', 1, start.col, start.row), params: { amount: 0.5 } }, makePiece('platform.moving', 2, right ? 20 : 4, 4)],
    };
    const inputs = Array.from({ length: 90 }, () => IDLE), game = { level, mode: 'edit', shown: null, on() {} } as unknown as GameApi, ed = new Editor(game);
    ed.solution = { solved: true, text: '', path: [], run: replay(level, inputs) };
    const real = createWorld(level), shown = createWorld(level);
    let frozen = 0;
    for (const input of inputs) {
      const before = real.time;
      stepWorld(real, input);
      if (real.time === before) frozen++;
      stepPieces(shown, game.shown!(shown.tick));
      expect([shown.time, shown.pieces[1]!.state]).toEqual([real.time, real.pieces[1]!.state]);
    }
    expect(frozen).toBeGreaterThan(20);
    // when the run is over, everything goes on
    stepPieces(shown, game.shown!(500));
    expect(shown.time).toBeGreaterThan(real.time);
  });
});

describe('looking closely while playing', () => {
  it('starts with a pause made in debug mode, not with the menu’s', () => {
    const level: Level = { mapId: map.id, seed: 1, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] };
    const game = { level, mode: 'play', shown: null, paused: true, speed: 1, god: false, on() {}, stepOnce() {} } as unknown as GameApi, ed = new Editor(game);
    expect(ed.bent).toBe(false);
    ed.step();
    expect(ed.bent).toBe(true);
    game.paused = false;
    expect(ed.bent).toBe(false);
  });
});

describe('changes that were made during the run', () => {
  it('stay when something is undone in debug mode', () => {
    const level: Level = { mapId: map.id, seed: 1, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] };
    const heard: Record<string, (value: unknown) => void> = {};
    const game = {
      level, mode: 'play', shown: null, world: createWorld(level), on: (type: string, f: (value: unknown) => void) => { heard[type] = f; },
      setLevel(l: Level) { game.level = l; game.world = createWorld(l); heard.level!(l); },
    }, ed = new Editor(game as unknown as GameApi);
    const built = { ...level, pieces: [makePiece('block.single', 1, 20, 4)] };
    game.level = built; // nobody says so, see game.swap
    game.mode = 'edit'; heard.mode!('edit');
    ed.add('block.single', { x: 400, y: 100 });
    expect(game.level.pieces).toHaveLength(2);
    ed.undo();
    expect(game.level).toBe(built);
  });
});
