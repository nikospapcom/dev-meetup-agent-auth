import { Client, StreamableHTTPClientTransport, UnauthorizedError } from "@modelcontextprotocol/client";
import { DemoOAuthProvider } from "./oauth-provider.js";

// Wraps an MCP client so that any call which needs (re-)authorization
// pauses, lets the user approve in the browser, and then retries.
// That covers both the first login (401) and step-up (403 insufficient_scope).

export async function connectWithOAuth(serverUrl: string, provider: DemoOAuthProvider) {
  let transport!: StreamableHTTPClientTransport;
  let client!: Client;

  const open = async () => {
    transport = new StreamableHTTPClientTransport(new URL(serverUrl), { authProvider: provider });
    client = new Client({ name: "demo-cli-agent", version: "1.0.0" });
    await client.connect(transport);
  };

  async function withAuth<T>(fn: () => Promise<T>, reopen = false): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (reopen) await open();
        return await fn();
      } catch (err) {
        if (!(err instanceof UnauthorizedError) || !provider.pendingCallback) throw err;
        const callback = await provider.pendingCallback;
        provider.pendingCallback = undefined;
        // Exchanges the code (+ PKCE verifier + resource) for tokens.
        // Also checks the `iss` in the callback matches the expected issuer.
        await transport.finishAuth(callback);
      }
    }
    throw new Error("Authorization did not complete after 3 attempts");
  }

  await withAuth(async () => {}, true);

  return {
    get client() {
      return client;
    },
    listTools: () => withAuth(() => client.listTools()),
    callTool: (name: string, args: Record<string, unknown> = {}) =>
      withAuth(() => client.callTool({ name, arguments: args })),
    close: () => client.close(),
  };
}
