import type { Board } from '../core/scores';

/** The board lives on Cloudflare Pages. Copies served elsewhere (GitHub Pages, a file on disk) call it there. */
const HOME = 'https://arrowjong.pages.dev';

function endpoint(): string {
  const onPages = location.protocol.startsWith('http') && /(^|\.)arrowjong\.pages\.dev$/.test(location.hostname);
  return `${onPages ? '' : HOME}/api/scores`;
}

/** A random id for this device, made once and kept with the saved progress. */
export function newPlayerId(): string {
  try {
    if (crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  let s = '';
  for (let i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

async function call(path: string, init?: RequestInit): Promise<Board> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(endpoint() + path, { ...init, signal: ctl.signal, cache: 'no-store' });
    const data = (await res.json().catch(() => ({}))) as Board & { error?: string };
    if (!res.ok) throw new BoardError(data.error ?? 'The high score board had a problem.', res.status < 500);
    return data;
  } catch (e) {
    if (e instanceof BoardError) throw e;
    throw new BoardError('Can’t reach the high score board. Check your connection and try again.', false);
  } finally {
    clearTimeout(timer);
  }
}

/** rejected = the server turned the entry down (show its reason); otherwise the board was unreachable. */
export class BoardError extends Error {
  constructor(
    message: string,
    public rejected: boolean,
  ) {
    super(message);
  }
}

export const fetchBoard = (player: string): Promise<Board> => call(`?player=${encodeURIComponent(player)}`);

export const postScore = (player: string, initials: string, stars: number): Promise<Board> =>
  call('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ player, initials, stars }) });
