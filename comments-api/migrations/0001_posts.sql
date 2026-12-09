-- Anonymous comments: top-level posts have no parent; replies point at the
-- top-level post they belong to (one level of replies only).
CREATE TABLE posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id  INTEGER REFERENCES posts(id) ON DELETE CASCADE,
  body       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,          -- milliseconds since 1970 (UTC)
  ip_hash    TEXT                       -- scrambled IP, for rate limits; erased after 24 hours
);

CREATE INDEX posts_parent  ON posts (parent_id);
CREATE INDEX posts_created ON posts (created_at);
CREATE INDEX posts_ip      ON posts (ip_hash, created_at);

-- Random salt for scrambling IP addresses, made once when the database is set up.
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO meta (key, value) VALUES ('ip_salt', lower(hex(randomblob(32))));
