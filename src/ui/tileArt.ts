import { FACES } from '../core/faces';
import type { Dir } from '../core/types';

/**
 * Tile faces are drawn as SVG in code (no image files). The face area is 80 x 100 units;
 * the arrow sits on the edge it points to.
 */
const W = 80;
const H = 100;
const CJK = `'PingFang SC','Hiragino Sans GB','Heiti SC','Noto Sans CJK SC','Noto Sans SC','Microsoft YaHei','WenQuanYi Zen Hei',sans-serif`;
const BLUE = '#1d5fa6';
const GREEN = '#1f8a55';
const RED = '#c9302c';
const INK = '#1c2b3a';

const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WINDS = [
  { ch: '東', letter: 'E' },
  { ch: '南', letter: 'S' },
  { ch: '西', letter: 'W' },
  { ch: '北', letter: 'N' },
];

function dot(cx: number, cy: number, r: number, color: string): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>
<circle cx="${cx}" cy="${cy}" r="${r * 0.62}" fill="#fff"/>
<circle cx="${cx}" cy="${cy}" r="${r * 0.42}" fill="${color}"/>
<circle cx="${cx - r * 0.15}" cy="${cy - r * 0.15}" r="${r * 0.12}" fill="#fff" opacity=".7"/>`;
}

/** Dot positions on a 3x3 grid (0..2). */
const DOT_LAYOUT: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[1, 0.2], [1, 1.8]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0.2, 0.2], [1.8, 0.2], [0.2, 1.8], [1.8, 1.8]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0.3, 0], [1.7, 0], [0.3, 1], [1.7, 1], [0.3, 2], [1.7, 2]],
  7: [[0, 0], [1, 0.35], [2, 0.7], [0.5, 1.4], [1.5, 1.4], [0.5, 2.15], [1.5, 2.15]],
  8: [[0.35, 0], [1.65, 0], [0.35, 0.67], [1.65, 0.67], [0.35, 1.33], [1.65, 1.33], [0.35, 2], [1.65, 2]],
  9: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
};

function dotsFace(rank: number): string {
  const colors = [BLUE, GREEN, RED];
  if (rank === 1) {
    return `<circle cx="40" cy="50" r="24" fill="${GREEN}"/><circle cx="40" cy="50" r="19" fill="#fff"/>
<circle cx="40" cy="50" r="15" fill="${RED}"/><circle cx="40" cy="50" r="10" fill="#fff"/>
<circle cx="40" cy="50" r="6" fill="${BLUE}"/>`;
  }
  const r = rank <= 3 ? 10.5 : rank <= 6 ? 8.5 : 7.2;
  const x0 = 19;
  const y0 = 26;
  const step = rank <= 4 ? 21 : 21;
  const stepY = rank >= 7 ? 22 : 24;
  return DOT_LAYOUT[rank]
    .map(([gx, gy], i) => dot(x0 + gx * step, y0 + gy * stepY, r, colors[(i + rank) % 3]))
    .join('');
}

function stick(cx: number, cy: number, h: number, color: string): string {
  const w = 6.5;
  const x = cx - w / 2;
  const y = cy - h / 2;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${color}"/>
<rect x="${x - 0.8}" y="${cy - 1.4}" width="${w + 1.6}" height="2.8" rx="1.4" fill="${color}"/>
<rect x="${x + 1.6}" y="${y + 2}" width="1.6" height="${h - 4}" rx=".8" fill="#fff" opacity=".45"/>`;
}

const BAMBOO_ROWS: Record<number, number[]> = {
  2: [1, 1],
  3: [1, 2],
  4: [2, 2],
  5: [2, 1, 2],
  6: [3, 3],
  7: [1, 3, 3],
  8: [4, 4],
  9: [3, 3, 3],
};

