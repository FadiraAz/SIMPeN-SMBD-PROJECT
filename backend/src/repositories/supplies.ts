import { getRequest, sql } from '../config/db';
import { likePattern } from '../utils/format';

export interface SupplyRow {
  nota_path: string | null;
  nota_status: string | null;
  nota_catatan: string | null;
  nota_diperiksa_oleh: string | null;
  nota_pemeriksa: string | null;
  nota_diperiksa_pada: Date | null;
  supply_id: string;
  no_supply: string;
  tanggal: Date;
  nama_supplier: string;
  total_harga: number;
  waktu_pencatatan: Date;
  dicatat_oleh: string;
  pencatat: string;
}

export interface DetailSupplyRow {
  detail_id: string;
  produk_id: string;
  nama_produk: string;
  satuan: string;
  jumlah: number;
  harga_beli_satuan: number;
  subtotal: number;
}

export interface RiwayatSupplyRow {
  supply_id: string;
  no_supply: string;
  tanggal: Date;
  nama_supplier: string;
  total_harga: number;
  waktu_pencatatan: Date;
  pencatat: string;
  daftar_produk: string | null;
  nota_path: string | null;
  nota_status: string | null;
}

export interface SupplyListFilter {
  q?: string;
  noSupply?: string;
  namaSupplier?: string;
  produk?: string;
  tanggalAwal?: string;
  tanggalAkhir?: string;
  /** BELUM = belum ada nota; MENUNGGU / DITERIMA / DITOLAK = status pemeriksaan. */
  notaStatus?: 'BELUM' | 'MENUNGGU' | 'DITERIMA' | 'DITOLAK';
  offset: number;
  limit: number;
}

export interface NewDetail {
  detail_id?: string;
  produk_id: string;
  jumlah: number;
  harga_beli_satuan: number;
}

export const list = async (f: SupplyListFilter): Promise<{ rows: RiwayatSupplyRow[]; total: number }> => {
  const where = `
    WHERE (@q IS NULL OR v.no_supply LIKE @q OR v.nama_supplier LIKE @q)
      AND (@no IS NULL OR v.no_supply LIKE @no)
      AND (@supplier IS NULL OR v.nama_supplier LIKE @supplier)
      AND (@produk IS NULL OR EXISTS (
            SELECT 1 FROM dbo.detail_supply d JOIN dbo.produk p ON p.produk_id = d.produk_id
            WHERE d.supply_id = v.supply_id AND p.nama_produk LIKE @produk))
      AND (@awal IS NULL OR v.tanggal >= CAST(@awal AS DATE))
      AND (@akhir IS NULL OR v.tanggal <= CAST(@akhir AS DATE))
      AND (@nota IS NULL OR EXISTS (
            SELECT 1 FROM dbo.supply n
            WHERE n.supply_id = v.supply_id
              AND CASE WHEN n.nota_path IS NULL THEN 'BELUM' ELSE ISNULL(n.nota_status, 'MENUNGGU') END = @nota))`;

  const req = await getRequest();
  const r = await req
    .input('q', sql.NVarChar(310), likePattern(f.q))
    .input('no', sql.NVarChar(160), likePattern(f.noSupply))
    .input('supplier', sql.NVarChar(460), likePattern(f.namaSupplier))
    .input('produk', sql.NVarChar(460), likePattern(f.produk))
    .input('awal', sql.VarChar(10), f.tanggalAwal ?? null)
    .input('akhir', sql.VarChar(10), f.tanggalAkhir ?? null)
    .input('nota', sql.VarChar(10), f.notaStatus ?? null)
    .input('offset', sql.Int, f.offset)
    .input('limit', sql.Int, f.limit).query(`
      SELECT v.supply_id, v.no_supply, v.tanggal, v.nama_supplier,
             v.total_harga, v.waktu_pencatatan, v.pencatat, v.daftar_produk,
             n.nota_path, n.nota_status
      FROM dbo.v_riwayat_supply v
      JOIN dbo.supply n ON n.supply_id = v.supply_id ${where}
      ORDER BY v.tanggal DESC, v.waktu_pencatatan DESC, v.supply_id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total FROM dbo.v_riwayat_supply v ${where};
    `);
  const sets = r.recordsets as unknown as [RiwayatSupplyRow[], { total: number }[]];
  return { rows: sets[0], total: sets[1][0]?.total ?? 0 };
};

