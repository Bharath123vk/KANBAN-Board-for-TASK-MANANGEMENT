import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import { db } from '../src/db/client.js';
import { env } from '../src/config/env.js';
import { createHttpServer } from '../src/http-server.js';

function next(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, done); reject(new Error('Timed out waiting for ' + event)); }, 5000);
    function done(value) { clearTimeout(timer); resolve(value); }
    socket.once(event, done);
  });
}
const subscription = (socket, workspaceId, event = 'join_workspace') => socket.timeout(5000).emitWithAck(event, { workspaceId });

test('committed workspace changes across authenticated Socket.io clients', async t => {
  const { http, io } = createHttpServer();
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const url = 'http://127.0.0.1:' + http.address().port;
  const clients = [];
  const suffix = '@' + randomUUID() + '.example.test';
  t.after(async () => {
    clients.forEach(socket => socket.disconnect());
    await new Promise(resolve => io.close(resolve));
    await db.workspace.deleteMany({ where: { owner: { email: { endsWith:suffix } } } });
    await db.user.deleteMany({ where: { email: { endsWith:suffix } } });
    await db.$disconnect();
  });
  const sign = (sub, expiresIn = '5m') => jwt.sign({}, env.JWT_SECRET, { subject:sub, expiresIn });
  const [owner, member, outside] = await Promise.all(['owner','member','outside'].map(name =>
    db.user.create({ data:{ email:name+suffix, passwordHash:'fixture' } })));
  async function board(user, additional = []) {
    return db.workspace.create({ data:{ name:'Realtime', ownerId:user.id, members:{ create:[
      {userId:user.id,role:'Admin'}, ...additional.map(userId=>({userId}))
    ] } } });
  }
  const w = await board(owner,[member.id]);
  const other = await board(outside);
  const token = sign(owner.id);
  async function client(token, expected = 'connect') {
    const socket = connect(url, { transports:['websocket'],auth:{ token },autoConnect:false,forceNew:true,reconnection:false });
    clients.push(socket);
    const waiting = next(socket,expected);
    socket.connect();
    const result = await waiting;
    if (expected === 'connect_error') assert.equal(result.data.status,401);
    return socket;
  }
  async function request(method,path,body,status = 200) {
    const response = await fetch(url+'/api'+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
    const text = await response.text();
    assert.equal(response.status,status,text);
    return text ? JSON.parse(text) : null;
  }
  const a = await client(token);
  const b = await client(sign(member.id));
  const c = await client(sign(outside.id));
  const events = ['task_created','task_updated','task_deleted'];
  const logs = new Map([a,b,c].map(socket => {
    const log = [];
    events.forEach(name=>socket.on(name, data=>log.push({name,data})));
    return [socket,log];
  }));
  await t.test('handshake and subscription authorization', async () => {
    await client(undefined,'connect_error');
    await client(sign(owner.id,-1),'connect_error');
    await client('invalid','connect_error');
    assert.equal((await subscription(c,w.id)).status,403);
    assert.equal((await subscription(a,'bad')).status,400);
    assert.equal((await subscription(c,other.id)).ok,true);
    for (const socket of [a,b]) assert.equal((await subscription(socket,w.id)).ok,true);
  });
  const path = '/workspaces/'+w.id+'/tasks';
  let first, second, third;
  async function delivered(name, write) {
    const [one,two,response] = await Promise.all([next(a,name),next(b,name),write()]);
    assert.deepEqual(one,two);
    assert.equal(one.workspaceId,w.id);
    return { event:one,response };
  }
  await t.test('created, moved and deleted tasks include the committed peer positions', async () => {
    first = (await delivered('task_created',()=>request('POST',path,{title:'A'},201))).response;
    second = (await delivered('task_created',()=>request('POST',path,{title:'B'},201))).response;
    const inserted = await delivered('task_created',()=>request('POST',path,{title:'C',order:0},201));
    third = inserted.response;
    assert.deepEqual(inserted.event.changedPositions.map(p=>[p.id,p.order]),[[first.id,1],[second.id,2]]);
    const moved = await delivered('task_updated',()=>request('PUT','/tasks/'+second.id,{order:0}));
    assert.deepEqual(moved.event.changedPositions.map(p=>[p.id,p.order]),[[third.id,1],[first.id,2]]);
    const cross = await delivered('task_updated',()=>request('PUT','/tasks/'+third.id,{status:'Processing',order:0}));
    assert.deepEqual(cross.event.changedPositions,[{id:first.id,status:'Pending',order:1}]);
    const crossing = await delivered('task_updated',()=>request('PUT','/tasks/'+second.id,{status:'Processing',order:0}));
    assert.deepEqual(crossing.event.changedPositions,[{id:first.id,status:'Pending',order:0},{id:third.id,status:'Processing',order:1}]);
    const removed = await delivered('task_deleted',()=>request('DELETE','/tasks/'+second.id,undefined,204));
    assert.deepEqual(removed.event.changedPositions,[{id:third.id,status:'Processing',order:0}]);
    assert.equal(await db.task.findUnique({where:{id:second.id}}),null);
    assert.deepEqual(logs.get(a).map(e=>e.data.revision),[1,2,3,4,5,6,7]);
  });
  await t.test('checklist and discussion changes publish current parent detail', async () => {
    const task = '/tasks/'+first.id;
    const child = await delivered('task_updated',()=>request('POST',task+'/subtasks',{title:'Item'},201));
    assert.equal(child.event.subtasks[0].id,child.response.id);
    const changed = await delivered('task_updated',()=>request('PUT','/subtasks/'+child.response.id,{isCompleted:true}));
    assert.equal(changed.event.subtasks[0].isCompleted,true);
    const removed = await delivered('task_updated',()=>request('DELETE','/subtasks/'+child.response.id,undefined,204));
    assert.deepEqual(removed.event.subtasks,[]);
    const comment = await delivered('task_updated',()=>request('POST',task+'/comments',{content:'A comment'},201));
    assert.equal(comment.event.comments[0].user.id,owner.id);
    assert.equal(comment.event.id,first.id);
  });
  await t.test('rejected writes are silent, leaving and reconnecting require a new subscription', async () => {
    const count = logs.get(a).length;
    await request('PUT','/tasks/'+first.id,{order:999},400);
    await subscription(a,w.id); // Ack follows earlier packets on this connection.
    assert.equal(logs.get(a).length,count);
    assert.equal((await subscription(b,w.id,'leave_workspace')).ok,true);
    const before = logs.get(b).length;
    await request('PUT','/tasks/'+first.id,{title:'While away'});
    b.disconnect();
    const connected = next(b,'connect');
    b.connect();
    await connected;
    await request('PUT','/tasks/'+first.id,{title:'Still away'});
    await subscription(b,w.id);
    assert.equal(logs.get(b).length,before);
    const snapshot = await request('GET',path);
    assert.equal(snapshot.find(task=>task.id===first.id).title,'Still away');
    await delivered('task_updated',()=>request('PUT','/tasks/'+first.id,{title:'Back online'}));
  });
  await t.test('revocation evicts all subscriptions and room isolation holds', async () => {
    const secondDevice = await client(sign(member.id));
    await subscription(secondDevice,w.id);
    await Promise.all([next(secondDevice,'workspace_removed'),next(b,'workspace_removed'),
      request('DELETE','/workspaces/'+w.id+'/members/'+member.id,undefined,204)]);
    const before = logs.get(b).length;
    await request('PUT','/tasks/'+first.id,{title:'Private change'});
    assert.equal((await subscription(b,w.id)).status,403);
    assert.equal(logs.get(b).length,before);
    await subscription(c,other.id);
    assert.deepEqual(logs.get(c),[]);
  });
  await t.test('an active connection ends at JWT expiry', async () => {
    const socket = await client(sign(owner.id,2));
    const disconnected = next(socket,'disconnect');
    assert.equal((await subscription(socket,w.id)).ok,true);
    assert.equal(await disconnected,'io server disconnect');
  });
});
