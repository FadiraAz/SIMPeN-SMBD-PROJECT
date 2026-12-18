import { getRequest, sql } from '../config/db';
import { likePattern } from '../utils/format';
import type { JenisPengadaan } from '../domain/Pengadaan';

export interface ProdukRow {
  produk_id: string;
  nama_produk: string;
  kategori: string;
  satuan: string;
  jenis_pengadaan: JenisPengadaan;
  /** Harga masuk. NULL hanya untuk data lama sebelum migrasi 04. */
  harga_modal: number | null;
  harga_jual: number;
  status: 'AKTIF' | 'NONAKTIF';
  created_at: Date;
  updated_at: Date;
}

export interface ProductListFilter {
  q?: string;
  kategori?: string;
  jenis?: JenisPengadaan;
  status?: 'AKTIF' | 'NONAKTIF';
  offset: number;
  limit: number;
}

const COLS =
  'produk_id, nama_produk, kategori, satuan, jenis_pengadaan, harga_modal, harga_jual, status, created_at, updated_at';

const WHERE = `
  WHERE (@q IS NULL OR nama_produk LIKE @q)
    AND (@kategori IS NULL OR kategori = @kategori)
    AND (@jenis IS NULL OR jenis_pengadaan = @jenis)
    AND (@status IS NULL OR status = @status)`;

export const list = async (f: ProductListFilter): Promise<{ rows: ProdukRow[]; total: number }> => {
  const req = await getRequest();
  const r = await req
    .input('q', sql.NVarChar(310), likePattern(f.q))
    .input('kategori', sql.NVarChar(50), f.kategori ?? null)
    .input('status', sql.VarChar(10), f.status ?? null)
    .input('jenis', sql.VarChar(12), f.jenis ?? null)
    .input('offset', sql.Int, f.offset)
    .input('limit', sql.Int, f.limit).query(`
      SELECT ${COLS} FROM dbo.produk ${WHERE}
      ORDER BY nama_produk, produk_id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total FROM dbo.produk ${WHERE};
    `);
  const sets = r.recordsets as unknown as [ProdukRow[], { total: number }[]];
  return { rows: sets[0], total: sets[1][0]?.total ?? 0 };
};

export const categories = async (): Promise<string[]> => {
  const req = await getRequest();
  const r = await req.query<{ kategori: string }>('SELECT DISTINCT kategori FROM dbo.produk ORDER BY kategori');
  return r.recordset.map((x) => x.kategori);
};

export const findById = async (id: string): Promise<ProdukRow | null> => {
  const req = await getRequest();
  const r = await req
    .input('id', sql.UniqueIdentifier, id)
    .query<ProdukRow>(`SELECT ${COLS} FROM dbo.produk WHERE produk_id = @id`);
  return r.recordset[0] ?? null;
};

/** Produk berdasarkan daftar id (untuk validasi item transaksi/supply). Kunci map = id huruf kecil. */
export const findManyByIds = async (ids: string[]): Promise<Map<string, ProdukRow>> => {
  const unique = [...new Set(ids.map((id) => id.toLowerCase()))];
  const result = new Map<string, ProdukRow>();
  if (unique.length === 0) return result;

  const req = await getRequest();
  const names = unique.map((id, i) => {
    req.input(`p${i}`, sql.UniqueIdentifier, id);
    return `@p${i}`;
  });
  const r = await req.query<ProdukRow>(`SELECT ${COLS} FROM dbo.produk WHERE produk_id IN (${names.join(', ')})`);
  for (const row of r.recordset) result.set(row.produk_id.toLowerCase(), row);
  return result;
};

