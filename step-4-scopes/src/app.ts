import { Hono, type MiddlewareHandler } from "hono";
import { AUTHORIZATION_SERVER, MCP_RESOURCE, SCOPES } from "./env.js";
import { createTasksApi, type SessionUser } from "./api/tasks.js";
import { createMcpRoute } from "./mcp/route.js";
import type { TokenVerifier } from "./mcp/verify.js";
import { listAgents, setDisconnected } from "./agents.js";
import { rawPage, type Web } from "./web.js";
import { mountDocs } from "./docs.js";

export type AppDeps = {
  // NEW IN STEP 3 — verifies OAuth access tokens sent by agents (Clerk in production).
  verifyToken: TokenVerifier;
  // Resolves the signed-in user of the web app (Clerk session in production).
  sessionUser: SessionUser;
  // Optional middleware that makes sessionUser work (clerkMiddleware()).
  sessionMiddleware?: MiddlewareHandler;
  // Resolves the caller of the REST API: a signed-in session OR a user API
  // key ("Authorization: Bearer <key>"). Falls back to sessionUser.
  apiUser?: SessionUser;
  // The React web app (see src/web.ts). Defaults to serving web/index.html as is.
  web?: Pick<Web, "page" | "assets">;
};

export function createApp(deps: AppDeps) {
  const app = new Hono();

  // ── NEW IN STEP 3 — Discovery (RFC 9728). Public, never behind auth ───────
  // Tells MCP clients: "this resource is protected, log in at Clerk".
  const protectedResourceMetadata = {
    resource: MCP_RESOURCE,
    authorization_servers: [AUTHORIZATION_SERVER],
    // CHANGED IN STEP 4: our own scopes instead of Clerk's identity scopes.
    scopes_supported: [SCOPES.read, SCOPES.write],
    bearer_methods_supported: ["header"],
  };
  app.get("/.well-known/oauth-protected-resource/mcp", (c) => c.json(protectedResourceMetadata));
  app.get("/.well-known/oauth-protected-resource", (c) => c.json(protectedResourceMetadata));

  // Older MCP clients look for authorization server metadata on the MCP host.
  // Point them at Clerk's own document.
  app.get("/.well-known/oauth-authorization-server", async (c) => {
    const res = await fetch(`${AUTHORIZATION_SERVER}/.well-known/oauth-authorization-server`);
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } });
  });

  // ── The MCP server. CHANGED IN STEP 3: it now sits behind a token check ───
  const mcpRoute = createMcpRoute(deps.verifyToken);
  app.all("/mcp", (c) => mcpRoute(c.req.raw));

  // The REST API, behind the web app's Clerk session.
  // (The "remember who used the web app last" cheat from step 2 is gone.)
  if (deps.sessionMiddleware) {
    for (const path of ["/api/*", "/app/*"]) app.use(path, deps.sessionMiddleware);
  }
  app.route("/api/tasks", createTasksApi(deps.apiUser ?? deps.sessionUser));

  // NEW IN STEP 4 — "Connected agents": list, disconnect, reconnect.
  app.get("/app/agents", (c) => {
    const userId = deps.sessionUser(c);
    if (!userId) return c.json({ error: "unauthorized" }, 401);
    return c.json(listAgents(userId));
  });
  app.post("/app/agents/:action{disconnect|reconnect}", async (c) => {
    const userId = deps.sessionUser(c);
    if (!userId) return c.json({ error: "unauthorized" }, 401);
    const { clientId } = await c.req.json<{ clientId: string }>();
    setDisconnected(userId, clientId, c.req.param("action") === "disconnect");
    return c.json({ ok: true });
  });

  // Interactive API docs (Scalar) at /docs, and the spec at /openapi.yaml.
  mountDocs(app);

  // The web app: a login page and a tasks page. All pages are the same React
  // app (web/); it picks the page from the URL.
  const page = deps.web?.page ?? rawPage;
  if (deps.web?.assets) app.use("/assets/*", deps.web.assets);
  for (const path of ["/login", "/"]) app.get(path, page);

  // NEW IN STEP 3 — the consent page Clerk redirects to when an agent logs in.
  app.get("/oauth-consent", page);

  return app;
}
