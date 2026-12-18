import { Request, Response } from 'express';
import * as accountService from '../services/account';
import { updateAccountSchema } from '../schemas/auth';
import { parse } from '../utils/validate';
import { success } from '../utils/response';
import { currentUser, requestContext } from '../utils/format';

export const getAccount = async (_req: Request, res: Response): Promise<void> => {
  success(res, await accountService.getAccount(currentUser(res)), 'OK');
};

export const updateAccount = async (req: Request, res: Response): Promise<void> => {
  const input = parse(updateAccountSchema, req.body);
  const data = await accountService.updateAccount(currentUser(res), input, requestContext(req));
  success(res, data, 'Perubahan akun berhasil disimpan');
};
