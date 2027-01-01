/**
 * The contracts between the parts of the game. Every folder in src/ builds
 * against this file, so changing something here affects everybody.
 */

import type { Theme } from '../design/theme';

export interface Vec { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }
/** Tile coordinates: column and row, from the top left. */
export interface Tile { col: number; row: number }

/** What is held down right now. The controller works out presses by itself. */
export interface InputFrame {
  left: boolean; right: boolean; up: boolean; down: boolean;
  jump: boolean; run: boolean;
}

export type DeathCause = 'hazard' | 'void' | 'crush';

export interface PlayerState {
  /** Top-left corner of the collision box. */
  x: number; y: number;
  vx: number; vy: number;
  facing: 1 | -1;
  grounded: boolean;
  /** What the player stands on: piece id (0 = the map's base) and collider part. */
  groundPiece: number; groundPart: number;
  /** Seconds left in which a late jump still counts, and an early one is remembered. */
  coyote: number; buffer: number;
  jumpHeld: boolean;
  /** True from a jump until the top of its arc, so letting go can cut it short. */
  jumping: boolean;
  running: boolean;
  /** A solid wall within reach of a wall jump: -1 = on the left, 1 = on the right, 0 = none. Always 0 on the ground. */
  wall: -1 | 0 | 1;
  /** Slowed down by pressing against that wall while falling. */
  sliding: boolean;
  /** Seconds since the last landing, still growing in the air. Large when there was none yet. For drawing only. */
  landed: number;

  // Memory of the movement code. Nothing else needs to read these.
  /** Seconds in which a wall just left still counts for a jump. Negative = it was on the left. */
  wallCoyote: number;
  /** Seconds in which steering back after a wall jump is weaker. Negative = the wall was on the left. */
  kick: number;
  /** Speed of a leap from one wall across to another, which carries the player over by itself. 0 = no leap. */
  leap: number;
  /** Seconds left for it, or to still turn a wall jump into one. Negative = to the left. */
  leapTime: number;
  /** The direction key still held from before the wall jump, which does not count during a leap. */
  stale: -1 | 0 | 1;
  /** Seconds for which the wall at the end of a leap holds the player without a key. Negative = it is on the left. */
  cling: number;
  /** Speed of the moving ground or wall touched last, and seconds for which it outlives their stopping. */
  liftX: number; liftY: number; lift: number;
  /** Upward speed the last jump added: letting go early takes back no more than that. */
  boost: number;
  /** Speed lost at a wall, and seconds in which it comes back if the wall ends. */
  bump: number; bumpTime: number;

  // Power-ups: see src/pieces/powers. Only one at a time, a new one replaces the old one.
  /** The active power-up, a number from src/pieces/powers/kinds.ts. 0 = none. */
  power: number;
  /** What is left of it, in seconds or in uses, and how much there was to begin with. */
  powerLeft: number; powerFull: number;
  /** Flying or gliding with it right now, or about to: a jump with the jetpack that is still held. */
  powerOn: boolean;
  /** Seconds left of a dash. Negative = to the left. */
  dash: number;
  /** Seconds in which hazards can't hurt. The void still can. */
  safe: number;

  dead: boolean;
  finished: boolean;
}

// ── Pieces ────────────────────────────────────────────────────────────────

/** Quarter turns clockwise. */
export type Rot = 0 | 1 | 2 | 3;

/** One placed component. Plain data: this is what gets saved, shuffled and edited. */
export interface Piece {
  id: number;                 // unique in the level, starting at 1
  type: string;               // a PieceDef.type
  col: number; row: number;   // top-left tile
  cols: number; rows: number; // size in tiles
  rot: Rot;
  params: Record<string, number>;
  /** Who put it there. "helper" pieces were added to make a level easier. */
  origin: 'generated' | 'helper' | 'edited';
  /** Power-ups and what closes the sky, in generated levels: how many rounds have been won since it came. Left out: none yet. */
  rounds?: number;
}

/** A number of a piece that can be changed in debug mode. */
export interface ParamSpec {
  key: string; label: string;
  min: number; max: number; step: number; default: number;
  unit?: string;
}

/**
 * Something the player can touch, for this tick only.
 * Always an axis-aligned box: build tilted things from several small boxes.
 */
export interface Collider extends Rect {
  /** oneway: only stops a player falling onto its top. hazard: kills on touch. */
  kind: 'solid' | 'oneway' | 'hazard';
  /** Tells a piece's colliders apart. Must stay the same from tick to tick. */
  part: number;
  /** Speed in px/s. A player standing on it is carried along. */
  vx: number; vy: number;
  /** Launch speed in px/s when landed on (trampolines). */
  bounce?: number;
  /** Extra ground speed in px/s, negative = left (conveyors). */
  belt?: number;
  /** 1 = normal, 0.1 = ice, 2 = sticky. Counts for walls too: ice is slid down fast, sticky slowly. */
  grip?: number;
  /** Hazards only: use the ellipse inside the box instead of the box. */
  round?: boolean;
  /**
   * Hazards only: the solid block it is while a power-up freezes everything. Left out: its box and
   * 2 px more on each side, which is about what one sees. null: nothing, because there is nothing to see.
   */
  ice?: Rect | null;
}

