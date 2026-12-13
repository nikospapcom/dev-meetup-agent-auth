import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import * as z from "zod";
import { env } from "../env.js";
import { listTasks, createTask, completeTask, deleteTask } from "../tasks/service.js";

// NEW IN STEP 2 — the MCP server.
// A tool is one action an AI assistant can ask our server to do. Each tool
// has a name, a description the model reads, and the shape of its input.
// The tools call the same task functions as the REST API.
//
// There is NO auth yet, so the server has no idea who is calling. To make the
// tools do anything we cheat: every caller acts as whoever used the web app
// last. That means:
//   - anyone who can reach /mcp can call every tool, and
//   - they all act as the same person.
// Step 3 deletes this cheat and makes agents log in.
let lastWebUser: string | null = null;
export const rememberWebUser = (userId: string) => {
  lastWebUser = userId;
};

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});
const nobody = () => ({
  ...text({ error: `Nobody has used the web app yet. Sign in at ${env.baseUrl}/ first.` }),
  isError: true,
});

function buildServer() {
  const userId = lastWebUser;
  const server = new McpServer({ name: "tasks-mcp", version: "1.0.0" });

  server.registerTool(
    "list_tasks",
    {
      title: "List tasks",
      description: "List the user's tasks. Optionally filter by open or done.",
      inputSchema: z.object({
        filter: z.enum(["all", "open", "done"]).default("all"),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ filter }) => (userId ? text(listTasks(userId, filter)) : nobody()),
  );

  server.registerTool(
    "create_task",
    {
      title: "Create task",
      description: "Create a new task for the user.",
      inputSchema: z.object({ title: z.string().min(1).max(200) }),
    },
    async ({ title }) => (userId ? text(createTask(userId, title)) : nobody()),
  );

  server.registerTool(
    "complete_task",
    {
      title: "Complete task",
      description: "Mark one of the user's tasks as done.",
      inputSchema: z.object({ id: z.number().int().positive() }),
      annotations: { idempotentHint: true },
    },
    async ({ id }) => {
      if (!userId) return nobody();
      const task = completeTask(userId, id);
      return task ? text(task) : { ...text({ error: `No task ${id}` }), isError: true };
    },
  );

  server.registerTool(
    "delete_task",
    {
      title: "Delete task",
      description: "Permanently delete one of the user's tasks.",
      inputSchema: z.object({ id: z.number().int().positive() }),
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      if (!userId) return nobody();
      return deleteTask(userId, id)
        ? text({ deleted: id })
        : { ...text({ error: `No task ${id}` }), isError: true };
    },
  );

  return server;
}

// The SDK turns the server into a plain fetch(request) handler.
export const mcpHandler = createMcpHandler(() => buildServer(), {
  // Serve both 2026-07-28 (stateless) and 2025-era clients so any client in
  // the room can connect. Use "reject" once all your clients are modern.
  legacy: "stateless",
});
