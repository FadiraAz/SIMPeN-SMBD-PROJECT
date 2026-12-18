import * as auditRepo from '../repositories/audit';
import { ListAuditQuery } from '../schemas/audit';
import { pageMeta, toJakartaIso } from '../utils/format';

type Jenis = 'penjualan' | 'supply' | 'produk' | 'paket';

const JENIS_AKSI: Partial<Record<auditRepo.AuditRow['action_type'], Jenis>> = {
  SALE_CREATED: 'penjualan',
  SALE_UPDATED: 'penjualan',
  SALE_NOTA_UPLOADED: 'penjualan',
  SALE_NOTA_VERIFIED: 'penjualan',
  SUPPLY_CREATED: 'supply',
  SUPPLY_UPDATED: 'supply',
  SUPPLY_NOTA_UPLOADED: 'supply',
  SUPPLY_NOTA_VERIFIED: 'supply',
  PRODUCT_CREATED: 'produk',
  PRODUCT_UPDATED: 'produk',
  PRODUCT_STATUS_CHANGED: 'produk',
  PACKAGE_CREATED: 'paket',
  PACKAGE_UPDATED: 'paket',
  BID_CREATED: 'paket',
  BID_RESULT: 'paket',
  CONTRACT_CREATED: 'paket',
  DOCUMENT_UPLOADED: 'paket',
  DOCUMENT_REVIEWED: 'paket',
};

/** Tautan ke data terkait. Baris lama tanpa data_id: id dibaca dari endpoint. */
const tautan = (row: auditRepo.AuditRow): { jenis: Jenis; id: string } | null => {
  const jenis = JENIS_AKSI[row.action_type];
  if (!jenis) return null;
  if (row.data_id) return { jenis, id: row.data_id };
  const m = /\/(sales|supplies|products|packages)\/([0-9a-f-]{36})/i.exec(row.endpoint ?? '');
  return m ? { jenis, id: m[2] } : null;
};

/** Halaman Audit Log (hanya SUPERADMIN, read-only). */
export const listAuditLogs = async (q: ListAuditQuery) => {
  const { rows, total } = await auditRepo.list({
    q: q.q,
    action: q.action_type,
    tanggalAwal: q.tanggal_awal,
    tanggalAkhir: q.tanggal_akhir,
    offset: (q.page - 1) * q.per_page,
    limit: q.per_page,
  });
  return {
    data: rows.map((r) => ({
      log_id: r.log_id,
      waktu: toJakartaIso(r.created_at),
      user_id: r.user_id,
      email: r.email,
      action_type: r.action_type,
      endpoint: r.endpoint,
      ip_address: r.ip_address,
      keterangan: r.keterangan,
      tautan: tautan(r),
    })),
    meta: pageMeta(q.page, q.per_page, total),
  };
};
