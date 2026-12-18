import { getRequest, sql } from '../config/db';
import { likePattern } from '../utils/format';
import type { JalurPengadaan, JenisKontrak, JenisPengadaan, Kondisi, Metode, Saluran } from '../domain/Pengadaan';
import type { StatusPenawaran } from '../domain/Penawaran';

/*
 * Akses data modul pengadaan: instansi pembeli, status darurat, paket,
 * penawaran, kontrak, dokumen. Fungsi dengan parameter `newRequest` dipanggil
 * di dalam withTransaction; yang lain membaca lewat pool biasa.
 */
export type NewRequest = () => sql.Request;
const req = async (nr?: NewRequest): Promise<sql.Request> => (nr ? nr() : getRequest());

// ============================================================ instansi
export interface InstansiRow {
  instansi_id: string;
  nama: string;
  jenis: string;
  alamat: string | null;
  kontak: string | null;
  status: 'AKTIF' | 'NONAKTIF';
  created_at: Date;
}

const INSTANSI_COLS = 'instansi_id, nama, jenis, alamat, kontak, status, created_at';

export const listInstansi = async (f: { q?: string; jenis?: string; semua?: boolean }): Promise<InstansiRow[]> => {
  const r = await (
    await getRequest()
  )
    .input('q', sql.NVarChar(310), likePattern(f.q))
    .input('jenis', sql.VarChar(20), f.jenis ?? null)
    .input('semua', sql.Bit, f.semua ? 1 : 0).query<InstansiRow>(`
      SELECT ${INSTANSI_COLS} FROM dbo.instansi_pembeli
      WHERE (@q IS NULL OR nama LIKE @q) AND (@jenis IS NULL OR jenis = @jenis)
        AND (@semua = 1 OR status = 'AKTIF')
      ORDER BY nama`);
  return r.recordset;
};

export const findInstansi = async (id: string, nr?: NewRequest): Promise<InstansiRow | null> => {
  const r = await (
    await req(nr)
  )
    .input('id', sql.UniqueIdentifier, id)
    .query<InstansiRow>(`SELECT ${INSTANSI_COLS} FROM dbo.instansi_pembeli WHERE instansi_id = @id`);
  return r.recordset[0] ?? null;
};

export const findInstansiByNama = async (nama: string): Promise<InstansiRow | null> => {
  const r = await (
    await getRequest()
  )
    .input('nama', sql.NVarChar(150), nama)
    .query<InstansiRow>(
      `SELECT ${INSTANSI_COLS} FROM dbo.instansi_pembeli WHERE nama_kunci = UPPER(LTRIM(RTRIM(@nama)))`,
    );
  return r.recordset[0] ?? null;
};

export const insertInstansi = async (
  d: { nama: string; jenis: string; alamat: string | null; kontak: string | null },
  userId: string,
): Promise<string> => {
  const r = await (
    await getRequest()
  )
    .input('nama', sql.NVarChar(150), d.nama)
    .input('jenis', sql.VarChar(20), d.jenis)
    .input('alamat', sql.NVarChar(300), d.alamat)
    .input('kontak', sql.NVarChar(100), d.kontak)
    .input('user_id', sql.UniqueIdentifier, userId).query<{ instansi_id: string }>(`
      INSERT INTO dbo.instansi_pembeli (nama, jenis, alamat, kontak, created_by)
      OUTPUT INSERTED.instansi_id
      VALUES (@nama, @jenis, @alamat, @kontak, @user_id)`);
  return r.recordset[0].instansi_id;
};

export const updateInstansi = async (
  id: string,
  d: { nama: string; jenis: string; alamat: string | null; kontak: string | null; status: string },
): Promise<void> => {
  await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, id)
    .input('nama', sql.NVarChar(150), d.nama)
    .input('jenis', sql.VarChar(20), d.jenis)
    .input('alamat', sql.NVarChar(300), d.alamat)
    .input('kontak', sql.NVarChar(100), d.kontak)
    .input('status', sql.VarChar(10), d.status)
    .query(`UPDATE dbo.instansi_pembeli SET nama = @nama, jenis = @jenis, alamat = @alamat, kontak = @kontak,
                   status = @status WHERE instansi_id = @id`);
};

