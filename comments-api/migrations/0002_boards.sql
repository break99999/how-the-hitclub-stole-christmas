-- Boards: one table holds the posts of several sites, kept apart by `board`.
--   album      the comments on howthehitclubstolechristmas.com (everyone "Anonymous")
--   guestbook  the guestbook on hitclubrecords.com (people sign with a name)
-- Every post that exists before this migration is an album comment.
ALTER TABLE posts ADD COLUMN board TEXT NOT NULL DEFAULT 'album';
ALTER TABLE posts ADD COLUMN name  TEXT;   -- guestbook only; NULL on the album

CREATE INDEX posts_board ON posts (board, parent_id, id);
