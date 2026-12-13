// NEW IN STEP 3 — trust Clerk as the authorization server: verify its access tokens.

import { createClerkClient } from "@clerk/backend";
import { env, MCP_RESOURCE } from "../env.js";

// What the MCP server needs to know about a valid access token.
export type VerifiedToken = {
  userId: string; // the user the agent acts for (token subject)
  clientId: string; // which agent / OAuth client
  scopes: string[];
  expiresAt?: number; // seconds since epoch
};

export type TokenVerifier = (token: string) => Promise<VerifiedToken | null>;

// Verifies a Clerk OAuth access token with Clerk's Backend API.
// Works for both opaque ("oat_…") and JWT access tokens.
export function createClerkVerifier(): TokenVerifier {
  const clerk = createClerkClient({
    secretKey: env.clerkSecretKey,
    publishableKey: env.clerkPublishableKey,
  });

  if (!env.checkAudience) {
    console.warn("CLERK_CHECK_AUDIENCE=false: tokens for ANY resource are accepted. Dev only.");
  }

  return async (token) => {
    try {
      const t = await clerk.idPOAuthAccessToken.verify(token, {
        // Audience binding (RFC 8707): the token must have been minted for
        // this MCP server. Clerk fills `aud` from the client's `resource`
        // parameter once the aud claim is enabled on your instance.
        audience: env.checkAudience ? [MCP_RESOURCE, `${MCP_RESOURCE}/`] : undefined,
      });
      if (t.revoked || t.expired) {
        console.warn(`[mcp] token rejected: ${t.revoked ? "revoked" : "expired"} (client ${t.clientId})`);
        return null;
      }
      return {
        userId: t.subject,
        clientId: t.clientId,
        scopes: t.scopes,
        expiresAt: t.expiration ?? undefined,
      };
    } catch (err) {
      // Unknown, expired, revoked or wrong audience. Log Clerk's reason (never
      // the token) so a 401 after a successful login is easy to diagnose.
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`[mcp] token rejected: ${reason}`);
      if (env.checkAudience && /aud/i.test(reason)) {
        console.warn(`[mcp]   expected audience ${MCP_RESOURCE}. Enable the aud claim in Clerk, or set CLERK_CHECK_AUDIENCE=false (dev only).`);
      }
      return null;
    }
  };
}
