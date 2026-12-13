import { parsePublishableKey } from "@clerk/shared/keys";

// Central config. Values come from .env (see .env.example).

const port = Number(process.env.PORT ?? 3004);

export const env = {
  port,
  // The public origin of this app. Behind a tunnel this must be the HTTPS URL
  // MCP clients use, because the MCP resource identifier is derived from it.
  baseUrl: (process.env.BASE_URL ?? `http://localhost:${port}`).replace(/\/$/, ""),
  databaseFile: process.env.DATABASE_FILE ?? "app.db",
  // Clerk signs our users in.
  clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY ?? "",
  clerkSecretKey: process.env.CLERK_SECRET_KEY ?? "",
  // NEW IN STEP 3 — reject tokens whose `aud` is not this MCP server. Requires
  // the "aud claim" setting on your Clerk instance. Turn off only while testing.
  checkAudience: process.env.CLERK_CHECK_AUDIENCE !== "false",
};

// Clerk's Frontend API host, e.g. "your-app.clerk.accounts.dev".
// The pages load Clerk's browser SDK from it.
export const clerkFrontendApi = parsePublishableKey(env.clerkPublishableKey)?.frontendApi ?? "";

// NEW IN STEP 3 — the same host is also the OAuth authorization server:
// the place where agents log in.
export const AUTHORIZATION_SERVER = `https://${clerkFrontendApi}`;

// NEW IN STEP 3 — the canonical URI of the MCP server (RFC 8707 resource indicator).
export const MCP_RESOURCE = `${env.baseUrl}/mcp`;
export const PROTECTED_RESOURCE_METADATA_URL = `${env.baseUrl}/.well-known/oauth-protected-resource/mcp`;

// NEW IN STEP 4 — custom OAuth scopes (defined in scopes.ts, shared with web/).
export { SCOPES } from "./scopes.js";
