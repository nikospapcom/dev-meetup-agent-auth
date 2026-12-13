import { parsePublishableKey } from "@clerk/shared/keys";

// Central config. Values come from .env (see .env.example).

const port = Number(process.env.PORT ?? 3001);

export const env = {
  port,
  // The public origin of this app.
  baseUrl: (process.env.BASE_URL ?? `http://localhost:${port}`).replace(/\/$/, ""),
  databaseFile: process.env.DATABASE_FILE ?? "app.db",
  // Clerk signs our users in.
  clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY ?? "",
  clerkSecretKey: process.env.CLERK_SECRET_KEY ?? "",
};

// Clerk's Frontend API host, e.g. "your-app.clerk.accounts.dev".
// The pages load Clerk's browser SDK from it.
export const clerkFrontendApi = parsePublishableKey(env.clerkPublishableKey)?.frontendApi ?? "";
