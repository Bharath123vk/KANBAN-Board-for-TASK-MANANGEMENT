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
import { access } from "../access/state";
const colors = [
  "#6658d9",
  "#239183",
  "#d98736",
  "#4479bc",
  "#b75d8c",
  "#34724e",
];
export default function Analytics({ workspaceId }) {
  const { currentData: data, isError, refetch } = access.useAnalyticsQuery(workspaceId, {
    refetchOnMountOrArgChange: true,
    pollingInterval: 60000,
  });
  if (isError) return <section><h1>Analytics</h1><p role="alert">Workspace analytics could not be loaded.</p><button onClick={refetch}>Try again</button></section>;
  if (!data) return <section><h1>Analytics</h1><p role="status">Loading workspace analytics…</p></section>;
  const { tasksCompletedOverTime: line, tasksByAssignee: pie } = data;
  const percentage = data.completionPercentage.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return (
    <>
      <h1>Analytics</h1>
      <div className="metrics">
        {Object.entries({
          "Total tasks": data.totalTasks,
          Completed: data.completedTasks,
          Pending: data.pendingTasks,
          "In progress": data.inProgressTasks,
          Overdue: data.overdueTasks,
        }).map(([label, count]) => (
          <div key={label}><span>{label}</span><strong>{count}</strong></div>
        ))}
        <div>
          <span>Overall completion</span>
          <strong>{percentage}%</strong>
          <progress aria-label="Overall completion" max={100} value={data.completionPercentage} />
        </div>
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
