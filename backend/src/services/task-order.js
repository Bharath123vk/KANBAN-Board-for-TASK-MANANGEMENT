import { ApiError } from '../middleware/errors.js';

export function columnSize(tx, workspaceId, status) {
  return tx.task.count({ where: { workspaceId, status } });
}

export function position(index, last) {
  if (index > last) throw new ApiError(400, 'INVALID_ORDER', 'Position is outside the destination column');
  return index;
}

// PostgreSQL checks unique keys per row. Stage only the affected interval above
// the column (including its parked moving task) before assigning final positions.
export async function shift(tx, workspaceId, status, first, last, delta, size) {
  if (first > last) return;
  const offset = size + 1;
  if (last + offset > 2147483647) throw new ApiError(409, 'COLUMN_FULL', 'Column is too large to reorder');
  const moveRange = (low, high, increment) => tx.task.updateMany({
    where: { workspaceId, status, order: { gte: low, lte: high } },
    data: { order: { increment } }
  });
  await moveRange(first, last, offset);
  await moveRange(first + offset, last + offset, delta - offset);
}

export async function move(tx, task, status, requested) {
  const { workspaceId, order: old } = task;
  const sameColumn = status === task.status;
  if (sameColumn && (requested === undefined || requested === old)) return old;
  const sourceSize = await columnSize(tx, workspaceId, task.status);
  const last = sameColumn ? sourceSize - 1 : await columnSize(tx, workspaceId, status);
  const next = position(requested ?? last, last);
  await tx.task.update({ where: { id: task.id }, data: { order: sourceSize } });
  if (!sameColumn) {
    await shift(tx, workspaceId, task.status, old + 1, sourceSize - 1, -1, sourceSize);
    await shift(tx, workspaceId, status, next, last - 1, 1, last);
  } else if (next < old) {
    await shift(tx, workspaceId, status, next, old - 1, 1, sourceSize);
  } else {
    await shift(tx, workspaceId, status, old + 1, next, -1, sourceSize);
  }
  return next;
}
