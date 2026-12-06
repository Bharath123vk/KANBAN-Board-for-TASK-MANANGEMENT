# Kanban implementation plan

**Planning baseline.** AGENTS.md and REQUIREMENTS.md §§1–16 govern implementation. The repository has a root ESM React 19/Vite 8 starter, a root npm lockfile, a counter screen and a shell launcher. Application features and database connectivity await implementation and verification. Keep this checklist current after each verified increment. The contracts below reproduce specified behavior and make explicit choices where the brief leaves details open.

## Runtime architecture and repository layout

The browser uses relative /api and /socket.io URLs. Vite on 5173 proxies both to the Node HTTP server on 5000, with WebSocket upgrade enabled on /socket.io. Express and Socket.io share that server. Routes validate input, controllers translate HTTP requests and results, services enforce domain rules, and the database layer executes scoped Prisma queries and transactions. The transport receives committed results for publication. Export the app/server factory separately from the listener so integration tests can use ephemeral ports and close all resources.

| Path | Planned responsibility |
|---|---|
| package.json, package-lock.json, start.sh | Preserve root npm entry points. Use npm workspaces for frontend and backend, one committed lockfile, a root dev command supervising both processes, and root build/test/lint commands. |
| index.html, public/, src/main.jsx, vite.config.js | Keep the existing Vite project and asset paths. Have the entry mount the frontend application. Preserve host, allowedHosts, strictPort, origin, HMR and filesystem settings. Extend the config with proxies and Tailwind integration. |
| frontend/src/app/, pages/ | Router, providers, Redux store, login, registration, workspace selection, board, members and analytics routes. |
| frontend/src/features/{auth,workspaces,tasks,analytics}/ | Slices, async thunks, selectors, task details, subtasks, comments, invitations and charts. |
| frontend/src/components/, lib/, styles/ | Shared layout, dialogs, fields and feedback, Axios client, socket lifecycle and Tailwind styles. |
| backend/src/{app.js,server.js,config/} | Express composition, server lifecycle and validated environment. |
| backend/src/{routes,controllers,validators,middleware}/ | Resource routers, HTTP adapters, allowlisted schemas, bearer authentication, access checks and error mapping. |
| backend/src/{services,db,sockets,utils}/ | Business operations, shared Prisma client and locking queries, room authorization and publication, UTC clock and public DTO mapping. |
| backend/prisma/{schema.prisma,migrations/}, backend/tests/, frontend/tests/ | Versioned database definitions, PostgreSQL integration tests and frontend verification. |
| compose.yaml, .env.example, .gitignore, README.md, EVALUATION.md | Optional local PostgreSQL 15 service, configuration placeholders, secret exclusions, reproducible setup and verified results. |

First verify actual Node/npm/PostgreSQL versions against §10. Check dependency engine and peer compatibility with Node 20.20.2, npm 10.9.8, React 19 and Vite 8 before locking versions. Prefer matching Prisma 6 CLI/client releases. Load root DATABASE_URL and JWT_SECRET consistently from both root scripts and backend startup. Verify native PostgreSQL at port 5432 with an authenticated read-only query before developing migrations. Keep credentials out of logs, Vite-exposed variables and Git. Provide a native setup path for clean Debian environments and Compose instructions for machines with Docker.

## Prisma design

Use PostgreSQL, prisma-client-js, and these enums with case-sensitive public values: Role(Admin, Member), TaskStatus(Pending, Processing, Done), Priority(Low, Medium, High), InvitationStatus(Pending, Accepted, Revoked, Expired). In the design below, ID means Prisma String backed by PostgreSQL uuid. Each id is a primary key with default uuid(). Time means DateTime backed by timestamptz(3). Question marks denote nullable fields. All other fields are required.

