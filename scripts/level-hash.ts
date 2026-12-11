// Fingerprint of levels 1-60, checked by tests/mechanics.test.ts so the original boards never change.
import { getLevel } from '../src/core/levels';
let h = 2166136261;
for (let i = 1; i <= 60; i++) {
  const l = getLevel(i);
  const text = JSON.stringify({ w: l.width, h: l.height, t: l.tiles.map((t) => [t.x, t.y, t.kind, t.dir, !!t.locked]), s: l.stones, c: l.trayCap, sol: l.solution });
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619) >>> 0;
}
console.log(h);
