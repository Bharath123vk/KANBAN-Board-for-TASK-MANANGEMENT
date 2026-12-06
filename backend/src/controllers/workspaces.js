import * as workspace from '../services/workspaces.js';

import { serialize } from '../sockets/workspaces.js';

export function scoped(db, action, { admin = false, status = 200, removeMember = false } = {}) {
  return async (req, res) => {
    const execute = () => workspace.withWorkspace(db, req.params.id, req.user, admin,
      (tx, scope) => action(tx, scope, req.input, req.params));
    const collaboration = req.app.locals.collaboration;
    const result = removeMember ? await serialize(collaboration, req.params.id, async () => {
      const data = await execute();
      collaboration?.removeMember(req.params.id.toLowerCase(), req.params.userId);
      return data;
    }) : await execute();
    if (status === 204) return res.status(status).end();
    res.status(status).json(result);
  };
}
