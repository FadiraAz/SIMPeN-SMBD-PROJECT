import { DomainError } from './DomainError';
import { ItemPencatatan, Pencatatan } from './Pencatatan';

/**
 * Transaksi penjualan. Harga satuan selalu harga jual produk (sudah termasuk
 * operasional, untung, dan PPN), bukan isian kasir.
 */
export class Penjualan extends Pencatatan {
  /** Harga masuk per produk (kunci huruf kecil) untuk mencegah jual rugi. */
  readonly #hargaModal: Map<string, number>;

  constructor(data: { tanggal: string; no_transaksi?: string }, hargaModal: Map<string, number> = new Map()) {
    super(data.tanggal, data.no_transaksi ?? null);
    this.#hargaModal = hargaModal;
  }

  get jenis(): 'TRANSAKSI' {
    return 'TRANSAKSI';
  }

  get awalanNomor(): string {
    return 'TRX';
  }

  /**
   * Override: harga jual tidak boleh di bawah harga masuk (koreksi dosen no. 5).
   * Item lama saat koreksi (punya detailId) memakai harga snapshot, jadi tidak dicek ulang.
   */
  protected validasiItem(item: ItemPencatatan, index: number): void {
    if (item.detailId) return;
    const modal = this.#hargaModal.get(item.produkId.toLowerCase());
    if (modal !== undefined && item.hargaSatuan < modal) {
      throw new DomainError(
        `items.${index}.produk_id`,
        'Harga jual produk ini di bawah harga masuk. Perbarui harga di Kelola Data Produk.',
        'ERR-BIZ-03',
      );
    }
  }
}
