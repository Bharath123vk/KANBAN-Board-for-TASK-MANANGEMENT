# React + Vite

Your React app is running at: **https://devenv-37682-318-app.devcompiler.t4e.in:8443**

## Quick Commands

```bash
# Vite is already running in the terminal below
# To run other commands, open a new terminal: Terminal → New Terminal

npm run build    # Build for production
npm install pkg  # Add new package
```

## Features

- ⚡ Vite - Fast HMR & build
- ⚛️ React 18 with Hooks
- 📦 Pre-installed: axios, react-router-dom
- 🔥 Hot reload enabled

## Need Help?

- Make changes to `src/App.jsx` - see updates instantly!
- Add routes with react-router-dom
- Make API calls with axios

## Workspace analytics

Open **Analytics** in a workspace to see task counts, overall completion, daily completions and assignment distribution. The dashboard refreshes after workspace task events and checks once per minute for newly overdue tasks.

Authenticated workspace members can call `GET /api/workspaces/:id/analytics` with a Bearer token. The response contains `totalTasks`, `pendingTasks`, `inProgressTasks`, `completedTasks`, `overdueTasks` and `completionPercentage`. The two chart series are `tasksCompletedOverTime` (UTC date and completed count) and `tasksByAssignee` (assigneeId, name and count). Unassigned work uses a null ID. Reopening a task removes its former completion from the history. An empty workspace returns zero metrics and empty series.