// ============================================================= darurat
export interface DaruratRow {
  darurat_id: string;
  jenis_bencana: string;
  nama_kejadian: string;
  no_sk: string;
  tanggal_sk: Date;
  penetap: 'PUSAT' | 'DAERAH';
  wilayah: string;
  berlaku_dari: Date;
  berlaku_sampai: Date | null;
}

const DARURAT_COLS =
  'darurat_id, jenis_bencana, nama_kejadian, no_sk, tanggal_sk, penetap, wilayah, berlaku_dari, berlaku_sampai';

export const listDarurat = async (): Promise<DaruratRow[]> => {
  const r = await (
    await getRequest()
  ).query<DaruratRow>(`SELECT ${DARURAT_COLS} FROM dbo.status_darurat ORDER BY berlaku_dari DESC, nama_kejadian`);
  return r.recordset;
};

export const findDarurat = async (id: string, nr?: NewRequest): Promise<DaruratRow | null> => {
  const r = await (
    await req(nr)
  )
    .input('id', sql.UniqueIdentifier, id)
    .query<DaruratRow>(`SELECT ${DARURAT_COLS} FROM dbo.status_darurat WHERE darurat_id = @id`);
  return r.recordset[0] ?? null;
};

export const insertDarurat = async (
  d: {
    jenis_bencana: string;
    nama_kejadian: string;
    no_sk: string;
    tanggal_sk: string;
    penetap: string;
    wilayah: string;
    berlaku_dari: string;
    berlaku_sampai: string | null;
  },
  userId: string,
): Promise<string> => {
  const r = await (
    await getRequest()
  )
    .input('jenis', sql.VarChar(20), d.jenis_bencana)
    .input('nama', sql.NVarChar(150), d.nama_kejadian)
    .input('sk', sql.NVarChar(100), d.no_sk)
    .input('tgl_sk', sql.VarChar(10), d.tanggal_sk)
    .input('penetap', sql.VarChar(10), d.penetap)
    .input('wilayah', sql.NVarChar(150), d.wilayah)
    .input('dari', sql.VarChar(10), d.berlaku_dari)
    .input('sampai', sql.VarChar(10), d.berlaku_sampai)
    .input('user_id', sql.UniqueIdentifier, userId).query<{ darurat_id: string }>(`
      INSERT INTO dbo.status_darurat (jenis_bencana, nama_kejadian, no_sk, tanggal_sk, penetap, wilayah,
                                      berlaku_dari, berlaku_sampai, created_by)
      OUTPUT INSERTED.darurat_id
      VALUES (@jenis, @nama, @sk, CAST(@tgl_sk AS DATE), @penetap, @wilayah, CAST(@dari AS DATE),
              CAST(@sampai AS DATE), @user_id)`);
  return r.recordset[0].darurat_id;
};

// =============================================================== paket
export interface PaketRow {
  paket_id: string;
  no_paket: string;
  nama_paket: string;
  perusahaan_id: string;
  instansi_id: string;
  nama_instansi: string;
  jenis_instansi: string;
  jenis_pengadaan: JenisPengadaan;
  kondisi: Kondisi;
  darurat_id: string | null;
  nama_darurat: string | null;
  no_sk_darurat: string | null;
  metode: Metode;
  jalur: JalurPengadaan;
  saluran: Saluran;
  no_dokumen: string | null;
  hps: number | null;
  tanggal_paket: Date;
  batas_penawaran: Date | null;
  catatan: string | null;
  dibuat_otomatis: boolean;
  created_at: Date;
  updated_at: Date;
  penawaran_id: string | null;
  nilai_penawaran: number | null;
  status_penawaran: StatusPenawaran | null;
  kontrak_id: string | null;
  nilai_kontrak: number | null;
  tanggal_kontrak: Date | null;
  status_paket: 'PERSIAPAN' | StatusPenawaran | 'BERKONTRAK';
  terjual: number;
  jumlah_transaksi: number;
}

export interface PaketFilter {
  q?: string;
  metode?: string;
  kondisi?: string;
  status?: string;
  instansiId?: string;
  tanggalAwal?: string;
  tanggalAkhir?: string;
  siapDijual?: boolean;
  offset: number;
  limit: number;
}

