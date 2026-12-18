import { getRequest, sql } from '../config/db';
import type { Lapis } from '../domain/Gaji';

export type NewRequest = () => sql.Request;

// =========================================================== perusahaan
export interface PerusahaanRow {
  perusahaan_id: string;
  nama: string;
  bentuk_usaha: string;
  nib: string | null;
  npwp: string | null;
  alamat: string | null;
  telepon: string | null;
  email: string | null;
  nama_direktur: string | null;
  updated_at: Date;
}

export const getPerusahaan = async (): Promise<PerusahaanRow | null> => {
  const r = await (
    await getRequest()
  ).query<PerusahaanRow>(`
    SELECT TOP 1 perusahaan_id, nama, bentuk_usaha, nib, npwp, alamat, telepon, email, nama_direktur, updated_at
    FROM dbo.perusahaan_mitra ORDER BY created_at`);
  return r.recordset[0] ?? null;
};

export const listKbli = async (): Promise<{ kode: string; nama: string }[]> => {
  const r = await (
    await getRequest()
  ).query<{ kode: string; nama: string }>('SELECT kode, nama FROM dbo.kbli ORDER BY kode');
  return r.recordset;
};

export const kbliPerusahaan = async (perusahaanId: string): Promise<string[]> => {
  const r = await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, perusahaanId)
    .query<{ kode_kbli: string }>(
      'SELECT kode_kbli FROM dbo.perusahaan_kbli WHERE perusahaan_id = @id ORDER BY kode_kbli',
    );
  return r.recordset.map((x) => x.kode_kbli);
};

export const kodeKbliAda = async (kode: string[]): Promise<Set<string>> => {
  if (kode.length === 0) return new Set();
  const request = await getRequest();
  const params = kode.map((k, i) => {
    request.input(`k${i}`, sql.VarChar(5), k);
    return `@k${i}`;
  });
  const r = await request.query<{ kode: string }>(`SELECT kode FROM dbo.kbli WHERE kode IN (${params.join(', ')})`);
  return new Set(r.recordset.map((x) => x.kode));
};

export const updatePerusahaan = async (
  nr: NewRequest,
  id: string,
  d: {
    nama: string;
    bentuk_usaha: string;
    nib: string | null;
    npwp: string | null;
    alamat: string | null;
    telepon: string | null;
    email: string | null;
    nama_direktur: string | null;
    kbli: string[];
    updated_by: string;
  },
): Promise<void> => {
  await nr()
    .input('id', sql.UniqueIdentifier, id)
    .input('nama', sql.NVarChar(150), d.nama)
    .input('bentuk', sql.VarChar(10), d.bentuk_usaha)
    .input('nib', sql.NVarChar(20), d.nib)
    .input('npwp', sql.NVarChar(25), d.npwp)
    .input('alamat', sql.NVarChar(300), d.alamat)
    .input('telepon', sql.NVarChar(30), d.telepon)
    .input('email', sql.NVarChar(100), d.email)
    .input('direktur', sql.NVarChar(100), d.nama_direktur)
    .input('user_id', sql.UniqueIdentifier, d.updated_by).query(`
      UPDATE dbo.perusahaan_mitra
      SET nama = @nama, bentuk_usaha = @bentuk, nib = @nib, npwp = @npwp, alamat = @alamat, telepon = @telepon,
          email = @email, nama_direktur = @direktur, updated_at = SYSDATETIME(), updated_by = @user_id
      WHERE perusahaan_id = @id`);
  await nr().input('id', sql.UniqueIdentifier, id).query('DELETE FROM dbo.perusahaan_kbli WHERE perusahaan_id = @id');
  for (const kode of d.kbli) {
    await nr()
      .input('id', sql.UniqueIdentifier, id)
      .input('kode', sql.VarChar(5), kode)
      .query('INSERT INTO dbo.perusahaan_kbli (perusahaan_id, kode_kbli) VALUES (@id, @kode)');
  }
};

// ============================================================== pegawai
export interface PegawaiRow {
  pegawai_id: string;
  perusahaan_id: string;
  user_id: string | null;
  akun_email: string | null;
  nama: string;
  jabatan: string;
  tanggal_masuk: Date;
  gaji_pokok: number;
  tunjangan: number;
  status_ptkp: string;
  npwp: string | null;
  status: 'AKTIF' | 'NONAKTIF';
}

const PEGAWAI_SELECT = `
  SELECT g.pegawai_id, g.perusahaan_id, g.user_id, u.email AS akun_email, g.nama, g.jabatan, g.tanggal_masuk,
         g.gaji_pokok, g.tunjangan, g.status_ptkp, g.npwp, g.status
  FROM dbo.pegawai g LEFT JOIN dbo.users u ON u.user_id = g.user_id`;

export const listPegawai = async (): Promise<PegawaiRow[]> => {
  const r = await (await getRequest()).query<PegawaiRow>(`${PEGAWAI_SELECT} ORDER BY g.status, g.nama`);
  return r.recordset;
};

export const findPegawai = async (id: string): Promise<PegawaiRow | null> => {
  const r = await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, id)
    .query<PegawaiRow>(`${PEGAWAI_SELECT} WHERE g.pegawai_id = @id`);
  return r.recordset[0] ?? null;
};

