import { applyMove } from './board';
import { solve } from './solver';
import type { GameState, LevelDef } from './types';

export type Hint =
  | { kind: 'tap'; tile: number }
  /** No way forward was found from here; undo this many moves to get back on a winning line. */
  | { kind: 'undo'; steps: number }
  | { kind: 'none' };

/**
 * Try the level's own solution from the current position: skip moves for tiles already cleared
 * and see if the rest still wins. This copes with players who took the right moves in another order.
 */
function followSolution(level: LevelDef, s: GameState): number | null {
  const sol = level.solution;
  if (!sol) return null;
  // A tile can appear twice (a slide, then its real move), so try each point in the solution.
  for (let k = 0; k < sol.length; k++) {
    const r = followFrom(sol, k, s);
    if (r !== null) return r;
  }
  return null;
}

function followFrom(sol: number[], k: number, s: GameState): number | null {
  let cur = s;
  let first: number | null = null;
  for (const id of sol.slice(k)) {
    if (cur.tiles[id].where !== 'board') continue;
    const r = applyMove(cur, id);
    if (r.result.type === 'invalid') return null;
    if (first === null) first = id;
    cur = r.state;
    if (cur.status === 'won') return first;
    if (cur.status !== 'playing') return null;
  }
  return null;
}

/** `history` holds the states before each move the player made, oldest first. */
export function findHint(level: LevelDef, s: GameState, history: GameState[], budget = 8000): Hint {
  if (s.status !== 'playing') return { kind: 'none' };
  const follow = followSolution(level, s);
  if (follow !== null) return { kind: 'tap', tile: follow };
  const r = solve(s, budget);
  if (r.outcome === 'solved' && r.moves.length) return { kind: 'tap', tile: r.moves[0] };
  for (let i = history.length - 1; i >= 0; i--) {
    if (followSolution(level, history[i]) !== null) return { kind: 'undo', steps: history.length - i };
  }
  return { kind: 'undo', steps: history.length };
}
