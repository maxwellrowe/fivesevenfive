PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', password_hash TEXT,
 auth_version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), lines TEXT NOT NULL,
 reply_to TEXT REFERENCES posts(id), image BLOB, image_width INTEGER, image_height INTEGER,
 image_alt TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS likes (user_id TEXT REFERENCES users(id), post_id TEXT REFERENCES posts(id) ON DELETE CASCADE, PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS bookmarks (user_id TEXT REFERENCES users(id), post_id TEXT REFERENCES posts(id) ON DELETE CASCADE, PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS follows (user_id TEXT REFERENCES users(id), followed_id TEXT REFERENCES users(id), PRIMARY KEY(user_id,followed_id), CHECK(user_id != followed_id));
CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS posts_created ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS posts_user ON posts(user_id);
PRAGMA user_version = 1;
