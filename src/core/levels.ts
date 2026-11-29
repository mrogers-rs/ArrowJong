import { generateLevel, type GenParams } from './generator';
import { hashSeed } from './rng';
import { DOWN, LEFT, RIGHT, UP, type LevelDef } from './types';
import { EAST, GREEN, RED, WHITE, SOUTH, poolOf } from './faces';

export const LEVEL_COUNT = 60;

export interface Chapter {
  name: string;
  first: number;
  last: number;
  /** Theme key used by the UI for colours. */
  theme: 'grove' | 'river' | 'lantern' | 'dragon';
}

export const CHAPTERS: Chapter[] = [
  { name: 'Bamboo Grove', first: 1, last: 15, theme: 'grove' },
  { name: 'Jade River', first: 16, last: 30, theme: 'river' },
  { name: 'Lantern Market', first: 31, last: 45, theme: 'lantern' },
  { name: 'Dragon Gate', first: 46, last: 60, theme: 'dragon' },
];

export function chapterOf(level: number): Chapter {
  return CHAPTERS.find((c) => level >= c.first && level <= c.last) ?? CHAPTERS[CHAPTERS.length - 1];
}

/** Mechanics announced with an intro card the first time they appear. */
export interface Intro {
  key: 'stones' | 'locks' | 'tray4' | 'tray3' | 'dots' | 'bamboo' | 'chars';
  title: string;
  body: string;
}

export const INTROS: Record<number, Intro> = {
  11: { key: 'stones', title: 'Stones', body: 'Stones never move. A sliding tile stops when it reaches one, and stones block the way off the board.' },
  16: { key: 'dots', title: 'New tiles: Dots', body: 'Dots tiles join the game. Count the circles carefully, because only exact twins clear.' },
  21: { key: 'tray4', title: 'A smaller tray', body: 'From here the tray has 4 slots instead of 5. Plan your exits before you send tiles away.' },
  26: { key: 'locks', title: 'Locked tiles', body: 'A locked tile cannot be tapped. Clear any tile right next to it and the lock breaks. Locked tiles can still be hit by their twin.' },
  31: { key: 'bamboo', title: 'New tiles: Bamboo', body: 'Bamboo tiles arrive. They look alike at a glance, so check the number in the corner.' },
  46: { key: 'chars', title: 'New tiles: Characters', body: 'The full set is in play now. The number in the corner always tells you the rank.' },
  53: { key: 'tray3', title: 'Only 3 slots', body: 'The tray shrinks to 3 slots. Every exit counts.' },
};

const tutorials: LevelDef[] = [
  {
    id: 1,
    name: 'Tap to slide',
    width: 4,
    height: 4,
    trayCap: 5,
    stones: [],
    tiles: [
      { x: 0, y: 1, kind: RED, dir: RIGHT },
      { x: 3, y: 1, kind: RED, dir: LEFT },
      { x: 1, y: 3, kind: GREEN, dir: UP },
      { x: 1, y: 0, kind: GREEN, dir: DOWN },
    ],
    solution: [0, 2],
    tutorial: [
      { text: 'Every tile has an arrow. Tap the glowing tile and it slides that way.', tap: 0 },
      { text: 'It slid into its twin, so both cleared! Now tap the green tile.', tap: 2 },
    ],
  },
  {
    id: 2,
    name: 'The tray',
    width: 4,
    height: 4,
    trayCap: 5,
    stones: [],
    tiles: [
      { x: 1, y: 1, kind: EAST, dir: UP },
      { x: 2, y: 2, kind: EAST, dir: DOWN },
      { x: 0, y: 3, kind: WHITE, dir: RIGHT },
      { x: 3, y: 3, kind: WHITE, dir: LEFT },
    ],
    solution: [0, 1, 2],
    tutorial: [
      { text: 'Nothing is in this tile’s way. Tap it and it leaves the board for the tray below.', tap: 0 },
      { text: 'Send its twin to the tray too. Twins in the tray clear each other.', tap: 1 },
    ],
    tip: 'If every tray slot fills up, the round is over. Finish the board!',
  },
  {
    id: 3,
    name: 'Clear the way',
    width: 5,
    height: 4,
    trayCap: 5,
    stones: [],
    tiles: [
      { x: 0, y: 1, kind: RED, dir: RIGHT },
      { x: 2, y: 1, kind: GREEN, dir: UP },
      { x: 4, y: 1, kind: RED, dir: LEFT },
      { x: 2, y: 0, kind: GREEN, dir: DOWN },
      { x: 0, y: 3, kind: SOUTH, dir: RIGHT },
      { x: 4, y: 3, kind: SOUTH, dir: UP },
    ],
    solution: [1, 0, 4],
    tutorial: [
      { text: 'Different tiles don’t clear. Tap the red tile and watch it bump into the green one.', tap: 0 },
      { text: 'It stopped next to the green tile. Clear the green pair to open the road.', tap: 1 },
      { text: 'Now the red tile has a clear run to its twin.', tap: 0 },
    ],
    tip: 'Order matters. Think before you tap!',
  },
];

