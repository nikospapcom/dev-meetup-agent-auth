# Step 3: agents must log in

The web app already signs users in with Clerk. In this step **agents** have to log in too, as a user, before they can use `/mcp`.

Clerk is the OAuth server: it shows the login, asks the user for consent, and hands the agent a token. Our MCP server only checks that token, and runs the tools as the user the token belongs to.

## What changed since step 2

- **New:** `src/mcp/verify.ts` (ask Clerk whether a token is valid) and `src/mcp/route.ts` (the doorman in front of `/mcp`).
- **Changed:**
  - `src/mcp/server.ts`: tools act as the user from the token, plus a `whoami` tool. The "whoever used the web app last" cheat is gone.
  - `src/app.ts`: the metadata file under `/.well-known/` that tells clients where to log in, and the consent page route.
  - `src/index.ts`, `src/env.ts`: the token verifier and the MCP server's own address.
  - `web/src/pages/Consent.tsx`: a simple Allow/Deny consent page. The login and tasks pages are unchanged apart from a note.
- New dependency: `@clerk/backend`.

**API keys vs agent tokens.** The REST API still accepts the personal API keys from step 1. `/mcp` does not: it only accepts OAuth access tokens that Clerk issued to an agent after the user signed in and allowed it. An API key is a long-lived secret you paste into a script; an agent token is tied to one agent, one user and (in step 4) specific scopes, and the user can see and revoke it.

Search for `STEP 3` in `src/` to jump to each change.

## Set up Clerk

If your Clerk instance is already set up for step 4 (see `../step-4-scopes/README.md`), this step works with it as it is: copy the same `.env`.

For this step alone you need, on top of step 1's setup:

1. **OAuth applications → Settings → Client onboarding**: turn on **Publish CIMD support**, and set **Client admission** to **Any compatible CIMD client**. With "Pre-registered…" Clerk refuses Claude Code (`invalid_client: The Client ID Metadata Document could not be resolved`). DCR can stay off.
2. **Audience (`aud`) claim**: enable it for OAuth access tokens. Until it's on, set `CLERK_CHECK_AUDIENCE=false` in `.env` (development only).

The OAuth consent path is optional here. If it is set to `/oauth-consent`, Clerk shows this app's own Allow/Deny page; if it is empty, Clerk shows its own. Clerk opens that path on the **fallback development host**: set it to `http://localhost:3003` to see this step's page. With the shared instance it usually points at step 4 (`http://localhost:3004`); then either switch it while you show step 3, or leave the consent path empty here.

## Run it

```bash
npm install
npm run dev       # http://localhost:3003 (web app via Vite, hot reload)
npm test          # 10 tests, no network needed (Clerk is faked)
npm run build && npm start   # production: serves the built web app from dist/
npm run db:reset  # delete app.db (stop the server first); tables are recreated on the next start
```

`openapi.yaml` describes this step's API, including OAuth on `/mcp` and the discovery documents, for Postman or Insomnia. To try it in the browser, open http://localhost:3003/docs while the step runs (see the top-level README).

## Show this

1. Open http://localhost:3003 and add a task. The web app looks and works as before.
2. The curl from step 2 is now refused, and the answer says where to log in:

   ```bash
   curl -i -X POST localhost:3003/mcp -H 'content-type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   # HTTP/1.1 401 Unauthorized
   # www-authenticate: Bearer resource_metadata="http://localhost:3003/.well-known/oauth-protected-resource/mcp"

   curl localhost:3003/.well-known/oauth-protected-resource/mcp
   ```

3. Connect Claude Code again. This time it opens the browser:

   ```bash
   claude mcp remove tasks
   claude mcp add --transport http tasks http://localhost:3003/mcp
   claude            # run /mcp, pick "tasks", sign in, click Allow
   ```

4. Ask: *"Who am I on the tasks server?"* (the `whoami` tool), then *"What's on my task list?"*. It shows your tasks, whoever used the web app last.
5. Open `src/mcp/route.ts` (the 401 and the token check) and `src/mcp/server.ts` (no tool takes a user id).

### Check once before the talk

- [ ] `curl localhost:3003/.well-known/oauth-protected-resource/mcp` lists your Clerk Frontend API under `authorization_servers`.
- [ ] Claude Code can log in. If Clerk rejects the request because of scopes, add `profile` and `email` to the allowed scopes for dynamic clients (they are Clerk's defaults).
- [ ] With `CLERK_CHECK_AUDIENCE=true`, tools work after login. If every call returns 401, the `aud` claim isn't enabled yet.

## What's still missing

- **All or nothing.** An agent you allow can do everything, including delete. The test named `GAP:` in `test/auth.test.ts` pins this down.
- **No off switch.** Once allowed, you can't disconnect an agent from the app.

**Step 4** adds permissions per tool, a consent page where the user chooses, and a Disconnect button.
