# Step 4: permissions, consent checkboxes, and Disconnect

The finished demo. Step 3 answered "who is this agent acting for?". This step answers "what may it do?" and "how do I stop it?".

- **Scopes per tool.** Reading needs `tasks:read`; creating, completing and deleting need `tasks:write`.
- **The user chooses.** The consent page has a checkbox per scope.
- **Step-up.** An agent with read access that tries to write gets a 403 naming the missing scope, and asks the user for more.
- **Disconnect.** The tasks page lists connected agents; disconnecting one stops its tokens at once.

Built against the **MCP 2026-07-28** spec, MCP TypeScript SDK **2.4.0** and `@clerk/backend` **3.27.0** (versions are pinned).

## What changed since step 3

- **New:** `src/agents.ts` (connected agents and Disconnect), `scripts/` (an optional demo CLI client).
- **Changed:**
  - `src/env.ts`: the two scopes.
  - `src/mcp/server.ts`: each task tool names the scope it needs.
  - `src/mcp/route.ts`: a scope hint in the 401, and the disconnect check.
  - `src/app.ts`: our scopes in the metadata, and the connected-agents routes.
  - `src/db.ts`: an `agent` table.
  - `web/src/pages/Consent.tsx`: consent checkboxes; `web/src/pages/Tasks.tsx`: the connected-agents list. The login page is unchanged.

Search for `STEP 4` in `src/` to jump to each change.

## 1. Set up Clerk (once)

