# Step 2: add an MCP server (no auth yet)

The app from step 1, plus an MCP server at `/mcp`. It offers four tools (list, create, complete, delete) that call the same functions as the REST API. An AI assistant can now use the app.

The web app still has its login. The MCP server has **no auth**. That is on purpose: this step shows how little code MCP needs, and why it is not enough.

Without a login the MCP server cannot know who is calling. To make the tools do anything it cheats: every caller acts as **whoever used the web app last**. Step 3 deletes that cheat.

## What changed since step 1

- **New:** `src/mcp/server.ts`, the tools (and the cheat).
- **Changed:** `src/app.ts` (mounts `/mcp`, remembers the last web user), `web/src/pages/Tasks.tsx` (a note on the tasks page).
- New dependencies: `@modelcontextprotocol/server`, `zod`.

The REST API still accepts API keys as in step 1. `/mcp` does not look at them at all: it has no auth.

Search for `STEP 2` in `src/` to jump to each change.

## Run it

Same `.env` as step 1.

```bash
npm install
npm run dev       # http://localhost:3002 (web app via Vite, hot reload)
npm test          # 6 tests, no network needed (Clerk is faked)
npm run build && npm start   # production: serves the built web app from dist/
npm run db:reset  # delete app.db (stop the server first); tables are recreated on the next start
```

`openapi.yaml` describes this step's API, including `/mcp` with a JSON-RPC example per tool, for Postman or Insomnia. To try it in the browser, open http://localhost:3002/docs while the step runs (see the top-level README).

## Show this

1. Open http://localhost:3002, sign in, add a task. (This also tells the server who "the user" is.)
2. Connect Claude Code. No login, no questions:

   ```bash
   claude mcp add --transport http tasks http://localhost:3002/mcp
   claude
   ```

3. Ask: *"What's on my task list?"*, then *"Add 'Order pizza' to my tasks."* Reload the tasks page: the task is there. Ask Claude to mark it done and reload again.
4. Open `src/mcp/server.ts`. A tool is a name, a description the model reads, and the shape of the input.
5. Now the problem. Anyone can do the same with one HTTP request, no login:

   ```bash
   curl -X POST localhost:3002/mcp \
     -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_tasks","arguments":{}}}'
   ```

6. If someone in the room signs in on the web app with another account, Claude suddenly works on *their* tasks.

## What's wrong with it

- **Anyone** who can reach `/mcp` can read, add and delete tasks.
- **The server doesn't know who is asking.** It guesses, and the guess changes whenever someone else uses the web app.

The three tests named `PROBLEM:` in `test/mcp.test.ts` pin this down. **Step 3** fixes both: agents must log in as a user.
