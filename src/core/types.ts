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
}

export interface TileState {
  id: number;
  kind: number;
  dir: Dir;
  x: number;
  y: number;
  locked: boolean;
  /** 'board' | 'tray' | 'gone' */
  where: 'board' | 'tray' | 'gone';
}

export const EMPTY = -1;
export const STONE = -2;

export type Status = 'playing' | 'won' | 'lost-tray' | 'lost-stuck';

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
}

export type MoveResult =
  | { type: 'invalid'; tile: number; reason: 'locked' | 'blocked' | 'over' }
  | { type: 'slide'; tile: number; from: Cell; to: Cell; blocker: number | 'stone' }
  | { type: 'match'; tile: number; from: Cell; to: Cell; partner: number; unlocked: number[] }
  | {
      type: 'exit';
      tile: number;
      from: Cell;
      /** The first cell outside the board along the arrow. */
      to: Cell;
      /** Set when the tile met its twin in the tray. */
      trayPartner: number | null;
      unlocked: number[];
    };