| Model | Scalar fields, defaults and keys |
|---|---|
| User | id ID, email String unique (trimmed, normalized lowercase), passwordHash String, role Role default Member. |
| Workspace | id ID, name String, ownerId ID → User (Restrict), revision Int default 0. Index ownerId. |
| WorkspaceMember | id ID, workspaceId ID → Workspace (Cascade), userId ID → User (Restrict), role Role default Member, joinedAt Time default now(). Unique (workspaceId,userId), index userId. |
| WorkspaceInvitation | id ID, workspaceId ID → Workspace (Cascade), email String normalized, invitedBy ID → User (Restrict), role Role default Member, status InvitationStatus default Pending, createdAt Time default now(), expiresAt Time, acceptedAt Time?. Index (email,status), (workspaceId,status). Migration adds partial unique index on (workspaceId,email) where status is Pending. |
| Task | id ID, workspaceId ID → Workspace (Cascade), title String, description String default empty, status TaskStatus default Pending, priority Priority default Medium, dueDate Time?, order Int, assigneeId ID? → User (Restrict), createdAt Time default now(), updatedAt Time @updatedAt, completedAt Time?. Unique (workspaceId,status,order), indexes (workspaceId,dueDate), (workspaceId,assigneeId), (workspaceId,completedAt). |
| Subtask | id ID, taskId ID → Task (Cascade), title String, isCompleted Boolean default false. Index taskId. |
| Comment | id ID, taskId ID → Task (Cascade), userId ID → User (Restrict), content String, createdAt Time default now(). Index (taskId,createdAt,id), index userId. |

Declare inverse Prisma relations for owned workspaces, memberships, sent invitations, assigned tasks and authored comments on User. Workspace owns collections of memberships, invitations and tasks. Task owns subtasks and comments. Use explicit relation names for ownership, inviter and assignee where helpful. Add migration checks for nonnegative order and consistency between Done and completedAt. Keep the owner an Admin through the workspace service. Verify assignee membership inside the same locked transaction as assignment and clear assignments transactionally when removing a member.

**Fields beyond the minimal models.** WorkspaceMember records role per workspace, including the owner’s membership. User.role alone cannot express this. Invitations need a normalized recipient, granting role, inviter, workspace, lifecycle status and expiry. The invitation ID plus a verified session for the matching account identifies an acceptance request. Task.assigneeId supports assignment distribution, completedAt supplies the UTC completion day, and createdAt/updatedAt distinguish creation from subsequent edits. Workspace.revision sequences committed task changes for reconnects and duplicate delivery. For the pie chart use the member’s email as the display name. A separate display-name field is optional.

## HTTP contracts and access control

All paths below are relative to /api. JSON successes return the named resource directly. List endpoints return bare arrays. Public user = {id,email,role}. Workspace = {id,name,ownerId} plus the caller’s workspace role on reads. Member = {id,workspaceId,userId,role,joinedAt,user}. Invitation exposes the invitation fields above. Task responses expose all task scalars, including the persisted integer order. Task detail also includes subtasks and comments. Comment includes public author data under user. Serialize times as ISO 8601 UTC strings and nullable values as null. DELETE successes have an empty body.

