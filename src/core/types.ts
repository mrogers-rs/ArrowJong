/** Arrow directions, clockwise from up. */
export type Dir = 0 | 1 | 2 | 3;
export const UP: Dir = 0;
export const RIGHT: Dir = 1;
export const DOWN: Dir = 2;
export const LEFT: Dir = 3;
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

/** A tile as written in a level definition. */
export interface TileDef {
  x: number;
  y: number;
  /** Face id, an index into the tile face catalogue (see faces.ts). */
  kind: number;
  dir: Dir;
  locked?: boolean;
  /** An iron lock: needs two neighbouring clears to break (implies locked). */
  iron?: boolean;
  /** A weathervane: turns a quarter clockwise after every move while on the board. */
  spin?: boolean;
  /** A lit fuse: the tile must be cleared within this many moves or the round is lost. */
  fuse?: number;
  /** Shrouded: its face is hidden until something next to it moves away. */
  fog?: boolean;
  /** A gilded tile. On gold levels, clearing every gilded tile wins. */
  gold?: boolean;
}

/** '/' turns right-moving tiles up; '\\' turns right-moving tiles down. */
export interface MirrorDef {
  x: number;
  y: number;
  slash: '/' | '\\';
}

export interface Cell {
  x: number;
  y: number;
}

export interface TutorialStep {
  text: string;
  /** Index into `tiles` of the only tile the player may tap during this step. */
  tap?: number;
}

export interface LevelDef {
  id: number;
  width: number;
  height: number;
  tiles: TileDef[];
  stones: Cell[];
  trayCap: number;
  name?: string;
  /** A known solution, as indexes into `tiles` (tile ids). */
  solution?: number[];
  tutorial?: TutorialStep[];
  /** Short tip shown under the board once any tutorial steps are done. */
  tip?: string;
  /** Pairs of linked cells: a tile that slides into one comes out of the other. */
  portals?: [Cell, Cell][];
  mirrors?: MirrorDef[];
  /** 'gold': clearing every gilded tile wins, the rest may stay. Default is a full clear. */
  goal?: 'clear' | 'gold';
  /** The round is lost if the goal is not met within this many moves. */
  moveLimit?: number;
}

export interface TileState {
  id: number;
  kind: number;
  dir: Dir;
  x: number;
  y: number;
  locked: boolean;
  iron: boolean;
  spin: boolean;
  /** Moves left before the fuse burns out; null when the tile has no fuse. */
  fuse: number | null;
  fog: boolean;
  gold: boolean;
  /** 'board' | 'tray' | 'gone' */
  where: 'board' | 'tray' | 'gone';
}

export const EMPTY = -1;
export const STONE = -2;

export type Status = 'playing' | 'won' | 'lost-tray' | 'lost-stuck' | 'lost-fuse' | 'lost-moves';

/** Floor features under the board. */
export const FLOOR_NONE = 0;
export const FLOOR_SLASH = 1; // '/'
export const FLOOR_BACKSLASH = 2; // '\\'
export const FLOOR_PORTAL = 3;

/** A point on a tile's route. `warp` means the tile appears here instantly from the point before. */
export interface PathPoint {
  x: number;
  y: number;
  warp?: boolean;
}

export interface GameState {
  width: number;
  height: number;
  trayCap: number;
  /** width*height; EMPTY, STONE, or a tile id. */
  cells: number[];
  tiles: TileState[];
  /** Tile ids in the tray, in arrival order. */
  tray: number[];
  moves: number;
  status: Status;
  /** width*height floor features (FLOOR_*). Never changes during play, so it is shared between states. */
  floor: number[];
  /** For portal cells, the index of the linked cell; -1 elsewhere. Shared between states. */
  link: number[];
  goal: 'clear' | 'gold';
  /** 0 when there is no limit. */
  moveLimit: number;
}

/** Shared by every move that happens. */
interface Route {
  /** Corners of the route, starting at `from`; mirrors add corners, portals add a warp. */
  path: PathPoint[];
  /** Direction of travel at the end of the move (mirrors can change it). */
  dir: Dir;
  /** Mirrors and portals used on the way. */
  bounces: number;
  warps: number;
}

export type MoveResult =
  | { type: 'invalid'; tile: number; reason: 'locked' | 'blocked' | 'over' }
  | ({ type: 'slide'; tile: number; from: Cell; to: Cell; blocker: number | 'stone' } & Route)
  | ({ type: 'match'; tile: number; from: Cell; to: Cell; partner: number; unlocked: number[] } & Route)
  | ({
      type: 'exit';
      tile: number;
      from: Cell;
      /** The first cell outside the board along the arrow. */
      to: Cell;
      /** Set when the tile met its twin in the tray. */
      trayPartner: number | null;
      unlocked: number[];
    } & Route);
