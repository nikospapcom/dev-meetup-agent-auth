// An interactive MCP client that does the full OAuth dance in your real browser.
//
//   npm run client   # opens the browser, you sign in with Clerk and click Allow
//
// Needs DEMO_CLIENT_ID in .env: an OAuth application you create in the Clerk
// Dashboard (public client, redirect URI http://127.0.0.1:8976/callback).
// Every protocol step is printed, so you can narrate it during the talk.

import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { DemoOAuthProvider } from "./lib/oauth-provider.js";
import { connectWithOAuth } from "./lib/connect.js";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3004";
const MCP_URL = `${BASE_URL}/mcp`;
const REDIRECT_URI = "http://127.0.0.1:8976/callback";

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const log = (s: string) => console.log(dim(s));

const client_id = process.env.DEMO_CLIENT_ID;
if (!client_id) {
  console.error("Set DEMO_CLIENT_ID in .env (an OAuth application from the Clerk Dashboard).");
  process.exit(1);
}

// ── How "open a browser and wait for the redirect" works for a CLI ──────────
function openInBrowser(url: URL): Promise<URLSearchParams> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const u = new URL(req.url ?? "/", REDIRECT_URI);
      if (u.pathname !== "/callback") return void res.writeHead(404).end();
      const error = u.searchParams.get("error");
      res.writeHead(200, { "content-type": "text/html" }).end(
        `<body style="font:16px system-ui;padding:40px">${
          error ? `Authorization failed: ${error}` : "Connected. You can close this tab and go back to the terminal."
        }</body>`,
      );
      server.close();
      error ? reject(new Error(error)) : resolve(u.searchParams);
    });
    server.listen(8976, "127.0.0.1", () => {
      log(`client   listening for the redirect on ${REDIRECT_URI}`);
      console.log(`\n${bold("Open this URL to authorize the agent:")}\n${url}\n`);
      const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
      spawn(opener, [url.toString()], { stdio: "ignore", detached: true, shell: process.platform === "win32" })
        .on("error", () => {})
        .unref();
    });
  });
}

const provider = new DemoOAuthProvider(client_id, REDIRECT_URI, async (url) => {
  log(`client   401/403 from MCP server → starting OAuth (PKCE S256, resource=${url.searchParams.get("resource")})`);
  log(`client   requesting scope "${url.searchParams.get("scope")}"`);
  const params = await openInBrowser(url);
  log(`client   got code, checking iss=${params.get("iss")} and exchanging it for tokens`);
  return params;
});

console.log(bold(`\nConnecting to ${MCP_URL}`));
const mcp = await connectWithOAuth(MCP_URL, provider);
console.log(bold(`Connected. Granted scopes: ${provider.grantedScopes}`));

const tools = await mcp.listTools();
console.log(`Tools: ${tools.tools.map((t) => t.name).join(", ")}`);
console.log(dim(`
Commands:  whoami | list [open|done] | add <title> | done <id> | rm <id> | quit
Try "add Buy milk" with a read-only token to see step-up authorization.
`));

const rl = createInterface({ input: process.stdin, output: process.stdout });
const show = (r: Awaited<ReturnType<typeof mcp.callTool>>) => {
  for (const c of r.content as { type: string; text?: string }[]) if (c.type === "text") console.log(c.text);
};

rl.setPrompt("> ");
rl.prompt();
for await (const raw of rl) {
  const line = raw.trim();
  const [cmd, ...rest] = line.split(" ");
  const arg = rest.join(" ");
  try {
    if (cmd === "quit" || cmd === "exit") break;
    else if (cmd === "whoami") show(await mcp.callTool("whoami"));
    else if (cmd === "list") show(await mcp.callTool("list_tasks", { filter: arg || "all" }));
    else if (cmd === "add") show(await mcp.callTool("create_task", { title: arg }));
    else if (cmd === "done") show(await mcp.callTool("complete_task", { id: Number(arg) }));
    else if (cmd === "rm") show(await mcp.callTool("delete_task", { id: Number(arg) }));
    else if (cmd) console.log("Unknown command");
    if (cmd) log(`scopes now: ${provider.grantedScopes}`);
  } catch (err) {
    console.log(`Error: ${(err as Error).message}`);
  }
  rl.prompt();
}
rl.close();
await mcp.close();
process.exit(0);
