import { db } from "./db.js";

// NEW IN STEP 4 — "Connected agents": which OAuth clients act for which user, and whether the
// user has disconnected them.
//
// Why keep this ourselves? Clerk can revoke a grant only when you hold the
// agent's token. To give users a Disconnect button that works at any time,
// the MCP server checks this list on every request.

export type Agent = {
  clientId: string;
  scopes: string[];
  lastSeen: string;
  disconnected: boolean;
};

type Row = { client_id: string; scopes: string; last_seen: string; disconnected_at: string | null };

export function recordAgent(userId: string, clientId: string, scopes: string[]) {
  db.prepare(
    `INSERT INTO agent (user_id, client_id, scopes, last_seen) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT (user_id, client_id) DO UPDATE SET scopes = excluded.scopes, last_seen = excluded.last_seen`,
  ).run(userId, clientId, scopes.join(" "));
}

export function isDisconnected(userId: string, clientId: string): boolean {
  const row = db
    .prepare("SELECT disconnected_at FROM agent WHERE user_id = ? AND client_id = ?")
    .get(userId, clientId) as { disconnected_at: string | null } | undefined;
  return Boolean(row?.disconnected_at);
}

export function listAgents(userId: string): Agent[] {
  const rows = db
    .prepare("SELECT client_id, scopes, last_seen, disconnected_at FROM agent WHERE user_id = ? ORDER BY last_seen DESC")
    .all(userId) as Row[];
  return rows.map((r) => ({
    clientId: r.client_id,
    scopes: r.scopes.split(" ").filter(Boolean),
    lastSeen: r.last_seen,
    disconnected: r.disconnected_at !== null,
  }));
}

export function setDisconnected(userId: string, clientId: string, disconnected: boolean) {
  db.prepare("UPDATE agent SET disconnected_at = ? WHERE user_id = ? AND client_id = ?").run(
    disconnected ? new Date().toISOString() : null,
    userId,
    clientId,
  );
}