export const listPaket = async (f: PaketFilter): Promise<{ rows: PaketRow[]; total: number }> => {
  const where = `
    WHERE (@q IS NULL OR v.no_paket LIKE @q OR v.nama_paket LIKE @q OR v.nama_instansi LIKE @q)
      AND (@metode IS NULL OR v.metode = @metode)
      AND (@kondisi IS NULL OR v.kondisi = @kondisi)
      AND (@status IS NULL OR v.status_paket = @status)
      AND (@instansi IS NULL OR v.instansi_id = @instansi)
      AND (@awal IS NULL OR v.tanggal_paket >= CAST(@awal AS DATE))
      AND (@akhir IS NULL OR v.tanggal_paket <= CAST(@akhir AS DATE))
      AND (@siap = 0 OR (v.status_paket = 'BERKONTRAK' AND v.dibuat_otomatis = 0 AND v.terjual < v.nilai_kontrak))`;
  const r = await (
    await getRequest()
  )
    .input('q', sql.NVarChar(460), likePattern(f.q))
    .input('metode', sql.VarChar(20), f.metode ?? null)
    .input('kondisi', sql.VarChar(6), f.kondisi ?? null)
    .input('status', sql.VarChar(12), f.status ?? null)
    .input('instansi', sql.UniqueIdentifier, f.instansiId ?? null)
    .input('awal', sql.VarChar(10), f.tanggalAwal ?? null)
    .input('akhir', sql.VarChar(10), f.tanggalAkhir ?? null)
    .input('siap', sql.Bit, f.siapDijual ? 1 : 0)
    .input('offset', sql.Int, f.offset)
    .input('limit', sql.Int, f.limit).query(`
      SELECT v.* FROM dbo.v_paket v ${where}
      ORDER BY v.tanggal_paket DESC, v.created_at DESC, v.paket_id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total FROM dbo.v_paket v ${where};`);
  const sets = r.recordsets as unknown as [PaketRow[], { total: number }[]];
  return { rows: sets[0], total: sets[1][0]?.total ?? 0 };
};

export const findPaket = async (id: string, nr?: NewRequest): Promise<PaketRow | null> => {
  const r = await (
    await req(nr)
  )
    .input('id', sql.UniqueIdentifier, id)
    .query<PaketRow>('SELECT * FROM dbo.v_paket WHERE paket_id = @id');
  return r.recordset[0] ?? null;
};

export const perusahaanUtamaId = async (nr?: NewRequest): Promise<string | null> => {
  const r = await (
    await req(nr)
  ).query<{ perusahaan_id: string }>('SELECT TOP 1 perusahaan_id FROM dbo.perusahaan_mitra ORDER BY created_at');
  return r.recordset[0]?.perusahaan_id ?? null;
};

export interface NewPaket {
  no_paket: string;
  nama_paket: string;
  perusahaan_id: string;
  instansi_id: string;
  jenis_pengadaan: string;
  kondisi: string;
  darurat_id: string | null;
  metode: string;
  saluran: string;
  no_dokumen: string | null;
  hps: number | null;
  tanggal_paket: string;
  batas_penawaran: string | null;
  catatan: string | null;
  dibuat_otomatis: boolean;
  created_by: string;
}

