import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useUser } from "@clerk/react";
import { errorText, getJson, post } from "../api";
import { AppBar, CheckIcon, InfoIcon, PlusIcon } from "../components/ui";

type Task = { id: number; title: string; done: boolean };

// The tasks page: add a task, tick it off. Everything goes through the
// REST API at /api/tasks.
export function TasksPage() {
  const { isLoaded, isSignedIn } = useUser();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(errorText(e));

  const load = useCallback(() => getJson<Task[]>("/api/tasks").then(setTasks).catch(fail), []);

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

        {/* CHANGED IN STEP 3: the note about the MCP server at the bottom of the page. */}
        <section className="section">
          <h2>MCP server</h2>
          <p>AI assistants can connect to <code>{location.origin}/mcp</code>. They must log in as you first, and then they only see your tasks.</p>
          <div className="callout">
            <InfoIcon />
            <p>Still missing: an agent you allow can do everything, and you cannot switch it off here.</p>
          </div>
        </section>
      </main>
    </>
  );
}
