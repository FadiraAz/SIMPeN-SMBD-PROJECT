import { DomainError } from './DomainError';

/**
 * Pengadaan (perluasan dosen). Rujukan: Perpres 16/2018 jo. 12/2021 jo. 46/2025,
 * dan Peraturan LKPP 6/2024 untuk keadaan darurat.
 *
 * Sistem ini milik perusahaan mitra (penyedia). Alurnya:
 *   Paket -> Penawaran (+ dokumen) -> Hasil -> Kontrak -> Transaksi penjualan.
 *
 * Dua sumbu terpisah pada paket (jangan dicampur):
 *   kondisi : NORMAL | KHUSUS (khusus = keadaan darurat, wajib punya status darurat)
 *   metode  : E_PURCHASING, PENGADAAN_LANGSUNG, PENUNJUKAN_LANGSUNG (jalur LANGSUNG)
 *             TENDER (jalur TIDAK_LANGSUNG). Tender cepat & seleksi tidak dipakai:
 *             cukup "TENDER".
 */
export const JENIS_PENGADAAN = ['BARANG', 'KONSTRUKSI', 'KONSULTANSI', 'JASA_LAINNYA'] as const;
export type JenisPengadaan = (typeof JENIS_PENGADAAN)[number];

export const KONDISI = ['NORMAL', 'KHUSUS'] as const;
export type Kondisi = (typeof KONDISI)[number];

export const METODE_LANGSUNG = ['E_PURCHASING', 'PENGADAAN_LANGSUNG', 'PENUNJUKAN_LANGSUNG'] as const;
export const METODE = [...METODE_LANGSUNG, 'TENDER'] as const;
export type Metode = (typeof METODE)[number];
export type MetodeLangsung = (typeof METODE_LANGSUNG)[number];

export type JalurPengadaan = 'LANGSUNG' | 'TIDAK_LANGSUNG';

export const SALURAN = ['SIPLAH', 'E_KATALOG', 'SPSE', 'TATAP_MUKA'] as const;
export type Saluran = (typeof SALURAN)[number];

export const JENIS_KONTRAK = ['KUITANSI', 'SPK', 'SURAT_PERJANJIAN'] as const;
export type JenisKontrak = (typeof JENIS_KONTRAK)[number];

/** Batas nilai pengadaan langsung (rupiah) per jenis pengadaan. Hanya peringatan, tidak memblokir. */
export const BATAS_PENGADAAN_LANGSUNG: Record<JenisPengadaan, number> = {
  BARANG: 200_000_000,
  KONSTRUKSI: 400_000_000,
  KONSULTANSI: 100_000_000,
  JASA_LAINNYA: 200_000_000,
};

export const jalurDari = (metode: Metode): JalurPengadaan => (metode === 'TENDER' ? 'TIDAK_LANGSUNG' : 'LANGSUNG');

export const rupiahTeks = (n: number): string => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

export interface DataPaket {
  kondisi: Kondisi;
  darurat_id?: string | null;
  metode: Metode;
  saluran: Saluran;
  jenis_pengadaan: JenisPengadaan;
  no_dokumen?: string | null;
  hps?: number | null;
  tanggal_paket: string;
  batas_penawaran?: string | null;
}

/**
 * Aturan satu paket pengadaan. Pelanggaran aturan keras -> DomainError (422).
 * Kondisi yang janggal tetapi mungkin terjadi di lapangan hanya jadi peringatan.
 */
export class Paket {
  readonly #d: DataPaket;
  readonly #noDokumen: string | null;

  constructor(data: DataPaket) {
    if (!KONDISI.includes(data.kondisi)) throw new DomainError('kondisi', 'Kondisi harus NORMAL atau KHUSUS.');
    if (!METODE.includes(data.metode)) {
      throw new DomainError(
        'metode',
        'Metode harus E_PURCHASING, PENGADAAN_LANGSUNG, PENUNJUKAN_LANGSUNG, atau TENDER.',
      );
    }
    if (!SALURAN.includes(data.saluran)) throw new DomainError('saluran', 'Saluran tidak dikenal.');
    if (!JENIS_PENGADAAN.includes(data.jenis_pengadaan)) {
      throw new DomainError('jenis_pengadaan', 'Jenis pengadaan tidak dikenal.');
    }
    if (data.kondisi === 'KHUSUS' && !data.darurat_id) {
      throw new DomainError('darurat_id', 'Kondisi khusus wajib memilih status darurat.', 'ERR-VAL-01');
    }
    if (data.kondisi === 'NORMAL' && data.darurat_id) {
      throw new DomainError('darurat_id', 'Status darurat hanya untuk kondisi khusus.');
    }
    const nomor = (data.no_dokumen ?? '').trim() || null;
    if ((data.kondisi === 'KHUSUS' || data.metode === 'TENDER') && !nomor) {
      throw new DomainError(
        'no_dokumen',
        data.metode === 'TENDER'
          ? 'Kode tender / nomor dokumen pemilihan wajib diisi.'
          : 'Nomor dokumen dasar pengadaan darurat wajib diisi.',
        'ERR-VAL-01',
      );
    }
    if (data.hps !== null && data.hps !== undefined && !(data.hps > 0))
      throw new DomainError('hps', 'HPS harus berupa angka lebih dari 0.', 'ERR-VAL-02');
    if (data.batas_penawaran && data.batas_penawaran < data.tanggal_paket) {
      throw new DomainError('batas_penawaran', 'Batas penawaran tidak boleh sebelum tanggal paket.', 'ERR-VAL-05');
    }
    this.#d = data;
    this.#noDokumen = nomor;
  }

  get metode(): Metode {
    return this.#d.metode;
  }
  get kondisi(): Kondisi {
    return this.#d.kondisi;
  }
  get noDokumen(): string | null {
    return this.#noDokumen;
  }
  get jalur(): JalurPengadaan {
    return jalurDari(this.#d.metode);
  }
  get langsung(): boolean {
    return this.jalur === 'LANGSUNG';
  }

  /** Peringatan (tidak memblokir penyimpanan). */
  get peringatan(): string[] {
    const hasil: string[] = [];
    const { kondisi, metode, saluran } = this.#d;
    if (kondisi === 'KHUSUS' && metode === 'TENDER') {
      hasil.push('Keadaan darurat biasanya memakai penunjukan langsung, bukan tender. Pastikan metodenya sudah benar.');
    }
    if (saluran === 'SPSE' && metode !== 'TENDER') {
      hasil.push('SPSE umumnya dipakai untuk tender. Pastikan saluran dan metodenya sudah benar.');
    }
    if (metode !== 'TENDER' && this.#d.hps !== null && this.#d.hps !== undefined) {
      const batas = BATAS_PENGADAAN_LANGSUNG[this.#d.jenis_pengadaan];
      if (this.#d.hps > batas) {
        hasil.push(
          `HPS melebihi batas pengadaan langsung untuk ${this.#d.jenis_pengadaan.toLowerCase().replace('_', ' ')} (${rupiahTeks(batas)}). Pertimbangkan tender.`,
        );
      }
    }
    return hasil;
  }
}

/** Peringatan nilai kontrak di atas batas pengadaan langsung (bukan tender, tanpa HPS). */
export const peringatanNilaiLangsung = (jenis: JenisPengadaan, metode: Metode, nilai: number): string[] =>
  metode !== 'TENDER' && nilai > BATAS_PENGADAAN_LANGSUNG[jenis]
    ? [
        `Nilai melebihi batas pengadaan langsung (${rupiahTeks(BATAS_PENGADAAN_LANGSUNG[jenis])}). Pertimbangkan tender.`,
      ]
    : [];
