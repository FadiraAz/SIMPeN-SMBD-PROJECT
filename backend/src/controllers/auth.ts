import { Request, Response } from 'express';
import * as authService from '../services/auth';
import { loginSchema } from '../schemas/auth';
import { parse } from '../utils/validate';
import { success } from '../utils/response';
import { currentUser, requestContext } from '../utils/format';
import { AppError } from '../utils/appError';
import { catatLoginGagal, resetLogin } from '../middleware/loginLimiter';

/** POST /auth/login. Didahului middleware cekBatasLogin (maks. 5 gagal / 15 menit). */
export const login = async (req: Request, res: Response): Promise<void> => {
  const input = parse(loginSchema, req.body);
  let result: Awaited<ReturnType<typeof authService.login>>;
  try {
    result = await authService.login(input, requestContext(req));
  } catch (e) {
    if (e instanceof AppError && e.errorCode === 'ERR-AUTH-02') catatLoginGagal(req);
    throw e;
  }
  resetLogin(req);
  success(res, result, 'Login berhasil');
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  await authService.logout(currentUser(res), requestContext(req));
  success(res, null, 'Logout berhasil');
};

export const me = async (_req: Request, res: Response): Promise<void> => {
  success(res, authService.me(currentUser(res)), 'OK');
};
