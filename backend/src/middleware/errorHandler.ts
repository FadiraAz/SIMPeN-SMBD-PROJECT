import { NextFunction, Request, Response } from 'express';
import { sql } from '../config/db';
import { recordAudit } from '../services/audit';
import { AppError, Errors } from '../utils/appError';
import { failure } from '../utils/response';
import { requestContext } from '../utils/format';
import { AuthUser } from '../types';
import { logger } from '../utils/logger';

export const notFoundHandler = (_req: Request, res: Response): void => {
  failure(res, 404, 'ERR-DATA-01', 'Endpoint tidak ditemukan.');
};

// Express mengenali error handler dari jumlah argumennya (4), jadi `_next` wajib ada.
export const errorHandler = async (err: unknown, req: Request, res: Response, _next: NextFunction): Promise<void> => {
  // 1) Error terkontrol.
  if (err instanceof AppError) {
    // Setiap 403 ditulis ke audit_log sebagai ACCESS_DENIED (TSD 3.4).
    if (err.errorCode === 'ERR-AUTH-03') {
      const user = res.locals.user as AuthUser | undefined;
      if (user) {
        const ctx = requestContext(req);
        await recordAudit({
          userId: user.user_id,
          email: user.email,
          action: 'ACCESS_DENIED',
          endpoint: ctx.endpoint,
          ip: ctx.ip,
        });
      }
    }
    if (err.statusCode === 405) res.setHeader('Allow', 'GET, PATCH');
    res.status(err.statusCode).json(err.toResponse());
    return;
  }

  // 2) JSON body rusak.
  if ((err as { type?: string }).type === 'entity.parse.failed') {
    failure(res, 422, 'ERR-VAL-01', 'Format JSON tidak valid.');
    return;
  }

  // 3) Database tidak tersedia -> 503 (berlaku untuk semua endpoint).
  if (err instanceof sql.ConnectionError) {
    logger.error('Database tidak tersedia', { endpoint: requestContext(req).endpoint, error: err.message });
    const e = Errors.dbUnavailable();
    res.status(e.statusCode).json(e.toResponse());
    return;
  }

  // 4) Pelanggaran unique index (2627/2601): balapan yang lolos dari pengecekan awal.
  if (err instanceof sql.RequestError && (err.number === 2627 || err.number === 2601)) {
    const e = err.message.includes('UX_produk_nama_satuan')
      ? Errors.productDuplicate()
      : err.message.includes('UQ_transaksi_no')
        ? Errors.numberTaken('transaksi')
        : err.message.includes('UQ_supply_no')
          ? Errors.numberTaken('supply')
          : err.message.includes('UQ_paket_no')
            ? Errors.numberTaken('paket')
            : err.message.includes('UX_instansi_nama')
              ? Errors.duplicate('nama', 'Instansi dengan nama ini sudah terdaftar. Pilih dari daftar.')
              : err.message.includes('UQ_darurat_no_sk')
                ? Errors.duplicate('no_sk', 'Nomor SK status darurat ini sudah tercatat. Pilih dari daftar.')
                : err.message.includes('UX_penawaran_aktif')
                  ? Errors.flow('Paket ini sudah punya penawaran yang masih berlaku.')
                  : err.message.includes('UQ_kontrak_')
                    ? Errors.flow('Paket ini sudah punya kontrak.')
                    : err.message.includes('UQ_penggajian_periode')
                      ? Errors.duplicate('periode', 'Gaji periode ini sudah dihitung untuk pegawai tersebut.')
                      : err.message.includes('UX_pegawai_user')
                        ? Errors.duplicate('user_id', 'Akun ini sudah terhubung ke pegawai lain.')
                        : Errors.emailTaken();
    res.status(e.statusCode).json(e.toResponse());
    return;
  }

  // 5) Sisanya: 500 tanpa membocorkan detail ke klien. Log berisi konteks
  //    (waktu, user, endpoint, IP, pesan, stack) untuk ditelusuri di server.
  const user = res.locals.user as AuthUser | undefined;
  const ctx = requestContext(req);
  logger.error('Unhandled error', {
    user_id: user?.user_id ?? null,
    email: user?.email ?? null,
    endpoint: ctx.endpoint,
    ip: ctx.ip,
    error: err instanceof Error ? err.message : String(err),
    sql_number: err instanceof sql.RequestError ? err.number : undefined,
    stack: err instanceof Error ? err.stack : undefined,
  });
  const e = Errors.saveFailed();
  res.status(e.statusCode).json(e.toResponse());
};
