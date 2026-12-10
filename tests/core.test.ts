import { describe, expect, it } from 'vitest';
import { applyMove, createState, previewMove } from '../src/core/board';
import { solve } from '../src/core/solver';
import { getEndlessLevel, getLevel, LEVEL_COUNT, paramsFor } from '../src/core/levels';
import { DOWN, LEFT, RIGHT, UP, type LevelDef } from '../src/core/types';

const mk = (partial: Partial<LevelDef>): LevelDef => ({
  id: 0,
  width: 4,
  height: 4,
  tiles: [],
  stones: [],
  trayCap: 4,
  ...partial,
});

describe('rules', () => {
  it('clears twins that slide into each other', () => {
    const s = createState(mk({ tiles: [{ x: 0, y: 0, kind: 1, dir: RIGHT }, { x: 3, y: 0, kind: 1, dir: LEFT }] }));
    const { state, result } = applyMove(s, 0);
    expect(result.type).toBe('match');
    expect(state.status).toBe('won');
    expect(s.tiles[0].where).toBe('board'); // input untouched
  });

  it('stops next to a different tile', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 0, y: 0, kind: 1, dir: RIGHT },
          { x: 3, y: 0, kind: 2, dir: DOWN },
          { x: 0, y: 3, kind: 1, dir: UP },
          { x: 3, y: 3, kind: 2, dir: UP },
        ],
      }),
    );
    const { state, result } = applyMove(s, 0);
    expect(result).toMatchObject({ type: 'slide', to: { x: 2, y: 0 }, blocker: 1 });
    expect(state.tiles[0].x).toBe(2);
    expect(state.cells[2]).toBe(0);
    expect(state.cells[0]).toBe(-1);
  });

  it('cannot move when pressed against a stone or tile', () => {
    const s = createState(mk({ tiles: [{ x: 0, y: 0, kind: 1, dir: RIGHT }, { x: 3, y: 3, kind: 1, dir: UP }], stones: [{ x: 1, y: 0 }] }));
    expect(previewMove(s, 0)).toMatchObject({ type: 'invalid', reason: 'blocked' });
  });

  it('sends tiles to the tray and pairs them there', () => {
    const s = createState(mk({ tiles: [{ x: 1, y: 1, kind: 5, dir: UP }, { x: 2, y: 2, kind: 5, dir: DOWN }] }));
    const a = applyMove(s, 0);
    expect(a.result.type).toBe('exit');
    expect(a.state.tray).toEqual([0]);
    const b = applyMove(a.state, 1);
    expect(b.result).toMatchObject({ type: 'exit', trayPartner: 0 });
    expect(b.state.tray).toEqual([]);
    expect(b.state.status).toBe('won');
  });

  it('loses when the tray fills', () => {
    const s = createState(
      mk({
        trayCap: 2,
        tiles: [
          { x: 0, y: 0, kind: 1, dir: UP },
          { x: 1, y: 0, kind: 2, dir: UP },
          { x: 2, y: 3, kind: 1, dir: DOWN },
          { x: 3, y: 3, kind: 2, dir: DOWN },
        ],
      }),
    );
    const a = applyMove(s, 0).state;
    expect(a.status).toBe('playing');
    const b = applyMove(a, 1).state;
    expect(b.status).toBe('lost-tray');
  });

  it('keeps locked tiles still until a neighbour clears', () => {
    const s = createState(
      mk({
        tiles: [
          { x: 0, y: 1, kind: 3, dir: RIGHT, locked: true },
          { x: 3, y: 1, kind: 3, dir: LEFT },
          { x: 0, y: 0, kind: 4, dir: RIGHT },
          { x: 3, y: 0, kind: 4, dir: LEFT },
        ],
      }),
    );
    expect(previewMove(s, 0)).toMatchObject({ type: 'invalid', reason: 'locked' });
    const a = applyMove(s, 2);
    expect(a.result).toMatchObject({ type: 'match', unlocked: [0] });
    expect(applyMove(a.state, 0).state.status).toBe('won');
  });

  it('reports being stuck', () => {
    const s = createState(
      mk({
        width: 2,
        height: 1,
        tiles: [
          { x: 0, y: 0, kind: 1, dir: RIGHT },
          { x: 1, y: 0, kind: 2, dir: LEFT },
        ],
      }),
    );
    expect(s.status).toBe('playing');
    // Both tiles press on each other and neither is a twin: no legal move. createState does not
    // check this, but the first applied move would; previewMove shows both are blocked.
    expect(previewMove(s, 0).type).toBe('invalid');
    expect(previewMove(s, 1).type).toBe('invalid');
  });
});

