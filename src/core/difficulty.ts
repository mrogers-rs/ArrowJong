import { applyMove, createState, previewMove } from './board';
import { Rng } from './rng';
import type { GameState, LevelDef } from './types';

/**
 * A quick-thinking but short-sighted player: always takes a match when one is on the board,
 * pairs tiles in the tray when it can, prefers sending out tiles whose twin can follow right
 * away, and otherwise picks at random. How often it wins tells us how hard a level feels.
 */
export function casualPlay(start: GameState, rng: Rng): boolean {
  let s = start;
  // Mirrors and portals can send a tile round in circles; a person would give up too.
  for (let guard = 0; s.status === 'playing'; guard++) {
    if (guard > 400) return false;
    const matches: number[] = [];
    const trayPairs: number[] = [];
    const exits: number[] = [];
    const slides: number[] = [];
    const trayKinds = new Set(s.tray.map((i) => s.tiles[i].kind));
    for (const t of s.tiles) {
      if (t.where !== 'board') continue;
      const r = previewMove(s, t.id);
      if (r.type === 'match') matches.push(t.id);
      else if (r.type === 'exit') (trayKinds.has(t.kind) ? trayPairs : exits).push(t.id);
      else if (r.type === 'slide') slides.push(t.id);
    }
    let pick: number;
    if (matches.length) pick = rng.pick(matches);
    else if (trayPairs.length) pick = rng.pick(trayPairs);
    else {
      const count = new Map<number, number>();
      for (const id of exits) count.set(s.tiles[id].kind, (count.get(s.tiles[id].kind) ?? 0) + 1);
      const paired = exits.filter((id) => count.get(s.tiles[id].kind)! >= 2);
      if (paired.length) pick = rng.pick(paired);
      else {
        // Without an obvious move, a person mixes sliding tiles around and sending them out.
        const pool = rng.next() < 0.5 && slides.length ? slides : exits.length ? exits : slides;
        pick = rng.pick(pool);
      }
    }
    s = applyMove(s, pick).state;
  }
  return s.status === 'won';
}

/** Share of casual playthroughs that win (0..1). */
export function casualWinRate(level: LevelDef, runs: number, seed = 1): number {
  const rng = new Rng(seed);
  const start = createState(level);
  let wins = 0;
  for (let i = 0; i < runs; i++) if (casualPlay(start, rng)) wins++;
  return wins / runs;
}
