import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { db } from '../src/db/client.js';
import { workspaceAnalytics } from '../src/services/analytics.js';
import { env } from '../src/config/env.js';

test('task HTTP API against PostgreSQL', async t => {
  const domain = randomUUID() + '.example.test';
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await db.workspace.deleteMany({ where: { owner: { email: { endsWith: '@' + domain } } } });
    await db.user.deleteMany({ where: { email: { endsWith: '@' + domain } } });
    await db.$disconnect();
  });
  const [owner, member, outsider] = await Promise.all(['owner','member','outsider'].map(async name => {
    const user = await db.user.create({ data: { email: name + '@' + domain, passwordHash: 'test-fixture' } });
    return { id: user.id, token: jwt.sign({}, env.JWT_SECRET, { subject: user.id, expiresIn: '5m' }) };
  }));
  async function request(method, path, body, expected = 200, actor = member) {
    const headers = { 'content-type': 'application/json' };
    if (actor) headers.authorization = 'Bearer ' + actor.token;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const text = await response.text();
    assert.equal(response.status, expected, method + ' ' + path + ' ' + text);
    return text ? JSON.parse(text) : undefined;
  }
  async function board() {
    const row = await db.workspace.create({ data: { name: 'Task tests', ownerId: owner.id, members: { create: [
      { userId: owner.id, role:'Admin' }, { userId: member.id }
    ] } } });
    const path = '/workspaces/' + row.id + '/tasks';
    return { id: row.id, path, create: input => request('POST', path, input, 201), list: () => request('GET', path) };
  }
  const update = (task, body) => request('PUT', '/tasks/' + task.id, body);
  const remove = task => request('DELETE', '/tasks/' + task.id, undefined, 204);
  function assertDense(rows) {
    for (const status of ['Pending','Processing','Done']) {
      const column = rows.filter(row => row.status === status);
      assert.deepEqual(column.map(row => row.order), column.map((_, index) => index));
    }
  }

  await t.test('analytics requires membership and returns isolated UTC metrics and chart series', async () => {
    const b = await board();
    const foreign = await board();
    await foreign.create({ title: 'Other workspace', status: 'Done' });
    const path = '/workspaces/' + b.id + '/analytics';
    await request('GET', path, undefined, 401, null);
    await request('GET', path, undefined, 403, outsider);
    assert.deepEqual(await request('GET', path, undefined, 200, owner), {
      totalTasks: 0, completedTasks: 0, pendingTasks: 0, inProgressTasks: 0,
      overdueTasks: 0, completionPercentage: 0, tasksCompletedOverTime: [], tasksByAssignee: []
    });
    const past = '2000-01-01T00:00:00Z';
    for (const [order, completedAt] of [
      '2020-01-02T01:30:00+02:00', '2020-01-01T23:59:59Z', '2020-01-02T00:00:00Z'
    ].entries()) {
      await db.task.create({ data: {
        workspaceId: b.id, title: 'Completed', status: 'Done', order,
        assigneeId: member.id, dueDate: past, completedAt
      } });
    }
    const pending = await b.create({ title: 'Late', dueDate: past });
    await b.create({ title: 'Future', status: 'Processing', dueDate: '2100-01-01T00:00:00Z' });
    await b.create({ title: 'No deadline' });
    await b.create({ title: 'Also late', status: 'Processing', dueDate: past });
    const metrics = await request('GET', path);
    assert.deepEqual(metrics, {
      totalTasks: 7, completedTasks: 3, pendingTasks: 2, inProgressTasks: 2,
      overdueTasks: 2, completionPercentage: 300 / 7,
      tasksCompletedOverTime: [{ date: '2020-01-01', completed: 2 }, { date: '2020-01-02', completed: 1 }],
      tasksByAssignee: [{ assigneeId: member.id, name: 'member@' + domain, count: 3 },
        { assigneeId: null, name: 'Unassigned', count: 4 }]
    });
    await db.$transaction(async tx => {
      await tx.$executeRaw`UPDATE "Task" SET "dueDate" = date_trunc('milliseconds', CURRENT_TIMESTAMP) WHERE id = ${pending.id}::uuid`;
      assert.equal((await workspaceAnalytics(tx, b)).overdueTasks, 1);
    });
    const [done] = (await b.list()).filter(task => task.status === 'Done');
    await update(done, { status: 'Pending' });
    assert.equal((await request('GET', path)).tasksCompletedOverTime[0].completed, 1);
    const recompleted = await update(done, { status: 'Done' });
    assert.deepEqual((await request('GET', path)).tasksCompletedOverTime.at(-1),
      { date: recompleted.completedAt.slice(0, 10), completed: 1 });
  });

  await t.test('CRUD, rich text, assignees, completion transitions, subtasks and authored comments', async () => {
    const b = await board();
    assert.deepEqual(await b.list(), []);
    const task = await b.create({ title:'  Task  ', priority:'High', assigneeId:owner.id, dueDate:'2026-12-05T01:00:00+01:00',
      description:'<p><strong>keep</strong><script>alert(1)</script><a href="javascript:alert(2)">link</a></p>' });
    assert.equal(task.description,'<p><strong>keep</strong><a>link</a></p>');
    assert.equal(task.title,'Task');
    assert.equal(task.priority,'High');
    assert.equal(task.assigneeId,owner.id);
    assert.equal(task.dueDate,'2026-12-05T00:00:00.000Z');
    assert.equal(task.status,'Pending');
    assert.equal(task.completedAt,null);
    const path = '/tasks/' + task.id;
    const done = await update(task,{status:'Done', dueDate:null, assigneeId:null});
    assert.ok(Date.parse(done.completedAt));
    assert.equal(done.dueDate,null);
    assert.equal(done.assigneeId,null);
    assert.equal((await update(task,{title:'Edited',priority:'Low'})).completedAt,done.completedAt);
    assert.equal((await update(task,{status:'Processing'})).completedAt,null);
    const child = await request('POST',path+'/subtasks',{title:'Checklist'},201);
    const childPath = '/subtasks/'+child.id;
    assert.equal(child.isCompleted,false);
    assert.equal((await request('PUT',childPath,{isCompleted:true,title:'Updated'})).isCompleted,true);
    assert.equal((await request('PUT',childPath,{isCompleted:false})).isCompleted,false);
    const comment = await request('POST',path+'/comments',{content:'Discussion'},201,owner);
    assert.equal(comment.userId,owner.id);
    assert.equal(comment.user.id,owner.id);
    assert.equal(comment.user.passwordHash,undefined);
    assert.ok(Date.parse(comment.createdAt));
    const detail = await request('GET',path);
    assert.deepEqual(detail.comments,await request('GET',path+'/comments'));
    assert.deepEqual(detail.comments,[comment]);
    assert.equal(detail.subtasks[0].title,'Updated');
    await request('DELETE',childPath,undefined,204);
    const cascade = await request('POST',path+'/subtasks',{title:'Cascade'},201);
    await remove(task);
    await request('GET',path,undefined,404);
    await request('PUT','/subtasks/'+cascade.id,{isCompleted:true},404);
    assert.equal(await db.comment.count({where:{taskId:task.id}}),0);
  });

  await t.test('all ten endpoints require authentication and current membership', async () => {
    const b = await board();
    const task = await b.create({title:'Private'});
    const path = '/tasks/'+task.id;
    const child = await request('POST',path+'/subtasks',{title:'Child'},201);
    const routes = [
      ['GET',b.path],['POST',b.path,{title:'x'}],['GET',path],['PUT',path,{title:'x'}],['DELETE',path],
      ['POST',path+'/subtasks',{title:'x'}],['PUT','/subtasks/'+child.id,{isCompleted:true}],
      ['DELETE','/subtasks/'+child.id],['POST',path+'/comments',{content:'x'}],['GET',path+'/comments']
    ];
    for (const [method,url,body] of routes) {
      await request(method,url,body,401,null);
      await request(method,url,body,403,outsider);
    }
    assert.equal((await request('GET',path)).title,'Private');
  });

  await t.test('invalid details, forged fields and out-of-range indices leave the board intact', async () => {
    const b = await board();
    const task = await b.create({title:'Stable'});
    const path = '/tasks/'+task.id;
    for (const value of [{}, {title:'  '},{priority:'urgent'},{status:'Completed'},{order:1},{order:-1},{order:0.5},
      {order:'0'},{dueDate:'2026-02-30'},{assigneeId:outsider.id},{assigneeId:'invalid'},
      {workspaceId:randomUUID()},{completedAt:new Date().toISOString()},{status:'Done',order:1}]) {
      await request('PUT',path,value,400);
    }
    await request('POST',b.path,{title:'Overflow',order:2},400);
    await request('POST',b.path,{title:'Foreign',assigneeId:outsider.id},400);
    await request('POST',path+'/subtasks',{title:'x',isCompleted:'true'},400);
    await request('POST',path+'/comments',{content:'  '},400);
    await request('POST',path+'/comments',{content:'x',userId:owner.id},400);
    await request('GET','/tasks/bad-id',undefined,400);
    assert.deepEqual(await b.list(),[task]);
  });

  await t.test('zero-based insertion, movement, append, deletion and persisted column order', async () => {
    const b = await board();
    const a = await b.create({title:'A'});
    const c = await b.create({title:'C'});
    const middle = await b.create({title:'B',order:1});
    const done = await b.create({title:'D',status:'Done'});
    assert.ok(Date.parse(done.completedAt));
    const titles = async () => { const rows = await b.list(); assertDense(rows); return rows.map(row => row.title); };
    assert.deepEqual(await titles(),['A','B','C','D']);
    await update(c,{order:0});
    assert.deepEqual(await titles(),['C','A','B','D']);
    await update(c,{order:2});
    await update(middle,{status:'Done',order:0});
    assert.deepEqual(await titles(),['A','C','B','D']);
    await update(a,{status:'Done'});
    assert.deepEqual(await titles(),['C','B','D','A']);
    await remove(done);
    assert.deepEqual(await titles(),['C','B','A']);
    const stored = await db.task.findMany({where:{workspaceId:b.id},orderBy:[{status:'asc'},{order:'asc'}]});
    assertDense(stored);
    assert.deepEqual(stored.map(row=>row.id),[c.id,middle.id,a.id]);
  });

  await t.test('concurrent inserts, opposite moves, repeated moves of one task and deletes', async () => {
    const b = await board();
    const initial = await Promise.all(Array.from({length:12},(_,i)=>b.create({
      title:'Concurrent '+i,status:i%2?'Processing':'Pending',order:0
    })));
    assertDense(await b.list());
    const writes = [
      update(initial[0],{status:'Processing',order:0}), update(initial[1],{status:'Pending',order:0}),
      update(initial[2],{status:'Processing',order:0}), update(initial[2],{status:'Done',order:0}),
      remove(initial[4]), remove(initial[5]), b.create({title:'Added',order:0})
    ];
    const results = await Promise.all(writes);
    const persisted = await b.list();
    assertDense(persisted);
    assert.deepEqual(persisted.map(row=>row.id).sort(),initial.filter((_,i)=>i!==4 && i!==5).map(row=>row.id).concat(results[6].id).sort());
    assert.equal(persisted.find(row=>row.id===initial[0].id).status,'Processing');
    assert.equal(persisted.find(row=>row.id===initial[1].id).status,'Pending');
    for (const task of persisted) assert.equal(task.completedAt !== null,task.status==='Done');
  });
});
