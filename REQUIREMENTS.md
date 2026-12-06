# KANBAN Board for Task Management

## 1. Project Overview

Develop a responsive Kanban Board for efficient task management, team collaboration, and progress tracking.

The application must allow users to create, update, delete, and move tasks across three sections:

- Pending
- In Progress
- Completed

The application must provide secure authentication, workspace management, advanced task management, real-time collaboration, and a productivity analytics dashboard.

The project will be automatically evaluated against a hidden test suite covering functionality, code quality, security, architecture, and testing.

## 2. Mandatory Technology Stack

### Frontend

- React
- Redux Toolkit
- Tailwind CSS
- @hello-pangea/dnd
- Recharts

### Backend

- Node.js
- Express.js
- Socket.io

### Database

- PostgreSQL
- Prisma ORM

### Authentication

- JSON Web Token (JWT)
- Authorization header with Bearer token

Do not replace any mandatory technology with an alternative.

## 3. Project Objectives

- Implement secure JWT-based authentication.
- Implement workspace management with Admin and Member roles.
- Build an interactive drag-and-drop Kanban board.
- Persist task status and positional order in PostgreSQL.
- Support rich text descriptions, subtasks, comments, priorities, and due dates.
- Enable real-time collaboration using WebSockets.
- Create a productivity analytics dashboard.
- Handle concurrent task updates without corrupting task positions.
- Build a responsive and user-friendly application.

## 4. Database Models

### User

Required fields:

- id
- email
- passwordHash
- role

### Workspace

Required fields:

- id
- name
- ownerId

### Task

Required fields:

- id
- title
- description
- status
- priority
- dueDate
- order
- workspaceId

The backend task status values must be exactly:

- Pending
- Processing
- Done

The frontend may display Processing as In Progress and Done as Completed.

### Subtask

Required fields:

- id
- title
- isCompleted
- taskId

### Comment

Required fields:

- id
- content
- userId
- taskId
- createdAt

### Additional Models and Fields

The following additions are recommended to support the required functionality:

WorkspaceMember:

- id
- workspaceId
- userId
- role
- joinedAt

WorkspaceInvitation, if required by the invitation workflow:

- id
- workspaceId
- email
- invitedBy
- role
- status
- createdAt
- expiresAt

Additional Task fields:

- assigneeId
- createdAt
- updatedAt
- completedAt

Use appropriate primary keys, foreign keys, unique constraints, indexes, and database relationships.

## 5. Functional Requirements

### 5.1 Authentication

Implement secure user registration and login.

Mandatory endpoints:

- POST /api/auth/register
- POST /api/auth/login

Login request:

```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

Successful login response: HTTP 200 OK

```json
{
  "token": "jwt-token",
  "user": {
    "id": "user-id",
    "email": "user@example.com",
    "role": "Member"
  }
}
```

Invalid credentials must return HTTP 401 Unauthorized.

Implementation requirements:

- Hash passwords securely before storing them.
- Return a valid JWT after registration and login.
- Validate email and password inputs.
- Prevent duplicate email registration.
- Never return passwordHash in API responses.
- Require valid JWT authentication for every protected endpoint.
- Use Authorization: Bearer token.
- Implement reusable authentication middleware.

### 5.2 Workspace Management

Users must be able to:

- Create workspaces.
- View their workspaces.
- Switch between workspaces.
- Invite other users.
- Collaborate with workspace members.

Mandatory endpoint:

- POST /api/workspaces

Recommended supporting endpoints:

- GET /api/workspaces
- GET /api/workspaces/:id
- POST /api/workspaces/:id/invite
- GET /api/workspaces/:id/members

Roles:

Admin:

- Create and manage workspaces.
- Invite members.
- Manage workspace membership.
- Create, update, delete, and move tasks.
- Access workspace analytics.

Member:

- Access workspaces they belong to.
- Create, update, delete, and move tasks according to workspace permissions.
- Manage subtasks and comments.
- View workspace analytics.
- Cannot perform Admin-only membership operations.

Workspace creators should automatically become Admins of their workspaces.

Enforce workspace-specific role-based access control on subsequent API requests.

Users must not access or modify resources belonging to workspaces they are not members of.

Unauthorized workspace access must return HTTP 403 Forbidden.

### 5.3 Kanban Board

The frontend must render three columns:

- Pending
- Processing
- Done

User-facing labels may be:

- Pending
- In Progress
- Completed

Users must be able to:

- Create tasks.
- View tasks.
- Edit tasks.
- Delete tasks.
- Move tasks between columns.
- Reorder tasks within the same column.
- Assign priorities.
- Set due dates.
- Assign tasks to workspace members.

Drag-and-drop must use @hello-pangea/dnd.

Task status and positional order must persist in PostgreSQL.

Task positions must remain correct after refreshing the browser.

### 5.4 Task API

Mandatory endpoints:

- GET /api/workspaces/:id/tasks
- PUT /api/tasks/:id

Additional endpoints required to support complete CRUD functionality:

- POST /api/workspaces/:id/tasks
- GET /api/tasks/:id
- DELETE /api/tasks/:id

GET /api/workspaces/:id/tasks must return an array of tasks for the specified workspace with HTTP 200 OK.

PUT /api/tasks/:id must support updating task details, status, and positional order.

Worked example:

Request:

PUT /api/tasks/uuid-1234

```json
{
  "status": "Processing",
  "order": 2
}
```

Response: HTTP 200 OK

```json
{
  "id": "uuid-1234",
  "title": "Setup Database",
  "status": "Processing",
  "order": 2,
  "updatedAt": "2023-10-27T10:00:00Z"
}
```

After successfully updating the database, the server must emit a task_updated WebSocket event to clients joined to the relevant workspace room.

### 5.5 Persistent Task Ordering

Implement persistent task ordering using the order field.

Requirements:

- Support movement within the same column.
- Support movement across different columns.
- Update affected task positions.
- Prevent duplicate positional indices.
- Handle concurrent task movements.
- Preserve ordering after page reload.
- Handle task creation and deletion without corrupting ordering.

Recommended implementation:

- Use zero-based positional indices.
- Use Prisma transactions.
- Use PostgreSQL locking or serializable transactions with retry.
- Perform task movement and affected column reordering atomically.
- Broadcast changes only after successful transaction commits.

### 5.6 Advanced Task Management

Tasks must support:

- Title
- Rich text description
- Priority
- Due date
- Status
- Positional order
- Assignee
- Subtasks
- Comments

Recommended priority values:

- Low
- Medium
- High

Validate all task inputs and safely render rich text descriptions to prevent cross-site scripting.

Assignees must belong to the relevant workspace.

### 5.7 Subtasks

Mandatory endpoint:

- POST /api/tasks/:id/subtasks

Supporting endpoints:

- PUT /api/subtasks/:id
- DELETE /api/subtasks/:id

Users must be able to:

- Create checklist items.
- Mark subtasks as completed.
- Mark completed subtasks as incomplete.
- Update subtasks.
- Delete subtasks.
- View subtask completion progress.

Enforce workspace membership on every subtask operation.

### 5.8 Comments

Mandatory endpoint:

- POST /api/tasks/:id/comments

Recommended supporting endpoint:

- GET /api/tasks/:id/comments

Users must be able to:

- Add comments to tasks.
- View task discussions.
- See comment authors.
- See comment creation timestamps.

Only authorized workspace members may access or create comments.

### 5.9 Real-Time Collaboration

Use Socket.io for real-time communication.

Mandatory events:

- task_created
- task_updated
- task_deleted

Recommended room-management events:

- join_workspace
- leave_workspace

Requirements:

- Authenticate socket connections using JWT.
- Verify workspace membership before allowing clients to join rooms.
- Maintain separate Socket.io rooms for workspaces.
- Broadcast task creation, updates, and deletion to all authorized clients in the relevant workspace.
- Update connected clients without requiring page refresh.
- Synchronize task positional changes.
- Prevent cross-workspace data leakage.
- Update the Redux store when WebSocket events are received.
- Support optimistic frontend updates.
- Roll back optimistic changes when API requests fail.
- Handle disconnections and reconnections.

Broadcast events only after database operations have completed successfully.

### 5.10 Analytics and Tracking Dashboard

Mandatory endpoint:

- GET /api/workspaces/:id/analytics

The dashboard must display:

- Total tasks
- Completed tasks
- Pending tasks
- Overall completion percentage

Additional useful metrics:

- In-progress tasks
- Overdue tasks

Required charts:

- Line chart showing tasks completed over time.
- Pie chart showing task distribution by assignee.

Both charts must use Recharts.

Completion percentage:

```text
Completion Percentage = (Completed Tasks / Total Tasks) * 100
```

When total tasks is zero, completion percentage must be zero.

Overdue task conditions:

- The task has a due date.
- The due date is earlier than the current time.
- The task status is not Done.

Use UTC timestamps for due date comparisons.

Recommended analytics response:

```json
{
  "totalTasks": 10,
  "completedTasks": 4,
  "pendingTasks": 3,
  "inProgressTasks": 3,
  "overdueTasks": 2,
  "completionPercentage": 40,
  "tasksCompletedOverTime": [
    {
      "date": "2026-12-05",
      "completed": 2
    },
    {
      "date": "2026-12-06",
      "completed": 2
    }
  ],
  "tasksByAssignee": [
    {
      "assigneeId": "user-1",
      "name": "Member A",
      "count": 6
    },
    {
      "assigneeId": null,
      "name": "Unassigned",
      "count": 4
    }
  ]
}
```

Analytics must use actual database records, not hardcoded or mock data.

## 6. Edge Cases

### 6.1 Concurrent Edits

If two users move the same task simultaneously, the application must resolve the final positional order gracefully.

The database must not contain duplicate order indices within the same workspace column.

### 6.2 Unauthorized Access

Users attempting to access or modify tasks in a workspace they do not belong to must receive HTTP 403 Forbidden.

This restriction applies to tasks, subtasks, comments, workspace members, analytics, and Socket.io rooms.

### 6.3 Overdue Tasks

The analytics dashboard must accurately calculate overdue tasks by comparing the stored UTC dueDate against the current time.

Tasks marked Done must not be considered overdue.

### 6.4 Additional Edge Cases

- Invalid or expired JWT.
- Missing authorization header.
- Duplicate user registration.
- Invalid task status.
- Invalid task priority.
- Invalid task position.
- Empty workspaces.
- Tasks without due dates.
- Tasks without assignees.
- Deleted tasks.
- Failed network requests.
- Duplicate WebSocket events.
- Simultaneous task creation and deletion.
- Browser refresh after drag-and-drop.
- Division by zero in analytics.
- Unauthorized assignment to non-members.

## 7. Security Requirements

- Use secure password hashing.
- Validate JWT signatures and expiration.
- Require Bearer token authentication.
- Enforce workspace membership.
- Implement Admin and Member authorization.
- Prevent IDOR vulnerabilities.
- Prevent privilege escalation.
- Validate request bodies, parameters, and query parameters.
- Prevent SQL injection.
- Sanitize rich text input and rendering.
- Never expose password hashes.
- Never expose database credentials.
- Store secrets in environment variables.
- Exclude .env files from Git.
- Authenticate Socket.io connections.
- Authorize all workspace room subscriptions.
- Return appropriate HTTP status codes.
- Do not expose internal stack traces in production responses.

## 8. Frontend Requirements

The application must use React, Redux Toolkit, and Tailwind CSS.

Recommended pages:

- Login
- Registration
- Workspace selection
- Kanban board
- Analytics dashboard
- Workspace members

Recommended UI components:

- Sidebar navigation
- Header
- Workspace switcher
- Kanban columns
- Task cards
- Task creation dialog
- Task editing dialog
- Rich text editor
- Priority indicators
- Due date indicators
- Overdue indicators
- Assignee selection
- Subtask checklist
- Comment panel
- Dashboard metric cards
- Line chart
- Pie chart
- Loading states
- Empty states
- Error messages
- Toast notifications
- Delete confirmation dialog

The application must be responsive and usable on desktop, tablet, and mobile devices.

Use Redux Toolkit for authentication, workspace state, task state, and real-time synchronization.

All frontend features must be connected to the actual backend.

## 9. Backend Requirements

Use Node.js, Express.js, Socket.io, PostgreSQL, and Prisma ORM.

Recommended modular architecture:

```text
backend/
  src/
    controllers/
    routes/
    services/
    middleware/
    sockets/
    validators/
    config/
    utils/
    app.js
    server.js
  tests/