/** INSERT produk + riwayat harga awal (harga_lama NULL). Dipanggil di dalam withTransaction. */
export const insertWithHistory = async (
  newRequest: () => sql.Request,
  p: {
    nama_produk: string;
    kategori: string;
    satuan: string;
    jenis_pengadaan: JenisPengadaan;
    harga_modal: number;
    harga_jual: number;
    status: string;
  },
  userId: string,
): Promise<string> => {
  const r = await newRequest()
    .input('nama_produk', sql.NVarChar(150), p.nama_produk)
    .input('kategori', sql.NVarChar(50), p.kategori)
    .input('satuan', sql.NVarChar(30), p.satuan)
    .input('jenis', sql.VarChar(12), p.jenis_pengadaan)
    .input('harga_modal', sql.Decimal(14, 2), p.harga_modal)
    .input('harga_jual', sql.Decimal(14, 2), p.harga_jual)
    .input('status', sql.VarChar(10), p.status).query<{ produk_id: string }>(`
      INSERT INTO dbo.produk (nama_produk, kategori, satuan, jenis_pengadaan, harga_modal, harga_jual, status)
      OUTPUT INSERTED.produk_id
      VALUES (@nama_produk, @kategori, @satuan, @jenis, @harga_modal, @harga_jual, @status)
    `);
  const id = r.recordset[0].produk_id;
  await insertPriceHistory(
    newRequest,
    id,
    { jual: null, modal: null },
    { jual: p.harga_jual, modal: p.harga_modal },
    userId,
  );
  return id;
};

/** Satu baris histori: harga jual dan harga masuk sebelum/sesudah. */
export const insertPriceHistory = async (
  newRequest: () => sql.Request,
  produkId: string,
  lama: { jual: number | null; modal: number | null },
  baru: { jual: number; modal: number },
  userId: string,
): Promise<void> => {
  await newRequest()
    .input('produk_id', sql.UniqueIdentifier, produkId)
    .input('harga_lama', sql.Decimal(14, 2), lama.jual)
    .input('harga_baru', sql.Decimal(14, 2), baru.jual)
    .input('modal_lama', sql.Decimal(14, 2), lama.modal)
    .input('modal_baru', sql.Decimal(14, 2), baru.modal)
    .input('user_id', sql.UniqueIdentifier, userId).query(`
      INSERT INTO dbo.riwayat_harga (produk_id, harga_lama, harga_baru, harga_modal_lama, harga_modal_baru, diubah_oleh)
      VALUES (@produk_id, @harga_lama, @harga_baru, @modal_lama, @modal_baru, @user_id)
    `);
};

export interface ProductChanges {
  nama_produk?: string;
  kategori?: string;
  satuan?: string;
  jenis_pengadaan?: JenisPengadaan;
  /** harga_modal dan harga_jual selalu diubah bersamaan (harga jual dihitung dari harga masuk). */
  harga?: { modal: number; jual: number };
  status?: 'AKTIF' | 'NONAKTIF';
}

/** Update parsial + updated_at. Dipanggil di dalam withTransaction. */
export const update = async (newRequest: () => sql.Request, id: string, c: ProductChanges): Promise<void> => {
  const req = newRequest().input('id', sql.UniqueIdentifier, id);
  const sets = ['updated_at = SYSDATETIME()'];

  if (c.nama_produk !== undefined) {
    sets.push('nama_produk = @nama_produk');
    req.input('nama_produk', sql.NVarChar(150), c.nama_produk);
  }
  if (c.kategori !== undefined) {
    sets.push('kategori = @kategori');
    req.input('kategori', sql.NVarChar(50), c.kategori);
  }
  if (c.satuan !== undefined) {
    sets.push('satuan = @satuan');
    req.input('satuan', sql.NVarChar(30), c.satuan);
  }
  if (c.jenis_pengadaan !== undefined) {
    sets.push('jenis_pengadaan = @jenis');
    req.input('jenis', sql.VarChar(12), c.jenis_pengadaan);
  }
  if (c.harga !== undefined) {
    sets.push('harga_modal = @harga_modal', 'harga_jual = @harga_jual');
    req.input('harga_modal', sql.Decimal(14, 2), c.harga.modal);
    req.input('harga_jual', sql.Decimal(14, 2), c.harga.jual);
  }
  if (c.status !== undefined) {
    sets.push('status = @status');
    req.input('status', sql.VarChar(10), c.status);
  }

  await req.query(`UPDATE dbo.produk SET ${sets.join(', ')} WHERE produk_id = @id`);
};

