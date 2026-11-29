/**
 * Builds levels 61-180 and writes them to src/core/levels-baked.json.
 *
 *   npx tsx scripts/bake-levels.ts            all of them
 *   npx tsx scripts/bake-levels.ts 61 80      a range (others are kept from the existing file)
 *
 * Each level is chosen from many candidates: a base board from the backwards generator, then the
 * chapter's mechanics layered on and checked against the level's own solution. Candidates are
 * scored on how close a simulated casual player's win rate is to the target, and on how much the
 * solution leans on board tricks (slides out of the way, mirror bounces, portal warps).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { specFor, type LevelSpec } from '../src/core/campaign';
import { generateLevel } from '../src/core/generator';
import { addFog, addFuses, addGold, addIron, addMirrors, addMoveLimit, addPortals, addSpin, solutionStats, trace } from '../src/core/mechanics';
import { hashSeed, type Rng } from '../src/core/rng';
import { encodeLevel, type PackedLevel } from '../src/core/levelCodec';
import { casualWinRate } from '../src/core/difficulty';
import type { LevelDef } from '../src/core/types';

const OUT = new URL('../src/core/levels-baked.json', import.meta.url);

function decorate(spec: LevelSpec) {
  const d = spec.decor;
  return (level: LevelDef, rng: Rng): boolean => {
    // Each step must place (nearly) everything asked for, or the board is thrown away.
    if (d.iron && addIron(level, d.iron, rng) < d.iron) return false;
    if (d.spin && addSpin(level, d.spin, rng) < Math.ceil(d.spin * 0.75)) return false;
    if (d.mirrors && addMirrors(level, d.mirrors, rng) < d.mirrors) return false;
    if (d.portals && addPortals(level, d.portals, rng) < d.portals) return false;
    if (d.gold && !addGold(level, d.gold, rng)) return false;
    if (d.fuses && addFuses(level, d.fuses, d.fuseSlack ?? 3, rng) < d.fuses) return false;
    if (d.fog) addFog(level, d.fog, rng);
    if (d.par !== undefined && !addMoveLimit(level, d.par)) return false;
    return trace(level).ok;
  };
}

function interest(level: LevelDef): number {
  const s = solutionStats(level);
  const tricks = s.bounces + 2 * s.warps;
  return 0.5 * Math.min(1, s.slides / 6) + 0.5 * Math.min(1, tricks / 6);
}

const args = process.argv.slice(2).map(Number);
const first = args[0] || 61;
const last = args[1] || 180;
const baked: Record<string, PackedLevel> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

for (let n = first; n <= last; n++) {
  const spec = specFor(n);
  const t0 = performance.now();
  const level = generateLevel(n, spec.params, hashSeed(0xb0a7, n), { decorate: decorate(spec), interest, runs: 32 });
  const ms = performance.now() - t0;
  baked[n] = encodeLevel(level);
  const s = solutionStats(level);
  const count = (f: (t: LevelDef['tiles'][number]) => unknown) => level.tiles.filter(f).length;
  console.log(
    n,
    spec.flavor.padEnd(8),
    `${level.width}x${level.height}`,
    'tiles',
    level.tiles.length,
    'tray',
    level.trayCap,
    `fog ${count((t) => t.fog)} fuse ${count((t) => t.fuse)} spin ${count((t) => t.spin)} iron ${count((t) => t.iron)} mir ${level.mirrors?.length ?? 0} por ${level.portals?.length ?? 0}`,
    level.goal === 'gold' ? 'GOLD' : '',
    level.moveLimit ? `limit ${level.moveLimit}` : '',
    `sol ${s.moves} slides ${s.slides} bounces ${s.bounces} warps ${s.warps}`,
    `casual ${Math.round(casualWinRate(level, 100, 5) * 100)}% target ${Math.round(spec.params.target * 100)}`,
    `${(ms / 1000).toFixed(1)}s`,
  );
}

const sorted: Record<string, PackedLevel> = {};
for (const k of Object.keys(baked).sort((a, b) => Number(a) - Number(b))) sorted[k] = baked[k];
const lines = Object.entries(sorted).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
writeFileSync(OUT, `{\n${lines.join(',\n')}\n}\n`);
