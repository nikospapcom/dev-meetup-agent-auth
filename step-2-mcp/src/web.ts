import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import type { Context } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { env } from "./env.js";

// The web app (React, in web/) as the Hono server sees it.
//
// Development: Vite runs inside this server, so there is still one port.
// Its middleware serves the page code (with hot reload), and `page` returns
// web/index.html after Vite has prepared it.
//
// Production (NODE_ENV=production, after `npm run build`): `page` returns the
// built dist/index.html, and `assets` serves the bundled files in dist/assets.

export type PageHandler = (c: Context) => Response | Promise<Response>;

export type Web = {
  page: PageHandler;
  // Development only: Vite's connect-style middleware.
  devMiddleware?: (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
  // Production only: static files from dist/.
  assets?: ReturnType<typeof serveStatic>;
};

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const webIndex = fileURLToPath(new URL("../web/index.html", import.meta.url));
const distIndex = fileURLToPath(new URL("../dist/index.html", import.meta.url));

// Serves web/index.html as it is on disk. Enough for tests, which only check
// that the pages answer.
export const rawPage: PageHandler = async (c) => c.html(await readFile(webIndex, "utf8"));

export async function createWeb(): Promise<Web> {
  if (process.env.NODE_ENV === "production") {
    const html = await readFile(distIndex, "utf8").catch(() => {
      throw new Error("dist/index.html not found. Run `npm run build` first.");
    });
    return {
      page: (c) => c.html(html),
      assets: serveStatic({ root: "./dist" }),
    };
  }

  const { createServer } = await import("vite");
  // We import vite.config.ts ourselves instead of letting Vite load it: Vite
  // would compile it to a temporary file, which `node --watch` sees as a
  // change, restarting the server in an endless loop.
  const { default: config } = await import("../vite.config.js");
  const vite = await createServer({
    ...config,
    configFile: false,
    root: rootDir + "web",
    // Hot reload talks over its own WebSocket port. Derive it from this step's
    // port (3001 → 24001, …) so several steps can run side by side.
    server: { middlewareMode: true, hmr: { port: env.port + 21000 } },
    appType: "custom",
  });
  return {
    page: async (c) => c.html(await vite.transformIndexHtml(c.req.path, await readFile(webIndex, "utf8"))),
    devMiddleware: vite.middlewares,
  };
}
