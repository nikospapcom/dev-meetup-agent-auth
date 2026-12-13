import Database from "better-sqlite3";
import { env } from "./env.js";

// Users live in Clerk. This SQLite file only holds our app's data: the tasks.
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
`);
