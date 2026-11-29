/** The tile face catalogue. Ids are stable: levels refer to them. */
export type Suit = 'dragon' | 'wind' | 'dots' | 'bamboo' | 'chars';

export interface Face {
  id: number;
  suit: Suit;
  /** 1-9 for suits; index within honours otherwise. */
  rank: number;
  name: string;
}

const faces: Face[] = [];
const dragons = ['Red Dragon', 'Green Dragon', 'White Dragon'];
dragons.forEach((name, i) => faces.push({ id: faces.length, suit: 'dragon', rank: i, name }));
const winds = ['East Wind', 'South Wind', 'West Wind', 'North Wind'];
winds.forEach((name, i) => faces.push({ id: faces.length, suit: 'wind', rank: i, name }));
for (let r = 1; r <= 9; r++) faces.push({ id: faces.length, suit: 'dots', rank: r, name: `${r} of Dots` });
for (let r = 1; r <= 9; r++) faces.push({ id: faces.length, suit: 'bamboo', rank: r, name: `${r} of Bamboo` });
for (let r = 1; r <= 9; r++) faces.push({ id: faces.length, suit: 'chars', rank: r, name: `${r} of Characters` });

export const FACES: readonly Face[] = faces;

export const RED = 0;
export const GREEN = 1;
export const WHITE = 2;
export const EAST = 3;
export const SOUTH = 4;
export const WEST = 5;
export const NORTH = 6;
export const dots = (r: number) => 6 + r;
export const bamboo = (r: number) => 15 + r;
export const chars = (r: number) => 24 + r;

/** Faces in the order new players meet them: the most distinct first. */
export function poolOf(size: number): number[] {
  return FACES.slice(0, Math.min(size, FACES.length)).map((f) => f.id);
}
