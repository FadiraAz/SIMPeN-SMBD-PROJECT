import type { AturanHarga, RincianHarga } from '../types';

/*
 * Pratinjau harga jual di layar. SAMA dengan backend (src/domain/Produk.ts):
 *   harga dasar = harga masuk + operasional + untung
 *   harga jual  = harga dasar + PPN
 * Setiap komponen dibulatkan ke rupiah. Angka final tetap dihitung backend.
 */
export const ATURAN_DEFAULT: AturanHarga = { persen_operasional: 5, persen_untung: 10, persen_ppn: 11 };

const persenDari = (nilai: number, persen: number): number => Math.round((Math.round(nilai * 100) * persen) / 10000);

export function hitungHarga(hargaModal: number, aturan: AturanHarga = ATURAN_DEFAULT): RincianHarga | null {
  if (!Number.isFinite(hargaModal) || hargaModal <= 0) return null;
  const modal = Math.round(hargaModal * 100) / 100;
  const biaya_operasional = persenDari(modal, aturan.persen_operasional);
  const untung = persenDari(modal, aturan.persen_untung);
  const harga_sebelum_ppn = Math.round((modal + biaya_operasional + untung) * 100) / 100;
  const ppn = persenDari(harga_sebelum_ppn, aturan.persen_ppn);
  return {
    harga_modal: modal,
    biaya_operasional,
    untung,
    harga_sebelum_ppn,
    ppn,
    harga_jual: Math.round((harga_sebelum_ppn + ppn) * 100) / 100,
  };
}
