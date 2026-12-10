// Cloudflare Pages Function: the global ArrowJong high score board at /api/scores.
//   GET  /api/scores?player=<id>   -> { top: [...10 best], me?: {...} }
//   POST /api/scores  { player, initials, stars } -> same shape, after saving
// One line per player (a random id made by their device). Stars only ever go up, so
// resetting progress on a device never lowers a posted score. Ties go to whoever got
// there first. Scores live in the D1 database bound as DB (see wrangler.jsonc).
import { BOARD_SIZE, cleanInitials, initialsAllowed, validPlayerId, validStars, type Board, type ScoreRow } from '../../src/core/scores';

interface D1Stmt {
  bind(...values: unknown[]): D1Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
interface Env {
  DB: { prepare(sql: string): D1Stmt };
}
interface Ctx {
  request: Request;
  env: Env;
}

const CORS = {
  // The GitHub Pages copy of the game lives on another origin, so allow any.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function board(db: Env['DB'], player: string | null): Promise<Board> {
  const { results } = await db
    .prepare('SELECT player, initials, stars FROM scores ORDER BY stars DESC, updated ASC LIMIT ?1')
    .bind(BOARD_SIZE)
    .all<{ player: string; initials: string; stars: number }>();
  const top: ScoreRow[] = results.map((r, i) => ({
    rank: i + 1,
    initials: r.initials,
    stars: r.stars,
    ...(player && r.player === player ? { you: true } : {}),
  }));
  const out: Board = { top };
  if (player) {
    const mine = top.find((r) => r.you);
    if (mine) out.me = mine;
    else {
      const row = await db
        .prepare(
          `SELECT s.initials, s.stars,
             (SELECT COUNT(*) FROM scores o WHERE o.stars > s.stars OR (o.stars = s.stars AND o.updated < s.updated)) + 1 AS rank
           FROM scores s WHERE s.player = ?1`,
        )
        .bind(player)
        .first<{ initials: string; stars: number; rank: number }>();
      if (row) out.me = { rank: row.rank, initials: row.initials, stars: row.stars, you: true };
    }
  }
  return out;
}

export const onRequestOptions = (): Response => new Response(null, { status: 204, headers: CORS });

export async function onRequestGet({ request, env }: Ctx): Promise<Response> {
  const p = new URL(request.url).searchParams.get('player');
  return json(await board(env.DB, validPlayerId(p) ? p : null));
}

export async function onRequestPost({ request, env }: Ctx): Promise<Response> {
  const text = await request.text();
  if (text.length > 500) return json({ error: 'Too large' }, 413);
  let body: { player?: unknown; initials?: unknown; stars?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const initials = cleanInitials(body.initials);
  if (!validPlayerId(body.player)) return json({ error: 'Bad player id' }, 400);
  if (!initials) return json({ error: 'Initials must be three letters' }, 400);
  if (!initialsAllowed(initials)) return json({ error: 'Please choose other initials' }, 400);
  if (!validStars(body.stars)) return json({ error: 'Bad star count' }, 400);
  await env.DB.prepare(
    `INSERT INTO scores (player, initials, stars, updated) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(player) DO UPDATE SET
       initials = excluded.initials,
       updated = CASE WHEN excluded.stars > scores.stars THEN excluded.updated ELSE scores.updated END,
       stars = MAX(scores.stars, excluded.stars)`,
  )
    .bind(body.player, initials, body.stars, Date.now())
    .run();
  return json(await board(env.DB, body.player));
}
