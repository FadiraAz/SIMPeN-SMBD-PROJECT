import { DomainError } from './DomainError';
import { ItemPencatatan, Pencatatan } from './Pencatatan';

/**
 * Barang masuk dari supplier. Harga beli per item = harga masuk produk
 * di Daftar Produk saat supply dicatat (tidak diisi pengguna).
 */
export class Supply extends Pencatatan {
  readonly #namaSupplier: string;

  constructor(data: { tanggal: string; nama_supplier: string; no_supply?: string }) {
    super(data.tanggal, data.no_supply ?? null);
    const nama = (data.nama_supplier ?? '').trim();
    if (!nama) throw new DomainError('nama_supplier', 'Kolom Nama Supplier wajib diisi.', 'ERR-VAL-01');
    this.#namaSupplier = nama;
  }

  get jenis(): 'SUPPLY' {
    return 'SUPPLY';
  }

  get awalanNomor(): string {
    return 'SUP';
  }

  get namaSupplier(): string {
    return this.#namaSupplier;
  }

  /** Override: satu produk hanya boleh muncul sekali per supply (harga masuk jadi jelas). */
  protected validasiItem(item: ItemPencatatan, index: number): void {
    const dobel = this.items.some((i) => i.produkId.toLowerCase() === item.produkId.toLowerCase());
    if (dobel) {
      throw new DomainError(
        `items.${index}.produk_id`,
        'Produk yang sama sudah ada di baris lain. Gabungkan jumlahnya dalam satu baris.',
      );
    }
  }
}
