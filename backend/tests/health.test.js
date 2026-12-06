import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { db } from '../src/db/client.js';

async function requestHealth(database) {
  const server = createApp(database).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    return [response.status, await response.json()];
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('public health endpoint checks PostgreSQL', async () => {
  try {
    assert.deepEqual(await requestHealth(db), [200, { status: 'ok' }]);
  } finally {
    await db.$disconnect();
  }
});

test('unavailable database returns 503 without internal details', async () => {
  const unavailable = { $queryRaw: async () => { throw new Error('private database detail'); } };
  assert.deepEqual(await requestHealth(unavailable), [503, { status: 'unavailable' }]);
});
