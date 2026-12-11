import { applyMove, createState } from './board';
import type { Rng } from './rng';
import { type Cell, type Dir, type GameState, type LevelDef, type MoveResult } from './types';

/**
 * Mechanics are added to a finished base board one piece at a time. After each piece the level's
 * own solution is replayed under the full rules, and the piece is kept only if the level is still
 * won. So every level stays provably winnable, whatever is layered on top.
 */

export interface Trace {
  ok: boolean;
  /** states[k] is the position before move k; the last entry is the final position. */
  states: GameState[];
  results: MoveResult[];
}

export function trace(level: LevelDef): Trace {
  let s = createState(level);
  const states = [s];
  const results: MoveResult[] = [];
  for (const m of level.solution ?? []) {
    if (s.status !== 'playing') return { ok: false, states, results };
    const r = applyMove(s, m);
    if (r.result.type === 'invalid') return { ok: false, states, results };
    s = r.state;
    states.push(s);
    results.push(r.result);
  }
  return { ok: s.status === 'won', states, results };
}

const wins = (level: LevelDef) => trace(level).ok;

/** Cells with nothing on them at the start: no tile, stone, mirror or portal. */
function freeCells(level: LevelDef): Cell[] {
  const used = new Set<number>();
  const k = (c: Cell) => c.y * level.width + c.x;
  for (const t of level.tiles) used.add(k(t));
  for (const s of level.stones) used.add(k(s));
  for (const m of level.mirrors ?? []) used.add(k(m));
  for (const [a, b] of level.portals ?? []) used.add(k(a)).add(k(b));
  const out: Cell[] = [];
  for (let y = 0; y < level.height; y++) for (let x = 0; x < level.width; x++) if (!used.has(y * level.width + x)) out.push({ x, y });
  return out;
}

/** Move index at which each tile is cleared in the solution (undefined if never). */
export function clearTimes(t: Trace): Map<number, number> {
  const out = new Map<number, number>();
  for (let k = 0; k < t.results.length; k++) {
    const after = t.states[k + 1];
    for (const tile of after.tiles) if (tile.where === 'gone' && !out.has(tile.id)) out.set(tile.id, k);
  }
  return out;
}

export function addIron(level: LevelDef, count: number, rng: Rng): number {
  let added = 0;
  const order = rng.shuffle([...level.tiles.keys()]);
  // Upgrade existing locks first, then lock fresh tiles with iron.
  order.sort((a, b) => Number(!!level.tiles[b].locked) - Number(!!level.tiles[a].locked));
  for (const id of order) {
    if (added >= count) break;
    const t = level.tiles[id];
    const was = { locked: t.locked, iron: t.iron };
    t.locked = true;
    t.iron = true;
    if (wins(level)) added++;
    else Object.assign(t, was);
  }
  return added;
}

/** Weathervanes. A tile that moves at steps k1, k2... needs the arrow it had at each of them. */
export function addSpin(level: LevelDef, count: number, rng: Rng): number {
  const sol = level.solution ?? [];
  const steps = new Map<number, number[]>();
  sol.forEach((id, k) => steps.set(id, [...(steps.get(id) ?? []), k]));
  const movers = rng.shuffle([...steps.keys()]);
  const still = rng.shuffle([...level.tiles.keys()].filter((id) => !steps.has(id)));
  // Mostly tiles the solution moves (their timing matters), a few that only sit and get hit.
  const order = [...movers, ...still];
  let added = 0;
  for (const id of order) {
    if (added >= count) break;
    const t = level.tiles[id];
    if (t.spin) continue;
    const ks = steps.get(id);
    const was = t.dir;
    if (ks) {
      if (ks.some((k) => (k - ks[0]) % 4 !== 0)) continue;
      t.dir = (((t.dir - ks[0]) % 4) + 4) % 4 as Dir;
    } else t.dir = rng.int(4) as Dir;
    t.spin = true;
    if (wins(level)) added++;
    else {
      t.spin = false;
      t.dir = was;
    }
  }
  return added;
}

function uses(level: LevelDef, what: 'bounces' | 'warps'): number {
  const t = trace(level);
  if (!t.ok) return -1;
  let n = 0;
  for (const r of t.results) if (r.type !== 'invalid') n += r[what];
  return n;
}

/** Mirrors go where the solution still works and at least one move in it bounces off them. */
export function addMirrors(level: LevelDef, count: number, rng: Rng): number {
  let added = 0;
  let base = uses(level, 'bounces');
  for (let i = 0; i < count; i++) {
    const opts: { m: { x: number; y: number; slash: '/' | '\\' }; gain: number }[] = [];
    for (const c of rng.shuffle(freeCells(level))) {
      for (const slash of ['/', '\\'] as const) {
        const m = { x: c.x, y: c.y, slash };
        level.mirrors = [...(level.mirrors ?? []), m];
        const u = uses(level, 'bounces');
        level.mirrors.pop();
        if (u > base) opts.push({ m, gain: u - base });
      }
    }
    if (!opts.length) break;
    const pick = rng.pick(opts.filter((o) => o.gain >= Math.max(...opts.map((p) => p.gain)) - 1));
    level.mirrors = [...(level.mirrors ?? []), pick.m];
    base += pick.gain;
    added++;
  }
  if (level.mirrors && !level.mirrors.length) delete level.mirrors;
  return added;
}