In the [Clerk Dashboard](https://dashboard.clerk.com), on a **development instance**:

1. **API keys** (the page with your instance keys): copy the publishable and secret keys into `.env` (`cp .env.example .env`).
2. **Configure → Paths**: set the fallback development host to `http://localhost:3004`, and the **OAuth consent** path to `/oauth-consent`.
3. **OAuth applications → Scopes**: create `tasks:read` and `tasks:write`, and include both in the scopes Clerk advertises in its metadata and allows for dynamic clients (next to `profile` and `email`).
4. **OAuth applications → Settings → Client onboarding**: turn on **Publish CIMD support** (Claude, VS Code and other modern clients identify with a Client ID Metadata Document) and set **Client admission** to **Any compatible CIMD client**; with "Pre-registered…" Clerk refuses Claude Code with `invalid_client: The Client ID Metadata Document could not be resolved`. On the same page, add `tasks:read` and `tasks:write` to **Allowed scopes for dynamic clients**. Turn on **Publish DCR support** only if an older client needs it.
5. **Audience (`aud`) claim**: enable it for OAuth access tokens, so tokens carry the MCP server's URL from the client's `resource` parameter. Until it's on, set `CLERK_CHECK_AUDIENCE=false` in `.env` (development only).
6. **Consent screen**: make sure it is enabled for the OAuth applications that should use the custom page.
7. **API keys → Enable API keys → Enable User API keys**: users create personal keys for the REST API from the user button (avatar → Manage account → API keys). Leave Organization API keys off; the app refuses them.

An instance set up like this also runs steps 1 to 3 with the same `.env`.

## 2. Run it

Requires Node 22+.

```bash
npm install
npm run dev       # http://localhost:3004 (web app via Vite, hot reload)
npm test          # 11 tests, no network needed (Clerk is faked)
npm run build && npm start   # production: serves the built web app from dist/
npm run db:reset  # delete app.db (stop the server first); tables are recreated on the next start
```

`openapi.yaml` describes this step's API, including the scopes per tool and the connected-agents endpoints, for Postman or Insomnia. To try it in the browser, open http://localhost:3004/docs while the step runs (see the top-level README).

## 3. Show this

1. Open http://localhost:3004, sign in on the login page, and add a task or two.
2. Connect Claude Code again:

   ```bash
   claude mcp remove tasks
   claude mcp add --transport http tasks http://localhost:3004/mcp
   claude            # run /mcp, pick "tasks", sign in
   ```

3. On the consent page, **untick** "Create, complete and delete your tasks", then Allow.
4. Ask: *"What's on my task list?"* It works.
5. Ask: *"Add 'Order pizza' to my tasks."* The server answers 403 and names `tasks:write`; Claude asks you to authorize again.
6. On the tasks page, click **Disconnect** next to the agent. Ask Claude for the list again: refused. Click **Reconnect**: it works again.
7. Open `src/mcp/server.ts` (`scopeChallenge` on each tool) and `src/agents.ts`.

**Claude on the web or desktop** connects from Anthropic's cloud, so the server must be public:

```bash
npx cloudflared tunnel --url http://localhost:3004   # prints https://<random>.trycloudflare.com
```

Set `BASE_URL` in `.env` to that HTTPS URL and restart. In Clerk, set the fallback development host to the same URL. Then in Claude: **Customize → Connectors → + Add → Add custom connector**, URL `https://<random>.trycloudflare.com/mcp`, and choose **Use Claude's published identity**.

### Check once before the talk

Clerk's side can't be faked, so check these against your instance:

- [ ] **Login page:** http://localhost:3004/login shows Clerk's sign-in form, and signing in lands on the tasks page. **Sign out** returns to the login page.
- [ ] `curl localhost:3004/.well-known/oauth-protected-resource/mcp` lists your Clerk Frontend API under `authorization_servers`.
- [ ] Connecting Claude opens **your** consent page (with checkboxes), not Clerk's default one.
- [ ] **Scope checkboxes:** untick *Create, complete and delete*, click Allow, then ask Claude to run the `whoami` tool. `tasks:write` must be missing. *(Clerk documents consent as allow/deny for the whole request; this confirms the narrowed `scope` is honoured.)* If it isn't, the server still enforces scopes per tool, but the checkboxes won't narrow the grant.
- [ ] **Step-up:** with `tasks:write` unticked, asking Claude to add a task gets a 403, and Claude asks you to authorize again. Afterwards run `whoami`: both `tasks:read` and `tasks:write` should be listed. Clerk's docs note that some clients ask only for the scope named in the 403, which would drop `tasks:read`; if you see that, change the write tools in `src/mcp/server.ts` to `requireScopes(SCOPES.read, SCOPES.write)`.
- [ ] With `CLERK_CHECK_AUDIENCE=true` (the default), tools still work. If every call returns 401 after signing in, the `aud` claim isn't enabled yet (item 5 under "Set up Clerk").
- [ ] **Disconnect** on the tasks page makes the next tool call fail; **Reconnect** restores it.
- [ ] **API key:** create one from the user button, then `curl localhost:3004/api/tasks -H "Authorization: Bearer <key>"` returns your tasks. The same key sent to `/mcp` gets 401: agents must use OAuth.

## Optional: the demo CLI client

`npm run client` is a tiny MCP client that prints each OAuth step, which is handy for explaining the flow. Create an OAuth application in Clerk (public client, redirect URI `http://127.0.0.1:8976/callback`, scopes `openid offline_access tasks:read tasks:write`) and put its client ID in `DEMO_CLIENT_ID`.

## Where things are

| File | What it shows | Since |
| --- | --- | --- |
| `src/tasks/service.ts`, `src/api/tasks.ts` | The app you already have; the REST API takes a session or an API key | Step 1 |
| `web/src/pages/*.tsx` | Login page, tasks page, consent page with scope checkboxes (React + Vite) | Steps 1, 3, 4 |
| `src/mcp/server.ts` | The tools; bound to the user; a scope per tool | Steps 2, 3, 4 |
| `src/mcp/verify.ts` | Verifying Clerk access tokens, with audience check | Step 3 |
| `src/mcp/route.ts` | The doorman: 401 challenge, token check, disconnect check | Steps 3, 4 |
| `src/app.ts` | Discovery (`/.well-known/*`), routing, connected agents | Steps 3, 4 |
| `src/agents.ts` | Connected agents and Disconnect | Step 4 |
| `test/e2e.test.ts` | The security properties, as tests | Step 4 |

## Production checklist

- HTTPS everywhere; `BASE_URL` set to the public origin; a production Clerk instance (consent path as a full URL).
- Audience check on. CIMD on, DCR off unless needed.
- Log every tool call with user, client and scopes.
- Give destructive tools their own scope.
- Use Postgres (or similar) instead of SQLite if you run more than one instance.
