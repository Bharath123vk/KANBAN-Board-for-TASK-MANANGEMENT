import { useState } from "react";
import { useToast } from "../../components/toast";
import { useDispatch, useSelector } from "react-redux";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import {
  Search,
  Plus,
  CalendarDays,
  GripVertical,
  SlidersHorizontal,
  Circle,
  CircleDashed,
  CircleCheck,
  LayoutGrid,
  ListTodo,
  Flag,
} from "lucide-react";
import { labels, statuses, errorMessage } from "./api";
import { TaskModal } from "./TaskModal";
import { moveTask } from "./live";

const icons = { Pending: CircleDashed, Processing: Circle, Done: CircleCheck };
function columns(tasks, move) {
  const groups = Object.fromEntries(
    statuses.map((s) => [
      s,
      Object.values(tasks)
        .filter((t) => t.status === s)
        .sort((a, b) => a.order - b.order),
    ]),
  );
  if (move && tasks[move.id]) {
    const task = tasks[move.id];
    groups[task.status] = groups[task.status].filter((t) => t.id !== task.id);
    groups[move.status].splice(move.order, 0, { ...task, status: move.status });
  }
  return groups;
}
export function Board({ workspace, members }) {
  const state = useSelector((s) => s.liveTasks),
    dispatch = useDispatch(),
    notify = useToast();
  const [query, search] = useState(""),
    [priority, filter] = useState("All"),
    [editing, edit] = useState(null);
  const groups = columns(state.tasks, state.move);
  const visible = Object.fromEntries(
    statuses.map((s) => [
      s,
      groups[s].filter(
        (t) =>
          t.title.toLowerCase().includes(query.trim().toLowerCase()) &&
          (priority === "All" || t.priority === priority),
      ),
    ]),
  );
  async function drop({ source, destination, draggableId }) {
    if (
      !destination ||
      (source.droppableId === destination.droppableId &&
        source.index === destination.index)
    )
      return;
    const status = destination.droppableId;
    const all = groups[status].filter((t) => t.id !== draggableId),
      shown = visible[status].filter((t) => t.id !== draggableId);
    const anchor = shown[destination.index];
    const order = anchor
      ? all.findIndex((t) => t.id === anchor.id)
      : shown.length
        ? all.findIndex((t) => t.id === shown.at(-1).id) + 1
        : all.length;
    try {
      await dispatch(moveTask(workspace.id, draggableId, status, order));
      notify("Task moved");
    } catch (e) {
      notify(errorMessage(e), true);
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <div className="section-mark">
            <LayoutGrid size={17} /> Board view
          </div>
          <h1>Task board</h1>
        </div>
        <button className="primary" onClick={() => edit({ status: "Pending" })}>
          <Plus size={17} /> New task
        </button>
      </div>
      <div className="board-tools">
        <span className="board-tab">
          <ListTodo size={17} /> All tasks{" "}
          <b>{Object.keys(state.tasks).length}</b>
        </span>
        <div className="filters">
          <label className="search">
            <Search size={15} />
            <input
              aria-label="Search tasks"
              placeholder="Search tasks…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label className="filter">
            <SlidersHorizontal size={15} />
            <select
              aria-label="Priority filter"
              value={priority}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="All">All priorities</option>
              {["High", "Medium", "Low"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {state.status !== "connected" && (
        <p role="status" className="connection">
          {state.status === "connecting"
            ? "Loading tasks…"
            : "Reconnecting to the workspace…"}
        </p>
      )}
      <DragDropContext onDragEnd={drop}>
        <div className="kanban">
          {statuses.map((status) => {
            const Icon = icons[status];
            return (
              <section className={"column " + status} key={status}>
                <header>
                  <Icon size={17} />
                  <h2>{labels[status]}</h2>
                  <small>{visible[status].length}</small>
                  <button
                    className="icon"
                    aria-label={"Add task to " + labels[status]}
                    onClick={() => edit({ status })}
                  >
                    <Plus size={17} />
                  </button>
                </header>
                <Droppable droppableId={status}>
                  {(provided, snapshot) => (
                    <div
                      className={
                        "drop-zone " + (snapshot.isDraggingOver ? "over" : "")
                      }
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                    >
                      {visible[status].map((task, i) => (
                        <Draggable
                          key={task.id}
                          draggableId={task.id}
                          index={i}
                          isDragDisabled={
                            !!state.move || state.status !== "connected"
                          }
                        >
                          {(d, drag) => {
                            const assignee = members.find(
                              (m) => m.userId === task.assigneeId,
                            )?.user.email;
                            const overdue =
                              task.dueDate &&
                              status !== "Done" &&
                              Date.parse(task.dueDate) < Date.now();
                            return (
                              <article
                                className={
                                  "task-card " +
                                  (drag.isDragging ? "dragging" : "")
                                }
                                ref={d.innerRef}
                                {...d.draggableProps}
                              >
                                <div className="card-top">
                                  <span className={"badge " + task.priority}>
                                    <Flag size={11} />
                                    {task.priority}
                                  </span>
                                  <span
                                    {...d.dragHandleProps}
                                    className="grip"
                                    aria-label={"Drag " + task.title}
                                  >
                                    <GripVertical size={17} />
                                  </span>
                                </div>
                                <button
                                  className="card-title"
                                  onClick={() => edit({ id: task.id, status })}
                                >
                                  {task.title}
                                </button>
                                <footer>
                                  {task.dueDate && (
                                    <span className={overdue ? "late" : ""}>
                                      <CalendarDays size={13} />
                                      {overdue ? "Overdue · " : ""}
                                      {new Date(
                                        task.dueDate,
                                      ).toLocaleDateString(undefined, {
                                        month: "short",
                                        day: "numeric",
                                        timeZone: "UTC",
                                      })}
                                    </span>
                                  )}
                                  {assignee && (
                                    <span
                                      className="avatar"
                                      aria-label={"Assigned to " + assignee}
                                      title={assignee}
                                    >
                                      {assignee.slice(0, 2).toUpperCase()}
                                    </span>
                                  )}
                                </footer>
                              </article>
                            );
                          }}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                      {!visible[status].length && (
                        <div className="column-empty">
                          {query || priority !== "All"
                            ? "No matching tasks"
                            : "No tasks yet"}
                        </div>
                      )}
                    </div>
                  )}
                </Droppable>
                <button className="column-add" onClick={() => edit({ status })}>
                  <Plus size={15} /> Add task
                </button>
              </section>
            );
          })}
        </div>
      </DragDropContext>
      {editing && (
        <TaskModal
          workspaceId={workspace.id}
          taskId={editing.id}
          initialStatus={editing.status}
          members={members}
          onClose={() => edit(null)}
        />
      )}
    </>
  );
}
