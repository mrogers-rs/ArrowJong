import {
  DX,
  DY,
  EMPTY,
  STONE,
  type Cell,
  type GameState,
  type LevelDef,
  type MoveResult,
  type TileState,
} from './types';

/**
 * Rules of ArrowJong
 *
 * - Tap a tile and it slides the way its arrow points until something stops it.
 * - If it runs into its twin (a tile with the same face), both are cleared.
 * - If it runs into anything else, it stops next to it. If it is already touching
 *   that thing it cannot move.
 * - If nothing stops it, it leaves the board and drops into the tray. Two twins in
 *   the tray clear each other. When every tray slot is full, the round is lost.
 * - Locked tiles cannot be tapped until a tile next to them is cleared.
 * - Clear every tile to win.
 */

export function createState(level: LevelDef): GameState {
  const cells = new Array<number>(level.width * level.height).fill(EMPTY);
  for (const s of level.stones) cells[s.y * level.width + s.x] = STONE;
  const tiles: TileState[] = level.tiles.map((t, id) => {
    const idx = t.y * level.width + t.x;
    if (cells[idx] !== EMPTY) throw new Error(`Level ${level.id}: cell ${t.x},${t.y} used twice`);
    cells[idx] = id;
    return { id, kind: t.kind, dir: t.dir, x: t.x, y: t.y, locked: !!t.locked, where: 'board' };
  });
  return {
    width: level.width,
    height: level.height,
    trayCap: level.trayCap,
    cells,
    tiles,
    tray: [],
    moves: 0,
    status: tiles.length ? 'playing' : 'won',
  };
}

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    cells: s.cells.slice(),
    tiles: s.tiles.map((t) => ({ ...t })),
    tray: s.tray.slice(),
  };
}

export function inBounds(s: GameState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < s.width && y < s.height;
}

export function cellAt(s: GameState, x: number, y: number): number {
  return s.cells[y * s.width + x];
}

/** Where a tile would go, without changing anything. */
export function previewMove(s: GameState, id: number): MoveResult {
  const t = s.tiles[id];
  if (s.status !== 'playing' || t.where !== 'board') return { type: 'invalid', tile: id, reason: 'over' };
  if (t.locked) return { type: 'invalid', tile: id, reason: 'locked' };
  const dx = DX[t.dir];
  const dy = DY[t.dir];
  let x = t.x;
  let y = t.y;
  const from: Cell = { x: t.x, y: t.y };
  for (;;) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(s, nx, ny)) {
      return { type: 'exit', tile: id, from, to: { x: nx, y: ny }, trayPartner: null, unlocked: [] };
    }
    const c = cellAt(s, nx, ny);
    if (c === EMPTY) {
      x = nx;
      y = ny;
      continue;
    }
    if (c !== STONE && s.tiles[c].kind === t.kind) {
      return { type: 'match', tile: id, from, to: { x: nx, y: ny }, partner: c, unlocked: [] };
    }
    if (x === t.x && y === t.y) return { type: 'invalid', tile: id, reason: 'blocked' };
    return { type: 'slide', tile: id, from, to: { x, y }, blocker: c === STONE ? 'stone' : c };
  }
}

function unlockAround(s: GameState, cell: Cell, out: number[]): void {
  for (let d = 0; d < 4; d++) {
    const x = cell.x + DX[d];
    const y = cell.y + DY[d];
    if (!inBounds(s, x, y)) continue;
    const c = cellAt(s, x, y);
    if (c >= 0 && s.tiles[c].locked) {
      s.tiles[c].locked = false;
      out.push(c);
    }
  }
}

function removeFromBoard(s: GameState, t: TileState): void {
  s.cells[t.y * s.width + t.x] = EMPTY;
}

/** Can any tile on the board move at all? */
export function hasAnyMove(s: GameState): boolean {
  for (const t of s.tiles) {
    if (t.where === 'board' && previewMove(s, t.id).type !== 'invalid') return true;
  }
  return false;
}

function updateStatus(s: GameState): void {
  if (s.tiles.every((t) => t.where === 'gone')) s.status = 'won';
  else if (s.tray.length >= s.trayCap) s.status = 'lost-tray';
  else if (!hasAnyMove(s)) s.status = 'lost-stuck';
  else s.status = 'playing';
}

/** Apply a tap. Returns the new state (the input is not changed) and what happened. */
export function applyMove(prev: GameState, id: number): { state: GameState; result: MoveResult } {
  const result = previewMove(prev, id);
  if (result.type === 'invalid') return { state: prev, result };
  const s = cloneState(prev);
  const t = s.tiles[id];
  s.moves++;
  switch (result.type) {
    case 'slide': {
      removeFromBoard(s, t);
      t.x = result.to.x;
      t.y = result.to.y;
      s.cells[t.y * s.width + t.x] = t.id;
      break;
    }
    case 'match': {
      const p = s.tiles[result.partner];
      removeFromBoard(s, t);
      removeFromBoard(s, p);
      t.where = 'gone';
      p.where = 'gone';
      unlockAround(s, result.from, result.unlocked);
      unlockAround(s, { x: p.x, y: p.y }, result.unlocked);
      break;
    }
    case 'exit': {
      removeFromBoard(s, t);
      unlockAround(s, result.from, result.unlocked);
      const twinIdx = s.tray.findIndex((o) => s.tiles[o].kind === t.kind);
      if (twinIdx >= 0) {
        const twin = s.tray[twinIdx];
        s.tray.splice(twinIdx, 1);
        s.tiles[twin].where = 'gone';
        t.where = 'gone';
        result.trayPartner = twin;
      } else {
        t.where = 'tray';
        s.tray.push(t.id);
      }
      break;
    }
  }
  updateStatus(s);
  return { state: s, result };
}

/** Moves that make progress: matches on the board, and exits. Used by hints and stats. */
export function legalMoves(s: GameState): number[] {
  const out: number[] = [];
  for (const t of s.tiles) {
    if (t.where === 'board' && previewMove(s, t.id).type !== 'invalid') out.push(t.id);
  }
  return out;
}

export function tilesLeft(s: GameState): number {
  let n = 0;
  for (const t of s.tiles) if (t.where !== 'gone') n++;
  return n;
}
