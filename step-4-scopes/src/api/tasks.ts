import { Hono, type Context } from "hono";
import { listTasks, createTask, completeTask, deleteTask } from "../tasks/service.js";

// The REST API: "the API you already have". Our web app calls it.
// Users sign in with Clerk; the session cookie identifies them.
// Nothing here knows about agents or MCP.

// Who is calling? index.ts answers with the user of the Clerk session.
export type SessionUser = (c: Context) => string | null;

export function createTasksApi(sessionUser: SessionUser) {
  const api = new Hono<{ Variables: { userId: string } }>();

  // Not signed in → 401.
  api.use("*", async (c, next) => {
    const userId = sessionUser(c);
    if (!userId) return c.json({ error: "unauthorized" }, 401);
    c.set("userId", userId);
    await next();
  });

  api.get("/", (c) => {
    const filter = (c.req.query("filter") ?? "all") as "all" | "open" | "done";
    return c.json(listTasks(c.get("userId"), filter));
  });

  api.post("/", async (c) => {
    const { title } = await c.req.json<{ title?: string }>();
    if (!title?.trim()) return c.json({ error: "title is required" }, 400);
    return c.json(createTask(c.get("userId"), title.trim()), 201);
  });

  api.post("/:id/complete", (c) => {
    const task = completeTask(c.get("userId"), Number(c.req.param("id")));
    return task ? c.json(task) : c.json({ error: "not found" }, 404);
  });

  api.delete("/:id", (c) =>
    deleteTask(c.get("userId"), Number(c.req.param("id")))
      ? c.body(null, 204)
      : c.json({ error: "not found" }, 404),
  );

  return api;
}
