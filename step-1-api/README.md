# Step 1: the app you already have

A small Tasks app, the way many apps look before anyone thinks about AI:

- a **login page** (`/login`): users sign in with Clerk,
- a **tasks page** (`/`): add a task, mark it done,
- a **REST API** (`/api/tasks`) behind the login, and a SQLite file,
- **API keys**: scripts can call the REST API with a personal key instead of a browser session.

No MCP, no agents. This is the starting point every later step builds on.

## Set up Clerk

On a development instance in the [Clerk Dashboard](https://dashboard.clerk.com):

1. **API keys** (the page with your instance keys): copy the publishable and secret keys into `.env` (`cp .env.example .env`).
2. **Configure → Paths**: set the fallback development host to `http://localhost:3001` if you only run this step. With the shared instance for all four steps, use `http://localhost:3004` (see step 4); step 1 works either way.
3. **API keys → Enable API keys → Enable User API keys**: lets users create their own keys for the REST API. Leave **Organization API keys** off: tasks belong to users, so organization keys are refused.

If you already set up Clerk for step 4, just copy that `.env` here.

## Run it

```bash
npm install
npm run dev       # http://localhost:3001 (web app via Vite, hot reload)
npm test          # 5 tests, no network needed (Clerk is faked)
npm run build && npm start   # production: serves the built web app from dist/
npm run db:reset  # delete app.db (stop the server first); tables are recreated on the next start
```

`openapi.yaml` describes this step's API for Postman or Insomnia. To try it in the browser, open http://localhost:3001/docs while the step runs (see the top-level README).

## Show this

1. Open http://localhost:3001. You are sent to the login page. Sign in (or create an account in the same form).
2. On the tasks page, add two tasks and click **Done** on one.
3. The page talks to a normal REST API, and that API wants a signed-in user:

   ```bash
   curl -i localhost:3001/api/tasks      # 401: no session
   ```

4. Scripts don't have a browser session, so give them an API key. Click your avatar (top right) → **Manage account** → **API keys** → create a key, and copy it (Clerk shows it once). Then:

   ```bash
   curl localhost:3001/api/tasks -H "Authorization: Bearer <your key>"   # your tasks
   ```

   The key acts as you: same tasks, same rules. Revoke it in the same dialog and the curl gets 401 again.

5. Open `src/tasks/service.ts`: four functions (list, create, complete, delete). Every one takes a `userId`. That detail matters later.

## How a request is identified

`src/index.ts` gives the app two ways to find the user:

- `sessionUser`: the Clerk session cookie. Used by the web app's own routes.
- `apiUser`: the session cookie **or** an API key (`getAuth(c, { acceptsToken: ["session_token", "api_key"] })`). Used by `/api/tasks` only. A user's key resolves to that user; an organization key has no user, so it gets 401.

If the tasks page says *"The API rejected your session"*, your Clerk session is probably **pending** (for example, Organizations set to "Membership required"). Turn that off in the Clerk Dashboard, or finish choosing an organization.

## Where things are

| File | What it is |
| --- | --- |
| `src/tasks/service.ts` | The core: what the app can do with tasks |
| `src/api/tasks.ts` | The REST API on top of it, behind the Clerk session or an API key |
| `web/` | The web app (React + Vite): `web/src/pages/Login.tsx` and `web/src/pages/Tasks.tsx` |
| `src/web.ts` | Serves the web app: Vite inside the server in development, `dist/` in production |
| `src/app.ts`, `src/index.ts` | Routing and startup; how a request is identified (session or API key) |

## What's missing

An AI assistant can't use this app. It has no browser session, and nobody told it what the app can do. **Step 2** gives it a door.