```

Maintain separation between:

- HTTP routing
- Authentication middleware
- Authorization middleware
- Request validation
- Controllers
- Business logic
- Database operations
- WebSocket communication
- Error handling

Use consistent API responses and HTTP status codes.

## 10. Code Server Environment

This section contains implementation-specific constraints for the existing hackathon development environment.

- Operating system: Debian GNU/Linux 12 (Bookworm).
- Project directory: /home/coder/project.
- Node.js version: 20.20.2.
- npm version: 10.9.8.
- PostgreSQL version: 15.20.
- PostgreSQL port: 5432.
- Existing frontend: React 19 and Vite 8.
- Frontend port: 5173.
- Proposed backend port: 5000.
- Docker is unavailable.
- Sudo is available.
- Existing package.json uses ES modules.
- Existing start.sh executes npm run dev.
- Existing project already contains src/, public/, package.json, vite.config.js, and node_modules/.

### Environment Integration

- Do not recreate or delete the existing React project.
- Preserve existing Vite host configuration.
- Preserve port 5173.
- Preserve existing allowedHosts configuration.
- Preserve existing origin, HMR, and filesystem configuration.
- Add Express backend under backend/.
- Configure Vite to proxy /api to port 5000.
- Configure Vite to proxy /socket.io to port 5000 with WebSocket support.
- Use relative API URLs in the frontend.
- Do not hardcode localhost in browser-side API requests.
- Configure npm run dev to start the frontend and backend together.
- Maintain compatibility with start.sh.
- Use PostgreSQL through Prisma.
- Read DATABASE_URL and JWT_SECRET from .env.
- Do not hardcode credentials.
- Provide .env.example.
- Use compatible dependency versions.
- Prisma 6 is recommended for a straightforward setup.
- Do not use MongoDB, SQLite, Firebase, or Docker as replacements.

PostgreSQL is installed and currently running. Database credentials and connectivity must be verified before implementing migrations.

The persistence of installed system packages and database data across evaluation environments has not been confirmed. Document reproducible PostgreSQL setup and migration instructions.

## 11. Testing Requirements

Implement and execute automated tests covering:

### Authentication

- Successful registration.
- Successful login.
- Invalid login credentials.
- Duplicate registration.
- Missing JWT.
- Invalid JWT.
- Expired JWT.

### Authorization

- Workspace creation.
- Admin permissions.
- Member permissions.
- Workspace invitations.
- Unauthorized workspace access.
- Cross-workspace task access.
- Unauthorized Socket.io room access.

### Task Management

- Task creation.
- Task retrieval.
- Task updates.
- Task deletion.
- Status changes.
- Same-column reordering.
- Cross-column reordering.
- Concurrent task movements.
- Persistent task ordering.
- Subtask creation and completion.
- Comment creation.
- Assignee validation.

### Real-Time Collaboration

- task_created event.
- task_updated event.
- task_deleted event.
- Workspace room isolation.
- Synchronization between multiple clients.

### Analytics

- Total task calculation.
- Completed task calculation.
- Pending task calculation.
- Completion percentage.
- Empty workspace handling.
- Overdue task calculation.
- Exclusion of Done tasks from overdue count.
- Task distribution by assignee.
- Completion history.

### Frontend

- Production build succeeds.
- Login and registration functionality.
- Protected route behavior.
- Drag-and-drop persistence.
- Real-time state updates.
- Responsive layouts.
- Recharts rendering.
- API error handling.

Do not claim that tests passed unless they were actually executed successfully.

## 12. Documentation Requirements

Create a professional README.md containing:

- Project overview.
- Features.
- Technology stack.
- Architecture.
- Folder structure.
- Database schema.
- Installation instructions.
- Environment variable configuration.
- PostgreSQL setup.
- Prisma migration instructions.
- Application startup commands.
- REST API documentation.
- Socket.io event documentation.
- Testing instructions.
- Security implementation.
- Concurrent ordering strategy.
- Known limitations.

Include:

- AGENTS.md for coding agent instructions.
- PLAN.md for implementation progress.
- EVALUATION.md for verified requirement status.
- .env.example for environment configuration.
- Prisma schema and migrations.
- Dependency lockfiles.
- .gitignore.

## 13. Implementation Priorities

Implement features in the following order:

1. Project setup and PostgreSQL integration.
2. Prisma schema and migrations.
3. JWT authentication.
4. Workspace management and authorization.
5. Task CRUD.
6. Persistent task ordering and concurrency handling.
7. Subtasks, comments, priorities, and due dates.
8. Socket.io real-time collaboration.
9. React Kanban board and drag-and-drop.
10. Redux state management.
11. Analytics endpoint and Recharts dashboard.
12. Responsive styling.
13. Automated testing and security review.
14. Documentation.
15. Practice evaluation and bug fixes.
16. Final submission.

## 14. Evaluation and Acceptance Criteria

The application will be evaluated automatically against a hidden test suite covering:

- Functionality
- Code quality
- Security
- Architecture
- Testing

A feature is considered complete only when:

- It is implemented using the mandatory technology stack.
- It is connected to actual backend and database functionality.
- It handles relevant edge cases.
- It enforces required authorization.
- It has been verified through appropriate testing.

Do not implement fake features, mock analytics, placeholder APIs, or hardcoded task data.

## 15. Final Implementation Checklist

- [ ] React frontend implemented.
- [ ] Redux Toolkit integrated.
- [ ] Tailwind CSS integrated.
- [ ] Express backend implemented.
- [ ] PostgreSQL connected.
- [ ] Prisma ORM configured.
- [ ] Database migrations created.
- [ ] Registration implemented.
- [ ] Login implemented.
- [ ] JWT authentication implemented.
- [ ] Password hashing implemented.
- [ ] Workspace creation implemented.
- [ ] Workspace invitations implemented.
- [ ] Admin and Member roles enforced.
- [ ] Unauthorized access returns 403.
- [ ] Task creation implemented.
- [ ] Task retrieval implemented.
- [ ] Task editing implemented.
- [ ] Task deletion implemented.
- [ ] Drag-and-drop implemented using @hello-pangea/dnd.
- [ ] Task positions persist in PostgreSQL.
- [ ] Concurrent moves handled safely.
- [ ] Rich text descriptions implemented.
- [ ] Priorities implemented.
- [ ] Due dates implemented.
- [ ] Task assignments implemented.
- [ ] Subtasks implemented.
- [ ] Comments implemented.
- [ ] Socket.io authentication implemented.
- [ ] Workspace rooms authorized.
- [ ] task_created event implemented.
- [ ] task_updated event implemented.
- [ ] task_deleted event implemented.
- [ ] Redux real-time synchronization implemented.
- [ ] Analytics endpoint implemented.
- [ ] Total task count displayed.
- [ ] Completed task count displayed.
- [ ] Pending task count displayed.
- [ ] Completion percentage displayed.
- [ ] Overdue tasks calculated correctly.
- [ ] Recharts line chart implemented.
- [ ] Recharts pie chart implemented.
- [ ] Responsive UI implemented.
- [ ] Automated tests executed.
- [ ] Production build verified.
- [ ] README.md completed.
- [ ] Environment secrets protected.
- [ ] Practice evaluation completed.
- [ ] Evaluation issues resolved.
- [ ] Final submission ready.

## 16. Hackathon Details

Project: KANBAN Board for Task Management

Difficulty: Hard

Contest start: December 5, 2026, 03:00 PM

Submission deadline: December 6, 2026, 11:37 PM

Team size: 1–3 members.

Complete the project, perform practice evaluations, resolve failed requirements, and prepare the GitHub repository link as required by the official project brief.

Do not perform final submission or push to an external repository without explicit user approval.