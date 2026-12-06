import { createServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { db } from './db/client.js';

const http = createServer(createApp());
const io = new Server(http, { cors: { origin: env.CORS_ORIGIN || false } });
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token ?? socket.handshake.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    const claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!claims.exp || typeof claims.sub !== 'string') throw new Error();
    const user = await db.user.findUnique({ where: { id: claims.sub }, select: { id: true } });
    if (!user) throw new Error();
    socket.data.userId = user.id;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});
http.listen(env.PORT, () => console.log(`Kanban API listening on port ${env.PORT}`));
const shutdown = () => io.close(() => db.$disconnect());
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
