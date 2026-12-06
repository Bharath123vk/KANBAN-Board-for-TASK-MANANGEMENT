import { withWorkspace } from '../services/workspaces.js';
import { missing } from '../services/tasks.js';

async function workspaceFor(db, resource, id) {
  if (resource === 'workspace') return id;
  if (resource === 'task') {
    const task = await db.task.findUnique({ where: { id }, select: { workspaceId: true } });
    if (!task) throw missing();
    return task.workspaceId;
  }
  const child = await db.subtask.findUnique({ where: { id }, select: { task: { select: { workspaceId: true } } } });
  if (!child) throw missing();
  return child.task.workspaceId;
}

export function taskController(db, resource, operation, status = 200) {
  return async (req, res) => {
    const id = req.params.id;
    const workspaceId = await workspaceFor(db, resource, id);
    const read = req.method === 'GET' || req.method === 'HEAD';
    const result = await withWorkspace(db, workspaceId, req.user, false, async (tx, scope) => {
      let data;
      try {
        data = await operation(tx, scope, req.input, id);
      } catch (error) {
        if (error.code === 'P2025') throw missing();
        throw error;
      }
      const where = { id: workspaceId };
      const select = { revision: true };
      const workspace = read
        ? await tx.workspace.findUniqueOrThrow({ where, select })
        : await tx.workspace.update({ where, select, data: { revision: { increment: 1 } } });
      return { data, revision: workspace.revision };
    });
    res.set('X-Workspace-Revision', String(result.revision));
    if (status === 204) return res.status(status).end();
    res.status(status).json(result.data);
  };
}
