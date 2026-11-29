import { applyMove, createState } from './board';
import { casualWinRate } from './difficulty';
import { Rng } from './rng';
import { DX, DY, EMPTY, STONE, type Cell, type Dir, type LevelDef, type TileDef } from './types';

export interface GenParams {
  width: number;
  height: number;
  pairs: number;
  /** Face ids the level may use. */
  pool: number[];
  /** How many different faces to use (at most pool.length). */
  kinds: number;
  stones: number;
  /** Share of pairs that the intended solution clears through the tray (0..1). */
  exitRatio: number;
  trayCap: number;
  /** Most tiles the intended solution keeps waiting in the tray at once (at most trayCap - 1). */
  holds: number;
  /** "Get out of the way" slides the intended solution needs. */
  slides: number;
  locks: number;
  /** Candidates to build and rate. */
  candidates: number;
  /** Wanted share of casual playthroughs that win (0..1); the closest candidate is kept. */
  target: number;
}

/**
 * Levels are built backwards from an empty board. Each step un-does one forward move:
 * a pair that met on the board, a tile that left for the tray, or a tile that slid out of
 * another tile's way. Because every step is checked against the tiles present at that moment,
 * playing the steps forward always clears the board.
 */
interface Built {
  tiles: TileDef[];
  stones: Cell[];
  /** Forward-order solution as tile ids. */
  solution: number[];
}

function buildOnce(p: GenParams, rng: Rng): Built | null {
  const { width: w, height: h } = p;
  const grid = new Array<number>(w * h).fill(EMPTY);
  const at = (x: number, y: number) => grid[y * w + x];
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  /** How many later moves pass through each cell. */
  const traffic = new Array<number>(w * h).fill(0);

  const stones: Cell[] = [];
  const cellsShuffled = rng.shuffle([...Array(w * h).keys()]);
  for (let i = 0; i < p.stones && i < cellsShuffled.length; i++) {
    const c = cellsShuffled[i];
    grid[c] = STONE;
    stones.push({ x: c % w, y: Math.floor(c / w) });
  }

  const faces = rng.shuffle(p.pool.slice()).slice(0, Math.min(p.kinds, p.pool.length));
  const pairKinds: number[] = [];
  for (let i = 0; i < p.pairs; i++) pairKinds.push(i < faces.length ? faces[i] : rng.pick(faces));
  rng.shuffle(pairKinds);

  const exitPairs = Math.round(p.pairs * p.exitRatio);
  let boardLeft = p.pairs - exitPairs;
  let closeLeft = exitPairs;
  let slidesLeft = p.slides;
  const holds = Math.max(1, Math.min(p.holds, p.trayCap - 1));
  const open: number[] = [];

  const tiles: TileDef[] = [];
  const moves: number[] = []; // reverse order, tile ids

  const placeTile = (x: number, y: number, kind: number, dir: Dir): number => {
    const id = tiles.length;
    tiles.push({ x, y, kind, dir });
    grid[y * w + x] = id;
    return id;
  };
  const markPath = (x: number, y: number, d: Dir, steps: number) => {
    for (let k = 1; k <= steps; k++) {
      const cx = x + DX[d] * k;
      const cy = y + DY[d] * k;
      if (inside(cx, cy)) traffic[cy * w + cx]++;
    }
  };
  /** Prefer spots on busy paths, so tiles end up in each other's way. */
  const pickWeighted = <T>(opts: T[], weight: (o: T) => number): T => {
    let total = 0;
    const ws = opts.map((o) => {
      const v = weight(o);
      total += v;
      return v;
    });
    let r = rng.next() * total;
    for (let i = 0; i < opts.length; i++) {
      r -= ws[i];
      if (r <= 0) return opts[i];
    }
    return opts[opts.length - 1];
  };

  const placeExit = (kind: number): boolean => {
    const opts: { x: number; y: number; d: Dir; len: number }[] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (at(x, y) !== EMPTY) continue;
        for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
          let cx = x + DX[d];
          let cy = y + DY[d];
          let len = 0;
          let clear = true;
          while (inside(cx, cy)) {
            if (at(cx, cy) !== EMPTY) {
              clear = false;
              break;
            }
            cx += DX[d];
            cy += DY[d];
            len++;
          }
          if (clear) opts.push({ x, y, d, len });
        }
      }
    if (!opts.length) return false;
    // Favour tiles deeper in the board and on busy cells: harder to see, and they block others.
    const o = pickWeighted(opts, (o) => 1 + o.len + 3 * traffic[o.y * w + o.x]);
    moves.push(placeTile(o.x, o.y, kind, o.d));
    markPath(o.x, o.y, o.d, o.len);
    return true;
  };

  const placeBoardPair = (kind: number): boolean => {
    const opts: { bx: number; by: number; ax: number; ay: number; d: Dir; len: number }[] = [];
    for (let by = 0; by < h; by++)
      for (let bx = 0; bx < w; bx++) {
        if (at(bx, by) !== EMPTY) continue;
        for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
          let ax = bx - DX[d];
          let ay = by - DY[d];
          let len = 0;
          while (inside(ax, ay) && at(ax, ay) === EMPTY) {
            opts.push({ bx, by, ax, ay, d, len });
            ax -= DX[d];
            ay -= DY[d];
            len++;
          }
        }
      }
    if (!opts.length) return false;
    const o = pickWeighted(opts, (o) => 1 + o.len + 2 * (traffic[o.by * w + o.bx] + traffic[o.ay * w + o.ax]));
    placeTile(o.bx, o.by, kind, rng.int(4) as Dir);
    const mover = placeTile(o.ax, o.ay, kind, o.d);
    moves.push(mover);
    markPath(o.ax, o.ay, o.d, o.len + 1);
    return true;
  };

  /** Un-slide: a tile that, going forward, slides up to a blocker to free the cells behind it. */
  const placeSlide = (): boolean => {
    const opts: { id: number; px: number; py: number; gain: number }[] = [];
    for (let id = 0; id < tiles.length; id++) {
      const t = tiles[id];
      if (grid[t.y * w + t.x] !== id) continue;
      const d = t.dir;
      const fx = t.x + DX[d];
      const fy = t.y + DY[d];
      if (!inside(fx, fy)) continue;
      const blocker = at(fx, fy);
      if (blocker === EMPTY) continue;
      if (blocker >= 0 && tiles[blocker].kind === t.kind) continue;
      let px = t.x - DX[d];
      let py = t.y - DY[d];
      let gain = 0;
      while (inside(px, py) && at(px, py) === EMPTY) {
        gain += traffic[py * w + px];
        if (traffic[py * w + px] > 0) opts.push({ id, px, py, gain });
        px -= DX[d];
        py -= DY[d];
      }
    }
    if (!opts.length) return false;
    const o = pickWeighted(opts, (o) => o.gain);
    const t = tiles[o.id];
    grid[t.y * w + t.x] = EMPTY;
    markPath(o.px, o.py, t.dir, Math.abs(t.x - o.px) + Math.abs(t.y - o.py));
    t.x = o.px;
    t.y = o.py;
    grid[t.y * w + t.x] = o.id;
    moves.push(o.id);
    return true;
  };

  let kindIdx = 0;
  while (boardLeft > 0 || closeLeft > 0 || open.length > 0 || slidesLeft > 0) {
    const choices: ('board' | 'close' | 'open' | 'slide')[] = [];
    if (boardLeft > 0) choices.push('board', 'board');
    if (closeLeft > 0 && open.length < holds) choices.push('close', 'close');
    if (open.length > 0) choices.push('open');
    if (slidesLeft > 0 && tiles.length >= 4) choices.push('slide');
    if (!choices.length) {
      if (slidesLeft > 0) return null; // nothing to slide yet
      return null;
    }
    const c = rng.pick(choices);
    if (c === 'board') {
      if (!placeBoardPair(pairKinds[kindIdx++])) return null;
      boardLeft--;
    } else if (c === 'close') {
      let j = kindIdx;
      while (j < pairKinds.length && open.includes(pairKinds[j])) j++;
      if (j >= pairKinds.length) {
        if (!open.length) return null;
        continue;
      }
      [pairKinds[kindIdx], pairKinds[j]] = [pairKinds[j], pairKinds[kindIdx]];
      const kind = pairKinds[kindIdx++];
      if (!placeExit(kind)) return null;
      open.push(kind);
      closeLeft--;
    } else if (c === 'open') {
      const i = rng.int(open.length);
      if (!placeExit(open[i])) return null;
      open.splice(i, 1);
    } else {
      // A failed slide is fine; just try something else.
      if (placeSlide()) slidesLeft--;
      else if (boardLeft === 0 && closeLeft === 0 && open.length === 0) slidesLeft = 0;
    }
  }

  return { tiles, stones, solution: moves.slice().reverse() };
}

