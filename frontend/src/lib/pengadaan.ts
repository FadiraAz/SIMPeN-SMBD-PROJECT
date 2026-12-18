import type {
  JalurPengadaan,
  JenisBencana,
  JenisDokumen,
  JenisInstansi,
  JenisKontrak,
  JenisPengadaan,
  Kondisi,
  Metode,
  MetodeLangsung,
  Saluran,
  StatusPaket,
  StatusPenawaran,
} from '../types';

/*
 * Pengadaan. Rujukan: Perpres 16/2018 jo. 12/2021 jo. 46/2025 dan Peraturan LKPP 6/2024.
 * Sama dengan backend domain/Pengadaan.ts dan domain/Penawaran.ts.
 *
 * Dua sumbu terpisah pada paket: KONDISI (normal / khusus = darurat) dan METODE.
 * Tender cepat dan seleksi tidak dipakai: tidak langsung = TENDER saja.
 */
export const jalurLabel: Record<JalurPengadaan, string> = {
  LANGSUNG: 'Langsung',
  TIDAK_LANGSUNG: 'Tidak langsung',
};

export const kondisiLabel: Record<Kondisi, string> = {
  NORMAL: 'Normal',
  KHUSUS: 'Khusus (darurat)',
};

export const metodeLabel: Record<Metode, string> = {
  E_PURCHASING: 'E-Purchasing',
  PENGADAAN_LANGSUNG: 'Pengadaan Langsung',
  PENUNJUKAN_LANGSUNG: 'Penunjukan Langsung',
  TENDER: 'Tender',
};

export const metodeLangsung: MetodeLangsung[] = ['E_PURCHASING', 'PENGADAAN_LANGSUNG', 'PENUNJUKAN_LANGSUNG'];
export const semuaMetode: Metode[] = [...metodeLangsung, 'TENDER'];

export const jalurDari = (metode: Metode): JalurPengadaan => (metode === 'TENDER' ? 'TIDAK_LANGSUNG' : 'LANGSUNG');

export const metodeKeterangan: Record<Metode, string> = {
  E_PURCHASING: 'Beli lewat katalog elektronik (e-katalog / SIPLah)',
  PENGADAAN_LANGSUNG: 'Beli langsung ke penyedia untuk nilai kecil',
  PENUNJUKAN_LANGSUNG: 'Penyedia ditunjuk tanpa bersaing (mis. keadaan darurat)',
  TENDER: 'Beberapa penyedia bersaing, ada pemenang dan yang kalah',
};

/** Ringkas untuk kolom tabel: "Tender · Normal". */
export const pengadaanLabel = (metode: Metode, kondisi: Kondisi) =>
  `${metodeLabel[metode]} · ${kondisiLabel[kondisi]}`;

export const salurLabel: Record<Saluran, string> = {
  SIPLAH: 'SIPLah',
  E_KATALOG: 'E-Katalog',
  SPSE: 'SPSE (tender elektronik)',
  TATAP_MUKA: 'Tatap muka / langsung',
};
export const semuaSaluran = Object.keys(salurLabel) as Saluran[];

export const kontrakLabel: Record<JenisKontrak, string> = {
  KUITANSI: 'Kuitansi',
  SPK: 'SPK (Surat Perintah Kerja)',
  SURAT_PERJANJIAN: 'Surat perjanjian',
};
export const semuaKontrak = Object.keys(kontrakLabel) as JenisKontrak[];

export const jenisLabel: Record<JenisPengadaan, string> = {
  BARANG: 'Barang',
  KONSTRUKSI: 'Pekerjaan konstruksi',
  KONSULTANSI: 'Jasa konsultansi',
  JASA_LAINNYA: 'Jasa lainnya',
};
export const semuaJenis = Object.keys(jenisLabel) as JenisPengadaan[];

export const instansiLabel: Record<JenisInstansi, string> = {
  SEKOLAH: 'Sekolah',
  KEMENTERIAN_LEMBAGA: 'Kementerian / lembaga',
  PEMERINTAH_DAERAH: 'Pemerintah daerah',
  BUMN_BUMD: 'BUMN / BUMD',
  PEMERINTAH_DESA: 'Pemerintah desa',
  SWASTA: 'Swasta',
  PERORANGAN: 'Perorangan',
  LAINNYA: 'Lainnya',
};
export const semuaInstansi = Object.keys(instansiLabel) as JenisInstansi[];

export const bencanaLabel: Record<JenisBencana, string> = {
  BENCANA_ALAM: 'Bencana alam',
  BENCANA_NON_ALAM: 'Bencana non-alam (mis. wabah)',
  BENCANA_SOSIAL: 'Bencana sosial',
  LAINNYA: 'Lainnya',
};
export const semuaBencana = Object.keys(bencanaLabel) as JenisBencana[];

export const dokumenLabel: Record<JenisDokumen, string> = {
  PENAWARAN_ADMINISTRASI: 'Penawaran: administrasi',
  PENAWARAN_TEKNIS: 'Penawaran: teknis',
  PENAWARAN_HARGA: 'Penawaran: harga',
  BUKTI_HASIL: 'Bukti hasil (BA / pengumuman)',
  KONTRAK: 'Dokumen kontrak',
  LAINNYA: 'Lainnya',
};
export const semuaDokumen = Object.keys(dokumenLabel) as JenisDokumen[];

export const statusPaketLabel: Record<StatusPaket, string> = {
  PERSIAPAN: 'Persiapan',
  DIAJUKAN: 'Penawaran diajukan',
  MENANG: 'Menang',
  KALAH: 'Kalah',
  GUGUR: 'Gugur',
  DITUNJUK: 'Ditunjuk',
  BERKONTRAK: 'Berkontrak',
};
export const semuaStatusPaket = Object.keys(statusPaketLabel) as StatusPaket[];

/** Hasil yang boleh dipilih: jalur langsung = DITUNJUK / GUGUR; tender = MENANG / KALAH / GUGUR. */
export const hasilPerMetode = (metode: Metode): Exclude<StatusPenawaran, 'DIAJUKAN'>[] =>
  metode === 'TENDER' ? ['MENANG', 'KALAH', 'GUGUR'] : ['DITUNJUK', 'GUGUR'];

export const hasilKeterangan: Record<Exclude<StatusPenawaran, 'DIAJUKAN'>, string> = {
  MENANG: 'Menang tender',
  KALAH: 'Kalah (bersaing, tidak terpilih)',
  GUGUR: 'Gugur (dinyatakan tidak lolos)',
  DITUNJUK: 'Ditunjuk sebagai penyedia',
};

/** Batas nilai metode Pengadaan Langsung (Perpres 46/2025, Pasal 38 & 41). Hanya peringatan. */
export const BATAS_PENGADAAN_LANGSUNG: Record<JenisPengadaan, number> = {
  BARANG: 200_000_000,
  KONSTRUKSI: 400_000_000,
  KONSULTANSI: 100_000_000,
  JASA_LAINNYA: 200_000_000,
};

export const ALASAN_MIN = 5;
