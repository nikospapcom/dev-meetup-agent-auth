import Database from "better-sqlite3";
import { env } from "./env.js";

// Users live in Clerk. This SQLite file only holds our app's data:
// tasks, and the agents each user has connected.
export const db = new Database(env.databaseFile);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS task (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     TEXT    NOT NULL,
    title       TEXT    NOT NULL,
    done        INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS task_user_idx ON task(user_id);

  -- NEW IN STEP 4: one row per (user, OAuth client) the MCP server has seen.
  CREATE TABLE IF NOT EXISTS agent (
    user_id          TEXT NOT NULL,
    client_id        TEXT NOT NULL,
    scopes           TEXT NOT NULL,
    last_seen        TEXT NOT NULL,
    disconnected_at  TEXT,
    PRIMARY KEY (user_id, client_id)
  );
`);
