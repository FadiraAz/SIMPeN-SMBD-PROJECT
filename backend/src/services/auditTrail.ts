import { Request, Response } from 'express';
import { AuditAction } from '../types';
import { currentUser, requestContext } from '../utils/format';
import { recordAudit } from './audit';

/**
 * Catat satu aksi pengguna yang sedang login ke audit_log: siapa (dari token),
 * kapan (waktu DB), endpoint, IP, id data, dan keterangan singkat.
 * Dipanggil SETELAH operasi berhasil. Gagal mencatat tidak menggagalkan operasi.
 */
export const catatAudit = (
  req: Request,
  res: Response,
  action: AuditAction,
  detail: { dataId?: string; keterangan?: string } = {},
): Promise<void> => {
  const actor = currentUser(res);
  const ctx = requestContext(req);
  return recordAudit({
    userId: actor.user_id,
    email: actor.email,
    action,
    endpoint: ctx.endpoint,
    ip: ctx.ip,
    dataId: detail.dataId ?? null,
    keterangan: detail.keterangan ?? null,
  });
};

/** 280830 -> "Rp 280.830" (untuk keterangan audit). */
export const rupiah = (n: number | null | undefined): string =>
  n === null || n === undefined ? '-' : `Rp ${Math.round(n).toLocaleString('id-ID')}`;

/** Daftar kolom yang dikirim pada koreksi, mis. "tanggal, item". */
export const kolomDiubah = (input: object, label: Record<string, string>): string => {
  const kolom = Object.keys(input)
    .filter((k) => (input as Record<string, unknown>)[k] !== undefined)
    .map((k) => label[k] ?? k);
  return kolom.length ? `diubah: ${kolom.join(', ')}` : 'tanpa perubahan kolom';
};
