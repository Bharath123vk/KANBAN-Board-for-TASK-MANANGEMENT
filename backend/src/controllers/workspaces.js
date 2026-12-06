import * as workspace from '../services/workspaces.js';

export function scoped(db, action, { admin = false, status = 200 } = {}) {
  return async (req, res) => {
    const result = await workspace.withWorkspace(db, req.params.id, req.user, admin,
      (tx, scope) => action(tx, scope, req.input, req.params));
    if (status === 204) return res.status(status).end();
    res.status(status).json(result);
  };
}