/** Header + item. null bila id tidak ada. */
export const findById = async (id: string): Promise<{ header: SupplyRow; items: DetailSupplyRow[] } | null> => {
  const req = await getRequest();
  const r = await req.input('id', sql.UniqueIdentifier, id).query(`
    SELECT t.supply_id, t.no_supply, t.tanggal, t.nama_supplier,
           t.total_harga, t.waktu_pencatatan, t.dicatat_oleh, u.nama_lengkap AS pencatat, t.nota_path,
           t.nota_status, t.nota_catatan, t.nota_diperiksa_oleh, pm.nama_lengkap AS nota_pemeriksa, t.nota_diperiksa_pada
    FROM dbo.supply t JOIN dbo.users u ON u.user_id = t.dicatat_oleh
    LEFT JOIN dbo.users pm ON pm.user_id = t.nota_diperiksa_oleh
    WHERE t.supply_id = @id;

    SELECT detail_id, produk_id, nama_produk, satuan, jumlah, harga_beli_satuan, subtotal
    FROM dbo.v_detail_supply
    WHERE supply_id = @id
    ORDER BY nama_produk, detail_id;
  `);
  const sets = r.recordsets as unknown as [SupplyRow[], DetailSupplyRow[]];
  const header = sets[0][0];
  return header ? { header, items: sets[1] } : null;
};

const insertDetails = async (newRequest: () => sql.Request, supplyId: string, items: NewDetail[]): Promise<void> => {
  for (const item of items) {
    await newRequest()
      .input('detail_id', sql.UniqueIdentifier, item.detail_id ?? null)
      .input('supply_id', sql.UniqueIdentifier, supplyId)
      .input('produk_id', sql.UniqueIdentifier, item.produk_id)
      .input('jumlah', sql.Int, item.jumlah)
      .input('harga_beli_satuan', sql.Decimal(14, 2), item.harga_beli_satuan).query(`
        INSERT INTO dbo.detail_supply (detail_id, supply_id, produk_id, jumlah, harga_beli_satuan)
        VALUES (ISNULL(@detail_id, NEWID()), @supply_id, @produk_id, @jumlah, @harga_beli_satuan)
      `);
  }
};

/** INSERT header + detail. Dipanggil di dalam withTransaction. */
export const insert = async (
  newRequest: () => sql.Request,
  h: {
    no_supply: string;
    tanggal: string;
    nama_supplier: string;
    total_harga: number;
    dicatat_oleh: string;
  },
  items: NewDetail[],
): Promise<string> => {
  const r = await newRequest()
    .input('no', sql.NVarChar(50), h.no_supply)
    .input('tanggal', sql.VarChar(10), h.tanggal)
    .input('supplier', sql.NVarChar(150), h.nama_supplier)
    .input('total', sql.Decimal(16, 2), h.total_harga)
    .input('user_id', sql.UniqueIdentifier, h.dicatat_oleh).query<{ supply_id: string }>(`
      INSERT INTO dbo.supply (no_supply, tanggal, nama_supplier, total_harga, dicatat_oleh)
      OUTPUT INSERTED.supply_id
      VALUES (@no, CAST(@tanggal AS DATE), @supplier, @total, @user_id)
    `);
  const id = r.recordset[0].supply_id;
  await insertDetails(newRequest, id, items);
  return id;
};

/**
 * Koreksi: update header; bila `items` diberikan, seluruh item lama diganti.
 * Waktu pencatatan dan pencatat asli tidak berubah. Dipanggil di dalam withTransaction.
 */
export const update = async (
  newRequest: () => sql.Request,
  id: string,
  h: {
    no_supply: string;
    tanggal: string;
    nama_supplier: string;
    total_harga: number;
  },
  items: NewDetail[] | null,
): Promise<void> => {
  await newRequest()
    .input('id', sql.UniqueIdentifier, id)
    .input('no', sql.NVarChar(50), h.no_supply)
    .input('tanggal', sql.VarChar(10), h.tanggal)
    .input('supplier', sql.NVarChar(150), h.nama_supplier)
    .input('total', sql.Decimal(16, 2), h.total_harga).query(`
      UPDATE dbo.supply
      SET no_supply = @no, tanggal = CAST(@tanggal AS DATE), nama_supplier = @supplier,
          total_harga = @total
      WHERE supply_id = @id
    `);

  if (items) {
    await newRequest()
      .input('id', sql.UniqueIdentifier, id)
      .query('DELETE FROM dbo.detail_supply WHERE supply_id = @id');
    await insertDetails(newRequest, id, items);
  }
};