/** From the player's point of view: "bottom" means the player stands on it. */
export interface Contact { piece: number; part: number; side: 'top' | 'bottom' | 'left' | 'right' }

/**
 * A piece's changing state. Must be a FLAT object of numbers and booleans, so
 * the level solver can copy it thousands of times per second with {...state}.
 */
export type PieceState = Record<string, number | boolean>;

/** A piece while the level runs. */
export interface PieceRuntime<S extends PieceState = PieceState> {
  piece: Piece;
  def: PieceDef<S>;
  state: S;
}

/** Where a piece is meant to help or to hurt, for the level generator. power: lies there to be picked up. */
export type PieceRole = 'support' | 'hazard' | 'gadget' | 'power';

/**
 * A kind of component. Behaviour must be deterministic: no Math.random and no
 * Date, only state, params, dt and world.time.
 */
export interface PieceDef<S extends PieceState = PieceState> {
  type: string;               // "platform.crumble", "hazard.spikes"
  name: string;               // "Crumbling platform", shown to people
  role: PieceRole;
  /** 0 = harmless … 1 = deadly and hard to pass. The generator spends a budget of this. */
  danger: number;
  size: { cols: number; rows: number };
  /** Allowed sizes when it can be resized. */
  minSize?: { cols: number; rows: number };
  maxSize?: { cols: number; rows: number };
  /** Which quarter turns make sense. Default: only 0. */
  rotations?: Rot[];
  params?: ParamSpec[];
  /** Must rest against something solid on the side its rotation points away from (spikes). */
  needsSurface?: boolean;
  /**
   * The id of the only map it belongs to. Such a landmark is put there by the map
   * itself (see `MapDef.landmarks`); the generator builds around it and never
   * adds, swaps or removes one.
   */
  home?: string;
  /**
   * Hangs from the top edge and goes on far above the screen, so that nobody gets past above it.
   * Only the part on the screen is in reach(). Never picked at random: the generator puts one
   * there when somebody keeps going over everything, and takes it away again.
   */
  sky?: boolean;
  /** Every pixel it can ever reach, moving parts and its effect on the player included. */
  reach(piece: Piece): Rect;
  /**
   * Where its solid and deadly parts can get to. Keeps pieces from overlapping.
   * Only needed when that is much less than reach(): a black hole pulls from far
   * away, a portal has two ends with nothing in between. What others can be inside of,
   * like deadly water, does not count: see drawBehind. Default: [reach(piece)].
   */
  occupies?(piece: Piece): Rect[];
  create(piece: Piece): S;
  /** Advance by dt. Change rt.state only. */
  step?(rt: PieceRuntime<S>, dt: number, world: World): void;
  colliders(rt: PieceRuntime<S>): Collider[];
  /** The player touched one of its colliders this tick. */
  onContact?(rt: PieceRuntime<S>, contact: Contact, world: World): void;
  /** Push or pull on the player, in px/s² (fans, black holes). */
  force?(rt: PieceRuntime<S>, player: Readonly<PlayerState>, world: World): Vec | null;
  /**
   * The player touches its tiles (its reach()). Gives them a power-up and returns true if there was one to take.
   * Must only ever add to what the player can do: whoever ignores it moves exactly as before.
   */
  pickUp?(rt: PieceRuntime<S>, player: PlayerState): boolean;
  /** Would it answer to jump being pressed in mid-air now? Then the press is not meant for a power-up. */
  takesJump?(rt: PieceRuntime<S>, player: Readonly<PlayerState>): boolean;
  /** Draw in level pixels. The canvas state is saved and restored around it. */
  draw(g: CanvasRenderingContext2D, rt: PieceRuntime<S>, view: View): void;
  /** Only for what the ground, the flag and other pieces can be inside of, like water: the part of it behind all of them, and the part in front. */
  drawBehind?(g: CanvasRenderingContext2D, rt: PieceRuntime<S>, view: View): void;
  drawFront?(g: CanvasRenderingContext2D, rt: PieceRuntime<S>, view: View): void;
}

/** Everything drawing code needs besides the thing being drawn. */
export interface View {
  /** Seconds, keeps running in the editor. For decoration only. */
  time: number;
  /** The person asked for less motion: no shaking, flashing or glitching. */
  calm: boolean;
  /** Where the picture ends, in px of the level. A tall window shows more of what is below it. Left out = where the level ends. */
  bottom?: number;
}

// ── Maps and levels ───────────────────────────────────────────────────────

