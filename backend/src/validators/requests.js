import { z } from 'zod';
import { ApiError } from '../middleware/errors.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(1).refine(value => Buffer.byteLength(value) <= 72);
const role = z.enum(['Admin', 'Member']);
export const registerBody = z.strictObject({ email, password: password.pipe(z.string().min(8)) });
export const loginBody = z.strictObject({ email, password });
export const workspaceBody = z.strictObject({ name: z.string().trim().min(1).max(200) });
export const invitationBody = z.strictObject({ email, role: role.default('Member') });
export const roleBody = z.strictObject({ role });
const empty = z.strictObject({});

export function validate(body = empty, keys = []) {
  const params = z.strictObject(Object.fromEntries(keys.map(key => [key, z.uuid()])));
  return (req, _res, next) => {
    const data = body.safeParse(req.body === undefined ? {} : req.body);
    if (!data.success || !params.safeParse(req.params).success || !empty.safeParse(req.query).success) {
      throw new ApiError(400, 'INVALID_REQUEST', 'Invalid request fields');
    }
    req.input = data.data;
    next();
  };
}
