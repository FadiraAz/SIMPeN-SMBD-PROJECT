import { compare, hash } from 'bcryptjs';
import { env } from '../config/env';
import * as usersRepo from '../repositories/users';
import { recordAudit } from './audit';
import { Errors } from '../utils/appError';
import { toPublicUser } from '../utils/format';
import { AuthUser, RequestContext } from '../types';
import { UpdateAccountInput } from '../schemas/auth';

export const getAccount = async (actor: AuthUser) => {
  const user = await usersRepo.findById(actor.user_id);
  if (!user) throw Errors.sessionExpired();
  return toPublicUser(user);
};

/** Ubah profil dan/atau kata sandi milik sendiri. Peran & status TIDAK bisa diubah dari sini. */
export const updateAccount = async (actor: AuthUser, input: UpdateAccountInput, ctx: RequestContext) => {
  const user = await usersRepo.findById(actor.user_id);
  if (!user) throw Errors.sessionExpired();

  const changes: usersRepo.UserChanges = {};
  const profileChanged = input.nama_lengkap !== undefined || input.email !== undefined;

  if (input.nama_lengkap !== undefined) changes.nama_lengkap = input.nama_lengkap;

  if (input.email !== undefined && input.email !== user.email) {
    if (await usersRepo.emailExists(input.email, user.user_id)) throw Errors.emailTaken();
    changes.email = input.email;
  }

  if (input.password_baru !== undefined) {
    const oldOk = await compare(input.password_lama as string, user.password_hash);
    if (!oldOk) throw Errors.wrongOldPassword();
    changes.password_hash = await hash(input.password_baru, env.BCRYPT_COST);
  }

  const updated = await usersRepo.update(user.user_id, changes);
  if (!updated) throw Errors.saveFailed();

  if (profileChanged) {
    await recordAudit({
      userId: user.user_id,
      email: updated.email,
      action: 'ACCOUNT_UPDATED',
      endpoint: ctx.endpoint,
      ip: ctx.ip,
    });
  }
  if (input.password_baru !== undefined) {
    await recordAudit({
      userId: user.user_id,
      email: updated.email,
      action: 'PASSWORD_CHANGED',
      endpoint: ctx.endpoint,
      ip: ctx.ip,
    });
  }

  return {
    user_id: updated.user_id,
    nama_lengkap: updated.nama_lengkap,
    email: updated.email,
    peran: updated.peran,
  };
};
