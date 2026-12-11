import { describe, expect, it } from 'vitest';
import { applyMove, createState, previewMove } from '../src/core/board';
import { findHint } from '../src/core/hint';
import { BASE_LEVELS, BOSSES, CHAPTERS, LEVEL_COUNT, flavorOf, getLevel } from '../src/core/levels';
import { solutionStats } from '../src/core/mechanics';
import { DOWN, LEFT, RIGHT, UP, type GameState, type LevelDef } from '../src/core/types';

const FINGERPRINT = 74150856;

const mk = (partial: Partial<LevelDef>): LevelDef => ({ id: 0, width: 5, height: 5, tiles: [], stones: [], trayCap: 4, ...partial });

describe('later-chapter rules', () => {
  it('mirrors turn a tile and its arrow', () => {
    // A tile going right hits a '/' at (2,2) and heads up and off the board.
    const s = createState(mk({ tiles: [{ x: 0, y: 2, kind: 1, dir: RIGHT }, { x: 4, y: 4, kind: 1, dir: UP }], mirrors: [{ x: 2, y: 2, slash: '/' }] }));
    const r = previewMove(s, 0);
    expect(r).toMatchObject({ type: 'exit', dir: UP, to: { x: 2, y: -1 }, bounces: 1 });
    const back = createState(mk({ tiles: [{ x: 0, y: 2, kind: 1, dir: RIGHT }, { x: 2, y: 4, kind: 1, dir: UP }], mirrors: [{ x: 2, y: 2, slash: '\\' }] }));
    // '\' sends it down into its twin.
    expect(previewMove(back, 0)).toMatchObject({ type: 'match', partner: 1, dir: DOWN });
  });

  it('portals carry a tile across the board', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 0, y: 0, kind: 1, dir: RIGHT },
          { x: 4, y: 4, kind: 1, dir: LEFT },
          { x: 3, y: 0, kind: 2, dir: UP },
          { x: 0, y: 4, kind: 2, dir: UP },
        ],
        portals: [[{ x: 2, y: 0 }, { x: 1, y: 4 }]],
      }),
    );
    // Right from (0,0): into the portal at (2,0), out at (1,4), on into... (2,4),(3,4) then its twin at (4,4).
    const r = previewMove(s, 0);
    expect(r).toMatchObject({ type: 'match', partner: 1, warps: 1 });
    const after = applyMove(s, 0).state;
    expect(after.tiles[0].where).toBe('gone');
  });

  it('a portal works once per move, so nothing loops', () => {
    const s = createState(mk({ width: 5, height: 1, tiles: [{ x: 0, y: 0, kind: 1, dir: RIGHT }, { x: 4, y: 0, kind: 2, dir: UP }], portals: [[{ x: 3, y: 0 }, { x: 1, y: 0 }]] }));
    // Into (3,0), out at (1,0), on to (2,0), through (3,0) as plain floor, stops next to the tile at (4,0).
    expect(previewMove(s, 0)).toMatchObject({ type: 'slide', to: { x: 3, y: 0 } });
  });

  it('weathervanes turn after every move', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 2, y: 2, kind: 1, dir: UP, spin: true },
          { x: 0, y: 0, kind: 2, dir: DOWN },
          { x: 4, y: 0, kind: 2, dir: DOWN },
          { x: 4, y: 4, kind: 1, dir: UP },
        ],
      }),
    );
    const a = applyMove(s, 1).state;
    expect(a.tiles[0].dir).toBe(RIGHT);
    const b = applyMove(a, 2).state;
    expect(b.tiles[0].dir).toBe(DOWN);
  });

  it('a fuse that runs out loses the round', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 0, y: 0, kind: 1, dir: RIGHT, fuse: 2 },
          { x: 4, y: 0, kind: 1, dir: LEFT },
          { x: 0, y: 4, kind: 2, dir: RIGHT },
          { x: 2, y: 4, kind: 3, dir: UP },
          { x: 4, y: 2, kind: 3, dir: UP },
          { x: 4, y: 4, kind: 2, dir: UP },
        ],
      }),
    );
    const one = applyMove(s, 3).state; // fuse 2 -> 1
    expect(one.status).toBe('playing');
    expect(one.tiles[0].fuse).toBe(1);
    expect(applyMove(one, 4).state.status).toBe('lost-fuse');
    // Clearing it on the last move is in time.
    expect(applyMove(one, 0).state.tiles[0].where).toBe('gone');
  });

  it('shrouded tiles show their face once a neighbour moves away', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 1, y: 1, kind: 1, dir: UP, fog: true },
          { x: 2, y: 1, kind: 2, dir: RIGHT },
          { x: 0, y: 4, kind: 2, dir: UP },
          { x: 4, y: 4, kind: 1, dir: UP },
        ],
      }),
    );
    expect(s.tiles[0].fog).toBe(true);
    expect(applyMove(s, 1).state.tiles[0].fog).toBe(false);
  });

  it('iron locks need two clears next to them', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 2, y: 2, kind: 1, dir: UP, iron: true },
          { x: 1, y: 2, kind: 2, dir: UP },
          { x: 3, y: 2, kind: 3, dir: UP },
          { x: 1, y: 4, kind: 2, dir: UP },
          { x: 3, y: 4, kind: 3, dir: UP },
          { x: 2, y: 4, kind: 1, dir: UP },
        ],
      }),
    );
    expect(previewMove(s, 0)).toMatchObject({ reason: 'locked' });
    const a = applyMove(s, 1).state; // tile 1 leaves for the tray next to the iron tile
    expect(a.tiles[0]).toMatchObject({ locked: true, iron: false });
    const b = applyMove(a, 2).state;
    expect(b.tiles[0].locked).toBe(false);
  });

  it('gold levels are won when the gilded tiles are gone', () => {
    const s = createState(
      mk({
        goal: 'gold',
        tiles: [
          { x: 0, y: 0, kind: 1, dir: RIGHT, gold: true },
          { x: 4, y: 0, kind: 1, dir: LEFT, gold: true },
          { x: 0, y: 4, kind: 2, dir: RIGHT },
          { x: 2, y: 2, kind: 2, dir: UP },
        ],
      }),
    );
    expect(applyMove(s, 0).state.status).toBe('won');
  });

  it('move limits end the round', () => {
    const s = createState(
      mk({
        moveLimit: 1,
        tiles: [
          { x: 0, y: 0, kind: 1, dir: RIGHT },
          { x: 4, y: 0, kind: 1, dir: LEFT },
          { x: 0, y: 4, kind: 2, dir: RIGHT },
          { x: 4, y: 4, kind: 2, dir: LEFT },
        ],
      }),
    );
    expect(applyMove(s, 0).state.status).toBe('lost-moves');
  });
});