export const insertPaket = async (nr: NewRequest, d: NewPaket): Promise<string> => {
  const r = await nr()
    .input('no', sql.NVarChar(50), d.no_paket)
    .input('nama', sql.NVarChar(200), d.nama_paket)
    .input('perusahaan', sql.UniqueIdentifier, d.perusahaan_id)
    .input('instansi', sql.UniqueIdentifier, d.instansi_id)
    .input('jenis', sql.VarChar(12), d.jenis_pengadaan)
    .input('kondisi', sql.VarChar(6), d.kondisi)
    .input('darurat', sql.UniqueIdentifier, d.darurat_id)
    .input('metode', sql.VarChar(20), d.metode)
    .input('saluran', sql.VarChar(10), d.saluran)
    .input('dokumen', sql.NVarChar(100), d.no_dokumen)
    .input('hps', sql.Decimal(16, 2), d.hps)
    .input('tanggal', sql.VarChar(10), d.tanggal_paket)
    .input('batas', sql.VarChar(10), d.batas_penawaran)
    .input('catatan', sql.NVarChar(300), d.catatan)
    .input('otomatis', sql.Bit, d.dibuat_otomatis ? 1 : 0)
    .input('user_id', sql.UniqueIdentifier, d.created_by).query<{ paket_id: string }>(`
      INSERT INTO dbo.paket_pengadaan (no_paket, nama_paket, perusahaan_id, instansi_id, jenis_pengadaan, kondisi,
                                       darurat_id, metode, saluran, no_dokumen, hps, tanggal_paket, batas_penawaran,
                                       catatan, dibuat_otomatis, created_by)
      OUTPUT INSERTED.paket_id
      VALUES (@no, @nama, @perusahaan, @instansi, @jenis, @kondisi, @darurat, @metode, @saluran, @dokumen, @hps,
              CAST(@tanggal AS DATE), CAST(@batas AS DATE), @catatan, @otomatis, @user_id)`);
  return r.recordset[0].paket_id;
};

export type UpdatePaket = Omit<
  NewPaket,
  'no_paket' | 'perusahaan_id' | 'dibuat_otomatis' | 'created_by' | 'tanggal_paket'
>;

export const updatePaket = async (nr: NewRequest, id: string, d: UpdatePaket): Promise<void> => {
  await nr()
    .input('id', sql.UniqueIdentifier, id)
    .input('nama', sql.NVarChar(200), d.nama_paket)
    .input('instansi', sql.UniqueIdentifier, d.instansi_id)
    .input('jenis', sql.VarChar(12), d.jenis_pengadaan)
    .input('kondisi', sql.VarChar(6), d.kondisi)
    .input('darurat', sql.UniqueIdentifier, d.darurat_id)
    .input('metode', sql.VarChar(20), d.metode)
    .input('saluran', sql.VarChar(10), d.saluran)
    .input('dokumen', sql.NVarChar(100), d.no_dokumen)
    .input('hps', sql.Decimal(16, 2), d.hps)
    .input('batas', sql.VarChar(10), d.batas_penawaran)
    .input('catatan', sql.NVarChar(300), d.catatan).query(`
      UPDATE dbo.paket_pengadaan
      SET nama_paket = @nama, instansi_id = @instansi, jenis_pengadaan = @jenis, kondisi = @kondisi,
          darurat_id = @darurat, metode = @metode, saluran = @saluran, no_dokumen = @dokumen, hps = @hps,
          batas_penawaran = CAST(@batas AS DATE), catatan = @catatan, updated_at = SYSDATETIME()
      WHERE paket_id = @id`);
};

// ========================================================== penawaran
export interface PenawaranRow {
  penawaran_id: string;
  paket_id: string;
  no_penawaran: string | null;
  tanggal_penawaran: Date;
  nilai_penawaran: number;
  status: StatusPenawaran;
  alasan: string | null;
  tanggal_hasil: Date | null;
  no_sppbj: string | null;
  tanggal_sppbj: Date | null;
  hasil_dicatat_pada: Date | null;
  dicatat_oleh: string;
  pencatat: string;
  created_at: Date;
}

const PENAWARAN_SELECT = `
  SELECT w.penawaran_id, w.paket_id, w.no_penawaran, w.tanggal_penawaran, w.nilai_penawaran, w.status, w.alasan,
         w.tanggal_hasil, w.no_sppbj, w.tanggal_sppbj, w.hasil_dicatat_pada, w.dicatat_oleh,
         u.nama_lengkap AS pencatat, w.created_at
  FROM dbo.penawaran w JOIN dbo.users u ON u.user_id = w.dicatat_oleh`;

export const listPenawaran = async (paketId: string): Promise<PenawaranRow[]> => {
  const r = await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, paketId)
    .query<PenawaranRow>(`${PENAWARAN_SELECT} WHERE w.paket_id = @id ORDER BY w.created_at, w.penawaran_id`);
  return r.recordset;
};

