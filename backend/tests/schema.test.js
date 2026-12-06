import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../src/db/client.js';

// Each rejected insert rolls back its complete transaction, including the fixtures.
test('database enforces board and invitation invariants', async t => {
  const cases = [
    ['duplicate position', { code: 'P2002' }, (tx, task) => tx.task.create({ data: task })],
    ['negative position', /Task_order_nonnegative/, (tx, task) => tx.task.create({ data: { ...task, order: -1 } })],
    ['missing completion time', /Task_completion_consistent/, (tx, task) => tx.task.create({ data: { ...task, order: 1, status: 'Done' } })],
    ['duplicate pending invitation', { code: 'P2002' }, async (tx, task, user) => {
      const data = { workspaceId: task.workspaceId, invitedBy: user.id, email: 'recipient@example.test', expiresAt: new Date(Date.now() + 60000) };
      await tx.workspaceInvitation.create({ data });
      await tx.workspaceInvitation.create({ data: { ...data, email: data.email.toUpperCase() } });
    }]
  ];
  try {
    for (const [name, expectedError, violate] of cases) {
      await t.test(name, async () => {
        await assert.rejects(db.$transaction(async tx => {
          const user = await tx.user.create({ data: { email: randomUUID() + '@example.test', passwordHash: 'unused-test-fixture' } });
          const workspace = await tx.workspace.create({ data: { name: 'Constraint test', ownerId: user.id } });
          const task = { workspaceId: workspace.id, title: 'Task', order: 0 };
          await tx.task.create({ data: task });
          await violate(tx, task, user);
          throw new Error('Expected constraint violation');
        }), expectedError);
      });
    }
  } finally {
    await db.$disconnect();
  }
});
