import { readTask, missing } from './tasks.js';

// Capture the parent before deleting a checklist item, and the source position
// before moving/deleting a task. All reads use the mutation's transaction.
export async function eventContext(tx, scope, resource, method, id) {
  if (resource === 'subtask') {
    const child = await tx.subtask.findFirst({ where: { id, task: { workspaceId: scope.id } }, select: { taskId: true } });
    if (!child) throw missing();
    return { parent: child.taskId };
  }
  if (resource === 'task' && method === 'POST') return { parent: id };
  if (resource === 'workspace') return {};
  const old = await tx.task.findFirst({ where: { id, workspaceId: scope.id }, select: { id: true, order: true, status: true } });
  if (!old) throw missing();
  return { old };
}

export async function taskEvent(tx, scope, context, data, revision) {
  const workspaceId = scope.id.toLowerCase();
  if (context.parent) {
    const task = await readTask(tx, scope, undefined, context.parent);
    return { name: 'task_updated', payload: { ...task, revision, changedPositions: [] } };
  }
  const { old } = context;
  const ranges = [];
  if (old && data && old.status === data.status) {
    if (old.order !== data.order) ranges.push({
      status: old.status, order: { gte: Math.min(old.order, data.order), lte: Math.max(old.order, data.order) }
    });
  } else {
    if (old) ranges.push({ status: old.status, order: { gte: old.order } });
    if (data) ranges.push({ status: data.status, order: { gt: data.order } });
  }
  const id = data?.id ?? old.id;
  const changedPositions = ranges.length ? await tx.task.findMany({
    where: { workspaceId, id: { not: id }, OR: ranges },
    select: { id: true, status: true, order: true }, orderBy: [{ status: 'asc' }, { order: 'asc' }]
  }) : [];
  const name = old ? (data ? 'task_updated' : 'task_deleted') : 'task_created';
  return { name, payload: { ...data, id, workspaceId, revision, changedPositions } };
}
