import type { Dir, LevelDef, TileDef } from './types';

/**
 * Compact form for baked levels: tiles are [x, y, face, dir, flags, fuse?] with flags
 * 1 locked, 2 iron, 4 weathervane, 8 shrouded, 16 gilded.
 */
export interface PackedLevel {
  w: number;
  h: number;
  c: number;
  t: number[][];
  s: number[][];
  m?: [number, number, 0 | 1][];
  p?: number[][];
  g?: 1;
  l?: number;
  sol: number[];
}

export function encodeLevel(l: LevelDef): PackedLevel {
  const out: PackedLevel = {
    w: l.width,
    h: l.height,
    c: l.trayCap,
    t: l.tiles.map((t) => {
      const flags = (t.locked ? 1 : 0) | (t.iron ? 2 : 0) | (t.spin ? 4 : 0) | (t.fog ? 8 : 0) | (t.gold ? 16 : 0);
      const row = [t.x, t.y, t.kind, t.dir, flags];
      if (t.fuse) row.push(t.fuse);
      return row;
    }),
    s: l.stones.map((s) => [s.x, s.y]),
    sol: l.solution ?? [],
  };
  if (l.mirrors?.length) out.m = l.mirrors.map((m) => [m.x, m.y, m.slash === '/' ? 0 : 1]);
  if (l.portals?.length) out.p = l.portals.map(([a, b]) => [a.x, a.y, b.x, b.y]);
  if (l.goal === 'gold') out.g = 1;
  if (l.moveLimit) out.l = l.moveLimit;
  return out;
}

export function decodeLevel(id: number, p: PackedLevel): LevelDef {
  const tiles: TileDef[] = p.t.map(([x, y, kind, dir, flags, fuse]) => {
    const t: TileDef = { x, y, kind, dir: dir as Dir };
    if (flags & 1) t.locked = true;
    if (flags & 2) t.iron = true;
    if (flags & 4) t.spin = true;
    if (flags & 8) t.fog = true;
    if (flags & 16) t.gold = true;
    if (fuse) t.fuse = fuse;
    return t;
  });
  const level: LevelDef = {
    id,
    width: p.w,
    height: p.h,
    trayCap: p.c,
    tiles,
    stones: p.s.map(([x, y]) => ({ x, y })),
    solution: p.sol,
  };
  if (p.m) level.mirrors = p.m.map(([x, y, k]) => ({ x, y, slash: k ? '\\' : '/' }));
  if (p.p) level.portals = p.p.map(([ax, ay, bx, by]) => [{ x: ax, y: ay }, { x: bx, y: by }]);
  if (p.g) level.goal = 'gold';
  if (p.l) level.moveLimit = p.l;
  return level;
}