function bambooFace(rank: number): string {
  if (rank === 1) {
    // A bamboo sprout with leaves.
    return `<path d="M40 82 C38 64 42 46 40 26" stroke="${GREEN}" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M40 56 C30 50 22 50 16 54 C24 58 32 58 40 56Z" fill="${GREEN}"/>
<path d="M41 44 C52 36 60 36 66 40 C58 46 50 47 41 44Z" fill="#2fae6d"/>
<path d="M40 30 C34 22 28 20 22 22 C28 28 34 30 40 30Z" fill="#2fae6d"/>
<circle cx="40" cy="24" r="5" fill="${RED}"/>
<rect x="36" y="64" width="8" height="2.6" rx="1.3" fill="#145c38"/>
<rect x="36" y="46" width="8" height="2.6" rx="1.3" fill="#145c38"/>`;
  }
  const rows = BAMBOO_ROWS[rank];
  const top = 16;
  const bottom = 84;
  const rowH = (bottom - top) / rows.length;
  const h = Math.min(30, rowH - 4);
  let out = '';
  rows.forEach((count, ri) => {
    const cy = top + rowH * (ri + 0.5);
    const span = count === 1 ? 0 : count === 2 ? 22 : count === 3 ? 40 : 48;
    for (let i = 0; i < count; i++) {
      const cx = count === 1 ? 40 : 40 - span / 2 + (span / (count - 1)) * i;
      const isCenterRed = (rank === 5 && ri === 1) || (rank === 9 && i === 1) || (rank === 7 && ri === 0);
      out += stick(cx, cy, h, isCenterRed ? RED : i % 2 ? '#2fae6d' : GREEN);
    }
  });
  return out;
}

function charsFace(rank: number): string {
  return `<text x="40" y="44" text-anchor="middle" font-family="${CJK}" font-size="30" font-weight="700" fill="${INK}">${NUMERALS[rank - 1]}</text>
<text x="40" y="82" text-anchor="middle" font-family="${CJK}" font-size="32" font-weight="700" fill="${RED}">萬</text>`;
}

function windFace(rank: number): string {
  return `<text x="40" y="66" text-anchor="middle" font-family="${CJK}" font-size="44" font-weight="700" fill="${INK}">${WINDS[rank].ch}</text>`;
}

function dragonFace(rank: number): string {
  if (rank === 0) return `<text x="40" y="67" text-anchor="middle" font-family="${CJK}" font-size="46" font-weight="800" fill="${RED}">中</text>`;
  if (rank === 1) return `<text x="40" y="67" text-anchor="middle" font-family="${CJK}" font-size="44" font-weight="800" fill="${GREEN}">發</text>`;
  return `<rect x="17" y="25" width="46" height="50" rx="5" fill="none" stroke="${BLUE}" stroke-width="5"/>
<rect x="25" y="33" width="30" height="34" rx="3" fill="none" stroke="${BLUE}" stroke-width="2.5"/>`;
}

function corner(text: string, color: string): string {
  return `<text x="9" y="17" font-family="ui-rounded,'SF Pro Rounded',system-ui,sans-serif" font-size="13" font-weight="800" fill="${color}" opacity=".85">${text}</text>`;
}

const faceCache = new Map<number, string>();

/** Inner SVG markup for a face (no arrow). */
export function faceSvg(kind: number): string {
  const hit = faceCache.get(kind);
  if (hit) return hit;
  const f = FACES[kind];
  let body = '';
  switch (f.suit) {
    case 'dots':
      body = dotsFace(f.rank) + corner(String(f.rank), BLUE);
      break;
    case 'bamboo':
      body = bambooFace(f.rank) + corner(String(f.rank), GREEN);
      break;
    case 'chars':
      body = charsFace(f.rank) + corner(String(f.rank), RED);
      break;
    case 'wind':
      body = windFace(f.rank) + corner(WINDS[f.rank].letter, INK);
      break;
    case 'dragon':
      body = dragonFace(f.rank);
      break;
  }
  faceCache.set(kind, body);
  return body;
}

/** Arrow marker on the edge the tile will travel towards. */
export function arrowSvg(dir: Dir): string {
  // Drawn pointing up at the top edge, then rotated about the face centre. Left and right are
  // moved so they sit on the side edges of the (taller than wide) face.
  const shape = `<g class="arrow"><path d="M40 -5 L57 12 L23 12 Z" fill="var(--arrow, #7b2ff7)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></g>`;
  switch (dir) {
    case 0:
      return shape;
    case 2:
      return `<g transform="rotate(180 40 50)">${shape}</g>`;
    case 1:
      return `<g transform="translate(${W / 2 - H / 2} 0) rotate(90 40 50)">${shape}</g>`;
    case 3:
      return `<g transform="translate(${H / 2 - W / 2} 0) rotate(-90 40 50)">${shape}</g>`;
  }
}

export function tileSvg(kind: number, dir: Dir): string {
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${faceSvg(kind)}${arrowSvg(dir)}</svg>`;
}

export function faceName(kind: number): string {
  return FACES[kind].name;
}

export const DIR_NAMES = ['up', 'right', 'down', 'left'];
