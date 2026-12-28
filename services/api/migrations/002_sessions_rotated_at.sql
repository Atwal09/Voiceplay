-- Tracks when a session's refresh token was last rotated so that refreshes racing each
-- other (two tabs restoring at once) can be told apart from a stolen-token replay.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS rotated_at timestamptz;
