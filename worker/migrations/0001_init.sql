-- D1 schema for Sponsor Leaderboard Impact Karma ratings and 90-day Proof Vault purge metadata.
-- Zero raw email addresses or PII stored; rater_hash holds a one-way salted digest.

CREATE TABLE IF NOT EXISTS verified_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  edition TEXT NOT NULL,
  target_id TEXT NOT NULL,
  rater_hash TEXT NOT NULL,
  scores_json TEXT NOT NULL,
  weighted_score REAL NOT NULL CHECK (weighted_score >= 1.0 AND weighted_score <= 5.0),
  note TEXT,
  UNIQUE (edition, target_id, rater_hash)
);

CREATE INDEX IF NOT EXISTS idx_sponsor_ratings_target
  ON verified_ratings (target_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS proof_vault_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  edition TEXT NOT NULL,
  target_id TEXT NOT NULL,
  verified_usd INTEGER NOT NULL CHECK (verified_usd >= 0),
  published_at TEXT,
  purge_after TEXT
);

CREATE INDEX IF NOT EXISTS idx_proof_vault_purge
  ON proof_vault_submissions (purge_after);
