import { DomainError } from './DomainError';

/** Batas wajar jumlah per baris barang. */
export const MAX_JUMLAH = 100_000;
/** Kapasitas kolom total_harga / subtotal: DECIMAL(16,2), dibulatkan ke rupiah utuh agar tepat di JavaScript. */
export const MAX_TOTAL = 99_999_999_999_999;
export const MSG_JUMLAH_BESAR = 'Jumlah terlalu besar.';
export const MSG_TOTAL_BESAR = 'Total terlalu besar. Kurangi jumlah atau jumlah barang.';

/** Satu baris barang pada transaksi penjualan atau supply. */
export class ItemPencatatan {
  readonly #produkId: string;
  readonly #jumlah: number;
  readonly #hargaSatuan: number;
  readonly #detailId?: string;

  constructor(produkId: string, jumlah: number, hargaSatuan: number, detailId?: string) {
    if (!produkId) throw new DomainError('produk_id', 'Kolom Produk wajib diisi.', 'ERR-VAL-01');
    if (!Number.isInteger(jumlah) || jumlah <= 0) {
      throw new DomainError('jumlah', 'Jumlah harus berupa angka lebih dari 0.');
    }
    if (jumlah > MAX_JUMLAH) throw new DomainError('jumlah', MSG_JUMLAH_BESAR);
    if (!Number.isFinite(hargaSatuan) || hargaSatuan <= 0) {
      throw new DomainError('harga', 'Harga harus berupa angka lebih dari 0.');
    }
    this.#produkId = produkId;
    this.#jumlah = jumlah;
    this.#hargaSatuan = Math.round(hargaSatuan * 100) / 100;
    this.#detailId = detailId;
  }

  get produkId(): string {
    return this.#produkId;
  }
  get jumlah(): number {
    return this.#jumlah;
  }
  get hargaSatuan(): number {
    return this.#hargaSatuan;
  }
  get detailId(): string | undefined {
    return this.#detailId;
  }

  /** Subtotal dalam sen agar penjumlahan tidak meleset karena pecahan desimal. */
  get subtotalSen(): number {
    return Math.round(this.#hargaSatuan * 100) * this.#jumlah;
  }
}

/**
 * Class induk untuk Penjualan dan Supply (inheritance).
 * Keduanya punya nomor, tanggal, daftar item, dan total. Aturan yang berbeda
 * (awalan nomor, validasi tiap item) di-override oleh class turunan (polymorphism).
 */
export abstract class Pencatatan {
  #nomor: string | null;
  readonly #tanggal: string;
  readonly #items: ItemPencatatan[] = [];

  protected constructor(tanggal: string, nomor: string | null = null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      throw new DomainError('tanggal', 'Format Tanggal harus YYYY-MM-DD.', 'ERR-VAL-05');
    }
    this.#tanggal = tanggal;
    this.#nomor = nomor;
  }

  /** Jenis untuk penomoran di database (TRANSAKSI / SUPPLY). */
  abstract get jenis(): 'TRANSAKSI' | 'SUPPLY';

  /** Awalan nomor, mis. TRX atau SUP. */
  abstract get awalanNomor(): string;

  /** Aturan tambahan per jenis untuk satu item. Lempar DomainError bila tidak valid. */
  protected abstract validasiItem(item: ItemPencatatan, index: number): void;

  tambahItem(item: ItemPencatatan): void {
    this.validasiItem(item, this.#items.length);
    this.#items.push(item);
  }

  get items(): readonly ItemPencatatan[] {
    return this.#items;
  }

  get tanggal(): string {
    return this.#tanggal;
  }

  get nomor(): string | null {
    return this.#nomor;
  }

  /** Nomor diberikan server sekali saja (dari dbo.sp_nomor_berikutnya). */
  tetapkanNomor(nomor: string): void {
    if (this.#nomor) throw new Error('Nomor sudah ditetapkan.');
    if (!nomor.startsWith(`${this.awalanNomor}-`)) throw new Error(`Nomor harus diawali ${this.awalanNomor}-.`);
    this.#nomor = nomor;
  }

  /**
   * Σ jumlah × harga satuan. Dicek terhadap kapasitas kolom total di database
   * SEBELUM disimpan, supaya kasus angka sangat besar menjadi 422 yang jelas,
   * bukan 500. Batas jumlah per baris saja tidak cukup (jumlah × harga besar).
   */
  hitungTotal(): number {
    if (this.#items.length === 0) {
      throw new DomainError('items', 'Minimal satu item produk wajib diisi.', 'ERR-VAL-01');
    }
    const totalSen = this.#items.reduce((sum, item) => sum + item.subtotalSen, 0);
    const total = totalSen / 100;
    if (total > MAX_TOTAL) throw new DomainError('items', MSG_TOTAL_BESAR);
    return total;
  }

  /** Bentuk nomor sesuai format, mis. TRX-20261209-0001. `tanggal` = tanggal pencatatan. */
  static formatNomor(awalan: string, tanggal: string, urut: number): string {
    return `${awalan}-${tanggal.replace(/-/g, '')}-${String(urut).padStart(4, '0')}`;
  }
}
