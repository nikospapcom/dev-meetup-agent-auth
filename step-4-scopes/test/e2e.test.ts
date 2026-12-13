// End-to-end tests for the MCP server's security properties.
//
// Clerk itself is replaced by a fake token verifier, so these run offline:
// they prove what OUR code does with a token (challenges, scopes, user
// binding, disconnect). Clerk's side (sign-in, consent, issuing tokens,
// the aud claim) is covered by the checklist in README.md.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3458;
const BASE = `http://localhost:${PORT}`;
const MCP = `${BASE}/mcp`;
const dir = mkdtempSync(join(tmpdir(), "agent-auth-"));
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
const tok = (user: string, scopes: string[], client = "https://claude.ai/oauth/client.json") =>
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

test("the login, tasks and consent pages are served", async () => {
  for (const path of ["/login", "/", "/oauth-consent"]) assert.equal((await fetch(`${BASE}${path}`)).status, 200);
});

test("discovery: protected resource metadata points to Clerk", async () => {
  const prm = await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`).then((r) => r.json());
  assert.equal(prm.resource, MCP);
  assert.deepEqual(prm.authorization_servers, ["https://example.clerk.accounts.dev"]);
  assert.deepEqual(prm.scopes_supported, ["tasks:read", "tasks:write"]);
});

test("no token → 401 with a challenge that points to the metadata", async () => {
  const res = await rawCall(null, { method: "tools/list" });
  assert.equal(res.status, 401);
  const h = res.headers.get("www-authenticate") ?? "";
  assert.match(h, /^Bearer /);
  assert.match(h, /resource_metadata="http:\/\/localhost:3458\/\.well-known\/oauth-protected-resource\/mcp"/);
  assert.match(h, /scope="tasks:read"/);
});

test("invalid token → 401 invalid_token", async () => {
  const res = await rawCall("not-a-real-token", { method: "tools/list" });
  assert.equal(res.status, 401);
  assert.match(res.headers.get("www-authenticate") ?? "", /error="invalid_token"/);
});

test("valid read token: the agent acts as that user", async () => {
  const client = await connect(tok("user_alice", ["tasks:read"]));
  const me = JSON.parse(text(await client.callTool({ name: "whoami", arguments: {} })));
  assert.equal(me.user, "user_alice");
  assert.deepEqual(me.scopes, ["tasks:read"]);
  const tasks = JSON.parse(text(await client.callTool({ name: "list_tasks", arguments: { filter: "all" } })));
  assert.equal(tasks.length, 2);
  await client.close();
});

test("read-only token → 403 insufficient_scope for write tools", async () => {
  const res = await rawCall(tok("user_alice", ["tasks:read"]), {
    method: "tools/call",
    params: { name: "create_task", arguments: { title: "should be refused" } },
  });
  assert.equal(res.status, 403);
  const h = res.headers.get("www-authenticate") ?? "";
  assert.match(h, /error="insufficient_scope"/);
  assert.match(h, /scope="tasks:write"/);
  assert.match(h, /resource_metadata="/);
});

test("user unticked tasks:read on consent → reading is refused", async () => {
  const res = await rawCall(tok("user_alice", ["tasks:write"]), {
    method: "tools/call",
    params: { name: "list_tasks", arguments: { filter: "all" } },
  });
  assert.equal(res.status, 403);
  assert.match(res.headers.get("www-authenticate") ?? "", /scope="tasks:read"/);
});

test("write token can create tasks", async () => {
  const client = await connect(tok("user_alice", ["tasks:read", "tasks:write"]));
  const created = JSON.parse(text(await client.callTool({ name: "create_task", arguments: { title: "From the agent" } })));
  assert.equal(created.title, "From the agent");
  await client.close();
});

test("isolation: Bob's agent never sees Alice's tasks", async () => {
  const client = await connect(tok("user_bob", ["tasks:read"]));
  const tasks = JSON.parse(text(await client.callTool({ name: "list_tasks", arguments: { filter: "all" } })));
  assert.deepEqual(tasks.map((t: { title: string }) => t.title), ["Bob's private task"]);
  await client.close();
});

test("disconnect blocks the agent at once; reconnect restores it", async () => {
  const token = tok("user_alice", ["tasks:read"]);
  assert.equal((await rawCall(token, { method: "tools/list" })).status, 200);

  const agents = await fetch(`${BASE}/app/agents`, { headers: { "x-test-user": "user_alice" } }).then((r) => r.json());
  assert.ok(agents.some((a: { clientId: string }) => a.clientId === "https://claude.ai/oauth/client.json"));

  const act = (action: string) =>
    fetch(`${BASE}/app/agents/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "user_alice" },
      body: JSON.stringify({ clientId: "https://claude.ai/oauth/client.json" }),
    });

  assert.equal((await act("disconnect")).status, 200);
  const blocked = await rawCall(token, { method: "tools/list" });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get("www-authenticate"), null, "no challenge: re-auth can't fix it");

  // Bob's agent from the same client is unaffected.
  assert.equal((await rawCall(tok("user_bob", ["tasks:read"]), { method: "tools/list" })).status, 200);

  assert.equal((await act("reconnect")).status, 200);
  assert.equal((await rawCall(token, { method: "tools/list" })).status, 200);
});

test("the REST API ignores agent tokens and needs a web session", async () => {
  const withToken = await fetch(`${BASE}/api/tasks`, {
    headers: { authorization: `Bearer ${tok("user_alice", ["tasks:read"])}` },
  });
  assert.equal(withToken.status, 401);
  const withSession = await fetch(`${BASE}/api/tasks`, { headers: { "x-test-user": "user_alice" } });
  assert.equal(withSession.status, 200);
});
