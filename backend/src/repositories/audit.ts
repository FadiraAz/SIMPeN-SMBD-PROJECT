import { getRequest, sql } from '../config/db';
import { likePattern } from '../utils/format';
import { AuditAction } from '../types';

export interface AuditEntry {
  userId: string | null;
  email: string;
  action: AuditAction;
  endpoint: string | null;
  ip: string;
  /** Id data yang diubah (transaksi, supply, produk, pengguna). */
  dataId?: string | null;
  /** Ringkasan yang mudah dibaca, mis. "TRX-20261210-0001 · SD Negeri 1 · Rp 280.830". */
  keterangan?: string | null;
}

/** audit_log bersifat append-only (AC-12): hanya ada INSERT. */
export const insertAudit = async (e: AuditEntry): Promise<void> => {
  const req = await getRequest();
  await req
    .input('user_id', sql.UniqueIdentifier, e.userId)
    .input('email', sql.NVarChar(100), e.email.slice(0, 100))
    .input('action_type', sql.VarChar(30), e.action)
    .input('endpoint', sql.NVarChar(200), e.endpoint)
    .input('ip_address', sql.VarChar(45), e.ip)
    .input('data_id', sql.UniqueIdentifier, e.dataId ?? null)
    .input('keterangan', sql.NVarChar(300), e.keterangan ? e.keterangan.slice(0, 300) : null).query(`
      INSERT INTO dbo.audit_log (user_id, email, action_type, endpoint, ip_address, data_id, keterangan)
      VALUES (@user_id, @email, @action_type, @endpoint, @ip_address, @data_id, @keterangan)
    `);
};

export interface AuditRow {
  log_id: string;
  user_id: string | null;
  email: string;
  action_type: AuditAction;
  endpoint: string | null;
  ip_address: string;
  data_id: string | null;
  keterangan: string | null;
  created_at: Date;
}

/** Daftar audit log (read-only), terbaru di atas. */
export const list = async (f: {
  q?: string;
  action?: AuditAction;
  tanggalAwal?: string;
  tanggalAkhir?: string;
  offset: number;
  limit: number;
}): Promise<{ rows: AuditRow[]; total: number }> => {
  const where = `
    WHERE (@q IS NULL OR email LIKE @q)
      AND (@action IS NULL OR action_type = @action)
      AND (@awal IS NULL OR CAST(created_at AS DATE) >= CAST(@awal AS DATE))
      AND (@akhir IS NULL OR CAST(created_at AS DATE) <= CAST(@akhir AS DATE))`;
  const req = await getRequest();
  const r = await req
    .input('q', sql.NVarChar(310), likePattern(f.q))
    .input('action', sql.VarChar(30), f.action ?? null)
    .input('awal', sql.VarChar(10), f.tanggalAwal ?? null)
    .input('akhir', sql.VarChar(10), f.tanggalAkhir ?? null)
    .input('offset', sql.Int, f.offset)
    .input('limit', sql.Int, f.limit).query(`
      SELECT log_id, user_id, email, action_type, endpoint, ip_address, data_id, keterangan, created_at
      FROM dbo.audit_log ${where}
      ORDER BY created_at DESC, log_id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total FROM dbo.audit_log ${where};
    `);
  const sets = r.recordsets as unknown as [AuditRow[], { total: number }[]];
  return { rows: sets[0], total: sets[1][0]?.total ?? 0 };
};
