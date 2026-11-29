import { getLevel, paramsFor } from '../src/core/levels';
import { casualWinRate } from '../src/core/difficulty';
import { solve } from '../src/core/solver';
import { createState } from '../src/core/board';
for (let n = 1; n <= 60; n++) {
  const t0 = performance.now();
  const l = getLevel(n);
  const ms = performance.now() - t0;
  const p = paramsFor(n);
  const r = solve(createState(l), 30000);
  console.log(n, `${l.width}x${l.height}`, 'tiles', l.tiles.length, '/', n > 3 ? p.pairs * 2 : '-', 'stones', l.stones.length, 'locks', l.tiles.filter(t=>t.locked).length, 'casual', Math.round(casualWinRate(l, 200, 99)*100)+'%', 'target', Math.round(p.target*100), 'gen', ms.toFixed(0)+'ms', 'solver', r.outcome, r.nodes);
}
