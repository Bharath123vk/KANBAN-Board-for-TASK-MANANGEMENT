import { createHttpServer } from './http-server.js';
import { env } from './config/env.js';
import { db } from './db/client.js';

const { http, io } = createHttpServer();
http.listen(env.PORT, () => console.log(`Kanban API listening on port ${env.PORT}`));
const shutdown = () => io.close(() => db.$disconnect());
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
