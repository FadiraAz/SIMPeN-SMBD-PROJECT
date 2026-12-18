import { sql } from '../config/db';

/**
 * Nomor berikutnya dari dbo.sp_nomor_berikutnya, mis. TRX-20261209-0003 / PKT-20261209-0001.
 * `tanggal` = tanggal PENCATATAN (hari data diinput, WIB), bukan tanggal transaksi.
 * WAJIB dipanggil di dalam withTransaction yang sama dengan INSERT supaya
 * kunci (UPDLOCK/HOLDLOCK) mencegah nomor ganda.
 */
export const nextNumber = async (
  newRequest: () => sql.Request,
  jenis: 'TRANSAKSI' | 'SUPPLY' | 'PAKET',
  tanggal: string,
): Promise<string> => {
  const r = await newRequest()
    .input('jenis', sql.VarChar(10), jenis)
    .input('tanggal', sql.Date, new Date(`${tanggal}T00:00:00`))
    .output('nomor', sql.NVarChar(50))
    .execute('dbo.sp_nomor_berikutnya');
  return String(r.output.nomor);
};
