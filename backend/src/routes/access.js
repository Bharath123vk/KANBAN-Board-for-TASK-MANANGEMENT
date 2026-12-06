import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { register, login } from '../services/auth.js';
import * as ws from '../services/workspaces.js';
import { scoped } from '../controllers/workspaces.js';
import { validate, registerBody, loginBody, invitationBody, workspaceBody, roleBody } from '../validators/requests.js';

export function accessRouter(db) {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.post('/auth/register', validate(registerBody), async (req, res) => res.status(201).json(await register(db, req.input)));
  router.post('/auth/login', validate(loginBody), async (req, res) => res.json(await login(db, req.input)));
  router.use(['/workspaces', '/invitations'], authenticate(db));
  router.post('/workspaces', validate(workspaceBody), async (req, res) => res.status(201).json(await ws.createWorkspace(db, req.user, req.input)));
  router.get('/workspaces', validate(), async (req, res) => res.json(await ws.listWorkspaces(db, req.user)));
  router.get('/invitations', validate(), async (req, res) => res.json(await ws.invitations(db, req.user)));
  router.post('/invitations/:id/accept', validate(undefined, ['id']), async (req, res) => res.json(await ws.accept(db, req.user, req.params.id)));
  router.get('/workspaces/:id', validate(undefined, ['id']), scoped(db, ws.details));
  router.get('/workspaces/:id/members', validate(undefined, ['id']), scoped(db, ws.members));
  router.get('/workspaces/:id/invitations', validate(undefined, ['id']), scoped(db, ws.sentInvitations, { admin: true }));
  router.post('/workspaces/:id/invite', validate(invitationBody, ['id']), scoped(db, ws.invite, { admin: true, status: 201 }));
  router.delete('/workspaces/:id/invitations/:invitationId', validate(undefined, ['id','invitationId']),
    scoped(db, (tx, scope, _body, params) => ws.revoke(tx, scope, params.invitationId), { admin: true, status: 204 }));
  router.patch('/workspaces/:id/members/:userId', validate(roleBody, ['id','userId']),
    scoped(db, (tx, scope, body, params) => ws.manageMember(tx, scope, params.userId, body.role), { admin: true }));
  router.delete('/workspaces/:id/members/:userId', validate(undefined, ['id','userId']),
    scoped(db, (tx, scope, _body, params) => ws.manageMember(tx, scope, params.userId), { admin: true, status: 204 }));
  return router;
}
