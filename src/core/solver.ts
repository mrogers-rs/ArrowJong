import { applyMove, previewMove } from './board';
import type { GameState } from './types';

export interface SolveResult {
  /** 'solved' with a move list, 'unsolvable' when the search was exhausted, 'unknown' when it ran out of budget. */
  outcome: 'solved' | 'unsolvable' | 'unknown';
  moves: number[];
  nodes: number;
}

function stateKey(s: GameState): string {
  let k = s.cells.join(',');
  const trayKinds = s.tray.map((id) => s.tiles[id].kind).sort((a, b) => a - b);
  k += '|' + trayKinds.join(',') + '|';
  for (const t of s.tiles) if (t.locked) k += t.id + (t.iron ? '!' : '.');
  k += '|';
  // Mirrors and weathervanes change arrows, so the arrows are part of the position.
  for (const t of s.tiles) if (t.where === 'board') k += t.dir;
  if (s.moveLimit || s.tiles.some((t) => t.fuse !== null)) k += '|' + s.moves;
  return k;
}

/** Ordered candidate moves: matches, then tray-pairing exits, then other exits, then slides. */
export function orderedMoves(s: GameState): number[] {
  const matches: number[] = [];
  const trayPairs: number[] = [];
  const exits: number[] = [];
  const slides: number[] = [];
  const trayKinds = new Set(s.tray.map((id) => s.tiles[id].kind));
  for (const t of s.tiles) {
    if (t.where !== 'board') continue;
    const r = previewMove(s, t.id);
    if (r.type === 'match') matches.push(t.id);
    else if (r.type === 'exit') {
      if (trayKinds.has(t.kind)) trayPairs.push(t.id);
      else if (s.tray.length + 1 < s.trayCap) exits.push(t.id);
    } else if (r.type === 'slide') slides.push(t.id);
  }
  return [...matches, ...trayPairs, ...exits, ...slides];
}

/**
 * Depth-first search for a winning line. With `greedy`, a match or tray pair is always taken at
 * once instead of being one branch among many; that finds most solutions far faster but can miss
 * lines that need a blocker to stay put, so `solve` tries greedy first and then the full search.
 */
function search(start: GameState, maxNodes: number, greedy: boolean): SolveResult {
  const seen = new Set<string>();
  const path: number[] = [];
  let nodes = 0;
  let budgetHit = false;

  const dfs = (s: GameState): boolean => {
    if (s.status === 'won') return true;
    if (s.status !== 'playing') return false;
    if (nodes >= maxNodes) {
      budgetHit = true;
      return false;
    }
    nodes++;
    const key = stateKey(s);
    if (seen.has(key)) return false;
    seen.add(key);
    let options = orderedMoves(s);
    if (greedy && options.length) {
      const r = previewMove(s, options[0]);
      const safe = r.type === 'match' || (r.type === 'exit' && s.tray.some((o) => s.tiles[o].kind === s.tiles[options[0]].kind));
      if (safe) options = [options[0]];
    }
    for (const id of options) {
      const { state } = applyMove(s, id);
      path.push(id);
      if (dfs(state)) return true;
      path.pop();
      if (budgetHit) return false;
    }
    return false;
  };

  const ok = dfs(start);
  return { outcome: ok ? 'solved' : budgetHit ? 'unknown' : 'unsolvable', moves: ok ? path.slice() : [], nodes };
}

export function solve(start: GameState, maxNodes = 20000): SolveResult {
  const fast = search(start, Math.ceil(maxNodes / 2), true);
  if (fast.outcome === 'solved') return fast;
  const full = search(start, maxNodes, false);
  return { ...full, nodes: full.nodes + fast.nodes };
}
