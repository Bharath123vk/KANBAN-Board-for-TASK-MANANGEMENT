# Project Instructions

## Goal
Build a production-quality Kanban Task Management application satisfying every requirement in REQUIREMENTS.md. The project will be evaluated using hidden automated tests.

## Mandatory Technology Stack
- Frontend: React, Vite, Redux Toolkit, Tailwind CSS
- Drag and drop: @hello-pangea/dnd
- Charts: Recharts
- Backend: Node.js, Express
- Real-time communication: Socket.io
- Database: PostgreSQL
- ORM: Prisma
- Authentication: JWT and bcrypt

## Architecture
- Use separate frontend and backend directories.
- Use routes, controllers, services, middleware and database layers.
- Use reusable React components.
- Use JavaScript consistently.
- Use Docker Compose for local PostgreSQL.

## Mandatory Rules
- Read REQUIREMENTS.md before implementing any feature.
- Preserve the exact required API endpoints.
- Preserve status values: Pending, Processing, Done.
- Implement real functionality, not mock data or placeholder features.
- Validate all incoming API requests.
- Use JWT Bearer authentication for all protected endpoints.
- Enforce workspace membership and role-based authorization.
- Never expose password hashes or secrets.
- Use database transactions and concurrency control for task ordering.
- Authenticate Socket.io connections and authorize workspace rooms.
- Broadcast events only after successful database commits.
- Handle errors with appropriate HTTP status codes.
- Keep all timestamps in UTC.
- Never commit .env files or credentials.
- Commit dependency lockfiles and Prisma migrations.

## Testing
- Write automated integration tests for critical backend APIs.
- Test unauthorized workspace access, concurrent moves, overdue tasks and real-time events.
- Run relevant tests after implementing each feature.
- Fix failures before proceeding.
- Never claim tests passed unless they were actually executed successfully.

## Workflow
- Inspect existing code before making changes.
- Implement features incrementally.
- Execute necessary commands in the workspace.
- Do not unnecessarily rewrite working code.
- Maintain a checklist of completed and remaining requirements.
- Document setup and execution in README.md.
- Prioritize functionality, security and automated evaluation over decorative features.
