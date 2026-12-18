import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import * as usersRepo from '../repositories/users';
import { Errors } from '../utils/appError';
import { UUID_RE } from '../utils/format';
import { AuthUser } from '../types';

/**
 * Verifikasi JWT Bearer (AC-04). Token yang valid belum cukup: akun dicek ulang
 * ke database supaya akun yang dinonaktifkan langsung kehilangan akses dan
 * perubahan peran berlaku seketika.
 *   - header tidak ada            -> 401 ERR-AUTH-01
 *   - token invalid/kedaluwarsa   -> 401 ERR-AUTH-04
 */
export const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) throw Errors.unauthenticated();

  const token = header.slice('Bearer '.length).trim();
  if (!token) throw Errors.unauthenticated();

  let userId: string;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof decoded === 'string' || !decoded.sub || !UUID_RE.test(decoded.sub)) {
      throw new Error('payload tidak valid');
    }
    userId = decoded.sub;
  } catch {
    throw Errors.sessionExpired();
  }

  const user = await usersRepo.findById(userId);
  if (!user || !user.is_active) throw Errors.sessionExpired();

  const authUser: AuthUser = {
    user_id: user.user_id,
    nama_lengkap: user.nama_lengkap,
    email: user.email,
    peran: user.peran,
  };
  res.locals.user = authUser;
  next();
};
