import { getLevel } from '../src/core/levels';
import { applyMove, createState, previewMove } from '../src/core/board';
import { Rng } from '../src/core/rng';
import type { GameState } from '../src/core/types';
export function naive(s: GameState, rng: Rng, smart: boolean): boolean {
  while (s.status === 'playing') {
    const m: number[] = [], tp: number[] = [], ex: number[] = [], sl: number[] = [];
    const tk = new Set(s.tray.map(i => s.tiles[i].kind));
    for (const t of s.tiles) if (t.where === 'board') {
      const r = previewMove(s, t.id);
      if (r.type === 'match') m.push(t.id);
      else if (r.type === 'exit') (tk.has(t.kind) ? tp : ex).push(t.id);
      else if (r.type === 'slide') sl.push(t.id);
    }
    let pick: number;
    if (m.length) pick = rng.pick(m);
    else if (tp.length) pick = rng.pick(tp);
    else if (smart) {
      // prefer exits whose twin is also currently exitable
      const exK = new Map<number, number>(); ex.forEach(id => exK.set(s.tiles[id].kind, (exK.get(s.tiles[id].kind) ?? 0) + 1));
      const paired = ex.filter(id => exK.get(s.tiles[id].kind)! >= 2);
      pick = paired.length ? rng.pick(paired) : rng.pick(ex.length ? ex : sl);
    } else pick = rng.pick([...ex, ...sl]);
    s = applyMove(s, pick).state;
  }
  return s.status === 'won';
}
const rng = new Rng(7);
const out: string[] = [];
for (let n = 4; n <= 60; n++) {
  const l = getLevel(n);
  let w1 = 0, w2 = 0; const N = 200;
  for (let i = 0; i < N; i++) { if (naive(createState(l), rng, false)) w1++; if (naive(createState(l), rng, true)) w2++; }
  out.push(`${n}:${Math.round(100*w1/N)}/${Math.round(100*w2/N)}`);
}
console.log(out.join('  '));
