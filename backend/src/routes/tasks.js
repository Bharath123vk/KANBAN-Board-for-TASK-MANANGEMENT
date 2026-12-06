import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../validators/requests.js';
import * as body from '../validators/tasks.js';
import * as tasks from '../services/tasks.js';
import { taskController } from '../controllers/tasks.js';

import { workspaceAnalytics } from '../services/analytics.js';

export function taskRouter(db) {
  const router = Router();
  const route = (method, path, resource, schema, action, status) => {
    router[method](path, authenticate(db), validate(schema, ['id']), taskController(db, resource, action, status));
  };
  route('get', '/workspaces/:id/analytics', 'workspace', undefined, workspaceAnalytics);
  route('get', '/workspaces/:id/tasks', 'workspace', undefined, tasks.listTasks);
  route('post', '/workspaces/:id/tasks', 'workspace', body.createTaskBody, tasks.createTask, 201);
  route('get', '/tasks/:id', 'task', undefined, tasks.readTask);
  route('put', '/tasks/:id', 'task', body.updateTaskBody, tasks.updateTask);
  route('delete', '/tasks/:id', 'task', undefined, tasks.deleteTask, 204);
  route('post', '/tasks/:id/subtasks', 'task', body.subtaskBody, tasks.createSubtask, 201);
  route('put', '/subtasks/:id', 'subtask', body.updateSubtaskBody, tasks.updateSubtask);
  route('delete', '/subtasks/:id', 'subtask', undefined, tasks.deleteSubtask, 204);
  route('get', '/tasks/:id/comments', 'task', undefined, tasks.listComments);
  route('post', '/tasks/:id/comments', 'task', body.commentBody, tasks.createComment, 201);
  return router;
}
