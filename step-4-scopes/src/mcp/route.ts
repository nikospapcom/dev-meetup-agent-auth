import type { AuthInfo } from "@modelcontextprotocol/server";
import { MCP_RESOURCE, PROTECTED_RESOURCE_METADATA_URL, SCOPES } from "../env.js";
import { isDisconnected, recordAgent } from "../agents.js";
import { mcpHandler } from "./server.js";
import type { TokenVerifier } from "./verify.js";

// NEW IN STEP 3 — the doorman in front of /mcp.
// The MCP endpoint is now an OAuth 2.1 Resource Server.
// NEW IN STEP 4: the scope hint in the 401 challenge, and the disconnect check.
//
// On every request:
//   no / bad token  -> 401 + WWW-Authenticate: Bearer resource_metadata="…"
//                      (this is how the client discovers where to log in)
//   valid token     -> verified with Clerk (signature/expiry/revocation + aud)
//   disconnected    -> 403: the user turned this agent off
//   otherwise       -> the MCP server runs, with the user bound from the token

function challenge(error?: "invalid_token") {
  const params = [
    error && `error="${error}"`,
    `resource_metadata="${PROTECTED_RESOURCE_METADATA_URL}"`,
    // NEW IN STEP 4 — hint for the first authorization: start with read access only.
    `scope="${SCOPES.read}"`,
  ].filter(Boolean);
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Unauthorized" }, id: null }),
    {
      status: 401,
      headers: { "content-type": "application/json", "www-authenticate": `Bearer ${params.join(", ")}` },
    },
  );
}

export function createMcpRoute(verifyToken: TokenVerifier) {
  return async (request: Request): Promise<Response> => {
    const header = request.headers.get("authorization") ?? "";
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return challenge();

    const token = match[1].trim();
    const verified = await verifyToken(token);
    if (!verified) return challenge("invalid_token");

    // NEW IN STEP 4 — did the user switch this agent off?
    if (isDisconnected(verified.userId, verified.clientId)) {
      // A permission problem re-authorizing can't fix: plain 403, no challenge.
      return Response.json(
        {
          jsonrpc: "2.0",
          error: { code: -32001, message: "This agent was disconnected by the user. Reconnect it in the Tasks app." },
          id: null,
        },
        { status: 403 },
      );
    }

    // NEW IN STEP 4 — remember this agent so the tasks page can list it.
    recordAgent(verified.userId, verified.clientId, verified.scopes);

    const authInfo: AuthInfo = {
      token,
      clientId: verified.clientId,
      scopes: verified.scopes,
      expiresAt: verified.expiresAt,
      resource: new URL(MCP_RESOURCE),
      // The SDK uses this in its 403 insufficient_scope responses.
      resourceMetadataUrl: PROTECTED_RESOURCE_METADATA_URL,
      extra: { userId: verified.userId },
    };
    return mcpHandler.fetch(request, { authInfo });
  };
}
