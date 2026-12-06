import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { db } from '../src/db/client.js';
import { env } from '../src/config/env.js';

test('authentication and workspace authorization over HTTP and PostgreSQL', async t => {
  const suffix = randomUUID() + '.example.test';
  const password = 'a-strong-test-password';
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await db.workspace.deleteMany({ where: { owner: { email: { endsWith: '@' + suffix } } } });
    await db.user.deleteMany({ where: { email: { endsWith: '@' + suffix } } });
    await db.$disconnect();
  });
  async function request(method, path, token, body, status) {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const text = await response.text();
    assert.equal(response.status, status, method + ' ' + path + ' ' + text.replace(/"token":"[^"]+"/g, '"token":"..."'));
    assert.doesNotMatch(text, /passwordHash|\$2b\$/);
    return text ? JSON.parse(text) : undefined;
  }
  const credentials = name => ({ email: name + '@' + suffix, password });
  const signup = name => request('POST', '/auth/register', null, credentials(name), 201);
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map(signup));
  await t.test('registration, password storage, login and duplicate races', async () => {
    assert.deepEqual(Object.keys(alice.user).sort(), ['email','id','role']);
    assert.equal(alice.user.role, 'Member');
    const row = await db.user.findUnique({ where: { id: alice.user.id } });
    assert.ok(await bcrypt.compare(password, row.passwordHash));
    const session = await request('POST','/auth/login',null,{ ...credentials('alice'), email: ' ' + row.email.toUpperCase() + ' ' },200);
    assert.deepEqual(session.user, alice.user);
    await request('GET','/workspaces',session.token,undefined,200);
    await request('POST','/auth/login',null,{ ...credentials('alice'), password:'wrong' },401);
    await request('POST','/auth/login',null,credentials('missing'),401);
    await request('POST','/auth/register',null,{ ...credentials('alice'), email: row.email.toUpperCase() },409);
    for (const fields of [{ role:'Admin' }, { email:'bad' }, { password:'short' }, { password:'ü'.repeat(37) }]) {
      await request('POST','/auth/register',null,{ ...credentials('invalid'), ...fields },400);
    }
    const races = await Promise.all([1,2].map(() => fetch(base + '/auth/register', {
      method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(credentials('race'))
    })));
    assert.deepEqual(races.map(r => r.status).sort(), [201,409]);
  });
  await t.test('bearer signature, expiry and current identity are required', async () => {
    const issue = (secret, sub, expiresIn) => jwt.sign({}, secret, { subject:sub, expiresIn });
    for (const token of [null, 'malformed', issue('wrong-key', alice.user.id,'1h'), issue(env.JWT_SECRET,alice.user.id,-1), issue(env.JWT_SECRET,randomUUID(),'1h')]) {
      await request('GET','/workspaces',token,undefined,401);
    }
    assert.equal((await fetch(base+'/workspaces',{headers:{authorization:alice.token}})).status,401);
  });
  const w = await request('POST','/workspaces',alice.token,{name:'First'},201);
  const other = await request('POST','/workspaces',carol.token,{name:'Second'},201);
  const path = '/workspaces/' + w.id;
  const otherPath = '/workspaces/' + other.id;
  const invite = (actor, email, status, root = path) => request('POST',root+'/invite',actor.token,{email},status);
  const accept = (actor, id, status) => request('POST','/invitations/'+id+'/accept',actor.token,{},status);
  await t.test('owner membership, workspace isolation and field validation', async () => {
    assert.equal(w.ownerId,alice.user.id);
    assert.equal(w.role,'Admin');
    assert.deepEqual((await request('GET','/workspaces',alice.token,undefined,200)).map(item=>item.id),[w.id]);
    assert.equal((await request('GET',path+'/members',alice.token,undefined,200))[0].role,'Admin');
    await request('GET',otherPath,alice.token,undefined,403);
    await request('GET',path+'/members',carol.token,undefined,403);
    await invite(carol,bob.user.email,403);
    await request('POST','/workspaces',alice.token,{name:'x',ownerId:carol.user.id},400);
    await request('GET','/workspaces?userId='+alice.user.id,bob.token,undefined,400);
    await request('GET','/workspaces/bad',bob.token,undefined,400);
  });
  await t.test('invitation acceptance, expiry, revocation and nested resource scope', async () => {
    const foreign = await invite(carol,bob.user.email,201,otherPath);
    await request('DELETE',path+'/invitations/'+foreign.id,alice.token,undefined,404);
    await request('DELETE',otherPath+'/invitations/'+foreign.id,carol.token,undefined,204);
    await accept(bob,foreign.id,409);
    const stale = await invite(alice,bob.user.email,201);
    await db.workspaceInvitation.update({where:{id:stale.id},data:{expiresAt:new Date(0)}});
    await accept(bob,stale.id,409);
    const pending = await invite(alice,bob.user.email.toUpperCase(),201);
    await invite(alice,bob.user.email,409);
    await invite(alice,credentials('missing').email,404);
    assert.deepEqual((await request('GET',path+'/invitations',alice.token,undefined,200)).map(item=>item.id),[pending.id]);
    await request('GET',path+'/invitations',carol.token,undefined,403);
    await accept(carol,pending.id,403);
    assert.deepEqual(await request('GET','/invitations',carol.token,undefined,200),[]);
    assert.deepEqual((await request('GET','/invitations',bob.token,undefined,200)).map(item=>item.id),[pending.id]);
    const [a,b] = await Promise.all([accept(bob,pending.id,200),accept(bob,pending.id,200)]);
    assert.equal(a.id,b.id);
    assert.equal(a.role,'Member');
    await invite(alice,bob.user.email,409);
  });
  await t.test('membership changes take effect immediately and stay workspace-scoped', async () => {
    const member = path+'/members/'+bob.user.id;
    await request('GET',path,bob.token,undefined,200);
    await invite(bob,carol.user.email,403);
    await request('GET',path+'/invitations',bob.token,undefined,403);
    await request('PATCH',member,bob.token,{role:'Admin'},403);
    await request('DELETE',member,bob.token,undefined,403);
    await request('PATCH',otherPath+'/members/'+bob.user.id,carol.token,{role:'Admin'},404);
    await request('PATCH',member,alice.token,{role:'Admin'},200);
    const issued = await invite(bob,carol.user.email,201);
    await request('DELETE',path+'/invitations/'+issued.id,bob.token,undefined,204);
    await request('PATCH',path+'/members/'+alice.user.id,bob.token,{role:'Member'},409);
    await request('DELETE',path+'/members/'+alice.user.id,bob.token,undefined,409);
    await request('PATCH',member,alice.token,{role:'Member'},200);
    await invite(bob,carol.user.email,403);
    await db.task.create({data:{title:'Assigned fixture',workspaceId:w.id,order:0,assigneeId:bob.user.id}});
    await request('DELETE',member,alice.token,undefined,204);
    assert.equal((await db.task.findFirst({where:{workspaceId:w.id}})).assigneeId,null);
    await request('GET',path,bob.token,undefined,403);
    assert.deepEqual(await request('GET','/workspaces',bob.token,undefined,200),[]);
  });
});
