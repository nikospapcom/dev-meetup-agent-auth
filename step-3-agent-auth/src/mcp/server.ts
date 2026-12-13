import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import type { AuthInfo } from "@modelcontextprotocol/server";
import * as z from "zod";
import { listTasks, createTask, completeTask, deleteTask } from "../tasks/service.js";

// The MCP server.
// CHANGED IN STEP 3: the "whoever used the web app last" cheat is gone.
// The SDK calls this factory once per request with the *already verified*
// token info, and we build a server whose tools are bound to that one user.
// Tools never accept a userId argument: identity comes from the token, never
// from the model.
//
// Still missing: any valid token can call every tool, including delete.
// Step 4 adds permissions (scopes) per tool.

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});

function buildServer(authInfo: AuthInfo | undefined) {
  const userId = authInfo?.extra?.userId;
  if (typeof userId !== "string") {
    // Unreachable behind the token check in route.ts, but fail closed anyway.
    throw new Error("MCP request reached the server without a verified user");
  }

  const server = new McpServer({ name: "tasks-mcp", version: "1.0.0" });

  // NEW IN STEP 3 — useful for demos and debugging.
  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description: "Shows which user, client and scopes this agent is acting with.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      text({
        user: userId,
        client: authInfo!.clientId,
        scopes: authInfo!.scopes,
        tokenExpiresAt: authInfo!.expiresAt
          ? new Date(authInfo!.expiresAt * 1000).toISOString()
          : null,
      }),
  );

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
    async ({ filter }) => text(listTasks(userId, filter)),
  );

  server.registerTool(
    "create_task",
    {
      title: "Create task",
      description: "Create a new task for the user.",
      inputSchema: z.object({ title: z.string().min(1).max(200) }),
    },
    async ({ title }) => text(createTask(userId, title)),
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
    async ({ id }) =>
      deleteTask(userId, id)
        ? text({ deleted: id })
        : { ...text({ error: `No task ${id}` }), isError: true },
  );

  return server;
}

export const mcpHandler = createMcpHandler(({ authInfo }) => buildServer(authInfo), {
  // Serve both 2026-07-28 (stateless) and 2025-era clients so any client in
  // the room can connect. Use "reject" once all your clients are modern.
  legacy: "stateless",
});
