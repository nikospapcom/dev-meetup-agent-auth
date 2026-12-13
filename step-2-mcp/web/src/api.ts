// Tiny helpers for calling our own server from the pages.

// Signed in on the page but the API says 401: throw with the reason instead of
// bouncing between / and /login forever (e.g. a "pending" Clerk session).
async function check(res: Response) {
  if (res.status === 401) {
    throw new Error(
      `The API rejected your session (${res.headers.get("x-clerk-auth-reason") || "no reason given"}). Try signing out and back in.`,
    );
  }
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || res.statusText);
  return res.json();
}

export async function getJson<T>(path: string): Promise<T> {
  return check(await fetch(path));
}

export async function post<T = unknown>(path: string, body?: unknown): Promise<T> {
  return check(
    await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }),
  );
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
