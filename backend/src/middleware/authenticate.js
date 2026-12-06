import { bearer, verifyUser } from '../services/auth.js';

export function authenticate(db) {
  return async (req, _res, next) => {
    req.user = await verifyUser(db, bearer(req.get('authorization')));
    next();
  };
}
