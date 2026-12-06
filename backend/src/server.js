import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { bearer, verifyUser } from './services/auth.js';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { db } from './db/client.js';

const http = createServer(createApp());
const io = new Server(http, { cors: { origin: env.CORS_ORIGIN || false } });
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token ?? bearer(socket.handshake.headers.authorization);
    const user = await verifyUser(db, token);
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