/** Rincian per supply untuk tabel laporan (tidak dipaginasi). */
export const listForPeriod = async (awal: string, akhir: string): Promise<RiwayatSupplyRow[]> => {
  const req = await getRequest();
  const r = await req.input('awal', sql.VarChar(10), awal).input('akhir', sql.VarChar(10), akhir)
    .query<RiwayatSupplyRow>(`
      SELECT supply_id, no_supply, tanggal, nama_supplier,
             total_harga, waktu_pencatatan, pencatat, daftar_produk
      FROM dbo.v_riwayat_supply
      WHERE tanggal BETWEEN CAST(@awal AS DATE) AND CAST(@akhir AS DATE)
      ORDER BY tanggal, waktu_pencatatan, supply_id
    `);
  return r.recordset;
};

/** EXEC sp_rekap_supply (OUTPUT total + result set per tanggal). */
export const rekap = async (
  awal: string,
  akhir: string,
): Promise<{
  total: number;
  nilai: number;
  perTanggal: { tanggal: Date; jumlah_supply: number; total_nilai: number }[];
}> => {
  const req = await getRequest();
  const r = await req
    .input('tanggal_awal', sql.Date, new Date(`${awal}T00:00:00`))
    .input('tanggal_akhir', sql.Date, new Date(`${akhir}T00:00:00`))
    .output('total_supply', sql.Int)
    .output('total_nilai', sql.Decimal(16, 2))
    .execute('dbo.sp_rekap_supply');
  return {
    total: Number(r.output.total_supply ?? 0),
    nilai: Number(r.output.total_nilai ?? 0),
    perTanggal: r.recordset as unknown as { tanggal: Date; jumlah_supply: number; total_nilai: number }[],
  };
};

/**
 * Simpan nota baru (unggahan pertama atau unggah ulang nota yang ditolak).
 * Optimistic lock: UPDATE hanya berhasil bila nota_path masih sama dengan `lama`
 * (NULL untuk unggahan pertama) dan nota belum DITERIMA. true = tersimpan.
 */
export const setNotaPath = async (
  id: string,
  d: { baru: string; lama: string | null; status: string; pemeriksa: string | null },
): Promise<boolean> => {
  const req = await getRequest();
  const r = await req
    .input('id', sql.UniqueIdentifier, id)
    .input('nota_path', sql.NVarChar(260), d.baru)
    .input('lama', sql.NVarChar(260), d.lama)
    .input('status', sql.VarChar(10), d.status)
    .input('pemeriksa', sql.UniqueIdentifier, d.pemeriksa)
    .query(
      `UPDATE dbo.supply
          SET nota_path = @nota_path, nota_status = @status, nota_catatan = NULL,
              nota_diperiksa_oleh = @pemeriksa,
              nota_diperiksa_pada = CASE WHEN @pemeriksa IS NULL THEN NULL ELSE SYSDATETIME() END
        WHERE supply_id = @id
          AND ((@lama IS NULL AND nota_path IS NULL) OR nota_path = @lama)
          AND ISNULL(nota_status, '') <> 'DITERIMA'`,
    );
  return (r.rowsAffected[0] ?? 0) > 0;
};

/**
 * Hasil pemeriksaan nota oleh Superadmin. Hanya berlaku bila nota_path masih `rel`
 * dan status masih MENUNGGU (NULL = nota lama sebelum migrasi 06). true = tersimpan.
 */
export const setNotaVerifikasi = async (
  id: string,
  d: { rel: string; status: 'DITERIMA' | 'DITOLAK'; catatan: string | null; pemeriksa: string },
): Promise<boolean> => {
  const req = await getRequest();
  const r = await req
    .input('id', sql.UniqueIdentifier, id)
    .input('rel', sql.NVarChar(260), d.rel)
    .input('status', sql.VarChar(10), d.status)
    .input('catatan', sql.NVarChar(500), d.catatan)
    .input('pemeriksa', sql.UniqueIdentifier, d.pemeriksa)
    .query(
      `UPDATE dbo.supply
          SET nota_status = @status, nota_catatan = @catatan,
              nota_diperiksa_oleh = @pemeriksa, nota_diperiksa_pada = SYSDATETIME()
        WHERE supply_id = @id AND nota_path = @rel AND ISNULL(nota_status, 'MENUNGGU') = 'MENUNGGU'`,
    );
  return (r.rowsAffected[0] ?? 0) > 0;
};
