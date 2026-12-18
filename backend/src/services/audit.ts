import { insertAudit, AuditEntry } from '../repositories/audit';

/**
 * Catat audit. Kegagalan pencatatan TIDAK boleh menggagalkan operasi utama
 * (TSD 3.3b: kegagalan pencatat LOGOUT tidak menggagalkan logout).
 */
export const recordAudit = async (entry: AuditEntry): Promise<void> => {
  try {
    await insertAudit(entry);
  } catch (e) {
    console.error('Gagal menulis audit_log:', (e as Error).message);
  }
};
