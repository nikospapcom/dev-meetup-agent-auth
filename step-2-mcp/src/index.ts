import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { clerkMiddleware, getAuth } from "@clerk/hono";
import { createApp } from "./app.js";
import { env } from "./env.js";
import { createWeb } from "./web.js";

if (!env.clerkPublishableKey || !env.clerkSecretKey) {
  console.error("Missing CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY. Copy .env.example to .env and fill them in.");
  process.exit(1);
}

// The React web app: Vite inside this server in development, dist/ in production.
const web = await createWeb();

const app = createApp({
  web,
  // Clerk reads its session cookie and tells us who is signed in.
  sessionMiddleware: clerkMiddleware({
    publishableKey: env.clerkPublishableKey,
    secretKey: env.clerkSecretKey,
  }),
  sessionUser: (c) => getAuth(c).userId ?? null,
  // The REST API also accepts API keys that users create in the user button's
  // account dialog ("Manage account" → API keys).
  // A user key resolves to its owner; organization keys have no userId → 401.
  apiUser: (c) => {
    const auth = getAuth(c, { acceptsToken: ["session_token", "api_key"] });
    return auth.isAuthenticated ? (auth.userId ?? null) : null;
  },
});

// One server, one port: Vite (development only) gets each request first and
// passes on what is not page code; Hono handles the rest.
const hono = getRequestListener(app.fetch);
const server = createServer((req, res) =>
  web.devMiddleware ? web.devMiddleware(req, res, () => hono(req, res)) : hono(req, res),
);

server.listen(env.port, () => {
  console.log(`
  Login page      ${env.baseUrl}/login
  Tasks page      ${env.baseUrl}/
  REST API        ${env.baseUrl}/api/tasks
  API docs        ${env.baseUrl}/docs
  MCP server      ${env.baseUrl}/mcp   (NO AUTH: anyone can call it)
`);
});