/**
 * The fixed part of a level. `base` is one string per row, ROWS strings of COLS characters:
 *   #  solid ground        =  one-way platform
 *   .  empty               ~  black void: touching it is death
 */
export interface MapDef extends Shape {
  /** `name/2` is the second of the other `shapes` of the map called `name`. */
  id: string;
  name: string;
  /** Other ways to put the same map together. The engine picks one for every new level. */
  shapes?: readonly Shape[];
  /** Its colors and material. */
  theme: Theme;
  /** From this row down, the map's machine draws the solid ground itself. */
  drawn?: number;
  /**
   * Painted once into a canvas behind everything. `area` is the part it shows, in
   * px of the level: without it just the level, else also what goes on around it.
   */
  backdrop(g: CanvasRenderingContext2D, area?: Rect): void;
  /**
   * Things that move behind the level: a train, clouds, leaves. Drawn every frame
   * on top of the backdrop, so keep it cheap. Must not look like something to
   * stand on or to fear. When view.calm is true, nothing rushes or flashes.
   */
  scene?(g: CanvasRenderingContext2D, view: View, area?: Rect): void;
}

/** How a map is laid out. */
export interface Shape {
  base: string[];
  /** Places the start and the goal can be. The tile the player's feet are in, on top of ground. */
  starts: Tile[];
  goals: Tile[];
  /** What only this map has: in every one of its levels. */
  landmarks?: readonly Landmark[];
}

/** A piece that is part of a map. What is left out has its default. */
export interface Landmark {
  type: string;
  col: number; row: number;
  cols?: number; rows?: number;
  params?: Record<string, number>;
  /**
   * What is different in a level about a trick that takes several pieces. There the
   * machine does less, or stands somewhere else: on its own it is not enough.
   */
  short?: { col?: number; row?: number; cols?: number; params?: Record<string, number> };
}

/** One complete, playable scenario. Plain data, safe to JSON.stringify. */
export interface Level {
  mapId: string;
  seed: number;
  /** 0 = gentle … 1 = brutal. */
  difficulty: number;
  start: Tile;
  goal: Tile;
  pieces: Piece[];
  /** Pieces that work together, by id: without any one of a team there is no way through. */
  teams?: number[][];
  /** Keys that win: the way the engine has in mind, and the proof that there is one. See `src/generator/tape.ts`. */
  proof?: number[];
  /** How many ways through the engine has closed since the player started taking them. */
  closed?: number;
}

// ── The running world ─────────────────────────────────────────────────────

export interface World {
  level: Level;
  /** Seconds the pieces have been moving. Stands still while a power-up freezes them. */
  time: number;
  /** Ticks since the start, always counting. */
  tick: number;
  player: PlayerState;
  pieces: PieceRuntime[];
  /** The map's own colliders. Never change. */
  base: readonly Collider[];
  /** Debug: hazards don't kill. */
  god: boolean;
}

export type SimEvent =
  | { type: 'jump' | 'land' | 'bounce' | 'finish'; x: number; y: number }
  /** wall: the side the wall is on. The player leaves in the other direction. */
  | { type: 'walljump'; wall: -1 | 1; x: number; y: number }
  /**
   * get: picked up. use: jumped, dashed or blinked with it, from (x, y).
   * hit: it took a hit for the player. end: used up.
   */
  | { type: 'power'; what: 'get' | 'use' | 'hit' | 'end'; power: number; x: number; y: number }
  | { type: 'die'; cause: DeathCause; x: number; y: number };

/** The result of moving the player for one tick. */
export interface MoveResult { contacts: Contact[]; events: SimEvent[] }

/** Moves the player one tick. Implemented in src/motion. */
export type StepPlayer = (
  player: PlayerState,
  input: InputFrame,
  colliders: readonly Collider[],
  /** Which piece each collider belongs to, same order. 0 = the map's base. */
  owners: readonly number[],
  force: Vec,
  dt: number,
) => MoveResult;

// ── Characters ────────────────────────────────────────────────────────────

export interface CharacterDef {
  id: string;
  name: string;
  /** Main and shadow colour. The dark rim, not the colour, keeps a character apart from the world. */
  color: string;
  shade: string;
  /** (x, y) is the top-left of the collision box. */
  draw(g: CanvasRenderingContext2D, player: Readonly<PlayerState>, view: View): void;
}

// ── Level generator ───────────────────────────────────────────────────────

export interface GenerateOptions { map: MapDef; seed: number; difficulty: number }

export interface SolveResult {
  solved: boolean;
  /** Inputs that beat the level, one per tick. Empty when unsolved. */
  inputs: InputFrame[];
  /** Where that run goes, one point per tick, for drawing it in debug mode. */
  path: Vec[];
  /** How many states were tried. */
  explored: number;
  /** The solver found no way without a power-up. Never true for generated levels. */
  needsPower?: boolean;
}