export const findPenawaran = async (id: string, nr?: NewRequest): Promise<PenawaranRow | null> => {
  const r = await (
    await req(nr)
  )
    .input('id', sql.UniqueIdentifier, id)
    .query<PenawaranRow>(`${PENAWARAN_SELECT} WHERE w.penawaran_id = @id`);
  return r.recordset[0] ?? null;
};

/** Ada penawaran hidup (DIAJUKAN / MENANG / DITUNJUK) untuk paket ini? */
export const penawaranAktif = async (paketId: string, nr?: NewRequest): Promise<PenawaranRow | null> => {
  const r = await (
    await req(nr)
  )
    .input('id', sql.UniqueIdentifier, paketId)
    .query<PenawaranRow>(
      `${PENAWARAN_SELECT} WHERE w.paket_id = @id AND w.status IN ('DIAJUKAN', 'MENANG', 'DITUNJUK')`,
    );
  return r.recordset[0] ?? null;
};

export const insertPenawaran = async (
  nr: NewRequest,
  d: {
    paket_id: string;
    no_penawaran: string | null;
    tanggal_penawaran: string;
    nilai_penawaran: number;
    status: StatusPenawaran;
    tanggal_hasil?: string | null;
    no_sppbj?: string | null;
    dicatat_oleh: string;
  },
): Promise<string> => {
  const r = await nr()
    .input('paket', sql.UniqueIdentifier, d.paket_id)
    .input('no', sql.NVarChar(100), d.no_penawaran)
    .input('tanggal', sql.VarChar(10), d.tanggal_penawaran)
    .input('nilai', sql.Decimal(16, 2), d.nilai_penawaran)
    .input('status', sql.VarChar(10), d.status)
    .input('hasil', sql.VarChar(10), d.tanggal_hasil ?? null)
    .input('sppbj', sql.NVarChar(100), d.no_sppbj ?? null)
    .input('user_id', sql.UniqueIdentifier, d.dicatat_oleh).query<{ penawaran_id: string }>(`
      INSERT INTO dbo.penawaran (paket_id, no_penawaran, tanggal_penawaran, nilai_penawaran, status, tanggal_hasil,
                                 no_sppbj, hasil_dicatat_oleh, hasil_dicatat_pada, dicatat_oleh)
      OUTPUT INSERTED.penawaran_id
      VALUES (@paket, @no, CAST(@tanggal AS DATE), @nilai, @status, CAST(@hasil AS DATE), @sppbj,
              CASE WHEN @hasil IS NULL THEN NULL ELSE @user_id END,
              CASE WHEN @hasil IS NULL THEN NULL ELSE SYSDATETIME() END, @user_id)`);
  return r.recordset[0].penawaran_id;
};

/** Catat / koreksi hasil. `dari` membatasi status lama (optimistic lock). true = tersimpan. */
export const setHasil = async (
  nr: NewRequest,
  id: string,
  d: {
    status: StatusPenawaran;
    alasan: string | null;
    tanggal_hasil: string;
    no_sppbj: string | null;
    tanggal_sppbj: string | null;
    pencatat: string;
    dari: StatusPenawaran;
  },
): Promise<boolean> => {
  const r = await nr()
    .input('id', sql.UniqueIdentifier, id)
    .input('status', sql.VarChar(10), d.status)
    .input('alasan', sql.NVarChar(300), d.alasan)
    .input('hasil', sql.VarChar(10), d.tanggal_hasil)
    .input('sppbj', sql.NVarChar(100), d.no_sppbj)
    .input('tgl_sppbj', sql.VarChar(10), d.tanggal_sppbj)
    .input('user_id', sql.UniqueIdentifier, d.pencatat)
    .input('dari', sql.VarChar(10), d.dari).query(`
      UPDATE dbo.penawaran
      SET status = @status, alasan = @alasan, tanggal_hasil = CAST(@hasil AS DATE), no_sppbj = @sppbj,
          tanggal_sppbj = CAST(@tgl_sppbj AS DATE), hasil_dicatat_oleh = @user_id, hasil_dicatat_pada = SYSDATETIME()
      WHERE penawaran_id = @id AND status = @dari`);
  return (r.rowsAffected[0] ?? 0) > 0;
};

