import { DomainError } from './DomainError';

/**
 * Aturan harga jual (permintaan mitra, Desember 2026):
 *   harga dasar = harga masuk + operasional 5% + untung 10%
 *   harga jual  = harga dasar + PPN 11%
 * Setiap komponen dibulatkan ke rupiah. Rumus yang sama dipakai
 * dbo.fn_hitung_harga_jual di database/04-migrasi-perbaikan.sql.
 */
export const PERSEN_OPERASIONAL = 5;
export const PERSEN_UNTUNG = 10;
export const PERSEN_PPN = 11;

export interface RincianHarga {
  harga_modal: number;
  biaya_operasional: number;
  untung: number;
  harga_sebelum_ppn: number;
  ppn: number;
  harga_jual: number;
}

export type StatusProduk = 'AKTIF' | 'NONAKTIF';

export interface DataProduk {
  produk_id?: string;
  nama_produk: string;
  kategori: string;
  satuan: string;
  harga_modal: number;
  status?: StatusProduk;
}

/** Persentase dari nilai rupiah, dibulatkan ke rupiah terdekat (hitung dalam sen agar tidak meleset). */
const persenDari = (nilai: number, persen: number): number => Math.round((Math.round(nilai * 100) * persen) / 10000);

/**
 * Class bisnis Produk (OOP: enkapsulasi + constructor yang menolak data tidak valid).
 * Harga jual TIDAK bisa diisi langsung: selalu dihitung dari harga masuk.
 */
export class Produk {
  readonly #id?: string;
  #nama: string;
  #kategori: string;
  #satuan: string;
  #hargaModal: number;
  #status: StatusProduk;

  constructor(data: DataProduk) {
    this.#id = data.produk_id;
    this.#nama = Produk.wajibTeks(data.nama_produk, 'Nama Produk');
    this.#kategori = Produk.wajibTeks(data.kategori, 'Kategori');
    this.#satuan = Produk.wajibTeks(data.satuan, 'Satuan');
    this.#hargaModal = Produk.hargaValid(data.harga_modal);
    this.#status = data.status ?? 'AKTIF';
  }

  /** Rincian harga jual dari harga masuk. Static agar bisa dipakai tanpa objek (mis. pratinjau). */
  static hitungHarga(hargaModal: number): RincianHarga {
    const modal = Produk.hargaValid(hargaModal);
    const biayaOperasional = persenDari(modal, PERSEN_OPERASIONAL);
    const untung = persenDari(modal, PERSEN_UNTUNG);
    const hargaSebelumPpn = Math.round((modal + biayaOperasional + untung) * 100) / 100;
    const ppn = persenDari(hargaSebelumPpn, PERSEN_PPN);
    return {
      harga_modal: modal,
      biaya_operasional: biayaOperasional,
      untung,
      harga_sebelum_ppn: hargaSebelumPpn,
      ppn,
      harga_jual: Math.round((hargaSebelumPpn + ppn) * 100) / 100,
    };
  }

  private static hargaValid(harga: number): number {
    if (typeof harga !== 'number' || !Number.isFinite(harga) || harga <= 0) {
      throw new DomainError('harga_modal', 'Harga Masuk harus berupa angka lebih dari 0.');
    }
    return Math.round(harga * 100) / 100;
  }

  private static wajibTeks(nilai: string, label: string): string {
    const teks = (nilai ?? '').trim();
    if (!teks) throw new DomainError(label.toLowerCase().replace(' ', '_'), `Kolom ${label} wajib diisi.`);
    return teks;
  }

  get id(): string | undefined {
    return this.#id;
  }
  get nama(): string {
    return this.#nama;
  }
  get kategori(): string {
    return this.#kategori;
  }
  get satuan(): string {
    return this.#satuan;
  }
  get status(): StatusProduk {
    return this.#status;
  }
  get hargaModal(): number {
    return this.#hargaModal;
  }
  get hargaJual(): number {
    return Produk.hitungHarga(this.#hargaModal).harga_jual;
  }
  get rincianHarga(): RincianHarga {
    return Produk.hitungHarga(this.#hargaModal);
  }

  /** Ubah harga masuk. Harga jual otomatis ikut berubah. Mengembalikan true bila harga berubah. */
  ubahHargaModal(hargaBaru: number): boolean {
    const valid = Produk.hargaValid(hargaBaru);
    if (valid === this.#hargaModal) return false;
    this.#hargaModal = valid;
    return true;
  }

  ubahData(data: Partial<Pick<DataProduk, 'nama_produk' | 'kategori' | 'satuan'>>): void {
    if (data.nama_produk !== undefined) this.#nama = Produk.wajibTeks(data.nama_produk, 'Nama Produk');
    if (data.kategori !== undefined) this.#kategori = Produk.wajibTeks(data.kategori, 'Kategori');
    if (data.satuan !== undefined) this.#satuan = Produk.wajibTeks(data.satuan, 'Satuan');
  }

  get bisaDijual(): boolean {
    return this.#status === 'AKTIF';
  }
}
