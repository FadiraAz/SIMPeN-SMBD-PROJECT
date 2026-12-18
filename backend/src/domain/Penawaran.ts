import { DomainError } from './DomainError';
import { JENIS_KONTRAK, JenisKontrak, Metode, rupiahTeks } from './Pengadaan';

/**
 * Penawaran, hasil, dan kontrak.
 *   Jalur langsung : DIAJUKAN -> DITUNJUK atau GUGUR
 *   Tender         : DIAJUKAN -> MENANG, KALAH, atau GUGUR
 * KALAH = tidak terpilih (bersaing dan kalah); GUGUR = dinyatakan tidak lolos
 * (mis. dokumen tidak memenuhi syarat). Alasan wajib untuk keduanya.
 */
export type StatusPenawaran = 'DIAJUKAN' | 'MENANG' | 'KALAH' | 'GUGUR' | 'DITUNJUK';
export type StatusHasil = Exclude<StatusPenawaran, 'DIAJUKAN'>;

export const STATUS_PENAWARAN: readonly StatusPenawaran[] = ['DIAJUKAN', 'MENANG', 'KALAH', 'GUGUR', 'DITUNJUK'];
export const HASIL_LANGSUNG: readonly StatusHasil[] = ['DITUNJUK', 'GUGUR'];
export const HASIL_TENDER: readonly StatusHasil[] = ['MENANG', 'KALAH', 'GUGUR'];
/** Hasil yang boleh dilanjutkan ke kontrak. */
export const HASIL_LOLOS: readonly StatusPenawaran[] = ['MENANG', 'DITUNJUK'];
/** Penawaran yang masih "hidup" (satu per paket). */
export const STATUS_AKTIF: readonly StatusPenawaran[] = ['DIAJUKAN', 'MENANG', 'DITUNJUK'];

export const ALASAN_MIN = 5;

export const hasilDiizinkan = (metode: Metode): readonly StatusHasil[] =>
  metode === 'TENDER' ? HASIL_TENDER : HASIL_LANGSUNG;

export const bersihkanTeks = (v: string | null | undefined): string | null =>
  (v ?? '').replace(/\s+/g, ' ').trim() || null;

export const validasiHasil = (d: {
  metode: Metode;
  status: string;
  alasan?: string | null;
  tanggal_hasil: string;
  tanggal_penawaran: string;
  no_sppbj?: string | null;
}): { alasan: string | null; no_sppbj: string | null } => {
  const boleh = hasilDiizinkan(d.metode);
  if (!boleh.includes(d.status as StatusHasil)) {
    throw new DomainError(
      'status',
      d.metode === 'TENDER'
        ? 'Hasil tender harus MENANG, KALAH, atau GUGUR.'
        : 'Hasil pengadaan langsung harus DITUNJUK atau GUGUR.',
    );
  }
  const alasan = bersihkanTeks(d.alasan);
  if ((d.status === 'KALAH' || d.status === 'GUGUR') && (alasan ?? '').length < ALASAN_MIN) {
    throw new DomainError('alasan', `Alasan wajib diisi (minimal ${ALASAN_MIN} karakter).`, 'ERR-VAL-01');
  }
  if (d.tanggal_hasil < d.tanggal_penawaran) {
    throw new DomainError('tanggal_hasil', 'Tanggal hasil tidak boleh sebelum tanggal penawaran.', 'ERR-VAL-05');
  }
  return {
    alasan: d.status === 'KALAH' || d.status === 'GUGUR' ? alasan : null,
    no_sppbj: HASIL_LOLOS.includes(d.status as StatusPenawaran) ? bersihkanTeks(d.no_sppbj) : null,
  };
};

/** Penawaran di atas HPS: hanya peringatan (HPS adalah acuan, bukan batas keras). */
export const peringatanPenawaran = (nilai: number, hps: number | null | undefined): string[] =>
  hps !== null && hps !== undefined && nilai > hps ? [`Nilai penawaran melebihi HPS (${rupiahTeks(hps)}).`] : [];

export interface DataKontrak {
  jenis_dokumen: JenisKontrak;
  no_kontrak?: string | null;
  tanggal_kontrak: string;
  nilai_kontrak: number;
  tanggal_mulai?: string | null;
  tanggal_selesai?: string | null;
}

export const validasiKontrak = (
  d: DataKontrak,
  hasil: { status: string; tanggal_hasil: string | null; nilai_penawaran: number },
): { no_kontrak: string | null; peringatan: string[] } => {
  if (!HASIL_LOLOS.includes(hasil.status as StatusPenawaran)) {
    throw new DomainError('status', 'Kontrak hanya dapat dibuat dari penawaran yang MENANG atau DITUNJUK.');
  }
  if (!JENIS_KONTRAK.includes(d.jenis_dokumen)) {
    throw new DomainError('jenis_dokumen', 'Jenis dokumen harus KUITANSI, SPK, atau SURAT_PERJANJIAN.');
  }
  const nomor = bersihkanTeks(d.no_kontrak);
  if (d.jenis_dokumen !== 'KUITANSI' && !nomor) {
    throw new DomainError('no_kontrak', 'Nomor kontrak / SPK wajib diisi.', 'ERR-VAL-01');
  }
  if (!(d.nilai_kontrak > 0)) throw new DomainError('nilai_kontrak', 'Nilai kontrak harus lebih dari 0.', 'ERR-VAL-02');
  if (hasil.tanggal_hasil && d.tanggal_kontrak < hasil.tanggal_hasil) {
    throw new DomainError('tanggal_kontrak', 'Tanggal kontrak tidak boleh sebelum tanggal hasil.', 'ERR-VAL-05');
  }
  if (d.tanggal_mulai && d.tanggal_selesai && d.tanggal_selesai < d.tanggal_mulai) {
    throw new DomainError('tanggal_selesai', 'Tanggal selesai tidak boleh sebelum tanggal mulai.', 'ERR-VAL-05');
  }
  const peringatan: string[] = [];
  if (d.nilai_kontrak > hasil.nilai_penawaran) {
    peringatan.push(`Nilai kontrak lebih besar dari nilai penawaran (${rupiahTeks(hasil.nilai_penawaran)}).`);
  }
  return { no_kontrak: nomor, peringatan };
};