// ============================================================ kontrak
export interface KontrakRow {
  kontrak_id: string;
  paket_id: string;
  penawaran_id: string;
  jenis_dokumen: JenisKontrak;
  no_kontrak: string | null;
  tanggal_kontrak: Date;
  nilai_kontrak: number;
  tanggal_mulai: Date | null;
  tanggal_selesai: Date | null;
  dicatat_oleh: string;
  created_at: Date;
}

const KONTRAK_COLS =
  'kontrak_id, paket_id, penawaran_id, jenis_dokumen, no_kontrak, tanggal_kontrak, nilai_kontrak, tanggal_mulai, tanggal_selesai, dicatat_oleh, created_at';

export const findKontrak = async (paketId: string, nr?: NewRequest): Promise<KontrakRow | null> => {
  const r = await (
    await req(nr)
  )
    .input('id', sql.UniqueIdentifier, paketId)
    .query<KontrakRow>(`SELECT ${KONTRAK_COLS} FROM dbo.kontrak WHERE paket_id = @id`);
  return r.recordset[0] ?? null;
};

export const insertKontrak = async (
  nr: NewRequest,
  d: {
    paket_id: string;
    penawaran_id: string;
    jenis_dokumen: string;
    no_kontrak: string | null;
    tanggal_kontrak: string;
    nilai_kontrak: number;
    tanggal_mulai: string | null;
    tanggal_selesai: string | null;
    dicatat_oleh: string;
  },
): Promise<string> => {
  const r = await nr()
    .input('paket', sql.UniqueIdentifier, d.paket_id)
    .input('penawaran', sql.UniqueIdentifier, d.penawaran_id)
    .input('jenis', sql.VarChar(16), d.jenis_dokumen)
    .input('no', sql.NVarChar(100), d.no_kontrak)
    .input('tanggal', sql.VarChar(10), d.tanggal_kontrak)
    .input('nilai', sql.Decimal(16, 2), d.nilai_kontrak)
    .input('mulai', sql.VarChar(10), d.tanggal_mulai)
    .input('selesai', sql.VarChar(10), d.tanggal_selesai)
    .input('user_id', sql.UniqueIdentifier, d.dicatat_oleh).query<{ kontrak_id: string }>(`
      INSERT INTO dbo.kontrak (paket_id, penawaran_id, jenis_dokumen, no_kontrak, tanggal_kontrak, nilai_kontrak,
                               tanggal_mulai, tanggal_selesai, dicatat_oleh)
      OUTPUT INSERTED.kontrak_id
      VALUES (@paket, @penawaran, @jenis, @no, CAST(@tanggal AS DATE), @nilai, CAST(@mulai AS DATE),
              CAST(@selesai AS DATE), @user_id)`);
  return r.recordset[0].kontrak_id;
};

// ============================================================ dokumen
export interface DokumenRow {
  dokumen_id: string;
  paket_id: string;
  penawaran_id: string | null;
  jenis: string;
  keterangan: string | null;
  file_path: string;
  status: 'MENUNGGU' | 'DITERIMA' | 'DITOLAK';
  catatan: string | null;
  diperiksa_pada: Date | null;
  pemeriksa: string | null;
  diunggah_oleh: string;
  pengunggah: string;
  diunggah_pada: Date;
}

const DOKUMEN_SELECT = `
  SELECT d.dokumen_id, d.paket_id, d.penawaran_id, d.jenis, d.keterangan, d.file_path, d.status, d.catatan,
         d.diperiksa_pada, pm.nama_lengkap AS pemeriksa, d.diunggah_oleh, up.nama_lengkap AS pengunggah, d.diunggah_pada
  FROM dbo.dokumen_pengadaan d
  JOIN dbo.users up ON up.user_id = d.diunggah_oleh
  LEFT JOIN dbo.users pm ON pm.user_id = d.diperiksa_oleh`;

export const listDokumen = async (paketId: string): Promise<DokumenRow[]> => {
  const r = await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, paketId)
    .query<DokumenRow>(`${DOKUMEN_SELECT} WHERE d.paket_id = @id ORDER BY d.diunggah_pada, d.dokumen_id`);
  return r.recordset;
};

