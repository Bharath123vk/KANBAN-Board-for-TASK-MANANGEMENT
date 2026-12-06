import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../middleware/errors.js';

export const publicUser = { id: true, email: true, role: true };
const cost = 12;
// Valid bcrypt setting for the unknown-account comparison.
const dummyHash = '$2b$12$' + '.'.repeat(53);
const unauthorized = () => new ApiError(401, 'UNAUTHORIZED', 'Valid credentials required');
function session(user) {
  const token = jwt.sign({}, env.JWT_SECRET, { subject: user.id, algorithm: 'HS256', expiresIn: '8h' });
  return { token, user };
}
export async function register(db, { email, password }) {
  const passwordHash = await bcrypt.hash(password, cost);
  try {
    return session(await db.user.create({ data: { email, passwordHash }, select: publicUser }));
  } catch (error) {
    if (error.code === 'P2002') throw new ApiError(409, 'EMAIL_IN_USE', 'Email already registered');
    throw error;
  }
}
export async function login(db, { email, password }) {
  const account = await db.user.findUnique({ where: { email }, select: { ...publicUser, passwordHash: true } });
  const matches = await bcrypt.compare(password, account?.passwordHash ?? dummyHash);
  if (!account || !matches) throw unauthorized();
  const { id, role } = account;
  return session({ id, role, email: account.email });
}
export function bearer(header) {
  return header?.match(/^Bearer ([^\s]+)$/i)?.[1];
}
export async function verifyUser(db, token) {
  let claims;
  try {
    claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized();
  }
  if (!Number.isInteger(claims.exp) || !z.uuid().safeParse(claims.sub).success) throw unauthorized();
  const user = await db.user.findUnique({ where: { id: claims.sub }, select: publicUser });
  if (!user) throw unauthorized();
  return user;
}
