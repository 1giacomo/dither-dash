import type { CharacterDef, Level, PlayerState, SimEvent, Vec, View, World } from '../core/types';

export type Status = 'playing' | 'dead' | 'won';

export interface GameEvents {
  /** A different level, or the same one after an edit. */
  level: Level;
  status: Status;
  mode: 'play' | 'edit';
  /** The world has moved on by one tick. To look at, not to change. */
  tick: World;
  /** Everything that happened in one tick. */
  sim: SimEvent[];
}

/** What debug mode and the menus can do with the running game. */
export interface GameApi {
  readonly canvas: HTMLCanvasElement;
  readonly level: Level;
  readonly world: World;
  readonly status: Status;
  character: CharacterDef;
  /** edit: the player stands still, pieces keep moving unless paused. */
  mode: 'play' | 'edit';
  paused: boolean;
  /** 1 = normal, 0.25 = slow motion. */
  speed: number;
  /** Hazards don't kill. */
  god: boolean;
  /** edit: somebody else than the waiting player is shown in the level, such as the solver's run. Where they are at this tick. */
  shown: ((tick: number) => Readonly<PlayerState> | undefined) | null;
  /** Load a level and start it from the beginning. */
  setLevel(level: Level): void;
  /** Build a new scenario. Anything left out is picked or kept from the current level. */
  newLevel(options?: { mapId?: string; seed?: number; difficulty?: number }): Level;
  restart(): void;
  /** While paused: advance one tick. */
  stepOnce(): void;
  /** Where the picture ends, in px of the level: a tall window shows more of what is below it. */
  readonly bottom: number;
  /** Mouse position → level pixels. */
  toLevel(clientX: number, clientY: number): Vec;
  /** Draw between the scenery and the level, every frame. Returns a function that removes it. */
  underlay(draw: (g: CanvasRenderingContext2D, view: View) => void): () => void;
  /** Draw on top of the level, every frame. Returns a function that removes it. */
  overlay(draw: (g: CanvasRenderingContext2D, view: View) => void): () => void;
  on<K extends keyof GameEvents>(type: K, listener: (value: GameEvents[K]) => void): () => void;
}