export function replayWins(level: LevelDef): boolean {
  let s = createState(level);
  for (const m of level.solution!) {
    const r = applyMove(s, m);
    if (r.result.type === 'invalid') return false;
    s = r.state;
  }
  return s.status === 'won';
}

/** Lock as many tiles as asked for, keeping only locks the solution can still get past. */
function addLocks(level: LevelDef, count: number, rng: Rng): void {
  if (count <= 0) return;
  const order = rng.shuffle([...level.tiles.keys()]);
  let added = 0;
  for (const id of order) {
    if (added >= count) break;
    level.tiles[id].locked = true;
    if (replayWins(level)) added++;
    else level.tiles[id].locked = false;
  }
}

/** Extra steps for the later chapters, which add mechanics on top of a base board. */
export interface Curate {
  /** Turn a base board into the final level (it may change the solution); false throws the board away. */
  decorate: (level: LevelDef, rng: Rng) => boolean;
  /** How interesting a board is (0..1); it is weighed against how close the board is to the target. */
  interest?: (level: LevelDef) => number;
  /** Casual playthroughs per candidate. */
  runs?: number;
}

export function generateLevel(id: number, p: GenParams, seed: number, curate?: Curate): LevelDef {
  const rng = new Rng(seed);
  let best: LevelDef | null = null;
  let bestScore = Infinity;
  let made = 0;
  let pairs = p.pairs;
  const runs = curate?.runs ?? 24;
  for (let attempt = 0; made < p.candidates; attempt++) {
    if (curate && attempt > 4000) break;
    if (attempt > 0 && attempt % 40 === 0 && !best) pairs = Math.max(2, pairs - 1); // board too tight: ease off
    const b = buildOnce({ ...p, pairs }, rng);
    if (!b) continue;
    const level: LevelDef = {
      id,
      width: p.width,
      height: p.height,
      tiles: b.tiles,
      stones: b.stones,
      trayCap: p.trayCap,
      solution: b.solution,
    };
    if (!replayWins(level)) continue; // should not happen, but never ship a broken level
    addLocks(level, p.locks, rng);
    if (curate) {
      if (!curate.decorate(level, rng)) continue;
      if (!replayWins(level)) continue;
    }
    made++;
    let score = Math.abs(casualWinRate(level, runs, seed + attempt) - p.target);
    if (curate?.interest) score -= 0.25 * curate.interest(level);
    if (score < bestScore) {
      bestScore = score;
      best = level;
    }
  }
  if (!best) throw new Error(`Could not build level ${id}`);
  return best;
}
