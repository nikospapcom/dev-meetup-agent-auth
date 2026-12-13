// Tests for step 3: the MCP server now demands a token and binds it to a user.
//
// Clerk itself is replaced by a fake token verifier and a fake web session,
// so these run offline: they prove what OUR code does with a token. Clerk's
// side (sign-in, consent, issuing tokens, the aud claim) is covered by the
// checklist in README.md.
//
// The last test describes the GAP this step leaves behind; step 4 closes it.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3463;
const BASE = `http://localhost:${PORT}`;
const MCP = `${BASE}/mcp`;
const dir = mkdtempSync(join(tmpdir(), "tasks-step3-"));
process.env.PORT = String(PORT);
process.env.BASE_URL = BASE;
process.env.DATABASE_FILE = join(dir, "test.db");
// A syntactically valid development key for "example.clerk.accounts.dev".
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_" + Buffer.from("example.clerk.accounts.dev$").toString("base64");

const { createApp } = await import("../src/app.js");
const { createTask } = await import("../src/tasks/service.js");
const { serve } = await import("@hono/node-server");
const { Client, StreamableHTTPClientTransport } = await import("@modelcontextprotocol/client");

// Fake Clerk: "tok|<user>|<client>|<scope,scope>" is a valid token.
const verifyToken = async (token: string) => {
  const [kind, userId, clientId, scopes] = token.split("|");
  if (kind !== "tok" || !userId || !clientId) return null;
  return { userId, clientId, scopes: scopes ? scopes.split(",") : [], expiresAt: Math.floor(Date.now() / 1000) + 900 };
};
const tok = (user: string, scopes: string[] = ["profile", "email"], client = "https://claude.ai/oauth/client.json") =>
  `tok|${user}|${client}|${scopes.join(",")}`;

let server: ReturnType<typeof serve>;

before(async () => {
  const app = createApp({
    verifyToken,
    // Fake web session: the x-test-user header plays the Clerk session cookie.
    sessionUser: (c) => c.req.header("x-test-user") ?? null,
  });
  server = serve({ fetch: app.fetch, port: PORT });
  await new Promise((r) => server.once("listening", r));
  createTask("user_alice", "Prepare the meetup talk");
  createTask("user_alice", "Book the room in Larisa");
  createTask("user_bob", "Bob's private task");
});

after(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

async function connect(token: string) {
  const transport = new StreamableHTTPClientTransport(new URL(MCP), {
    authProvider: { token: async () => token },
  });
  const client = new Client({ name: "test-agent", version: "1.0.0" });
  await client.connect(transport);
  return client;
}
const text = (r: { content: unknown }) => (r.content as { text: string }[])[0].text;

const rawCall = (token: string | null, body: object) =>
  fetch(MCP, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }),
  });

// ─────────────────────────────────────────────────────────────────────────────

test("the web app is unchanged: pages are served, the API needs a session", async () => {
  for (const path of ["/login", "/", "/oauth-consent"]) assert.equal((await fetch(`${BASE}${path}`)).status, 200);
  assert.equal((await fetch(`${BASE}/api/tasks`)).status, 401);
  const mine = await fetch(`${BASE}/api/tasks`, { headers: { "x-test-user": "user_alice" } }).then((r) => r.json());
  assert.equal(mine.length, 2);
});

test("discovery: protected resource metadata points to Clerk", async () => {
  const prm = await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`).then((r) => r.json());
  assert.equal(prm.resource, MCP);
  assert.deepEqual(prm.authorization_servers, ["https://example.clerk.accounts.dev"]);
});

test("no token → 401 with a challenge that points to the metadata", async () => {
  const res = await rawCall(null, { method: "tools/list" });
  assert.equal(res.status, 401);
  const h = res.headers.get("www-authenticate") ?? "";
  assert.match(h, /^Bearer /);
  assert.match(h, /resource_metadata="http:\/\/localhost:3463\/\.well-known\/oauth-protected-resource\/mcp"/);
});

test("invalid token → 401 invalid_token", async () => {
  const res = await rawCall("not-a-real-token", { method: "tools/list" });
  assert.equal(res.status, 401);
  assert.match(res.headers.get("www-authenticate") ?? "", /error="invalid_token"/);
});

test("valid token: the agent acts as that user", async () => {
  const client = await connect(tok("user_alice"));
  const me = JSON.parse(text(await client.callTool({ name: "whoami", arguments: {} })));
  assert.equal(me.user, "user_alice");
  assert.equal(me.client, "https://claude.ai/oauth/client.json");
  const tasks = JSON.parse(text(await client.callTool({ name: "list_tasks", arguments: { filter: "all" } })));
  assert.equal(tasks.length, 2);
  await client.close();
});

test("isolation: Bob's agent never sees Alice's tasks", async () => {
  const client = await connect(tok("user_bob"));
  const tasks = JSON.parse(text(await client.callTool({ name: "list_tasks", arguments: { filter: "all" } })));
  assert.deepEqual(tasks.map((t: { title: string }) => t.title), ["Bob's private task"]);
  await client.close();
});

test("who used the web app last no longer matters", async () => {
  // In step 2 this request made every agent act as Bob.
  await fetch(`${BASE}/api/tasks`, { headers: { "x-test-user": "user_bob" } });
  const client = await connect(tok("user_alice"));
  const tasks = JSON.parse(text(await client.callTool({ name: "list_tasks", arguments: { filter: "all" } })));
  assert.equal(tasks.length, 2, "Alice's agent still sees Alice's tasks");
  await client.close();
});

test("tools take no user id: the model cannot ask for someone else's data", async () => {
  const client = await connect(tok("user_bob"));
  const { tools } = await client.listTools();
  for (const tool of tools) {
    const props = Object.keys((tool.inputSchema as { properties?: object }).properties ?? {});
    assert.ok(!props.some((p) => /user/i.test(p)), `${tool.name} must not accept a user argument`);
  }
  await client.close();
});

test("the REST API ignores agent tokens and needs a web session", async () => {
  const withToken = await fetch(`${BASE}/api/tasks`, {
    headers: { authorization: `Bearer ${tok("user_alice")}` },
  });
  assert.equal(withToken.status, 401);
});

test("GAP: any valid token can do everything, including delete", async () => {
  const client = await connect(tok("user_alice"));
  const created = JSON.parse(text(await client.callTool({ name: "create_task", arguments: { title: "Throwaway" } })));
  const deleted = JSON.parse(text(await client.callTool({ name: "delete_task", arguments: { id: created.id } })));
  assert.deepEqual(deleted, { deleted: created.id });
  await client.close();
});
