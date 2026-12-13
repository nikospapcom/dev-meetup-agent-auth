// NEW IN STEP 4 — custom OAuth scopes. Create these in the Clerk Dashboard
// (OAuth applications → Scopes). Reading and writing are separate so a user
// can give an agent read-only access.
//
// Kept in its own file with no imports so the web app (web/) can use it too.
export const SCOPES = {
  read: "tasks:read",
  write: "tasks:write",
} as const;
