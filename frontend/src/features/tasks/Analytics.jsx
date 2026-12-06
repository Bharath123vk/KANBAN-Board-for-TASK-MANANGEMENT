import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useSelector } from "react-redux";
const colors = [
  "#6658d9",
  "#239183",
  "#d98736",
  "#4479bc",
  "#b75d8c",
  "#34724e",
];
export default function Analytics({ members }) {
  const { tasks, status } = useSelector((s) => s.liveTasks);
  const list = Object.values(tasks),
    done = list.filter((t) => t.status === "Done");
  const days = {},
    counts = new Map();
  for (const t of done) {
    const day = t.completedAt.slice(0, 10);
    days[day] = (days[day] || 0) + 1;
  }
  for (const t of list) {
    counts.set(t.assigneeId, (counts.get(t.assigneeId) || 0) + 1);
  }
  const line = Object.keys(days)
    .sort()
    .map((date) => ({ date, completed: days[date] }));
  const pie = Array.from(counts, ([id, count]) => ({
    name:
      members.find((m) => m.userId === id)?.user.email ||
      (id ? "Workspace member" : "Unassigned"),
    count,
  }));
  return (
    <>
      <h1>Analytics</h1>
      {status !== "connected" && <p role="status">Syncing workspace data…</p>}
      <div className="metrics">
        {Object.entries({
          "Total tasks": list.length,
          Completed: done.length,
          Pending: list.filter((t) => t.status === "Pending").length,
          "In progress": list.filter((t) => t.status === "Processing").length,
          Completion:
            (list.length ? Math.round((100 * done.length) / list.length) : 0) +
            "%",
          Overdue: list.filter(
            (t) =>
              t.dueDate &&
              t.status !== "Done" &&
              Date.parse(t.dueDate) < Date.now(),
          ).length,
        }).map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="charts">
        <section>
          <h2>Completions over time</h2>
          {line.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={line}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line dataKey="completed" stroke={colors[0]} strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p>No completed tasks yet.</p>
          )}
        </section>
        <section>
          <h2>Tasks by assignee</h2>
          {pie.length ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={pie}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={75}
                  >
                    {pie.map((p, i) => (
                      <Cell key={p.name} fill={colors[i % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <ul>
                {pie.map((p, i) => (
                  <li key={p.name}>
                    <i style={{ background: colors[i % colors.length] }} />
                    {p.name} · {p.count}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>No assigned or unassigned tasks yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