export const findDokumen = async (id: string): Promise<DokumenRow | null> => {
  const r = await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, id)
    .query<DokumenRow>(`${DOKUMEN_SELECT} WHERE d.dokumen_id = @id`);
  return r.recordset[0] ?? null;
};

export const insertDokumen = async (d: {
  paket_id: string;
  penawaran_id: string | null;
  jenis: string;
  keterangan: string | null;
  file_path: string;
  status: 'MENUNGGU' | 'DITERIMA';
  diunggah_oleh: string;
}): Promise<string> => {
  const r = await (
    await getRequest()
  )
    .input('paket', sql.UniqueIdentifier, d.paket_id)
    .input('penawaran', sql.UniqueIdentifier, d.penawaran_id)
    .input('jenis', sql.VarChar(24), d.jenis)
    .input('ket', sql.NVarChar(150), d.keterangan)
    .input('path', sql.NVarChar(260), d.file_path)
    .input('status', sql.VarChar(10), d.status)
    .input('user_id', sql.UniqueIdentifier, d.diunggah_oleh).query<{ dokumen_id: string }>(`
      INSERT INTO dbo.dokumen_pengadaan (paket_id, penawaran_id, jenis, keterangan, file_path, status, diunggah_oleh,
                                         diperiksa_oleh, diperiksa_pada)
      OUTPUT INSERTED.dokumen_id
      VALUES (@paket, @penawaran, @jenis, @ket, @path, @status, @user_id,
              CASE WHEN @status = 'DITERIMA' THEN @user_id END,
              CASE WHEN @status = 'DITERIMA' THEN SYSDATETIME() END)`);
  return r.recordset[0].dokumen_id;
};

/** Hasil pemeriksaan dokumen; hanya berlaku bila status masih MENUNGGU. true = tersimpan. */
export const setDokumenReview = async (
  id: string,
  d: { status: 'DITERIMA' | 'DITOLAK'; catatan: string | null; pemeriksa: string },
): Promise<boolean> => {
  const r = await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, id)
    .input('status', sql.VarChar(10), d.status)
    .input('catatan', sql.NVarChar(500), d.catatan)
    .input('user_id', sql.UniqueIdentifier, d.pemeriksa).query(`
      UPDATE dbo.dokumen_pengadaan
      SET status = @status, catatan = @catatan, diperiksa_oleh = @user_id, diperiksa_pada = SYSDATETIME()
      WHERE dokumen_id = @id AND status = 'MENUNGGU'`);
  return (r.rowsAffected[0] ?? 0) > 0;
};

// ===================================================== keterkaitan penjualan
export interface TransaksiPaketRow {
  transaksi_id: string;
  no_transaksi: string;
  tanggal: Date;
  total_harga: number;
}

export const listTransaksiPaket = async (paketId: string): Promise<TransaksiPaketRow[]> => {
  const r = await (await getRequest()).input('id', sql.UniqueIdentifier, paketId).query<TransaksiPaketRow>(
    `SELECT transaksi_id, no_transaksi, tanggal, total_harga FROM dbo.transaksi WHERE paket_id = @id
       ORDER BY tanggal, waktu_pencatatan`,
  );
  return r.recordset;
};

export interface PaketUntukJual {
  paket_id: string;
  no_paket: string;
  dibuat_otomatis: boolean;
  kontrak_id: string | null;
  tanggal_kontrak: Date | null;
  nilai_kontrak: number | null;
  /** Total penjualan lain pada paket ini (tidak termasuk transaksi yang sedang dikoreksi). */
  terjual_lain: number;
}

/**
 * Kunci kontrak paket (UPDLOCK, HOLDLOCK) lalu hitung sisa nilainya. Dipanggil di dalam
 * transaksi DB yang sama dengan INSERT/UPDATE penjualan agar dua kasir tidak sama-sama
 * "menghabiskan" sisa kontrak yang sama.
 */
