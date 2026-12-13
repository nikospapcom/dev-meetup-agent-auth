import { Hono, type MiddlewareHandler } from "hono";
import { createTasksApi, type SessionUser } from "./api/tasks.js";
import { mcpHandler, rememberWebUser } from "./mcp/server.js";
import { rawPage, type Web } from "./web.js";
import { mountDocs } from "./docs.js";

export type AppDeps = {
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

  // NEW IN STEP 2 — the MCP server: a second door into the same app.
  // Wide open for now: no token, no login.
  app.all("/mcp", (c) => mcpHandler.fetch(c.req.raw));

  // The REST API, behind the web app's Clerk session.
  if (deps.sessionMiddleware) app.use("/api/*", deps.sessionMiddleware);

  // NEW IN STEP 2 — the cheat: remember who used the web app last, because
  // the MCP server has no other way to pick a user (see mcp/server.ts).
  app.use("/api/*", async (c, next) => {
    const userId = deps.sessionUser(c);
    if (userId) rememberWebUser(userId);
    await next();
  });

  app.route("/api/tasks", createTasksApi(deps.apiUser ?? deps.sessionUser));

  // Interactive API docs (Scalar) at /docs, and the spec at /openapi.yaml.
  mountDocs(app);

  // The web app: a login page and a tasks page. All pages are the same React
  // app (web/); it picks the page from the URL.
  const page = deps.web?.page ?? rawPage;
  if (deps.web?.assets) app.use("/assets/*", deps.web.assets);
  for (const path of ["/login", "/"]) app.get(path, page);

  return app;
}