| Method and path | Input | Success |
|---|---|---|
| POST /auth/register | email,password | 201 {token,user} |
| POST /auth/login | email,password | 200 {token,user}, invalid credentials 401 |
| POST /workspaces | name | 201 workspace with Admin membership created atomically |
| GET /workspaces | authenticated user | 200 caller’s workspaces |
| GET /workspaces/:id | membership | 200 workspace |
| GET /workspaces/:id/members | membership | 200 members |
| POST /workspaces/:id/invite | Admin, email, optional role default Member | 201 pending invitation for a registered account |
| GET /invitations | caller’s normalized email | 200 caller’s pending, unexpired invitations |
| POST /invitations/:id/accept | matching authenticated recipient | 200 membership, atomically marks accepted |
| DELETE /workspaces/:id/invitations/:invitationId | Admin | 204 revoke pending invitation |
| PATCH /workspaces/:id/members/:userId | Admin, role | 200 updated member |
| DELETE /workspaces/:id/members/:userId | Admin | 204 remove member, clear assignments, revoke room access |
| GET /workspaces/:id/tasks | membership | 200 task array in Pending, Processing, Done sequence, ordered by order within each column |
| POST /workspaces/:id/tasks | title, optional description,status,priority,order,dueDate,assigneeId | 201 persisted task, append by default |
| GET /tasks/:id | membership via task | 200 task detail |
| PUT /tasks/:id | any nonempty subset of writable create fields | 200 updated task, including status,order,updatedAt |
| DELETE /tasks/:id | membership via task | 204, compact column and cascade children |
| POST /tasks/:id/subtasks | title, optional isCompleted | 201 subtask |
| PUT /subtasks/:id | title and/or isCompleted | 200 subtask |
| DELETE /subtasks/:id | membership via parent | 204 |
| POST /tasks/:id/comments | content | 201 comment, author from JWT identity |
| GET /tasks/:id/comments | membership via parent | 200 comments oldest first, id breaks ties |
| GET /workspaces/:id/analytics | membership | 200 analytics object defined below |

Only register and login are public. Hash passwords with bcrypt and enforce its 72-byte input limit at registration. Normalize email, validate syntax and password bounds, keep password bytes intact, and handle database uniqueness races. Sign expiring JWTs with user ID as sub and an environment secret. Pin the signing algorithm, verify signature, expiry and user existence. Socket handshakes reuse verification. Workspace authorization always reads current membership. Any authenticated user can create a workspace. Both roles can use tasks, subtasks, comments and analytics. Only workspace Admins can invite, revoke, remove and change membership roles. Reject owner removal/demotion with 409. Ignore no security-sensitive input silently: reject client-supplied ownership, global roles, timestamps and foreign scope fields.

Validate JSON structure, params, bodies and query keys. Reject invalid UUIDs, blank titles/names/comments, invalid enum casing, noninteger/out-of-range positions and malformed dates. Accept ISO timestamps with offsets and normalize to UTC. Interpret date-only input as midnight UTC and document it. Nullable dueDate and assigneeId can be explicitly cleared. Bound body and text sizes, sanitize rich HTML with an allowlist at input and rendering, and render comments as text. Use parameterized Prisma operations including raw locking queries.

Use a consistent error body {error:{code,message}}. Return 400 for invalid input or assigning a non-member, 401 for missing/invalid/expired credentials, 403 for authenticated non-members and prohibited roles, 404 for absent resources, and 409 for conflicts such as duplicate email, membership or pending invitations. Resolve nested resource ownership from the database before granting access, including both IDs on nested management routes. For invitations, check the authenticated email on acceptance, check expiry and status under lock, and allow idempotent acceptance by the same recipient while membership remains active. Expire old pending invitations before reinviting. Exclude hashes, credentials, internal SQL errors and production stack traces from responses.

## Concurrent ordering and completion transitions

1. Route every task creation, deletion, update and membership change through a Prisma interactive transaction. Identify the workspace, acquire a parameterized SELECT FOR UPDATE on its Workspace row, then re-read membership, task and relevant column rows. All writers use the same lock order. Separate workspaces can progress independently.
2. Compute the final list after removing the moving task. order is the zero-based destination insertion index in that list, inclusive of its length. Missing order on a status change appends. Missing order on an ordinary edit preserves position. Creation inserts or appends, deletion closes the gap. Reject invalid positions without mutation. The worked PUT with order 2 succeeds when the destination supports that index.
3. Preserve immediate uniqueness during rewrites. Stage affected existing rows at distinct positive temporary positions above the maximum old and final position in each involved column. Then write final status and dense indices 0…n−1, inserting/deleting the target as applicable. Keep validation, staging, final writes, timestamps and revision increment in one transaction. Check integer headroom before staging. Restrict writes to affected columns. A transaction failure restores all old positions.
4. Set completedAt on initial creation as Done or entry into Done, keep it on edits within Done, clear it on reopening. Sequentially committed valid moves of the same task take effect in lock acquisition order. Retry transient deadlock/write conflicts with bounded backoff and a fresh read. Return a retriable 503 on exhaustion. Never publish during a retry.
5. Return the committed target and record the affected peers with final status/order for synchronization. Increment workspace revision once per logical board mutation. Verify final state with a separate connection, including simultaneous creates, deletes and moves.

