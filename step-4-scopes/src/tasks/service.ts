import { db } from "../db.js";

// The domain layer. Both the existing REST API and the new MCP server
// call these functions. Every function takes the userId explicitly, so
// one user's agent can never reach another user's tasks.

export type Task = {
  id: number;
  title: string;
  done: boolean;
  createdAt: string;
};

type Row = { id: number; title: string; done: number; created_at: string };

const toTask = (r: Row): Task => ({
  id: r.id,
  title: r.title,
  done: r.done === 1,
  createdAt: r.created_at,
});

export function listTasks(userId: string, filter: "all" | "open" | "done" = "all"): Task[] {
  const where =
    filter === "open" ? "AND done = 0" : filter === "done" ? "AND done = 1" : "";
  const rows = db
    .prepare(`SELECT * FROM task WHERE user_id = ? ${where} ORDER BY id`)
    .all(userId) as Row[];
  return rows.map(toTask);
}

export function createTask(userId: string, title: string): Task {
  const row = db
    .prepare("INSERT INTO task (user_id, title) VALUES (?, ?) RETURNING *")
    .get(userId, title) as Row;
  return toTask(row);
}

export function completeTask(userId: string, id: number): Task | null {
  const row = db
    .prepare("UPDATE task SET done = 1 WHERE id = ? AND user_id = ? RETURNING *")
    .get(id, userId) as Row | undefined;
  return row ? toTask(row) : null;
}

export function deleteTask(userId: string, id: number): boolean {
  return db.prepare("DELETE FROM task WHERE id = ? AND user_id = ?").run(id, userId).changes > 0;
}
