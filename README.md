# Agent Auth & MCP: the demo in four steps

The same Tasks app, four times. Each folder is complete and runs on its own, and each one adds one idea to the folder before it.

Every step has the same small web app: a **login page** (`/login`, Clerk's sign-in form) and a **tasks page** (`/`) where you add tasks and mark them done. Behind it, the REST API (`/api/tasks`) accepts the browser session or a personal **API key** that users create from the user button (avatar → Manage account → API keys), so scripts can use it too.

| Folder | What it adds | What the audience sees |
| --- | --- | --- |
| `step-1-api` | The app you already have: login, tasks page, REST API (session or API key) | A normal web app. Nothing about AI. |
| `step-2-mcp` | An MCP server with four tools, **no auth** | Claude manages the tasks at once. So can anyone else. |
| `step-3-agent-auth` | Agents must log in through Clerk (OAuth) | Claude is sent to a login page first, then only sees *your* tasks. |
| `step-4-scopes` | Permissions per tool, consent checkboxes, Disconnect | You choose what Claude may do, and you can switch it off. |

Each step ends with a problem that the next step solves:

1. **Step 1 → 2:** assistants can't use the app at all.
2. **Step 2 → 3:** anyone can call the MCP server, and it has no idea who is asking.
3. **Step 3 → 4:** an agent you allow can do everything, forever.

## Before the talk

Requires Node 22+.

```bash
for s in step-1-api step-2-mcp step-3-agent-auth step-4-scopes; do (cd $s && npm install); done
for s in step-1-api step-2-mcp step-3-agent-auth step-4-scopes; do (cd $s && npm test); done
```

The tests need no network and no Clerk account (5 + 6 + 10 + 11 tests).

**Clerk, once.** All four steps sign users in with Clerk, so all four need the two instance keys (publishable and secret). Set up one development instance the way `step-4-scopes/README.md` describes, including **API keys → Enable User API keys**; the earlier steps run against that same instance, so you never touch the dashboard on stage. Then:

```bash
cp step-4-scopes/.env.example step-4-scopes/.env    # fill in the two Clerk keys
for s in step-1-api step-2-mcp step-3-agent-auth; do cp step-4-scopes/.env $s/.env; done
```

Copying is safe: `.env` holds only the Clerk settings. Each step's port comes from its own `src/env.ts`.

## On stage

Each step has its own port, matching its number, so you can keep several running side by side (in separate terminals):

| Step | Web app | MCP server |
| --- | --- | --- |
| `step-1-api` | http://localhost:3001 | (none) |
| `step-2-mcp` | http://localhost:3002 | http://localhost:3002/mcp |
| `step-3-agent-auth` | http://localhost:3003 | http://localhost:3003/mcp |
| `step-4-scopes` | http://localhost:3004 | http://localhost:3004/mcp |

```bash
cd step-1-api && npm run dev        # http://localhost:3001
```

The port is the default in each step's `src/env.ts`; set `PORT` (and `BASE_URL`) in that step's `.env` only to change it. Vite's hot reload uses the port plus 21000 (24001–24004). Each step has its own `app.db`; `npm run db:reset` (server stopped) empties it.

Open the step's URL. You land on the login page; after signing in you are on the tasks page. You stay signed in across steps (same Clerk instance, and browser cookies ignore the port), but each step has its own task list.

From step 2 on, connect Claude Code to that step's MCP server:

```bash
claude mcp add --transport http tasks http://localhost:3002/mcp
```

When you move to the next step, point it at the new port and start clean, so no old login is reused:

```bash
claude mcp remove tasks
claude mcp add --transport http tasks http://localhost:3003/mcp   # then 3004 for step 4
```

**Clerk's fallback development host** is a single setting for the shared instance. Set it to `http://localhost:3004`: Clerk sends agents to the consent page (`/oauth-consent`) on that host, and step 4 is where the custom consent page matters. Step 3's own Allow/Deny page then only shows if you switch the setting to `http://localhost:3003` (or leave the consent path empty and use Clerk's screen). Steps 1 and 2 don't depend on it.

Each folder's README has a short "Show this" list for that step.

## API specs and docs (browser, Postman, Insomnia)

Each step has an OpenAPI 3.1 file, `openapi.yaml`, with that step's server URL. You can try it in the browser or import it into Postman or Insomnia.

**In the browser:** with a step running, open its `/docs` page, for example http://localhost:3001/docs. It shows the spec with [Scalar](https://scalar.com) and lets you send every request from the page (the spec itself is at `/openapi.yaml`). Because the page is served by the app, a browser that is signed in to the web app is already authenticated for the REST API and `/app/agents`; to test an API key instead, pick *apiKey* under Authentication and paste it (the page remembers it in this browser). Scalar is loaded from jsDelivr, so the page needs internet access; its cloud toolbar and "Ask AI" are switched off, so nothing is sent to Scalar.

The files:

| File | What it covers |
| --- | --- |
| `step-1-api/openapi.yaml` | The tasks REST API (`/api/tasks`) |
| `step-2-mcp/openapi.yaml` | + `/mcp` with no auth, with a ready-made JSON-RPC example per tool |
| `step-3-agent-auth/openapi.yaml` | + OAuth on `/mcp`, the `/.well-known` discovery documents, `whoami` |
| `step-4-scopes/openapi.yaml` | + a scope per tool, the 403s, and the connected-agents endpoints |

**Postman or Insomnia:**

- **Postman:** Import → choose the file (or the URL `http://localhost:300N/openapi.yaml` while the step runs). It becomes a collection with one request per operation.
- **Insomnia:** Create → Import → From file (or drag the file in).

**Authentication in the client:**

- **REST API:** create an API key in the web app (avatar → Manage account → API keys) and set the request's auth to *Bearer Token* with that key.
- **`/mcp` in step 2:** no auth. Keep the `Accept: application/json, text/event-stream` header the spec adds, or the server answers 406. Responses come back as a short event stream.
- **`/mcp` in steps 3–4:** needs an OAuth token from Clerk; an API key gets 401. In the client, use OAuth 2.0 *Authorization Code (With PKCE)* with your Clerk Frontend API in place of `your-instance.clerk.accounts.dev`, an OAuth application created in Clerk with the client's callback URL as redirect URI, and (with `CLERK_CHECK_AUDIENCE=true`) the resource `http://localhost:3003/mcp` or `http://localhost:3004/mcp`.
- **`/app/agents` in step 4:** web-app only; it needs the browser session cookie, not an API key.

## Showing what changed

Every new or changed piece of code is marked with a comment, so you can jump to it:

```bash
grep -rn "STEP 3" step-3-agent-auth/src     # everything step 3 added or changed
diff -ru step-2-mcp/src step-3-agent-auth/src | less
```

Changes per step, in files:

| Step | New files | Changed files |
| --- | --- | --- |
| 2 | `src/mcp/server.ts` | `src/app.ts`, `web/src/pages/Tasks.tsx` |
| 3 | `src/mcp/verify.ts`, `src/mcp/route.ts` | `src/env.ts`, `src/app.ts`, `src/index.ts`, `src/mcp/server.ts`, `web/src/pages/Tasks.tsx`, `web/src/pages/Consent.tsx` |
| 4 | `src/agents.ts`, `scripts/*` | `src/env.ts`, `src/db.ts`, `src/app.ts`, `src/mcp/route.ts`, `src/mcp/server.ts`, `src/scopes.ts`, `web/src/pages/*` |

## How the steps map to the slides

| Folder | Slides |
| --- | --- |
| `step-1-api` | "Two doors, one shared core": the web app door and the core |
| `step-2-mcp` | The `/mcp` door, and "What the model sees vs what you see" |
| `step-3-agent-auth` | "Clerk becomes your OAuth server", "A doorman in front of /mcp", and the user-binding half of "Tools bound to the user" |
| `step-4-scopes` | The scope half of "Tools bound to the user", the consent, step-up and Disconnect slides |

The slides call their three code slides "Step 1–3". Those are not these folder numbers: all three live in `step-3-agent-auth` and `step-4-scopes`.
