import { hash } from 'bcryptjs';
import { env } from '../config/env';
import { canManage } from '../config/roles';
import * as usersRepo from '../repositories/users';
import { recordAudit } from './audit';
import { Errors } from '../utils/appError';
import { sameId, toPublicUser } from '../utils/format';
import { AuthUser, PageMeta, RequestContext, UserRow } from '../types';
import { CreateUserInput, ListUsersQuery, UpdateStatusInput, UpdateUserInput } from '../schemas/users';

/** Ambil target + pastikan aktor berhak mengelola peran target. */
const loadManageable = async (actor: AuthUser, id: string): Promise<UserRow> => {
  const target = await usersRepo.findById(id);
  if (!target) throw Errors.notFound();
  if (!canManage(actor.peran, target.peran)) throw Errors.forbidden();
  return target;
};

export const listUsers = async (
  actor: AuthUser,
  query: ListUsersQuery,
): Promise<{ data: ReturnType<typeof toPublicUser>[]; meta: PageMeta }> => {
  // ADMIN hanya melihat akun KASIR; SUPERADMIN melihat semua (boleh filter peran).
  const peran = actor.peran === 'ADMIN' ? 'KASIR' : query.peran;
  const { rows, total } = await usersRepo.list({
    q: query.q || undefined,
    peran,
    isActive: query.status === undefined ? undefined : query.status === 'AKTIF',
    offset: (query.page - 1) * query.per_page,
    limit: query.per_page,
  });
  return {
    data: rows.map(toPublicUser),
    meta: {
      current_page: query.page,
      per_page: query.per_page,
      total,
      last_page: Math.max(1, Math.ceil(total / query.per_page)),
    },
  };
};

export const getUser = async (actor: AuthUser, id: string) => toPublicUser(await loadManageable(actor, id));

export const createUser = async (actor: AuthUser, input: CreateUserInput, ctx: RequestContext) => {
  if (!canManage(actor.peran, input.peran)) throw Errors.forbidden();
  if (await usersRepo.emailExists(input.email)) throw Errors.emailTaken();

  const user = await usersRepo.insert({
    nama_lengkap: input.nama_lengkap,
    email: input.email,
    password_hash: await hash(input.password, env.BCRYPT_COST),
    peran: input.peran,
  });

  await recordAudit({
    userId: actor.user_id,
    email: actor.email,
    action: 'USER_CREATED',
    endpoint: ctx.endpoint,
    ip: ctx.ip,
    dataId: user.user_id,
    keterangan: `${user.email} · peran ${user.peran}`,
  });
  return toPublicUser(user);
};

export const updateUser = async (actor: AuthUser, id: string, input: UpdateUserInput, ctx: RequestContext) => {
  const target = await loadManageable(actor, id);
  const changes: usersRepo.UserChanges = {};

  if (input.nama_lengkap !== undefined) changes.nama_lengkap = input.nama_lengkap;

  if (input.email !== undefined && input.email !== target.email) {
    if (await usersRepo.emailExists(input.email, target.user_id)) throw Errors.emailTaken();
    changes.email = input.email;
  }

  if (input.peran !== undefined && input.peran !== target.peran) {
    // Hanya SUPERADMIN yang boleh mengubah peran, dan tidak untuk akunnya sendiri
    // (mencegah sistem kehilangan SUPERADMIN).
    if (actor.peran !== 'SUPERADMIN') throw Errors.forbidden();
    if (sameId(actor.user_id, target.user_id)) {
      throw Errors.selfProtection('Anda tidak dapat mengubah peran akun sendiri.');
    }
    changes.peran = input.peran;
  }

  if (input.password_baru !== undefined) {
    changes.password_hash = await hash(input.password_baru, env.BCRYPT_COST);
  }

  const updated = await usersRepo.update(target.user_id, changes);
  if (!updated) throw Errors.saveFailed();

  await recordAudit({
    userId: actor.user_id,
    email: actor.email,
    action: 'USER_UPDATED',
    endpoint: ctx.endpoint,
    ip: ctx.ip,
    dataId: target.user_id,
    keterangan: `${target.email} · diubah: ${
      [
        changes.nama_lengkap !== undefined && 'nama',
        changes.email !== undefined && `email → ${changes.email}`,
        changes.peran !== undefined && `peran ${target.peran} → ${changes.peran}`,
        changes.password_hash !== undefined && 'kata sandi',
      ]
        .filter(Boolean)
        .join(', ') || 'tanpa perubahan'
    }`,
  });
  return toPublicUser(updated);
};

export const setUserStatus = async (actor: AuthUser, id: string, input: UpdateStatusInput, ctx: RequestContext) => {
  const target = await loadManageable(actor, id);
  const active = input.status === 'AKTIF';

  if (!active && sameId(actor.user_id, target.user_id)) {
    throw Errors.selfProtection('Anda tidak dapat menonaktifkan akun sendiri.');
  }

  const updated = await usersRepo.update(target.user_id, { is_active: active });
  if (!updated) throw Errors.saveFailed();

  await recordAudit({
    userId: actor.user_id,
    email: actor.email,
    action: 'USER_STATUS_CHANGED',
    endpoint: ctx.endpoint,
    ip: ctx.ip,
    dataId: target.user_id,
    keterangan: `${target.email} · ${target.is_active ? 'AKTIF' : 'NONAKTIF'} → ${input.status}`,
  });
  return toPublicUser(updated);
};
