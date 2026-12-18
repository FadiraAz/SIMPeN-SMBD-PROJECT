import { z } from 'zod';
import { MSG_PASSWORD_CONFIRM, requiredString, strongPassword, emailField } from './common';

export const loginSchema = z.object({
  email: requiredString('Email', 100).toLowerCase(),
  password: z
    .string({
      required_error: 'Kolom Kata Sandi wajib diisi.',
      invalid_type_error: 'Kolom Kata Sandi wajib diisi.',
    })
    .min(1, 'Kolom Kata Sandi wajib diisi.'),
});

export const updateAccountSchema = z
  .object({
    nama_lengkap: requiredString('Nama Lengkap', 100).optional(),
    email: emailField.optional(),
    password_lama: z.string().optional(),
    password_baru: strongPassword(MSG_PASSWORD_CONFIRM).optional(),
    konfirmasi_password: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.nama_lengkap === undefined && d.email === undefined && d.password_baru === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
    if (d.password_baru !== undefined) {
      if (!d.password_lama) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['password_lama'],
          message: 'Kolom Kata Sandi Lama wajib diisi.',
        });
      }
      if (d.konfirmasi_password !== d.password_baru) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['konfirmasi_password'],
          message: MSG_PASSWORD_CONFIRM,
          params: { code: 'ERR-VAL-06' },
        });
      }
    }
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
