import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useUser } from "@clerk/react";
import { errorText, getJson, post } from "../api";
import { AppBar, CheckIcon, PlusIcon } from "../components/ui";

type Task = { id: number; title: string; done: boolean };
type Agent = { clientId: string; scopes: string[]; disconnected: boolean };

// Agent client IDs are often URLs; show just the host.
const label = (id: string) => { try { return new URL(id).hostname; } catch { return id; } };

// The tasks page: add a task, tick it off. Everything goes through the
// REST API at /api/tasks.
// CHANGED IN STEP 4: the agents you have connected are listed at the bottom,
// with Disconnect / Reconnect.
export function TasksPage() {
  const { isLoaded, isSignedIn } = useUser();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(errorText(e));

  const load = useCallback(async () => {
    try {
      setTasks(await getJson<Task[]>("/api/tasks"));
      setAgents(await getJson<Agent[]>("/app/agents"));
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) location.replace("/login");
    else void load();
  }, [isLoaded, isSignedIn, load]);

  if (!isLoaded || !isSignedIn) return null;

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    post("/api/tasks", { title }).then(() => { setTitle(""); return load(); }).catch(fail);
  };
  const complete = (id: number) => post(`/api/tasks/${id}/complete`).then(load).catch(fail);
  const toggleAgent = (a: Agent) =>
    post(`/app/agents/${a.disconnected ? "reconnect" : "disconnect"}`, { clientId: a.clientId }).then(load).catch(fail);

  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);

  return (
    <>
      <AppBar />
      <main className="page">
        <div className="page-head">
          <h1>Your tasks</h1>
          <div className="meta">
            <CheckIcon size={14} /> {open.length} open · {done.length} done · via <code>/api/tasks</code>
          </div>
        </div>

        <ul className="tasks">
          {open.map((t) => (
            <li className="task" key={t.id}>
              <button className="check" title="Mark as done" aria-label={`Mark "${t.title}" as done`} onClick={() => complete(t.id)}>
                <CheckIcon />
              </button>
              <span className="title">{t.title}</span>
            </li>
          ))}
        </ul>
        <form className="add-task" onSubmit={add}>
          <span className="plus"><PlusIcon /></span>
          <input type="text" placeholder="Add task" aria-label="New task" value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn sm primary" disabled={!title.trim()}>Add</button>
        </form>
        {tasks.length === 0 && <div className="empty">No tasks yet. Add one, or ask your agent to.</div>}

        {done.length > 0 && (
          <>
            <div className="group-label">Completed <span className="count">{done.length}</span></div>
            <ul className="tasks">
              {done.map((t) => (
                <li className="task done" key={t.id}>
                  <span className="check on"><CheckIcon /></span>
                  <span className="title">{t.title}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {error && <div className="error" role="alert">{error}</div>}

        <section className="section">
          <h2>Connected agents</h2>
          <p>Apps that acted for you through MCP. Disconnect one and its tokens stop working immediately.</p>
          {agents.length === 0 ? (
            <div className="callout"><p>No agents yet. Connect Claude to <code>{location.origin}/mcp</code></p></div>
          ) : (
            <div className="apps">
              {agents.map((a) => (
                <div className={"app-row" + (a.disconnected ? " off" : "")} key={a.clientId}>
                  <div className="app-icon">{label(a.clientId).slice(0, 1)}</div>
                  <div className="app-body">
                    <div className="app-name">
                      {label(a.clientId)}
                      {a.disconnected ? <span className="badge off">Disconnected</span> : <span className="badge ok">Active</span>}
                    </div>
                    <div className="chips">{a.scopes.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
                  </div>
                  <button className={"btn sm" + (a.disconnected ? "" : " danger")} onClick={() => toggleAgent(a)}>
                    {a.disconnected ? "Reconnect" : "Disconnect"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
