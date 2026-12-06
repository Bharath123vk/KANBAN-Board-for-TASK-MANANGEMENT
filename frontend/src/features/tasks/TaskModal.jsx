import { useEffect, useRef, useState } from "react";
import { useToast } from "../../components/toast";
import { useDispatch, useSelector } from "react-redux";
import { Bold, Italic, List, Trash2, Send, Plus } from "lucide-react";
import DOMPurify from "dompurify";
import { Modal } from "../../components/UI";
import { labels, statuses, request, errorMessage } from "./api";
import { refreshTasks } from "./live";

function Description({ initial, editor }) {
  useEffect(() => {
    editor.current.innerHTML = DOMPurify.sanitize(initial || "");
  }, [initial, editor]);
  return (
    <div>
      <span className="field-label" id="description-label">
        Description
      </span>
      <div className="rich">
        <div className="tools">
          {[
            [Bold, "bold"],
            [Italic, "italic"],
            [List, "insertUnorderedList"],
          ].map(([Icon, cmd]) => (
            <button
              type="button"
              aria-label={cmd === "insertUnorderedList" ? "Bulleted list" : cmd}
              key={cmd}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.current.focus();
                document.execCommand(cmd);
              }}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
        <div
          className="rich-input"
          role="textbox"
          aria-multiline="true"
          aria-labelledby="description-label"
          contentEditable
          suppressContentEditableWarning
          ref={editor}
          onPaste={(e) => {
            e.preventDefault();
            document.execCommand(
              "insertText",
              false,
              e.clipboardData.getData("text/plain"),
            );
          }}
          onDrop={(e) => e.preventDefault()}
        />
      </div>
    </div>
  );
}
export function TaskModal({
  workspaceId,
  taskId,
  initialStatus,
  members,
  onClose,
}) {
  const token = useSelector((s) => s.auth.token),
    live = useSelector((s) => s.liveTasks);
  const notify = useToast(),
    dispatch = useDispatch(),
    editor = useRef(null);
  const [task, setTask] = useState(null),
    [draft, setDraft] = useState(null),
    [failure, setFailure] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [retry, setRetry] = useState(0);
  const dirty = useRef(false),
    baseline = useRef(null);
  const [sub, setSub] = useState(""),
    [comment, setComment] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const read = taskId
      ? request(
          token,
          "get",
          "/tasks/" + taskId,
          undefined,
          controller.signal,
        ).then((r) => r.data)
      : Promise.resolve({
          title: "",
          description: "",
          status: initialStatus,
          priority: "Medium",
          dueDate: null,
          assigneeId: null,
        });
    read
      .then((data) => {
        if (controller.signal.aborted) return;
        setTask(data);
        if (!dirty.current) {
          baseline.current = data;
          setDraft(data);
        }
        setFailure("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setFailure(errorMessage(e));
      });
    return () => controller.abort();
  }, [token, taskId, initialStatus, live.revision, retry]);
  function change(key, value) {
    dirty.current = true;
    setDraft((prev) => ({ ...prev, [key]: value }));
  }
  async function perform(fn) {
    setBusy(true);
    setFailure("");
    try {
      await fn();
    } catch (e) {
      setFailure(errorMessage(e));
      notify(errorMessage(e), true);
    } finally {
      setBusy(false);
    }
  }
  async function save(e) {
    e.preventDefault();
    await perform(async () => {
      const fields = {
        title: draft.title,
        status: draft.status,
        description: DOMPurify.sanitize(editor.current.innerHTML),
        priority: draft.priority,
        assigneeId: draft.assigneeId || null,
        dueDate: draft.dueDate || null,
      };
      const original = baseline.current;
      const data = taskId
        ? Object.fromEntries(
            Object.entries(fields).filter(
              ([key, value]) => value !== original[key],
            ),
          )
        : fields;
      if (!taskId || Object.keys(data).length)
        await request(
          token,
          taskId ? "put" : "post",
          taskId ? "/tasks/" + taskId : "/workspaces/" + workspaceId + "/tasks",
          data,
        );
      dispatch(refreshTasks(workspaceId)).catch(() => {});
      notify(taskId ? "Task updated" : "Task created");
      onClose();
    });
  }
  function child(method, path, data, after) {
    return perform(async () => {
      await request(token, method, path, data);
      after?.();
      setRetry((n) => n + 1);
    });
  }
  const base = "/tasks/" + taskId;
  const completed = task?.subtasks?.filter((s) => s.isCompleted).length || 0;
  return (
    <Modal
      title={taskId ? "Edit task" : "Create task"}
      wide
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {failure && (
        <p role="alert" className="error">
          {failure}{" "}
          <button onClick={() => setRetry((n) => n + 1)}>Retry</button>
        </p>
      )}
      {!draft ? (
        <p>Loading task…</p>
      ) : (
        <>
          <form
            className="stack"
            onSubmit={save}
            onInput={() => {
              dirty.current = true;
            }}
          >
            <label>
              Task title
              <input
                autoFocus
                value={draft.title}
                onChange={(e) => change("title", e.target.value)}
                required
                maxLength={300}
                placeholder="What needs to be done?"
              />
            </label>
            <Description initial={draft.description} editor={editor} />
            <div className="field-grid">
              <label>
                Status
                <select
                  aria-label="Status"
                  value={draft.status}
                  onChange={(e) => change("status", e.target.value)}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s}>
                      {labels[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select
                  aria-label="Priority"
                  value={draft.priority}
                  onChange={(e) => change("priority", e.target.value)}
                >
                  {["Low", "Medium", "High"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Assignee
                <select
                  aria-label="Assignee"
                  value={draft.assigneeId || ""}
                  onChange={(e) => change("assigneeId", e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.user.email}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Due date
                <input
                  type="date"
                  value={draft.dueDate?.slice(0, 10) || ""}
                  onChange={(e) => change("dueDate", e.target.value)}
                />
              </label>
            </div>
            <div className="actions">
              {taskId && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => setConfirm(true)}
                >
                  <Trash2 size={15} />
                  Delete task
                </button>
              )}
              <button type="submit" disabled={busy} className="primary">
                {taskId ? "Save changes" : "Create task"}
              </button>
            </div>
          </form>
          {taskId && (
            <div className="task-discussion">
              <h3>
                Subtasks{" "}
                <small>
                  {completed}/{task.subtasks.length}
                </small>
              </h3>
              <progress
                aria-label="Subtask completion"
                max={task.subtasks.length || 1}
                value={completed}
              />
              {task.subtasks.map((s) => (
                <div className="check-row" key={s.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={s.isCompleted}
                      disabled={busy}
                      onChange={() =>
                        child("put", "/subtasks/" + s.id, {
                          isCompleted: !s.isCompleted,
                        })
                      }
                    />
                    {s.title}
                  </label>
                  <button
                    aria-label={"Delete subtask " + s.title}
                    onClick={() => child("delete", "/subtasks/" + s.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  child("post", base + "/subtasks", { title: sub }, () =>
                    setSub(""),
                  );
                }}
              >
                <input
                  value={sub}
                  onChange={(e) => setSub(e.target.value)}
                  aria-label="New subtask"
                  placeholder="Add a subtask"
                  required
                />
                <button disabled={busy} aria-label="Add subtask">
                  <Plus />
                </button>
              </form>
              <h3>
                Comments <small>{task.comments.length}</small>
              </h3>
              {task.comments.map((c) => (
                <article className="comment" key={c.id}>
                  <strong>{c.user.email}</strong>{" "}
                  <time dateTime={c.createdAt}>
                    {new Date(c.createdAt).toLocaleString()}
                  </time>
                  <p>{c.content}</p>
                </article>
              ))}
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  child("post", base + "/comments", { content: comment }, () =>
                    setComment(""),
                  );
                }}
              >
                <input
                  aria-label="Comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Write a comment…"
                  required
                />
                <button disabled={busy} aria-label="Post comment">
                  <Send size={17} />
                </button>
              </form>
            </div>
          )}
        </>
      )}
      {confirm && (
        <Modal title="Delete this task?" onClose={() => setConfirm(false)}>
          <p>Its subtasks and comments will also be deleted.</p>
          <div className="actions">
            <button onClick={() => setConfirm(false)}>Cancel</button>
            <button
              disabled={busy}
              className="danger"
              onClick={() =>
                perform(async () => {
                  await request(token, "delete", base);
                  dispatch(refreshTasks(workspaceId)).catch(() => {});
                  notify("Task deleted");
                  onClose();
                })
              }
            >
              Confirm deletion
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
