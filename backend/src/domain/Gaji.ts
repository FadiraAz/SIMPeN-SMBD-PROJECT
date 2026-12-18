import { DomainError } from './DomainError';

/**
 * Penghitungan PPh 21 pegawai tetap, metode tahunan yang disederhanakan.
 *   PKP     = max(0, penghasilan bruto setahun - PTKP)
 *   PPh/thn = tarif progresif Pasal 17 UU PPh (UU HPP 7/2021) atas PKP
 *   PPh/bln = PPh/thn : 12 (dibulatkan ke bawah)
 * PTKP TK/0 = Rp54.000.000 (Pasal 7 UU PPh; PMK 101/PMK.010/2016).
 *
 * Batasan (sengaja, untuk tugas kuliah): semua pegawai TK/0; tanpa biaya jabatan
 * dan iuran; tidak memakai tarif efektif rata-rata (TER) PMK 168/2023; tanpa
 * penyesuaian Desember. Hasilnya sama dengan aturan 5% sederhana sampai bruto
 * sekitar Rp9,5 juta per bulan.
 */
export const PTKP_TK0 = 54_000_000;

export interface Lapis {
  /** Batas atas PKP setahun untuk lapisan ini; null = tanpa batas. */
  batasAtas: number | null;
  tarif: number;
}

export const LAPISAN_PPH21: readonly Lapis[] = [
  { batasAtas: 60_000_000, tarif: 0.05 },
  { batasAtas: 250_000_000, tarif: 0.15 },
  { batasAtas: 500_000_000, tarif: 0.25 },
  { batasAtas: 5_000_000_000, tarif: 0.3 },
  { batasAtas: null, tarif: 0.35 },
];

export interface AturanPajak {
  ptkp: number;
  lapisan: readonly Lapis[];
}

export const ATURAN_DEFAULT: AturanPajak = { ptkp: PTKP_TK0, lapisan: LAPISAN_PPH21 };

export const hitungPkp = (brutoBulanan: number, ptkp = PTKP_TK0): number => Math.max(0, brutoBulanan * 12 - ptkp);

/** PPh 21 setahun dari PKP (progresif per lapisan). */
export const hitungPphTahunan = (pkp: number, lapisan: readonly Lapis[] = LAPISAN_PPH21): number => {
  let sisa = pkp;
  let bawah = 0;
  let total = 0;
  for (const l of lapisan) {
    if (sisa <= 0) break;
    const lebar = l.batasAtas === null ? sisa : Math.min(sisa, l.batasAtas - bawah);
    total += lebar * l.tarif;
    sisa -= lebar;
    if (l.batasAtas !== null) bawah = l.batasAtas;
  }
  return total;
};

export interface HasilGaji {
  bruto: number;
  pkp: number;
  pph21_tahunan: number;
  pph21: number;
  gaji_bersih: number;
}

export const hitungGaji = (gajiPokok: number, tunjangan = 0, aturan: AturanPajak = ATURAN_DEFAULT): HasilGaji => {
  if (!(gajiPokok > 0)) throw new DomainError('gaji_pokok', 'Gaji pokok harus lebih dari 0.', 'ERR-VAL-02');
  if (tunjangan < 0) throw new DomainError('tunjangan', 'Tunjangan tidak boleh negatif.', 'ERR-VAL-02');
  const bruto = Math.round((gajiPokok + tunjangan) * 100) / 100;
  const pkp = hitungPkp(bruto, aturan.ptkp);
  const tahunan = hitungPphTahunan(pkp, aturan.lapisan);
  const pph21 = Math.floor(tahunan / 12);
  return { bruto, pkp, pph21_tahunan: tahunan, pph21, gaji_bersih: Math.round((bruto - pph21) * 100) / 100 };
};
