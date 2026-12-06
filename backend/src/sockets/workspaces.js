import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { bearer, verifyUser } from '../services/auth.js';
import { withWorkspace } from '../services/workspaces.js';
import { env } from '../config/env.js';

const room = id => 'workspace:' + id.toLowerCase();
const subscription = z.union([z.uuid(), z.strictObject({ workspaceId: z.uuid() }).transform(data => data.workspaceId)]);

// The database lock protects stored data. This queue also orders each commit's
// publication relative to joins, leaves and membership removal on this server.
export function attachCollaboration(http, db) {
  const io = new Server(http, { cors: { origin: env.CORS_ORIGIN || false } });
  const pending = new Map();
  function run(workspaceId, action) {
    const id = workspaceId.toLowerCase();
    const operation = (pending.get(id) ?? Promise.resolve()).then(action);
    const tail = operation.catch(() => {});
    pending.set(id, tail);
    tail.then(() => { if (pending.get(id) === tail) pending.delete(id); });
    return operation;
  }

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token ?? bearer(socket.handshake.headers.authorization);
      socket.data.user = await verifyUser(db, token);
      socket.data.expires = jwt.decode(token).exp * 1000;
      next();
    } catch {
      const error = new Error('Unauthorized');
      error.data = { status: 401 };
      next(error);
    }
  });
  io.on('connection', socket => {
    const timer = setTimeout(() => socket.disconnect(true), Math.min(2147483647, Math.max(0, socket.data.expires - Date.now())));
    socket.once('disconnect', () => clearTimeout(timer));
    for (const event of ['join_workspace', 'leave_workspace']) {
      socket.on(event, async (payload, ack) => {
        const respond = typeof ack === 'function' ? ack : result => { if (!result.ok) socket.emit('workspace_error', result); };
        const parsed = subscription.safeParse(payload);
        if (!parsed.success) return respond({ ok: false, status: 400, message: 'Invalid workspace ID' });
        const id = parsed.data.toLowerCase();
        try {
          await run(id, async () => {
            if (event === 'leave_workspace') return socket.leave(room(id));
            await withWorkspace(db, id, socket.data.user, false, async () => {});
            if (socket.connected && Date.now() < socket.data.expires) await socket.join(room(id));
          });
          respond({ ok: true, workspaceId: id });
        } catch (error) {
          respond({ ok: false, status: error.status ?? 500, message: error.status ? error.message : 'Subscription failed' });
        }
      });
    }
  });
  function socketsIn(id) {
    return Array.from(io.sockets.adapter.rooms.get(room(id)) ?? [], sid => io.sockets.sockets.get(sid)).filter(Boolean);
  }
  function publish(event, payload) {
    for (const socket of socketsIn(payload.workspaceId)) {
      if (socket.data.expires <= Date.now()) socket.disconnect(true);
    }
    io.to(room(payload.workspaceId)).emit(event, payload);
  }
  function removeMember(id, userId) {
    for (const socket of socketsIn(id)) {
      if (socket.data.user.id === userId.toLowerCase()) {
        socket.leave(room(id));
        socket.emit('workspace_removed', { workspaceId: id });
      }
    }
    publish('workspace_changed', { workspaceId: id });
  }
  return { io, run, publish, removeMember };
}

export function serialize(collaboration, workspaceId, action) {
  return collaboration ? collaboration.run(workspaceId, action) : action();
}