// ------------------------------------------------------------- histori harga
export interface HistoriRow {
  riwayat_id: string;
  produk_id: string;
  nama_produk: string;
  harga_lama: number | null;
  harga_baru: number;
  harga_modal_lama: number | null;
  harga_modal_baru: number | null;
  waktu_perubahan: Date;
  diubah_oleh: string;
}

export const listPriceHistories = async (f: {
  produkId?: string;
  tanggalAwal?: string;
  tanggalAkhir?: string;
  offset: number;
  limit: number;
}): Promise<{ rows: HistoriRow[]; total: number }> => {
  const where = `
    WHERE (@produk_id IS NULL OR produk_id = @produk_id)
      AND (@awal IS NULL OR CAST(waktu_perubahan AS DATE) >= CAST(@awal AS DATE))
      AND (@akhir IS NULL OR CAST(waktu_perubahan AS DATE) <= CAST(@akhir AS DATE))`;
  const req = await getRequest();
  const r = await req
    .input('produk_id', sql.UniqueIdentifier, f.produkId ?? null)
    .input('awal', sql.VarChar(10), f.tanggalAwal ?? null)
    .input('akhir', sql.VarChar(10), f.tanggalAkhir ?? null)
    .input('offset', sql.Int, f.offset)
    .input('limit', sql.Int, f.limit).query(`
      SELECT riwayat_id, produk_id, nama_produk, harga_lama, harga_baru, harga_modal_lama, harga_modal_baru,
             waktu_perubahan, diubah_oleh
      FROM dbo.v_histori_harga ${where}
      ORDER BY waktu_perubahan DESC, riwayat_id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total FROM dbo.v_histori_harga ${where};
    `);
  const sets = r.recordsets as unknown as [HistoriRow[], { total: number }[]];
  return { rows: sets[0], total: sets[1][0]?.total ?? 0 };
};

export const countPriceHistories = async (): Promise<number> => {
  const req = await getRequest();
  const r = await req.query<{ total: number }>('SELECT COUNT(*) AS total FROM dbo.riwayat_harga');
  return r.recordset[0]?.total ?? 0;
};

/**
 * Produk dalam transaksi DB, dikunci (UPDLOCK) agar dua perubahan harga
 * bersamaan tidak saling menimpa. Dipanggil di dalam withTransaction.
 */
export const findByIdForUpdate = async (newRequest: () => sql.Request, id: string): Promise<ProdukRow | null> => {
  const r = await newRequest()
    .input('id', sql.UniqueIdentifier, id)
    .query<ProdukRow>(`SELECT ${COLS} FROM dbo.produk WITH (UPDLOCK, ROWLOCK) WHERE produk_id = @id`);
  return r.recordset[0] ?? null;
};

/**
 * Produk lain dengan nama + satuan sama (tanpa membedakan huruf besar-kecil,
 * spasi di awal/akhir diabaikan). null = belum ada.
 */
export const findByNamaSatuan = async (
  nama: string,
  satuan: string,
  excludeId?: string,
): Promise<{ nama_produk: string; satuan: string } | null> => {
  const req = await getRequest();
  const r = await req
    .input('nama', sql.NVarChar(150), nama.trim())
    .input('satuan', sql.NVarChar(30), satuan.trim())
    .input('exclude_id', sql.UniqueIdentifier, excludeId ?? null).query<{ nama_produk: string; satuan: string }>(`
      SELECT TOP 1 nama_produk, satuan FROM dbo.produk
      WHERE UPPER(LTRIM(RTRIM(nama_produk))) = UPPER(@nama)
        AND UPPER(LTRIM(RTRIM(satuan))) = UPPER(@satuan)
        AND (@exclude_id IS NULL OR produk_id <> @exclude_id)
    `);
  return r.recordset[0] ?? null;
};