function play(level: LevelDef): GameState {
  let s = createState(level);
  for (const m of level.solution!) {
    const r = applyMove(s, m);
    expect(r.result.type, `level ${level.id} move ${m}`).not.toBe('invalid');
    s = r.state;
  }
  return s;
}

describe('the 180-level campaign', () => {
  it('has ten chapters that cover every level once', () => {
    expect(LEVEL_COUNT).toBe(180);
    expect(CHAPTERS[0].first).toBe(1);
    expect(CHAPTERS[CHAPTERS.length - 1].last).toBe(LEVEL_COUNT);
    for (let i = 1; i < CHAPTERS.length; i++) expect(CHAPTERS[i].first).toBe(CHAPTERS[i - 1].last + 1);
  });

  it('keeps levels 1-60 exactly as they were, so saved progress still means the same boards', () => {
    // FNV-1a over every board as it was built before the later chapters were added.
    let h = 2166136261;
    for (let i = 1; i <= BASE_LEVELS; i++) {
      const l = getLevel(i);
      const text = JSON.stringify({ w: l.width, h: l.height, t: l.tiles.map((t) => [t.x, t.y, t.kind, t.dir, !!t.locked]), s: l.stones, c: l.trayCap, sol: l.solution });
      for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619) >>> 0;
    }
    expect(h).toBe(FINGERPRINT);
  });

  it('every new level is won by its own solution under the full rules', () => {
    for (let n = BASE_LEVELS + 1; n <= LEVEL_COUNT; n++) {
      const level = getLevel(n);
      expect(play(level).status, `level ${n}`).toBe('won');
      if (level.moveLimit) expect(level.solution!.length).toBeLessThanOrEqual(level.moveLimit);
    }
  });

  it('each chapter really uses its new idea', () => {
    const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => getLevel(a + i));
    for (const l of range(61, 80)) expect(l.tiles.some((t) => t.fog), `level ${l.id}`).toBe(true);
    for (const l of range(81, 100)) expect(l.tiles.some((t) => t.fuse), `level ${l.id}`).toBe(true);
    for (const l of range(101, 120)) expect(l.tiles.some((t) => t.spin), `level ${l.id}`).toBe(true);
    for (const l of range(121, 140)) expect(solutionStats(l).bounces, `level ${l.id}`).toBeGreaterThan(0);
    for (const l of range(141, 160)) expect(solutionStats(l).warps, `level ${l.id}`).toBeGreaterThan(0);
    for (const l of range(161, 180)) expect(l.tiles.some((t) => t.iron), `level ${l.id}`).toBe(true);
  });

  it('mixes in gold levels, move limits, breathers and a boss per chapter', () => {
    for (let n = 61; n <= LEVEL_COUNT; n++) {
      const f = flavorOf(n);
      const l = getLevel(n);
      if (f === 'gold') expect(l.goal, `level ${n}`).toBe('gold');
      if (f === 'par') expect(l.moveLimit, `level ${n}`).toBeGreaterThan(0);
      if (f === 'breather') expect(l.tiles.length, `level ${n}`).toBeLessThanOrEqual(20);
    }
    for (const c of CHAPTERS.slice(4)) expect(BOSSES[c.last], c.name).toBeDefined();
  });

  it('following hints wins later-chapter levels too', () => {
    for (const n of [66, 90, 105, 125, 145, 165]) {
      const level = getLevel(n);
      let s = createState(level);
      const history: GameState[] = [];
      for (let i = 0; i < 200 && s.status === 'playing'; i++) {
        const h = findHint(level, s, history);
        expect(h.kind, `level ${n}`).toBe('tap');
        if (h.kind !== 'tap') break;
        history.push(s);
        s = applyMove(s, h.tile).state;
      }
      expect(s.status, `level ${n}`).toBe('won');
    }
  });
});