function lerp(a: number, b: number, f: number): number {
  return Math.round(a + (b - a) * f);
}

export function paramsFor(n: number): GenParams {
  if (n <= 15) {
    const f = (n - 4) / 11;
    return {
      width: n < 9 ? 4 : 5,
      height: n < 7 ? 5 : 6,
      pairs: lerp(4, 9, f),
      pool: poolOf(7),
      kinds: lerp(3, 6, f),
      stones: n >= 11 ? (n >= 14 ? 2 : 1) : 0,
      exitRatio: 0.4,
      trayCap: 5,
      holds: n >= 10 ? 2 : 1,
      slides: n >= 8 ? 1 : 0,
      locks: 0,
      candidates: lerp(2, 8, f),
      target: 1 - 0.25 * f,
    };
  }
  if (n <= 30) {
    const f = (n - 16) / 14;
    return {
      width: n < 22 ? 5 : 6,
      height: n < 19 ? 6 : 7,
      pairs: lerp(8, 14, f),
      pool: poolOf(16),
      kinds: lerp(5, 8, f),
      stones: lerp(1, 3, f),
      exitRatio: 0.45,
      trayCap: n >= 21 ? 4 : 5,
      holds: n >= 21 ? 2 : 3,
      slides: lerp(1, 2, f),
      locks: n >= 26 ? lerp(1, 3, (n - 26) / 4) : 0,
      candidates: lerp(8, 12, f),
      target: 0.72 - 0.2 * f,
    };
  }
  if (n <= 45) {
    const f = (n - 31) / 14;
    return {
      width: 6,
      height: n < 37 ? 7 : 8,
      pairs: lerp(13, 19, f),
      pool: poolOf(25),
      kinds: lerp(7, 10, f),
      stones: lerp(2, 4, f),
      exitRatio: 0.5,
      trayCap: 4,
      holds: n >= 40 ? 3 : 2,
      slides: lerp(2, 3, f),
      locks: lerp(2, 5, f),
      candidates: lerp(12, 16, f),
      target: 0.55 - 0.15 * f,
    };
  }
  const f = Math.min(1, (n - 46) / 14);
  return {
    width: n < 50 ? 6 : 7,
    height: n < 50 ? 8 : 9,
    pairs: lerp(18, 25, f),
    pool: poolOf(34),
    kinds: lerp(9, 12, f),
    stones: lerp(3, 5, f),
    exitRatio: 0.5,
    trayCap: n >= 53 ? 3 : 4,
    holds: 2,
    slides: lerp(3, 4, f),
    locks: lerp(4, 8, f),
    candidates: lerp(16, 20, f),
    target: 0.4 - 0.15 * f,
  };
}

const cache = new Map<number, LevelDef>();

/** Levels 1-3 are hand-made tutorials; the rest are built from a fixed seed, so they never change. */
export function getLevel(n: number): LevelDef {
  const hit = cache.get(n);
  if (hit) return hit;
  let level: LevelDef;
  if (n <= tutorials.length) level = tutorials[n - 1];
  else {
    level = generateLevel(n, paramsFor(n), hashSeed(0xa770, n));
    const intro = INTROS[n];
    if (intro) level.tip = intro.body;
  }
  cache.set(n, level);
  return level;
}

/** Endless mode: a fresh hard board for any seed. */
export function getEndlessLevel(seed: number): LevelDef {
  const p = paramsFor(60);
  return generateLevel(1000 + (seed % 100000), { ...p, candidates: 10 }, hashSeed(0xe0d1e55, seed));
}
