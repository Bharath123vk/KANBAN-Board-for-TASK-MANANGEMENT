import { withWorkspace } from '../services/workspaces.js';
import { missing } from '../services/tasks.js';

import { eventContext, taskEvent } from '../services/task-events.js';
import { serialize } from '../sockets/workspaces.js';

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
    const collaboration = req.app.locals.collaboration;
    const execute = () => withWorkspace(db, workspaceId, req.user, false, async (tx, scope) => {
      const context = collaboration && !read ? await eventContext(tx, scope, resource, req.method, id) : null;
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
      const event = context ? await taskEvent(tx, scope, context, data, workspace.revision) : null;
      return { data, revision: workspace.revision, event };
    });
    const result = read ? await execute() : await serialize(collaboration, workspaceId, async () => {
      const committed = await execute();
      if (committed.event) collaboration.publish(committed.event.name, committed.event.payload);
      return committed;
    });
    res.set('X-Workspace-Revision', String(result.revision));
    if (status === 204) return res.status(status).end();
    res.status(status).json(result.data);
  };
}
