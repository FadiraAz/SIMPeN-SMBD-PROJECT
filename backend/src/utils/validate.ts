import { z } from 'zod';
import { ValidationError } from './appError';

/**
 * Validasi input dengan zod (AC-13). Gagal -> 422.
 * error_code default ERR-VAL-01; schema boleh menyetel kode lain lewat
 * `params: { code: 'ERR-VAL-06' }` pada issue custom.
 */
export const parse = <S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> => {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;

  const issues = result.error.issues;
  const first = issues[0];
  const code: string = (first.code === 'custom' && first.params?.code) || 'ERR-VAL-01';

  throw new ValidationError(
    code,
    first.message,
    issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
  );
};
