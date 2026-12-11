/**
 * Rules for the global high score board, shared by the game and the server
 * (functions/api/scores.ts), so both sides check entries the same way.
 * Kept free of other imports so the server bundle stays tiny.
 */

/** 180 levels × 3 stars. A test checks this matches LEVEL_COUNT. */
export const MAX_STARS = 540;
/** How many places the board shows. */
export const BOARD_SIZE = 10;

export interface ScoreRow {
  rank: number;
  initials: string;
  stars: number;
  /** True on the row that belongs to the player who asked. */
  you?: boolean;
}

export interface Board {
  top: ScoreRow[];
  /** The asking player's own place, when they have posted (may be outside the top 10). */
  me?: ScoreRow;
}

/** Three-letter combinations that are not allowed as initials. */
const BLOCKED = new Set([
  'ASS', 'CUM', 'COK', 'COC', 'DIK', 'DIC', 'FAG', 'FCK', 'FUC', 'FUK', 'FUX', 'JIZ', 'KKK',
  'KYS', 'NGR', 'NIG', 'PIS', 'SEX', 'SHT', 'SUK', 'TIT', 'TWT', 'VAG', 'WTF', 'XXX', 'POO',
]);

/** Uppercases and trims what the player typed; returns null unless it is three letters A to Z. */
export function cleanInitials(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(s) ? s : null;
}

export function initialsAllowed(initials: string): boolean {
  return !BLOCKED.has(initials);
}

export function validStars(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MAX_STARS;
}

/** A random id each device makes once, so one player holds one line on the board. */
export function validPlayerId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-z0-9-]{8,40}$/.test(id);
}
