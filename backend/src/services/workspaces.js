import { ApiError } from '../middleware/errors.js';
import { publicUser } from './auth.js';

const memberView = { user: { select: publicUser } };
const missing = () => new ApiError(404, 'NOT_FOUND', 'Resource not found');
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'Workspace permission required');
const conflict = message => new ApiError(409, 'CONFLICT', message);
const memberKey = (workspaceId, userId) => ({ workspaceId_userId: { workspaceId, userId } });

export async function createWorkspace(db, user, { name }) {
  const workspace = await db.workspace.create({ data: {
    name, ownerId: user.id, members: { create: { userId: user.id, role: 'Admin' } }
  } });
  return { ...workspace, role: 'Admin' };
}
export async function listWorkspaces(db, user) {
  const rows = await db.workspaceMember.findMany({
    where: { userId: user.id }, include: { workspace: true }, orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }]
  });
  return rows.map(({ workspace, role }) => ({ ...workspace, role }));
}

async function lockWorkspace(tx, id) {
  const rows = await tx.$queryRaw`SELECT "ownerId" FROM "Workspace" WHERE id = ${id}::uuid FOR UPDATE`;
  if (!rows.length) throw missing();
  return rows[0];
}

// Read access and mutations are serialized with revocation on the same workspace.
export function withWorkspace(db, id, user, adminOnly, action) {
  return db.$transaction(async tx => {
    const workspace = await lockWorkspace(tx, id);
    const member = await tx.workspaceMember.findUnique({ where: memberKey(id, user.id) });
    if (!member || (adminOnly && member.role !== 'Admin')) throw forbidden();
    return action(tx, { id, ownerId: workspace.ownerId, member, user });
  });
}

export async function details(tx, { id, member }) {
  return { ...await tx.workspace.findUniqueOrThrow({ where: { id } }), role: member.role };
}
export function members(tx, { id }) {
  return tx.workspaceMember.findMany({ where: { workspaceId: id }, include: memberView, orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }] });
}
export async function invite(tx, { id, user }, { email, role }) {
  const account = await tx.user.findUnique({ where: { email }, select: { id: true } });
  if (!account) throw new ApiError(404, 'ACCOUNT_REQUIRED', 'Recipient must register first');
  if (await tx.workspaceMember.findUnique({ where: memberKey(id, account.id) })) throw conflict('Already a member');
  const now = new Date();
  const where = { workspaceId: id, email, status: 'Pending' };
  await tx.workspaceInvitation.updateMany({ where: { ...where, expiresAt: { lte: now } }, data: { status: 'Expired' } });
  if (await tx.workspaceInvitation.findFirst({ where })) throw conflict('Invitation already pending');
  return tx.workspaceInvitation.create({ data: {
    workspaceId: id, invitedBy: user.id, email, role, expiresAt: new Date(now.getTime() + 7 * 86400000)
  } });
}
export function invitations(db, user) {
  return db.workspaceInvitation.findMany({ include: { workspace: { select: { name: true } } }, where: { email: user.email, status: 'Pending', expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'asc' } });
}
export async function accept(db, user, id) {
  return db.$transaction(async tx => {
    const target = await tx.workspaceInvitation.findUnique({ where: { id } });
    if (!target) throw missing();
    if (target.email !== user.email) throw forbidden();
    await lockWorkspace(tx, target.workspaceId);
    const invitation = await tx.workspaceInvitation.findUniqueOrThrow({ where: { id } });
    const where = memberKey(invitation.workspaceId, user.id);
    const existing = await tx.workspaceMember.findUnique({ where, include: memberView });
    if (invitation.status === 'Accepted' && existing) return existing;
    if (existing || invitation.status !== 'Pending' || invitation.expiresAt <= new Date()) throw conflict('Invitation is no longer available');
    await tx.workspaceInvitation.update({ where: { id }, data: { status: 'Accepted', acceptedAt: new Date() } });
    return tx.workspaceMember.create({ data: { workspaceId: invitation.workspaceId, role: invitation.role, userId: user.id }, include: memberView });
  });
}
export async function revoke(tx, { id }, invitationId) {
  const invitation = await tx.workspaceInvitation.findFirst({ where: { id: invitationId, workspaceId: id } });
  if (!invitation) throw missing();
  if (invitation.status !== 'Pending') throw conflict('Invitation is no longer pending');
  await tx.workspaceInvitation.update({ where: { id: invitationId }, data: { status: 'Revoked' } });
}
export async function manageMember(tx, { id, ownerId }, userId, role) {
  const where = memberKey(id, userId);
  if (!await tx.workspaceMember.findUnique({ where })) throw missing();
  if (userId.toLowerCase() === ownerId && role !== 'Admin') throw conflict('Workspace owner must remain an Admin');
  if (role) return tx.workspaceMember.update({ where, data: { role }, include: memberView });
  const result = await tx.task.updateMany({ where: { workspaceId: id, assigneeId: userId }, data: { assigneeId: null } });
  if (result.count) await tx.workspace.update({ where: { id }, data: { revision: { increment: 1 } } });
  await tx.workspaceMember.delete({ where });
}

export function sentInvitations(tx, { id }) {
  return tx.workspaceInvitation.findMany({
    where: { workspaceId: id, status: 'Pending', expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'asc' }
  });
}
