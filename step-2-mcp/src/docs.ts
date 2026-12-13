import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Hono } from "hono";

// Interactive API docs in the browser: GET /docs shows this step's openapi.yaml
// with Scalar, and every request can be tried from the page. Same origin as the
// API, so a signed-in browser session just works; or paste an API key under
// "Authentication".
//
// Scalar is loaded from jsDelivr, pinned to an exact version.

const SPEC_FILE = fileURLToPath(new URL("../openapi.yaml", import.meta.url));
const SCALAR = "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.85.0/dist/browser/standalone.js";

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tasks API docs</title>
<style>body { margin: 0; }</style>
</head>
<body>
<div id="app"></div>
<script src="${SCALAR}"></script>
<script>
  Scalar.createApiReference("#app", {
    url: "/openapi.yaml",
    // Try requests against wherever this page is served (localhost or a tunnel).
    servers: [{ url: location.origin, description: "This server" }],
    // Light, like the web app.
    forceDarkModeState: "light",
    hideDarkModeToggle: true,
    // Remember a pasted API key in this browser.
    persistAuth: true,
    // Keep it local: no Scalar cloud toolbar (share, deploy, …) and no "Ask AI",
    // which would send the spec to Scalar's servers.
    showDeveloperTools: "never",
    agent: { disabled: true },
  });
</script>
</body>
</html>`;

export function mountDocs(app: Hono) {
  app.get("/openapi.yaml", async (c) =>
    c.body(await readFile(SPEC_FILE, "utf8"), 200, { "content-type": "application/yaml; charset=utf-8" }),
  );
  app.get("/docs", (c) => c.html(page));
}