export const kunciPaketUntukJual = async (
  nr: NewRequest,
  paketId: string,
  kecualiTransaksiId: string | null = null,
): Promise<PaketUntukJual | null> => {
  const r = await nr()
    .input('id', sql.UniqueIdentifier, paketId)
    .input('kecuali', sql.UniqueIdentifier, kecualiTransaksiId).query<PaketUntukJual>(`
      SELECT p.paket_id, p.no_paket, p.dibuat_otomatis, k.kontrak_id, k.tanggal_kontrak, k.nilai_kontrak,
             ISNULL((SELECT SUM(t.total_harga) FROM dbo.transaksi t
                      WHERE t.paket_id = p.paket_id AND (@kecuali IS NULL OR t.transaksi_id <> @kecuali)), 0) AS terjual_lain
      FROM dbo.paket_pengadaan p
      LEFT JOIN dbo.kontrak k WITH (UPDLOCK, HOLDLOCK) ON k.paket_id = p.paket_id
      WHERE p.paket_id = @id`);
  return r.recordset[0] ?? null;
};

/** Paket otomatis: tanggal & nilai penawaran/kontrak mengikuti transaksinya saat dikoreksi. */
export const sinkronPaketOtomatis = async (
  nr: NewRequest,
  paketId: string,
  d: { tanggal: string; total: number },
): Promise<void> => {
  await nr()
    .input('id', sql.UniqueIdentifier, paketId)
    .input('tanggal', sql.VarChar(10), d.tanggal)
    .input('total', sql.Decimal(16, 2), d.total).query(`
      UPDATE dbo.kontrak SET nilai_kontrak = @total, tanggal_kontrak = CAST(@tanggal AS DATE) WHERE paket_id = @id;
      UPDATE dbo.penawaran SET nilai_penawaran = @total, tanggal_penawaran = CAST(@tanggal AS DATE),
             tanggal_hasil = CAST(@tanggal AS DATE) WHERE paket_id = @id;
      UPDATE dbo.paket_pengadaan SET tanggal_paket = CAST(@tanggal AS DATE), updated_at = SYSDATETIME()
       WHERE paket_id = @id;`);
};

// ========================================================== laporan tender
export interface TenderRincianRow {
  penawaran_id: string;
  no_paket: string;
  nama_paket: string;
  nama_instansi: string;
  tanggal_penawaran: Date;
  nilai_penawaran: number;
  hps: number | null;
  status: StatusPenawaran;
  alasan: string | null;
  tanggal_hasil: Date | null;
}

export const rincianTender = async (awal: string, akhir: string): Promise<TenderRincianRow[]> => {
  const r = await (await getRequest()).input('awal', sql.VarChar(10), awal).input('akhir', sql.VarChar(10), akhir)
    .query<TenderRincianRow>(`
      SELECT w.penawaran_id, p.no_paket, p.nama_paket, i.nama AS nama_instansi, w.tanggal_penawaran,
             w.nilai_penawaran, p.hps, w.status, w.alasan, w.tanggal_hasil
      FROM dbo.penawaran w
      JOIN dbo.paket_pengadaan p ON p.paket_id = w.paket_id
      JOIN dbo.instansi_pembeli i ON i.instansi_id = p.instansi_id
      WHERE p.metode = 'TENDER'
        AND w.tanggal_penawaran BETWEEN CAST(@awal AS DATE) AND CAST(@akhir AS DATE)
      ORDER BY w.tanggal_penawaran, w.created_at`);
  return r.recordset;
};

export interface PerMetodeRow {
  metode: Metode;
  kondisi: Kondisi;
  jumlah_paket: number;
  nilai_kontrak: number;
}

/** Ringkasan semua paket pada periode (tanggal paket) per metode dan kondisi. */
export const rekapPerMetode = async (awal: string, akhir: string): Promise<PerMetodeRow[]> => {
  const r = await (await getRequest()).input('awal', sql.VarChar(10), awal).input('akhir', sql.VarChar(10), akhir)
    .query<PerMetodeRow>(`
      SELECT p.metode, p.kondisi, COUNT(*) AS jumlah_paket, ISNULL(SUM(k.nilai_kontrak), 0) AS nilai_kontrak
      FROM dbo.paket_pengadaan p LEFT JOIN dbo.kontrak k ON k.paket_id = p.paket_id
      WHERE p.tanggal_paket BETWEEN CAST(@awal AS DATE) AND CAST(@akhir AS DATE)
      GROUP BY p.metode, p.kondisi
      ORDER BY p.metode, p.kondisi`);
  return r.recordset;
};
