import { z } from 'zod';
import { AUDIT_ACTIONS } from '../types';
import { optionalDate, optionalSearch, pageFields, refinePeriod } from './common';

export const listAuditQuerySchema = z
  .object({
    q: optionalSearch('q', 100),
    action_type: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.enum(AUDIT_ACTIONS, { errorMap: () => ({ message: 'Jenis aksi tidak dikenal.' }) }).optional(),
    ),
    tanggal_awal: optionalDate('Tanggal Awal'),
    tanggal_akhir: optionalDate('Tanggal Akhir'),
    ...pageFields,
  })
  .superRefine(refinePeriod);

export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