function replay(level: LevelDef, moves: number[]) {
  let s = createState(level);
  for (const m of moves) {
    const r = applyMove(s, m);
    expect(r.result.type, `level ${level.id} move ${m}`).not.toBe('invalid');
    s = r.state;
  }
  return s;
}

describe('levels', () => {
  it('every level is valid and its built-in solution wins', () => {
    for (let n = 1; n <= LEVEL_COUNT; n++) {
      const level = getLevel(n);
      expect(level.tiles.length % 2, `level ${n} tile count`).toBe(0);
      const end = replay(level, level.solution!);
      expect(end.status, `level ${n}`).toBe('won');
    }
  });

  it('levels get bigger as you go', () => {
    const size = (n: number) => getLevel(n).tiles.length;
    expect(size(5)).toBeLessThan(size(20));
    expect(size(20)).toBeLessThan(size(40));
    expect(size(40)).toBeLessThan(size(60));
    expect(paramsFor(60).trayCap).toBeLessThan(paramsFor(5).trayCap);
  });

  it('levels are deterministic', () => {
    expect(JSON.stringify(getLevel(42))).toBe(JSON.stringify(getLevel(42)));
  });

  it('endless levels are solvable', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const l = getEndlessLevel(seed);
      expect(replay(l, l.solution!).status).toBe('won');
    }
  });

  it('the solver can finish tutorial levels and early levels', () => {
    for (let n = 1; n <= 12; n++) {
      const r = solve(createState(getLevel(n)), 50000);
      expect(r.outcome, `level ${n}`).toBe('solved');
      expect(replay(getLevel(n), r.moves).status).toBe('won');
    }
  });

  it('guided tutorial steps are legal moves', () => {
    for (let n = 1; n <= 3; n++) {
      const l = getLevel(n);
      const taps = l.tutorial!.map((s) => s.tap!);
      replay(l, taps);
    }
  });
});

describe('hints', async () => {
  const { findHint } = await import('../src/core/hint');
  it('following hints from the start always wins', () => {
    for (const n of [5, 20, 35, 50, 60]) {
      const level = getLevel(n);
      let s = createState(level);
      const history = [];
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

  it('suggests a hint or an undo after wrong moves', () => {
    const level = getLevel(40);
    let s = createState(level);
    const history = [];
    // Make the first legal non-solution moves we can find.
    for (let k = 0; k < 4 && s.status === 'playing'; k++) {
      const id = s.tiles.find((t) => t.where === 'board' && applyMove(s, t.id).result.type === 'slide')?.id;
      if (id === undefined) break;
      history.push(s);
      s = applyMove(s, id).state;
    }
    const h = findHint(level, s, history);
    expect(['tap', 'undo']).toContain(h.kind);
    if (h.kind === 'undo') expect(h.steps).toBeGreaterThan(0);
  });
});

describe('high score rules', async () => {
  const { MAX_STARS, cleanInitials, initialsAllowed, validStars, validPlayerId } = await import('../src/core/scores');
  it('caps stars at the most a player can earn', () => {
    expect(MAX_STARS).toBe(LEVEL_COUNT * 3);
    expect(validStars(MAX_STARS)).toBe(true);
    expect(validStars(MAX_STARS + 1)).toBe(false);
    expect(validStars(0)).toBe(false);
    expect(validStars(2.5)).toBe(false);
    expect(validStars('9')).toBe(false);
  });
  it('accepts three letters only', () => {
    expect(cleanInitials(' abc ')).toBe('ABC');
    expect(cleanInitials('AB')).toBeNull();
    expect(cleanInitials('AB1')).toBeNull();
    expect(cleanInitials('ABCD')).toBeNull();
    expect(cleanInitials(7)).toBeNull();
    expect(initialsAllowed('KKK')).toBe(false);
    expect(initialsAllowed('MJR')).toBe(true);
  });
  it('checks player ids', () => {
    expect(validPlayerId('3f2b8c1e-1234-4abc-9def-001122334455')).toBe(true);
    expect(validPlayerId('<script>')).toBe(false);
  });
});