export const insertPegawai = async (d: {
  perusahaan_id: string;
  user_id: string | null;
  nama: string;
  jabatan: string;
  tanggal_masuk: string;
  gaji_pokok: number;
  tunjangan: number;
  npwp: string | null;
}): Promise<string> => {
  const r = await (
    await getRequest()
  )
    .input('perusahaan', sql.UniqueIdentifier, d.perusahaan_id)
    .input('user_id', sql.UniqueIdentifier, d.user_id)
    .input('nama', sql.NVarChar(100), d.nama)
    .input('jabatan', sql.NVarChar(100), d.jabatan)
    .input('masuk', sql.VarChar(10), d.tanggal_masuk)
    .input('gaji', sql.Decimal(14, 2), d.gaji_pokok)
    .input('tunjangan', sql.Decimal(14, 2), d.tunjangan)
    .input('npwp', sql.NVarChar(25), d.npwp).query<{ pegawai_id: string }>(`
      INSERT INTO dbo.pegawai (perusahaan_id, user_id, nama, jabatan, tanggal_masuk, gaji_pokok, tunjangan, npwp)
      OUTPUT INSERTED.pegawai_id
      VALUES (@perusahaan, @user_id, @nama, @jabatan, CAST(@masuk AS DATE), @gaji, @tunjangan, @npwp)`);
  return r.recordset[0].pegawai_id;
};

export const updatePegawai = async (
  id: string,
  d: {
    user_id: string | null;
    nama: string;
    jabatan: string;
    gaji_pokok: number;
    tunjangan: number;
    npwp: string | null;
    status: string;
  },
): Promise<void> => {
  await (
    await getRequest()
  )
    .input('id', sql.UniqueIdentifier, id)
    .input('user_id', sql.UniqueIdentifier, d.user_id)
    .input('nama', sql.NVarChar(100), d.nama)
    .input('jabatan', sql.NVarChar(100), d.jabatan)
    .input('gaji', sql.Decimal(14, 2), d.gaji_pokok)
    .input('tunjangan', sql.Decimal(14, 2), d.tunjangan)
    .input('npwp', sql.NVarChar(25), d.npwp)
    .input('status', sql.VarChar(10), d.status).query(`
      UPDATE dbo.pegawai SET user_id = @user_id, nama = @nama, jabatan = @jabatan, gaji_pokok = @gaji,
             tunjangan = @tunjangan, npwp = @npwp, status = @status, updated_at = SYSDATETIME()
      WHERE pegawai_id = @id`);
};

// ================================================================ pajak
export const ambilAturanPajak = async (): Promise<{ ptkp: number | null; lapisan: Lapis[] }> => {
  const r = await (
    await getRequest()
  ).query(`
    SELECT nilai FROM dbo.parameter_pajak WHERE kode = 'PTKP_TK0';
    SELECT batas_atas, tarif FROM dbo.tarif_pph21 ORDER BY lapis;`);
  const sets = r.recordsets as unknown as [{ nilai: number }[], { batas_atas: number | null; tarif: number }[]];
  return {
    ptkp: sets[0][0] ? Number(sets[0][0].nilai) : null,
    lapisan: sets[1].map((l) => ({
      batasAtas: l.batas_atas === null ? null : Number(l.batas_atas),
      tarif: Number(l.tarif),
    })),
  };
};

// ========================================================== penggajian
export interface PenggajianRow {
  penggajian_id: string;
  pegawai_id: string;
  nama: string;
  jabatan: string;
  periode: Date;
  gaji_pokok: number;
  tunjangan: number;
  bruto: number;
  ptkp_tahunan: number;
  pph21: number;
  gaji_bersih: number;
  pencatat: string;
  dicatat_pada: Date;
}

export const listPenggajian = async (periode: string): Promise<PenggajianRow[]> => {
  const r = await (await getRequest()).input('periode', sql.VarChar(10), periode).query<PenggajianRow>(`
      SELECT s.penggajian_id, s.pegawai_id, g.nama, g.jabatan, s.periode, s.gaji_pokok, s.tunjangan, s.bruto,
             s.ptkp_tahunan, s.pph21, s.gaji_bersih, u.nama_lengkap AS pencatat, s.dicatat_pada
      FROM dbo.penggajian s
      JOIN dbo.pegawai g ON g.pegawai_id = s.pegawai_id
      JOIN dbo.users u ON u.user_id = s.dicatat_oleh
      WHERE s.periode = CAST(@periode AS DATE)
      ORDER BY g.nama`);
  return r.recordset;
};

export const pegawaiSudahDigaji = async (periode: string): Promise<Set<string>> => {
  const r = await (
    await getRequest()
  )
    .input('periode', sql.VarChar(10), periode)
    .query<{ pegawai_id: string }>('SELECT pegawai_id FROM dbo.penggajian WHERE periode = CAST(@periode AS DATE)');
  return new Set(r.recordset.map((x) => x.pegawai_id.toLowerCase()));
};

export const insertPenggajian = async (
  nr: NewRequest,
  d: {
    pegawai_id: string;
    periode: string;
    gaji_pokok: number;
    tunjangan: number;
    ptkp_tahunan: number;
    pph21: number;
    dicatat_oleh: string;
  },
): Promise<void> => {
  await nr()
    .input('pegawai', sql.UniqueIdentifier, d.pegawai_id)
    .input('periode', sql.VarChar(10), d.periode)
    .input('gaji', sql.Decimal(14, 2), d.gaji_pokok)
    .input('tunjangan', sql.Decimal(14, 2), d.tunjangan)
    .input('ptkp', sql.Decimal(16, 2), d.ptkp_tahunan)
    .input('pph', sql.Decimal(14, 2), d.pph21)
    .input('user_id', sql.UniqueIdentifier, d.dicatat_oleh).query(`
      INSERT INTO dbo.penggajian (pegawai_id, periode, gaji_pokok, tunjangan, ptkp_tahunan, pph21, dicatat_oleh)
      VALUES (@pegawai, CAST(@periode AS DATE), @gaji, @tunjangan, @ptkp, @pph, @user_id)`);
};
