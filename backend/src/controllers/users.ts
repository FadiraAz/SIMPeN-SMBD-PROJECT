import { Request, Response } from 'express';
import * as usersService from '../services/users';
import { createUserSchema, listUsersQuerySchema, updateStatusSchema, updateUserSchema } from '../schemas/users';
import { parse } from '../utils/validate';
import { created, success } from '../utils/response';
import { assertUuid, currentUser, requestContext } from '../utils/format';
import { Errors } from '../utils/appError';

export const listUsers = async (req: Request, res: Response): Promise<void> => {
  const query = parse(listUsersQuerySchema, req.query);
  const { data, meta } = await usersService.listUsers(currentUser(res), query);
  const message = data.length === 0 ? 'Data tidak ditemukan.' : 'OK';
  success(res, data, message, 200, meta);
};

export const getUser = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  success(res, await usersService.getUser(currentUser(res), id), 'OK');
};

export const createUser = async (req: Request, res: Response): Promise<void> => {
  const input = parse(createUserSchema, req.body);
  const data = await usersService.createUser(currentUser(res), input, requestContext(req));
  created(res, data, 'Pengguna berhasil ditambahkan');
};

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(updateUserSchema, req.body);
  const data = await usersService.updateUser(currentUser(res), id, input, requestContext(req));
  success(res, data, 'Perubahan pengguna berhasil disimpan');
};

export const updateUserStatus = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(updateStatusSchema, req.body);
  const data = await usersService.setUserStatus(currentUser(res), id, input, requestContext(req));
  success(res, data, 'Status pengguna diperbarui');
};

/** Akun tidak pernah dihapus, hanya dinonaktifkan (AC-07) -> selalu 405 ERR-BIZ-01. */
export const deleteUser = async (_req: Request, _res: Response): Promise<void> => {
  throw Errors.cannotDelete();
};
