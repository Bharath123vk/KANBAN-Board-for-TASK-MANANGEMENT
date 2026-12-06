import { ApiError } from '../middleware/errors.js';
import { publicUser } from './auth.js';
import { columnSize, position, shift, move } from './task-order.js';

const comments = { include: { user: { select: publicUser } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] };
export const missing = () => new ApiError(404, 'NOT_FOUND', 'Resource not found');

async function checkAssignee(tx, workspaceId, userId) {
  if (!userId) return;
  const member = await tx.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId, userId } }, select: { id: true } });
  if (!member) throw new ApiError(400, 'INVALID_ASSIGNEE', 'Assignee must belong to this workspace');
}

export function listTasks(tx, scope) {
  return tx.task.findMany({ where: { workspaceId: scope.id }, orderBy: [{ status: 'asc' }, { order: 'asc' }] });
}
export async function createTask(tx, scope, input) {
  await checkAssignee(tx, scope.id, input.assigneeId);
  const status = input.status ?? 'Pending';
  const size = await columnSize(tx, scope.id, status);
  const order = position(input.order ?? size, size);
  await shift(tx, scope.id, status, order, size - 1, 1, size);
  return tx.task.create({ data: { ...input, workspaceId: scope.id, order, status, completedAt: status === 'Done' ? new Date() : null } });
}
export async function readTask(tx, scope, _input, id) {
  const task = await tx.task.findFirst({ where: { id, workspaceId: scope.id }, include: { subtasks: { orderBy: { id: 'asc' } }, comments } });
  if (!task) throw missing();
  return task;
}
async function current(tx, scope, id) {
  const task = await tx.task.findFirst({ where: { id, workspaceId: scope.id } });
  if (!task) throw missing();
  return task;
}
export async function updateTask(tx, scope, input, id) {
  const task = await current(tx, scope, id);
  await checkAssignee(tx, scope.id, input.assigneeId);
  const status = input.status ?? task.status;
  const order = await move(tx, task, status, input.order);
  const completedAt = status === 'Done' ? task.completedAt ?? new Date() : null;
  return tx.task.update({ where: { id }, data: { ...input, order, status, completedAt } });
}
export async function deleteTask(tx, scope, _input, id) {
  const task = await current(tx, scope, id);
  const size = await columnSize(tx, scope.id, task.status);
  await tx.task.delete({ where: { id } });
  await shift(tx, scope.id, task.status, task.order + 1, size - 1, -1, size);
}
export async function createSubtask(tx, scope, input, taskId) {
  await current(tx, scope, taskId);
  return tx.subtask.create({ data: { ...input, taskId } });
}
export async function updateSubtask(tx, scope, input, id) {
  return tx.subtask.update({ where: { id, task: { workspaceId: scope.id } }, data: input });
}
export async function deleteSubtask(tx, scope, _input, id) {
  await tx.subtask.delete({ where: { id, task: { workspaceId: scope.id } } });
}
export async function createComment(tx, scope, input, taskId) {
  await current(tx, scope, taskId);
  return tx.comment.create({ data: { ...input, taskId, userId: scope.user.id }, include: comments.include });
}
export async function listComments(tx, scope, _input, taskId) {
  await current(tx, scope, taskId);
  return tx.comment.findMany({ where: { taskId }, ...comments });
}
