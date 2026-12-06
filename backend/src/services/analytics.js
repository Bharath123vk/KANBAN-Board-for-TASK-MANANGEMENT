export async function workspaceAnalytics(tx, { id }) {
  const [totals] = await tx.$queryRaw`
    SELECT count(*)::int AS "totalTasks",
           (count(*) FILTER (WHERE status = 'Pending'))::int AS "pendingTasks",
           (count(*) FILTER (WHERE status = 'Processing'))::int AS "inProgressTasks",
           (count(*) FILTER (WHERE status = 'Done'))::int AS "completedTasks",
           (count(*) FILTER (WHERE status <> 'Done' AND "dueDate" < date_trunc('milliseconds', CURRENT_TIMESTAMP)))::int AS "overdueTasks"
    FROM "Task" WHERE "workspaceId" = ${id}::uuid
  `;
  const tasksCompletedOverTime = await tx.$queryRaw`
    SELECT to_char("completedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, count(*)::int AS completed
    FROM "Task"
    WHERE "workspaceId" = ${id}::uuid AND status = 'Done' AND "completedAt" IS NOT NULL
    GROUP BY 1 ORDER BY 1
  `;
  const tasksByAssignee = await tx.$queryRaw`
    SELECT t."assigneeId", coalesce(u.email, 'Unassigned') AS name, count(*)::int AS count
    FROM "Task" t LEFT JOIN "User" u ON u.id = t."assigneeId"
    WHERE t."workspaceId" = ${id}::uuid
    GROUP BY t."assigneeId", u.email ORDER BY u.email NULLS LAST
  `;
  return {
    ...totals,
    completionPercentage: totals.totalTasks ? 100 * totals.completedTasks / totals.totalTasks : 0,
    tasksCompletedOverTime,
    tasksByAssignee
  };
}
