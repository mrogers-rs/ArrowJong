import {
  DX,
  DY,
  EMPTY,
  FLOOR_BACKSLASH,
  FLOOR_NONE,
  FLOOR_PORTAL,
  FLOOR_SLASH,
  STONE,
  type Cell,
  type Dir,
  type GameState,
  type LevelDef,
  type MoveResult,
  type PathPoint,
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
 * - Locked tiles cannot be tapped until a tile next to them is cleared. Iron locks take two.
 * - Clear every tile to win (on gold levels, every gilded tile).
 *
 * Later chapters add:
 * - Mirrors: a tile that slides onto one turns a quarter and its arrow turns with it.
 * - Portals: a tile that slides into one comes out of its twin portal and keeps going.
 *   Each portal works once per move, so a tile can never loop forever through them.
 * - Weathervanes: turn a quarter clockwise after every move, while on the board.
 * - Fuses: count down after every move; the tile must be cleared before it reaches zero.
 * - Shrouded tiles: the face is hidden until something next to the tile moves away.
 * - Move limits.
 */

/** '/' sends right→up, up→right, left→down, down→left. '\' sends right→down, down→right, left→up, up→left. */
const SLASH_TURN: Dir[] = [1, 0, 3, 2];
const BACKSLASH_TURN: Dir[] = [3, 2, 1, 0];

export function createState(level: LevelDef): GameState {
  const n = level.width * level.height;
  const cells = new Array<number>(n).fill(EMPTY);
  const floor = new Array<number>(n).fill(FLOOR_NONE);
  const link = new Array<number>(n).fill(-1);
  const idx = (c: Cell) => c.y * level.width + c.x;
  for (const s of level.stones) cells[idx(s)] = STONE;
  for (const m of level.mirrors ?? []) floor[idx(m)] = m.slash === '/' ? FLOOR_SLASH : FLOOR_BACKSLASH;
  for (const [a, b] of level.portals ?? []) {
    floor[idx(a)] = FLOOR_PORTAL;
    floor[idx(b)] = FLOOR_PORTAL;
    link[idx(a)] = idx(b);
    link[idx(b)] = idx(a);
  }
  const tiles: TileState[] = level.tiles.map((t, id) => {
    const i = idx(t);
    if (cells[i] !== EMPTY) throw new Error(`Level ${level.id}: cell ${t.x},${t.y} used twice`);
    cells[i] = id;
    return {
      id,
      kind: t.kind,
      dir: t.dir,
      x: t.x,
      y: t.y,
      locked: !!t.locked || !!t.iron,
      iron: !!t.iron,
      spin: !!t.spin,
      fuse: t.fuse ?? null,
      fog: !!t.fog,
      gold: !!t.gold,
      where: 'board',
    };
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
    floor,
    link,
    goal: level.goal ?? 'clear',
    moveLimit: level.moveLimit ?? 0,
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
  const w = s.width;
  let d = t.dir;
  let x = t.x;
  let y = t.y;
  const from: Cell = { x: t.x, y: t.y };
  const path: PathPoint[] = [{ x, y }];
  const corner = () => {
    const last = path[path.length - 1];
    if (last.x !== x || last.y !== y) path.push({ x, y });
  };
  let moved = false;
  let bounces = 0;
  let warps = 0;
  let usedPortals: number[] | null = null;
  let seen: Set<number> | null = null;
  for (;;) {
    let nx = x + DX[d];
    let ny = y + DY[d];
    if (!inBounds(s, nx, ny)) {
      corner();
      return { type: 'exit', tile: id, from, to: { x: nx, y: ny }, trayPartner: null, unlocked: [], path, dir: d, bounces, warps };
    }
    let ci = ny * w + nx;
    let portal: Cell | null = null;
    if (s.floor[ci] === FLOOR_PORTAL && !(usedPortals && usedPortals.includes(ci))) {
      (usedPortals ??= []).push(ci, s.link[ci]);
      portal = { x: nx, y: ny };
      ci = s.link[ci];
      nx = ci % w;
      ny = Math.floor(ci / w);
    }
    // A tile can come back round to its own cell through a portal or mirrors.
    const c = s.cells[ci] === id ? EMPTY : s.cells[ci];
    if (c === EMPTY) {
      if (portal) {
        corner();
        path.push({ x: portal.x, y: portal.y }, { x: nx, y: ny, warp: true });
        warps++;
      }
      x = nx;
      y = ny;
      moved = true;
      const f = s.floor[ci];
      if (f === FLOOR_SLASH || f === FLOOR_BACKSLASH) {
        // Mirrors can make a loop; a tile that would circle forever does not move at all.
        seen ??= new Set();
        const key = ci * 4 + d;
        if (seen.has(key)) return { type: 'invalid', tile: id, reason: 'blocked' };
        seen.add(key);
        corner();
        d = (f === FLOOR_SLASH ? SLASH_TURN : BACKSLASH_TURN)[d];
        bounces++;
      }
      continue;
    }
    if (c !== STONE && s.tiles[c].kind === t.kind) {
      corner();
      if (portal) {
        path.push({ x: portal.x, y: portal.y });
        warps++;
      }
      return { type: 'match', tile: id, from, to: { x: nx, y: ny }, partner: c, unlocked: [], path, dir: d, bounces, warps };
    }
    // Going round through a portal back to the same spot, facing the same way, is no move at all.
    if (!moved || (x === t.x && y === t.y && d === t.dir)) return { type: 'invalid', tile: id, reason: 'blocked' };
    corner();
    return { type: 'slide', tile: id, from, to: { x, y }, blocker: c === STONE ? 'stone' : c, path, dir: d, bounces, warps };
  }
}

function unlockAround(s: GameState, cell: Cell, out: number[]): void {
  for (let d = 0; d < 4; d++) {
    const x = cell.x + DX[d];
    const y = cell.y + DY[d];
    if (!inBounds(s, x, y)) continue;
    const c = cellAt(s, x, y);
    if (c >= 0 && s.tiles[c].locked && !out.includes(c)) {
      const t = s.tiles[c];
      if (t.iron) t.iron = false;
      else t.locked = false;
      out.push(c);
    }
  }
}

/** Something left this cell: shrouded neighbours show their faces. */
function revealAround(s: GameState, cell: Cell): void {
  for (let d = 0; d < 4; d++) {
    const x = cell.x + DX[d];
    const y = cell.y + DY[d];
    if (!inBounds(s, x, y)) continue;
    const c = cellAt(s, x, y);
    if (c >= 0) s.tiles[c].fog = false;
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

export function goalMet(s: GameState): boolean {
  if (s.goal === 'gold') return s.tiles.every((t) => !t.gold || t.where === 'gone');
  return s.tiles.every((t) => t.where === 'gone');
}

function updateStatus(s: GameState): void {
  if (goalMet(s)) s.status = 'won';
  else if (s.tiles.some((t) => t.fuse !== null && t.fuse <= 0 && t.where !== 'gone')) s.status = 'lost-fuse';
  else if (s.tray.length >= s.trayCap) s.status = 'lost-tray';
  else if (s.moveLimit && s.moves >= s.moveLimit) s.status = 'lost-moves';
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
  t.fog = false;
  switch (result.type) {
    case 'slide': {
      removeFromBoard(s, t);
      revealAround(s, result.from);
      t.x = result.to.x;
      t.y = result.to.y;
      t.dir = result.dir;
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
      revealAround(s, result.from);
      revealAround(s, { x: p.x, y: p.y });
      break;
    }
    case 'exit': {
      removeFromBoard(s, t);
      t.dir = result.dir;
      unlockAround(s, result.from, result.unlocked);
      revealAround(s, result.from);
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
  for (const o of s.tiles) {
    if (o.where === 'board' && o.spin) o.dir = ((o.dir + 1) % 4) as Dir;
    if (o.fuse !== null && o.where !== 'gone') o.fuse--;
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
