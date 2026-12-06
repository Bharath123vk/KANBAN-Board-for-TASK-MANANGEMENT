# Kanban workspace

The foundation provides a React service-status page, an Express readiness endpoint and a PostgreSQL schema for the Kanban application. PLAN.md tracks the remaining features.

## Local setup

Use Node 20.20.2 or a compatible newer LTS, npm 10 and PostgreSQL 15. From the repository root, run `npm ci`. If .env does not exist, copy .env.example to .env. Configure DATABASE_URL and generate a private JWT_SECRET with `openssl rand -hex 32`. Only server processes should receive these values.

For Docker, set POSTGRES_PASSWORD and use matching credentials in DATABASE_URL. Run `npm run db:up`. Compose binds PostgreSQL to loopback and retains data in the postgres_data volume. Set POSTGRES_PORT and the URL port together if 5432 is occupied.

For native Debian PostgreSQL, install postgresql-15 and postgresql-client-15, then run `sudo pg_ctlcluster 15 main start` if the cluster is offline. For a fresh installation, create the login with `sudo -u postgres createuser --pwprompt kanban`, then create its database with `sudo -u postgres createdb --owner=kanban kanban`. Configure DATABASE_URL with that login and its URL-encoded password.

## Commands

| Root command | Purpose |
|---|---|
| npm run db:generate | Generate the Prisma client from backend/prisma/schema.prisma. |
| npm run db:migrate | Apply committed migrations to DATABASE_URL. |
| npm run dev | Start both Vite (5173) and the watched backend (5000). start.sh uses this command. |
| npm run dev:frontend / npm run dev:backend | Start one development process individually. |
| npm start | Run the backend without the watcher. |
| npm run build / npm run preview | Build the frontend / serve the built assets for inspection. |
| npm test / npm run lint | Run integration checks against the configured database / check source code. |

Run client generation and migrations before starting the app. Open port 5173. Vite proxies /api and /socket.io to the backend. GET /api/health executes a database query and returns 200 with {"status":"ok"} or 503 with {"status":"unavailable"}. The frontend reads this endpoint through Axios and renders the result using Redux Toolkit. Socket.io requires a signed, expiring JWT for an existing user. Authentication routes and workspace rooms are scheduled in PLAN.md.

The root Vite entry mounts frontend/src. Backend transport and configuration live in backend/src, the schema and versioned SQL in backend/prisma, and the HTTP integration tests in backend/tests. A workspace owns memberships, invitations and ordered tasks. Tasks may have an assignee, subtasks and authored comments. PostgreSQL enforces unique column positions, completion timestamp consistency and one pending invitation per recipient per workspace.
