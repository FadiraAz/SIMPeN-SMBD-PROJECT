import { compare, hashSync } from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { MENU_BY_ROLE } from '../config/roles';
import * as usersRepo from '../repositories/users';
import { recordAudit } from './audit';
import { Errors } from '../utils/appError';
import { AuthUser, RequestContext } from '../types';
import { LoginInput } from '../schemas/auth';

// Hash palsu: dipakai agar waktu respons tetap sama walau email tidak ada
// (mencegah user enumeration lewat perbedaan waktu).
const DUMMY_HASH = hashSync('timing-guard', env.BCRYPT_COST);

export const login = async (input: LoginInput, ctx: RequestContext) => {
  const user = await usersRepo.findUser(input.email, 'email');
  const passwordOk = await compare(input.password, user?.password_hash ?? DUMMY_HASH);

  // Pesan selalu generik: kredensial salah / akun nonaktif / email tidak ada (BR-01..03).
  if (!user || !user.is_active || !passwordOk) {
    await recordAudit({
      userId: user?.user_id ?? null,
      email: input.email,
      action: 'LOGIN_FAILED',
      endpoint: ctx.endpoint,
      ip: ctx.ip,
    });
    throw Errors.invalidCredentials();
  }

  await usersRepo.touchLastLogin(user.user_id);
  await recordAudit({
    userId: user.user_id,
    email: user.email,
    action: 'LOGIN_SUCCESS',
    endpoint: ctx.endpoint,
    ip: ctx.ip,
  });

  const token = jwt.sign({ email: user.email, peran: user.peran }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: user.user_id,
    expiresIn: env.JWT_EXPIRES_IN,
  });

  return {
    token,
    token_type: 'Bearer',
    expires_in: env.JWT_EXPIRES_IN,
    user: {
      user_id: user.user_id,
      nama_lengkap: user.nama_lengkap,
      email: user.email,
      peran: user.peran,
    },
    menu: MENU_BY_ROLE[user.peran],
  };
};

export const logout = async (actor: AuthUser, ctx: RequestContext): Promise<void> => {
  // JWT stateless: klien membuang token. Server hanya mencatat audit.
  await recordAudit({
    userId: actor.user_id,
    email: actor.email,
    action: 'LOGOUT',
    endpoint: ctx.endpoint,
    ip: ctx.ip,
  });
};

export const me = (actor: AuthUser) => ({
  user_id: actor.user_id,
  nama_lengkap: actor.nama_lengkap,
  email: actor.email,
  peran: actor.peran,
  menu: MENU_BY_ROLE[actor.peran],
});