## Socket.io and Redux synchronization

Accept a JWT in handshake auth.token or a Bearer authorization header. Reject invalid handshakes with connect_error. join_workspace and leave_workspace accept {workspaceId} and acknowledge success or a structured error with status. Join after a database membership check, coordinate joins with membership revocation, and isolate rooms as workspace:<id>. Track sockets by user and disconnect at token expiry. On removal, evict all of that user’s sockets from the workspace and serialize room admission, eviction and publication per workspace in the single-server deployment. Check current recipients at publication when revocation can race delivery.

Publish task_created, task_updated and task_deleted to all authorized room clients, including the originator, only after commit. Create/update payloads expose task fields at top level. Delete payload includes id and workspaceId. Include revision and changedPositions (id,status,order for shifted peers) in each. Subtask/comment changes publish task_updated for the parent with refreshed detail. Treat member removal with bulk unassignment as one revision and signal a workspace refetch. Use GET tasks as the authoritative snapshot, returning the revision in X-Workspace-Revision from the same consistent read as its bare-array body.

Redux Toolkit slices own auth (token, public user, restoration), workspaces (list, active ID, members, invitations), tasks (normalized entities, workspace lists/revisions, details and pending requests), and analytics (data/loading/errors per workspace). Selectors sort by persisted order and compute checklist progress. Keep socket instances outside serializable state. Use thunks for HTTP and listener middleware for socket lifecycle and analytics invalidation. Persist only what is needed for session restoration, preferably a sessionStorage token, clearing it and private caches on logout/401.

On drag end dispatch an optimistic move and send PUT with status/order. Track pending intent separately from authoritative entities so rollback removes only that request’s overlay. Serialize local moves for a workspace. Reconcile the HTTP result and echoed event without double insertion. Ignore revisions already applied, refetch on gaps, and apply positions together. On switch/reconnect, subscribe and await the room acknowledgement, buffer events during snapshot fetch, then replay newer revisions. Guard against stale responses from the previous workspace. Recover from uncertain network outcomes with an authoritative fetch. Expose retry/error feedback.

## Analytics and interface

Compute one workspace-scoped snapshot with a consistent database read and a single UTC reference instant. Return totalTasks, completedTasks (Done), pendingTasks (Pending), inProgressTasks (Processing), overdueTasks (dueDate exists and is strictly earlier than now and status differs from Done), and completionPercentage (zero for an empty board, otherwise 100 × completedTasks / totalTasks). Round only for presentation. Return tasksCompletedOverTime as ascending {date,completed} UTC day buckets over current Done tasks’ completedAt, and tasksByAssignee as {assigneeId,name,count} grouped over all tasks, with null and “Unassigned” for unassigned work. Sort groups deterministically. Empty groups produce empty arrays. This completion-history definition counts current completions, so reopening removes the previous contribution and completing again places it on the new day.

Provide protected board, analytics and member routes, workspace creation/switching and invitation acceptance. Render three @hello-pangea/dnd droppables using exact status IDs and task IDs as stable draggable keys. Show Pending, In Progress and Completed labels. Provide keyboard-accessible task creation/editing, status changes, delete confirmation, rich text editing, assignee selector, priority, UTC-aware due/overdue indicators, subtask progress and timestamped author discussions. Add sidebar/header, responsive tablet/mobile layout, focus management, loading, empty, failure and toast states. Recharts LineChart consumes daily completions and PieChart consumes assignee counts. Connect every action and chart to the authenticated API.

