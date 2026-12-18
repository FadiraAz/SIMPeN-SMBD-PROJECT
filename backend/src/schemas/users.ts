import { z } from 'zod';
import { MSG_PASSWORD, pesanPeran, requiredString, strongPassword, emailField } from './common';
import { PERAN } from '../types';

const peranField = z.enum(PERAN, {
  errorMap: () => ({ message: pesanPeran }),
});

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100, 'Parameter q maksimal 100 karakter.').optional(),
  peran: peranField.optional(),
  status: z
    .enum(['AKTIF', 'NONAKTIF'], { errorMap: () => ({ message: 'Status harus AKTIF atau NONAKTIF.' }) })
    .optional(),
  page: z.coerce
    .number({ invalid_type_error: 'Parameter page tidak valid.' })
    .int('Parameter page tidak valid.')
    .min(1, 'Parameter page tidak valid.')
    .default(1),
  per_page: z.coerce
    .number({ invalid_type_error: 'Parameter per_page tidak valid.' })
    .int('Parameter per_page tidak valid.')
    .min(1, 'Parameter per_page tidak valid.')
    .max(100, 'Parameter per_page maksimal 100.')
    .default(15),
});

export const createUserSchema = z.object({
  nama_lengkap: requiredString('Nama Lengkap', 100),
  email: emailField,
  password: strongPassword(MSG_PASSWORD),
  peran: peranField.default('KASIR'),
});

export const updateUserSchema = z
  .object({
    nama_lengkap: requiredString('Nama Lengkap', 100).optional(),
    email: emailField.optional(),
    peran: peranField.optional(),
    password_baru: strongPassword(MSG_PASSWORD).optional(),
  })
  .superRefine((d, ctx) => {
    if (
      d.nama_lengkap === undefined &&
      d.email === undefined &&
      d.peran === undefined &&
      d.password_baru === undefined
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

export const updateStatusSchema = z.object({
  status: z.enum(['AKTIF', 'NONAKTIF'], {
    errorMap: () => ({ message: 'Pilih status akun.' }),
  }),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
