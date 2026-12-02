import path from "node:path";
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const directory = path.resolve(process.env.DB_DIR || "db");
mkdirSync(directory, { recursive: true });
export const db = new DatabaseSync(path.join(directory, "microblog.sqlite"));

// Each process has its own connection. WAL allows readers during writes;
// the timeout lets a writer wait up to five seconds for another writer.
db.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    _id TEXT PRIMARY KEY NOT NULL,
    hash TEXT NOT NULL
  ) STRICT;

  CREATE TABLE IF NOT EXISTS messages (
    _id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL REFERENCES users(_id),
    content TEXT NOT NULL,
    upvote INTEGER NOT NULL DEFAULT 0,
    downvote INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS messages_created ON messages(createdAt DESC, _id DESC);

  CREATE TABLE IF NOT EXISTS tokens (
    _id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL REFERENCES users(_id),
    hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    expiresAt INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0, 1)),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS tokens_owner ON tokens(username, createdAt DESC);
`);