## Incremental implementation and acceptance checklist

Foundation and persistence were verified on 2026-12-06. Run the indicated tests after each increment and fix regressions before proceeding. Record actual commands and results in EVALUATION.md during implementation.

- [x] Read project instructions and complete requirements, inspect starter and define implementation contracts.
- [x] **1 · Environment (§§2, 9–10).** Preserve root startup/build and Vite settings. Add workspaces, ESM Express server, proxy configuration, compatible dependencies, lockfile, native PostgreSQL verification, optional Compose and protected environment configuration. Smoke-test start.sh and both proxies.
- [x] **2 · Persistence (§4).** Implement all seven Prisma models, enums, keys, indexes and checks. Generate client and commit migrations. Apply migrations to an empty disposable PostgreSQL database and check constraint enforcement.
- [x] **3 · Authentication (§§5.1, 7, 11).** Register, login, bcrypt, JWT and public DTOs. Test success responses, invalid credentials, duplicate normalized emails including races, missing/malformed/expired tokens, prohibited role input and hash exclusion.
- [x] **4 · Workspaces (§§5.2, 6.2).** Create/list/switch, invite/list/accept/revoke, member listing and Admin management. Verify owner membership, roles in two workspaces, email mismatch, expiry, duplicate acceptance, owner protection and outsider 403s.
- [x] **5 · Task API (§§5.3–5.4).** Implement every task route and validate details. Assert bare-array list, direct task objects, partial PUT, physical deletion, missing IDs, invalid values and cross-workspace reads/writes.
- [x] **6 · Ordering (§§5.5, 6.1).** Implement production locking and position updates on all writers. Exercise same/cross-column insertion at first/middle/last, append, no-op, invalid index, deletion and rollback. Race independent clients moving identical and different tasks in opposite directions, plus creates and deletes. Assert membership of each column, consecutive unique indices and persistence on fresh reads.
- [x] **7 · Advanced tasks (§§5.6–5.8).** Verify sanitized rich descriptions, priorities, due dates, null clearing and member-only assignment. Test subtask create/edit/toggle both ways/delete, progress, comment creation/author/time/list, cascade deletion and outsider 403 on every child route.
- [x] **8 · Collaboration (§5.9).** Test authenticated real Socket.io clients in two workspaces. Verify room acknowledgement, unauthorized join denial, isolation, multiple-client delivery of each mandatory event, committed data visibility, shifted peers, absence of events after failed writes, revocation, expiry and rejoin.
- [x] **9 · Board (§§5.3, 8).** Wire login, registration, route protection, workspace selection, task dialogs, checklist, discussions and keyboard/pointer drag-and-drop to the API. Reload after drops and verify exact order.
- [x] **10 · Redux (§§5.9, 8).** Integrate slices, loading/error states, optimistic movement and rollback. Test duplicate and out-of-order events, stale workspace fetch, failed HTTP, reconnect snapshot and synchronized independent browser sessions.
- [ ] **11 · Analytics (§§5.10, 6.3).** Verify all six metrics and both real Recharts plots. Cover mixed statuses, empty workspace, unassigned, foreign workspace exclusion, reopened/recompleted tasks and UTC day boundaries. Freeze time and test null, past, exactly-now, future and past-due Done cases.
- [ ] **12 · Responsive UX (§8).** Check desktop/tablet/mobile, navigation, chart sizing, dialogs, feedback and accessible controls at narrow widths.
- [ ] **13 · Testing/security (§§6–7, 11, 14).** Use a dedicated disposable PostgreSQL test database with committed migrations, isolated fixtures, Express integration requests and socket.io-client with bounded waits and teardown. Use browser integration tests against a real backend for authentication, route protection, drag persistence, realtime, charts and failure recovery. Exercise invalid bodies/params/query, IDOR, role escalation, XSS filtering and production error redaction. Run full suite, lint and production build.
- [ ] **14 · Documentation (§12).** Update README with overview, features, stack, architecture/tree, schema, environment, PostgreSQL bootstrap, migrations, startup, APIs/events, testing, security, concurrency and known limitations. Verify .env.example, Git exclusions, AGENTS.md, PLAN.md, migrations and lockfile.
- [ ] **15 · Practice evaluation (§§13–16).** Rehearse clean install, migrate deploy, root launch, build and tests against fresh PostgreSQL. Check mandatory paths, exact enums, status codes, event names and JSON shapes against the brief. Record evidence and unresolved issues in EVALUATION.md, fix failures and rerun affected checks.
- [ ] **16 · Submission readiness (§§14–16).** Reconcile every §15 item with executed evidence. Prepare repository link and report verified status. External push and final submission require explicit user approval.

