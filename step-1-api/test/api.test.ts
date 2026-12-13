// Tests for step 1: the REST API and the two pages.
//
// Clerk is replaced by a fake session, so these run offline: the
// "x-test-user" header plays the Clerk session cookie.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3461;
const BASE = `http://localhost:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), "tasks-step1-"));
process.env.PORT = String(PORT);
process.env.BASE_URL = BASE;
process.env.DATABASE_FILE = join(dir, "test.db");
// A syntactically valid development key for "example.clerk.accounts.dev".
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_" + Buffer.from("example.clerk.accounts.dev$").toString("base64");

const { createApp } = await import("../src/app.js");
const { serve } = await import("@hono/node-server");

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

const as = (user: string) => (method: string, path: string, body?: object) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", "x-test-user": user },
    body: body && JSON.stringify(body),
  });
const alice = as("user_alice");
const bob = as("user_bob");

test("not signed in → the API answers 401", async () => {
  assert.equal((await fetch(`${BASE}/api/tasks`)).status, 401);
});

test("create a task, mark it done, delete it", async () => {
  const created = await alice("POST", "/api/tasks", { title: "Prepare the meetup talk" });
  assert.equal(created.status, 201);
  const task = await created.json();
  assert.equal(task.title, "Prepare the meetup talk");
  assert.equal(task.done, false);

  const completed = await alice("POST", `/api/tasks/${task.id}/complete`).then((r) => r.json());
  assert.equal(completed.done, true);
  assert.deepEqual(await alice("GET", "/api/tasks?filter=open").then((r) => r.json()), []);

  assert.equal((await alice("DELETE", `/api/tasks/${task.id}`)).status, 204);
  assert.deepEqual(await alice("GET", "/api/tasks").then((r) => r.json()), []);
});

test("every user only sees and changes their own tasks", async () => {
  const task = await alice("POST", "/api/tasks", { title: "Alice's task" }).then((r) => r.json());
  assert.deepEqual(await bob("GET", "/api/tasks").then((r) => r.json()), []);
  assert.equal((await bob("POST", `/api/tasks/${task.id}/complete`)).status, 404);
  assert.equal((await bob("DELETE", `/api/tasks/${task.id}`)).status, 404);
});

test("a task needs a title", async () => {
  assert.equal((await alice("POST", "/api/tasks", { title: "  " })).status, 400);
});

test("the login page and the tasks page are served (the React app shell)", async () => {
  for (const path of ["/login", "/"]) {
    const res = await fetch(`${BASE}${path}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /id="root"/);
    assert.match(html, /src\/main\.tsx/);
  }
});
