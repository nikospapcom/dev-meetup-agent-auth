// Tests for step 2: the MCP server works, and it is wide open.
// The tests named PROBLEM describe what this step leaves behind;
// step 3 turns them around.
//
// Clerk is replaced by a fake session, so these run offline: the
// "x-test-user" header plays the Clerk session cookie.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3462;
const BASE = `http://localhost:${PORT}`;
const MCP = `${BASE}/mcp`;
const dir = mkdtempSync(join(tmpdir(), "tasks-step2-"));
process.env.PORT = String(PORT);
process.env.BASE_URL = BASE;
process.env.DATABASE_FILE = join(dir, "test.db");
// A syntactically valid development key for "example.clerk.accounts.dev".
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_" + Buffer.from("example.clerk.accounts.dev$").toString("base64");

const { createApp } = await import("../src/app.js");
const { serve } = await import("@hono/node-server");
const { Client, StreamableHTTPClientTransport } = await import("@modelcontextprotocol/client");

let server: ReturnType<typeof serve>;

before(async () => {
  const app = createApp({ sessionUser: (c) => c.req.header("x-test-user") ?? null });
  server = serve({ fetch: app.fetch, port: PORT });
  await new Promise((r) => server.once("listening", r));
});

after(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

// A user in the web app (fake Clerk session).
const web = (user: string) => (method: string, path: string, body?: object) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", "x-test-user": user },
    body: body && JSON.stringify(body),
  });
const alice = web("user_alice");
const bob = web("user_bob");

// An agent. Note: no token, no login, nothing.
async function connect(name = "test-agent") {
  const transport = new StreamableHTTPClientTransport(new URL(MCP));
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(transport);
  return client;
}
const call = async (client: Awaited<ReturnType<typeof connect>>, name: string, args: Record<string, unknown> = {}) => {
  const r = await client.callTool({ name, arguments: args });
  return JSON.parse((r.content as { text: string }[])[0].text);
};

test("the web app still works: signed-in users, their own tasks", async () => {
  assert.equal((await fetch(`${BASE}/api/tasks`)).status, 401);
  assert.equal((await alice("POST", "/api/tasks", { title: "Alice's task" })).status, 201);
  assert.equal((await fetch(`${BASE}/login`)).status, 200);
  assert.equal((await fetch(`${BASE}/`)).status, 200);
});

test("the MCP server offers four tools", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["complete_task", "create_task", "delete_task", "list_tasks"]);
  const create = tools.find((t) => t.name === "create_task")!;
  assert.equal(create.description, "Create a new task for the user.");
  await client.close();
});

test("a tool call and the web app see the same tasks", async () => {
  const client = await connect();
  const created = await call(client, "create_task", { title: "Added by the agent" });
  assert.equal(created.title, "Added by the agent");

  const inWebApp = await alice("GET", "/api/tasks").then((r) => r.json());
  assert.deepEqual(inWebApp.map((t: { title: string }) => t.title), ["Alice's task", "Added by the agent"]);

  const done = await call(client, "complete_task", { id: created.id });
  assert.equal(done.done, true);
  await client.close();
});

test("PROBLEM: no token is needed, a bare HTTP request is enough", async () => {
  const res = await fetch(MCP, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("www-authenticate"), null);
});

test("PROBLEM: a stranger's agent can read and delete Alice's tasks", async () => {
  const stranger = await connect("somebody-else");
  const tasks = await call(stranger, "list_tasks");
  assert.ok(tasks.some((t: { title: string }) => t.title === "Alice's task"), "the stranger can read them");
  assert.deepEqual(await call(stranger, "delete_task", { id: tasks[0].id }), { deleted: tasks[0].id });
  await stranger.close();
});

test("PROBLEM: the server doesn't know who is asking", async () => {
  const agent = await connect();
  // Bob opens the web app. From now on the very same agent acts as Bob.
  await bob("POST", "/api/tasks", { title: "Bob's private task" });
  const tasks = await call(agent, "list_tasks");
  assert.deepEqual(tasks.map((t: { title: string }) => t.title), ["Bob's private task"]);
  await agent.close();
});
