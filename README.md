# Kanban workspace

The React application supports registration, login, workspace selection, invitations and member administration. PLAN.md tracks the remaining features.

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

Run client generation and migrations before starting the app. Open port 5173. Vite proxies /api and /socket.io to the backend. GET /api/health executes a database query and returns 200 with {"status":"ok"} or 503 with {"status":"unavailable"}. The frontend reads this endpoint through Axios and renders the result using Redux Toolkit. Socket.io requires a signed, expiring JWT for an existing user. The service status screen is available at /health.

The root Vite entry mounts frontend/src. Backend transport and configuration live in backend/src, the schema and versioned SQL in backend/prisma, and the HTTP integration tests in backend/tests. A workspace owns memberships, invitations and ordered tasks. Tasks may have an assignee, subtasks and authored comments. PostgreSQL enforces unique column positions, completion timestamp consistency and one pending invitation per recipient per workspace.

## Authentication and workspace access

Open the app to sign in or create an account. Register with an email and a password of at least eight characters and at most 72 UTF-8 bytes. Email matching is case-insensitive. Registration and login return an eight-hour bearer token and the public user fields id, email and role. Supply the token in the Authorization header using the Bearer scheme. Browser sign-out clears the current tab’s session and workspace cache.

Create a workspace to become its Admin. Use the workspace links to switch between memberships. To invite someone, have them register first, then enter their registered email in the workspace. The recipient can open their workspace page to see the invitation and accept it. Invitations expire after seven days. This flow uses the signed-in inbox and requires no email delivery service. The owner stays an Admin. Other members can be promoted, demoted or removed by a workspace Admin.

| Endpoint | Access and result |
|---|---|
| POST /api/auth/register, POST /api/auth/login | Public. Send email and password. Returns {token,user} with 201 for registration or 200 for login. |
| GET /api/workspaces, POST /api/workspaces | Authenticated. List current memberships or create a workspace with {name}. |
| GET /api/workspaces/:id, GET /api/workspaces/:id/members | Workspace members. Read workspace details or its membership list. |
| POST /api/workspaces/:id/invite | Admin. Send {email,role?}. Returns a pending invitation with 201. Default role is Member. |
| GET /api/invitations, POST /api/invitations/:id/accept | Recipient. List active invitations or accept one. Repeating a successful acceptance returns the existing membership. |
| GET /api/workspaces/:id/invitations, DELETE /api/workspaces/:id/invitations/:invitationId | Admin. List pending invitations or revoke one. |
| PATCH /api/workspaces/:id/members/:userId, DELETE /api/workspaces/:id/members/:userId | Admin. Set role using {role} or remove membership and clear workspace task assignments. |

Invalid input returns 400, missing or invalid authentication returns 401, and insufficient workspace access returns 403. Missing resources return 404. Conflicts such as duplicate normalized emails, active invitations or attempts to demote the owner return 409. Workspace authorization reads the current membership in PostgreSQL on each request. Membership and invitation mutations use a workspace row lock to serialize them with permission checks.

## Task API

Workspace Admins and Members can use all task endpoints with a bearer token. The workspace task list returns a JSON array sorted by status and zero-based order. Its X-Workspace-Revision header identifies the snapshot.

| Endpoint | Behavior |
|---|---|
| GET, POST /api/workspaces/:id/tasks | List tasks or create one. Creation requires title and defaults to Pending, Medium priority and the end of the column. |
| GET, PUT, DELETE /api/tasks/:id | Read details with subtasks and comments, partially update task fields, or delete the task and its children. |
| POST /api/tasks/:id/subtasks | Create a checklist item with title and optional isCompleted. |
| PUT, DELETE /api/subtasks/:id | Update title or isCompleted, or delete the item. |
| GET, POST /api/tasks/:id/comments | List the discussion in chronological order or add a plain-text comment with content. Its author comes from the bearer session. |

Task fields accepted on create and update are title, description (allowlisted HTML), priority (Low, Medium, High), dueDate, assigneeId, status and order. Dates accept ISO timestamps with offsets or a UTC calendar date. Set dueDate or assigneeId to null to clear it. An assignee must belong to the workspace.

To persist a drop, PUT the destination status and integer order to the task URL. The index refers to the destination after removing the moving card. A status change without an order appends, and a details-only edit preserves position. Out-of-range positions return 400. The server locks the workspace row, shifts the affected range and commits the final order atomically. Entering Done records completedAt. Edits within Done preserve it and reopening clears it.

## Live workspace subscriptions

Connect Socket.io to the application origin using handshake auth.token or an Authorization Bearer header. Emit join_workspace with {workspaceId} and wait for its acknowledgement before fetching the task list. A successful acknowledgement contains {ok:true,workspaceId}. A rejected subscription contains {ok:false,status,message}. Use leave_workspace with the same payload to unsubscribe. An invalid or expired token raises connect_error during authentication.

| Server event | Payload and handling |
|---|---|
| task_created, task_updated | Persisted task fields, workspaceId, revision and changedPositions. Checklist and discussion writes send task_updated with the current subtasks and comments on the parent task. |
| task_deleted | Deleted task id, workspaceId, revision and changedPositions. Remove the task locally. |
| workspace_removed | Membership ended. Clear local workspace state. |
| workspace_changed | Refresh workspace membership and the board snapshot after a member is removed. |

Apply each changedPositions entry (id, status, order) together with the primary change. Revisions increase per workspace. The browser buffers events during snapshot loading, ignores duplicate revisions and fetches a fresh snapshot after a gap or reconnection. When a connection drops, Socket.io releases its rooms. Reconnecting clients authenticate and join again. Expired sessions must sign in again.

The server targets a single Node process. It serializes workspace subscription changes, membership removal and publication in that process. PostgreSQL commits the entire mutation before the server publishes its event. Recovery uses the database snapshot, so a server restart does not require an event history.
