import { createServer } from 'node:http';
import { createApp } from './app.js';
import { db } from './db/client.js';
import { attachCollaboration } from './sockets/workspaces.js';

export function createHttpServer(database = db) {
  const app = createApp(database);
  const http = createServer(app);
  const collaboration = attachCollaboration(http, database);
  app.locals.collaboration = collaboration;
  return { http, io: collaboration.io };
}
