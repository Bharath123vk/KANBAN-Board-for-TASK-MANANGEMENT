import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
const parsed = z.object({
  DATABASE_URL: z.url().regex(/^postgres(ql)?:\/\//),
  JWT_SECRET: z.string().min(1),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.union([z.url(), z.literal('')]).optional()
}).safeParse(process.env);

if (!parsed.success) {
  throw new Error('Invalid configuration: ' + parsed.error.issues.map(issue => issue.path.join('.')).join(', '));
}
export const env = parsed.data;
