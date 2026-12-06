import { z } from 'zod';
import sanitizeHtml from 'sanitize-html';

const text = limit => z.string().trim().min(1).max(limit).refine(value => !value.includes('\0'));
const title = text(300);
const description = z.string().max(60000).refine(value => !value.includes('\0')).transform(value => sanitizeHtml(value, {
  allowedTags: ['p','br','strong','b','em','i','u','s','ul','ol','li','blockquote','code','pre','h1','h2','h3','a'],
  allowedAttributes: { a: ['href','title'] },
  allowedSchemes: ['https','http','mailto'],
  allowProtocolRelative: false
}));
const dueDate = z.union([z.iso.date(), z.iso.datetime({ offset: true })])
  .transform(value => new Date(value)).pipe(z.date()).nullable();
const nonempty = fields => Object.keys(fields).length > 0;
export const createTaskBody = z.strictObject({
  title,
  description: description.optional(),
  status: z.enum(['Pending','Processing','Done']).optional(),
  priority: z.enum(['Low','Medium','High']).optional(),
  order: z.number().int().min(0).max(2147483647).optional(),
  dueDate: dueDate.optional(),
  assigneeId: z.uuid().nullable().optional()
});
export const updateTaskBody = createTaskBody.partial().refine(nonempty);
export const subtaskBody = z.strictObject({ title, isCompleted: z.boolean().optional() });
export const updateSubtaskBody = subtaskBody.partial().refine(nonempty);
export const commentBody = z.strictObject({ content: text(10000) });
