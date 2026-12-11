-- D1 database "arrowjong-scores" (bound as DB in wrangler.jsonc). Already applied.
-- One row per player; stars only ever go up; ties go to whoever got there first.
CREATE TABLE IF NOT EXISTS scores (
  player TEXT PRIMARY KEY,
  initials TEXT NOT NULL,
  stars INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (stars DESC, updated ASC);
