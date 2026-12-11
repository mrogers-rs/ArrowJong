import type { GenParams } from './generator';
import { poolOf } from './faces';

/**
 * Levels 61-180: six chapters of twenty, each built around one new idea.
 *
 * Every chapter follows the same rhythm so hard stretches are broken up:
 *   slot 0      the new idea, gently
 *   slots 4,9,14 a breather: a small, quick board
 *   gold slots  clear only the gilded tiles
 *   par slots   a move limit
 *   slot 19     a boss with a twist rule
 * Later chapters also bring back a little of the earlier ideas.
 */

export type Flavor = 'intro' | 'normal' | 'breather' | 'gold' | 'par' | 'boss';

export interface Decor {
  iron?: number;
  spin?: number;
  mirrors?: number;
  portals?: number;
  gold?: number;
  fuses?: number;
  fuseSlack?: number;
  fog?: number;
  /** Spare moves on top of the solution's length. */
  par?: number;
}

export interface LevelSpec {
  n: number;
  flavor: Flavor;
  params: GenParams;
  decor: Decor;
  /** Name shown for bosses. */
  boss?: string;
}

export interface Boss {
  name: string;
  /** One line about the twist. */
  twist: string;
}

export const BOSSES: Record<number, Boss> = {
  80: { name: 'The Ossuary Warden', twist: 'Most tiles are shrouded, and only the gilded pair matters.' },
  100: { name: 'The Burning Gate', twist: 'Fuses everywhere, short ones, and a 3-slot tray.' },
  120: { name: 'The Great Bell', twist: 'Half the board turns with every move you make.' },
  140: { name: 'The Mirror Knight', twist: 'A hall of mirrors, and a strict move limit.' },
  160: { name: 'The Archmage', twist: 'Three pairs of portals tangle every path.' },
  180: { name: 'The Thorn King', twist: 'Iron, fire, mirrors and portals, all at once.' },
};

const GOLD_SLOTS = [5, 12];
const PAR_SLOTS = [8, 15];
const BREATHERS = [4, 9, 14];

function lerp(a: number, b: number, f: number): number {
  return Math.round(a + (b - a) * f);
}

function flavorOf(chapter: number, slot: number): Flavor {
  if (slot === 0) return 'intro';
  if (slot === 19) return 'boss';
  if (BREATHERS.includes(slot)) return 'breather';
  if (GOLD_SLOTS.includes(slot)) return 'gold';
  // Move limits arrive with the Siege; the Crypt uses those slots for more gold.
  if (PAR_SLOTS.includes(slot)) return chapter === 5 && slot === 8 ? 'gold' : chapter === 5 ? 'normal' : 'par';
  if (slot === 18 && chapter >= 6) return 'par';
  return 'normal';
}

/** The base board for a chapter slot, before mechanics. `room` leaves space for mirrors and portals. */
function baseParams(slot: number, flavor: Flavor, room: number): GenParams {
  const f = slot / 19;
  if (flavor === 'breather') {
    return {
      width: 6,
      height: 7,
      pairs: 10 - room,
      pool: poolOf(34),
      kinds: 8,
      stones: 2,
      exitRatio: 0.5,
      trayCap: 4,
      holds: 2,
      slides: 2,
      locks: 2,
      candidates: 20,
      target: 0.8,
    };
  }
  const boss = flavor === 'boss';
  return {
    width: slot < 6 ? 6 : 7,
    height: slot < 6 ? 8 : 9,
    pairs: (boss ? 22 : lerp(15, 21, f)) - room,
    pool: poolOf(34),
    kinds: lerp(9, 12, f),
    stones: lerp(2, 4, f),
    exitRatio: 0.5,
    trayCap: boss || slot >= 10 ? 3 : 4,
    holds: 2,
    slides: lerp(3, 5, f),
    locks: lerp(2, 6, f),
    candidates: boss ? 40 : 30,
    target: flavor === 'intro' ? 0.7 : boss ? 0.2 : 0.6 - 0.3 * f,
  };
}

/** Each chapter's own idea, scaled by how far into the chapter we are (0..1). */
function chapterDecor(chapter: number, f: number, flavor: Flavor): Decor {
  const light = flavor === 'intro' || flavor === 'breather';
  const boss = flavor === 'boss';
  switch (chapter) {
    case 5: // The Crypt: shrouded tiles
      return { fog: boss ? 26 : light ? 4 : lerp(6, 16, f) };
    case 6: // The Siege: fuses
      return { fuses: boss ? 6 : light ? 1 : lerp(1, 4, f), fuseSlack: boss ? 2 : lerp(5, 2, f) };
    case 7: // The Bell Tower: weathervanes
      return { spin: boss ? 18 : light ? 2 : lerp(3, 8, f), fog: f > 0.5 && !light ? 4 : 0 };
    case 8: // The Glass Cathedral: mirrors
      return { mirrors: boss ? 7 : light ? 2 : lerp(2, 5, f), fuses: f > 0.5 && !light ? 1 : 0, fuseSlack: 3 };
    case 9: // The Sorcerer's Spire: portals
      return { portals: boss ? 3 : light ? 1 : f > 0.4 ? 2 : 1, spin: f > 0.5 && !light ? 2 : 0 };
    default: {
      // The Throne of Thorns: iron locks, plus two earlier ideas in turn.
      const mix: Decor[] = [
        { fog: 8 },
        { fuses: 2, fuseSlack: 3 },
        { spin: 4 },
        { mirrors: 3 },
        { portals: 1 },
      ];
      const k = Math.round(f * 19);
      const iron = boss ? 5 : light ? 1 : lerp(2, 5, f);
      if (boss) return { iron, fuses: 3, fuseSlack: 2, mirrors: 3, portals: 1 };
      if (flavor === 'intro') return { iron };
      return { iron, ...mix[k % 5], ...mix[(k + 2) % 5] };
    }
  }
}

export function specFor(n: number): LevelSpec {
  const chapter = 5 + Math.floor((n - 61) / 20);
  const slot = (n - 61) % 20;
  const flavor = flavorOf(chapter, slot);
  const f = slot / 19;
  const decor = chapterDecor(chapter, f, flavor);
  // Mirrors and portals need open floor, so those boards get fewer tiles.
  const room = (decor.mirrors ?? 0) + 2 * (decor.portals ?? 0);
  const params = baseParams(slot, flavor, Math.min(room, 6));
  if (flavor === 'gold') decor.gold = 1;
  if (flavor === 'par') decor.par = lerp(3, 1, f);
  if (flavor === 'boss') {
    if (chapter === 5) {
      decor.gold = 1;
      params.trayCap = 4; // reading shrouded faces is hard enough
    }
    if (chapter === 8) decor.par = 1;
    if (chapter === 10) decor.par = 2;
  }
  // Fuse chapters get a little more time to think: the casual player does not watch fuses.
  if (decor.fuses) params.target = Math.max(0.15, params.target - 0.1);
  return { n, flavor, params, decor, boss: BOSSES[n]?.name };
}