/** Portal pairs that the solution uses at least once. */
export function addPortals(level: LevelDef, pairs: number, rng: Rng, tries = 260): number {
  let added = 0;
  let base = uses(level, 'warps');
  for (let i = 0; i < pairs; i++) {
    const free = freeCells(level);
    if (free.length < 2) break;
    let best: { pair: [Cell, Cell]; gain: number } | null = null;
    for (let k = 0; k < tries; k++) {
      const a = rng.pick(free);
      const b = rng.pick(free);
      // Far apart portals are more surprising.
      if (a === b || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 3) continue;
      level.portals = [...(level.portals ?? []), [a, b]];
      const u = uses(level, 'warps');
      level.portals.pop();
      const gain = u - base;
      if (gain > 0 && (!best || gain > best.gain || (gain === best.gain && rng.next() < 0.3))) best = { pair: [a, b], gain };
    }
    if (!best) break;
    level.portals = [...(level.portals ?? []), best.pair];
    base += best.gain;
    added++;
  }
  if (level.portals && !level.portals.length) delete level.portals;
  return added;
}

/**
 * Gild the pairs cleared late in the solution, make the level a gold level, and cut the
 * solution at the moment the last gilded tile clears.
 */
export function addGold(level: LevelDef, pairs: number, rng: Rng): boolean {
  const t = trace(level);
  if (!t.ok) return false;
  const events: { k: number; ids: number[] }[] = [];
  t.results.forEach((r, k) => {
    if (r.type === 'match') events.push({ k, ids: [r.tile, r.partner] });
    else if (r.type === 'exit' && r.trayPartner !== null) events.push({ k, ids: [r.tile, r.trayPartner] });
  });
  const n = t.results.length;
  const window = events.filter((e) => e.k >= n * 0.5 && e.k <= n * 0.88);
  if (window.length < pairs) return false;
  const chosen = rng.shuffle(window.slice()).slice(0, pairs);
  for (const e of chosen) for (const id of e.ids) level.tiles[id].gold = true;
  level.goal = 'gold';
  const end = Math.max(...chosen.map((e) => e.k));
  level.solution = level.solution!.slice(0, end + 1);
  return wins(level);
}

/** Fuses, each set so the solution clears its tile with `slack` moves to spare. */
export function addFuses(level: LevelDef, count: number, slack: number, rng: Rng): number {
  const t = trace(level);
  if (!t.ok) return 0;
  const when = clearTimes(t);
  const n = t.results.length;
  // A fuse on a tile the solution clears at once is no threat, and one at the very end is too long.
  const opts = rng.shuffle([...when.entries()].filter(([, k]) => k >= 2 && k <= Math.max(3, n * 0.75)));
  let added = 0;
  for (const [id, k] of opts) {
    if (added >= count) break;
    const tile = level.tiles[id];
    if (tile.fuse) continue;
    tile.fuse = k + 1 + slack;
    if (wins(level)) added++;
    else delete tile.fuse;
  }
  return added;
}

/** Shroud tiles that start boxed in, so their faces stay hidden for a while. */
export function addFog(level: LevelDef, count: number, rng: Rng): number {
  const occupied = new Set<number>();
  for (const t of level.tiles) occupied.add(t.y * level.width + t.x);
  for (const s of level.stones) occupied.add(s.y * level.width + s.x);
  const crowd = (x: number, y: number) =>
    [[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx < 0 || ny < 0 || nx >= level.width || ny >= level.height || occupied.has(ny * level.width + nx);
    }).length;
  const order = rng
    .shuffle([...level.tiles.keys()])
    .sort((a, b) => crowd(level.tiles[b].x, level.tiles[b].y) - crowd(level.tiles[a].x, level.tiles[a].y));
  let added = 0;
  for (const id of order) {
    if (added >= count) break;
    if (level.tiles[id].gold) continue;
    level.tiles[id].fog = true;
    added++;
  }
  return added;
}

export function addMoveLimit(level: LevelDef, slack: number): boolean {
  level.moveLimit = (level.solution?.length ?? 0) + slack;
  return wins(level);
}

/** How much the solution leans on board tricks: get-out-of-the-way slides, bounces and warps. */
export function solutionStats(level: LevelDef): { slides: number; bounces: number; warps: number; moves: number } {
  const t = trace(level);
  let slides = 0;
  let bounces = 0;
  let warps = 0;
  for (const r of t.results) {
    if (r.type === 'invalid') continue;
    if (r.type === 'slide') slides++;
    bounces += r.bounces;
    warps += r.warps;
  }
  return { slides, bounces, warps, moves: t.results.length };
}