### Foundation verification · 2026-12-06

Native PostgreSQL 15.20 was already online. An authenticated query confirmed an empty public schema before migration. Prisma 6.19.3 generated the client, deployed the initial migration and reported an up-to-date schema. The health and database invariant suite passed (7 test-runner entries), as did lint and the production build. Vite reported a 519.80 kB minified entry chunk.

The existing start.sh launched both processes. Direct and Vite-proxied GET /api/health returned HTTP 200, Vite served the frontend entry, and an unauthenticated WebSocket connection through Vite received the expected Unauthorized response. Compose configuration includes persistent storage. Container startup remains unverified because Docker is unavailable in this environment.

### Authentication and workspace verification · 2026-12-06

Registration, login and Socket.io handshake verification share the JWT identity service. The frontend supports sign-in, registration, session restoration, workspace creation/switching, invitation acceptance and Admin membership controls. Invitations target registered accounts and remain available in the recipient’s inbox for seven days. Admins can inspect outgoing invitations using GET /api/workspaces/:id/invitations.

The HTTP integration suite ran against PostgreSQL using unique accounts and cleanup. It verified credentials, expiry, duplicate registration races, safe response fields, workspace scope, owner protection, Admin/Member transitions, concurrent acceptance, invitation expiry/revocation and removal with task unassignment. The full test runner reported 13 passed and zero failed. Lint and production build succeeded. The Vite proxy returned 401 for an anonymous workspace request. Interactive browser verification remains pending.

### Task API verification

All ten task, subtask and comment endpoints are implemented. GET workspace tasks returns a bare array and a workspace revision header. Mutations check membership under the workspace row lock and increment the revision in the same transaction. Position shifts stage the affected range above occupied indices before applying the final positions. This preserves the immediate unique constraint throughout each mutation.

The HTTP/PostgreSQL integration suite verified CRUD, rich HTML sanitization, author identity, subtask toggles, cascade deletion, UTC dates, completion transitions, strict validation, assignment restrictions and 401/403 responses on every endpoint. Ordering checks included simultaneous front insertions, opposite-direction moves, two writes to the same task and mixed creation/deletion. All 19 test-runner entries passed.

### Socket.io collaboration verification

The HTTP server and Socket.io share one listener. Authenticated room joins, post-commit task events, affected peer positions, updated parent details for children, cross-workspace isolation, explicit leave, reconnect/rejoin, revocation on multiple devices and JWT expiry were exercised against PostgreSQL using independent socket.io-client connections. The full suite reported 26 passed and zero failed. The frontend build and lint completed successfully. Active workspaces now load a revisioned snapshot and apply live updates in Redux. Optimistic drag-and-drop remains in the board phase.

### TaskFlow frontend verification

The production build and two-tab Chromium workflow passed. The browser test exercised registration, workspace creation, task editing, subtasks, comments, keyboard drag-and-drop, persistence after reload, live updates, rollback after an interrupted PUT, search, priority filtering, analytics rendering, mobile navigation and confirmed deletion.
