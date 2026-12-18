import { z } from 'zod';
import {
  correctionDate,
  dateField,
  optionalDate,
  optionalSearch,
  optionalUuid,
  pageFields,
  positiveMoney,
  refinePeriod,
  requiredString,
} from './common';
import { JENIS_KONTRAK, JENIS_PENGADAAN, KONDISI, METODE, METODE_LANGSUNG, SALURAN } from '../domain/Pengadaan';
import { ALASAN_MIN } from '../domain/Penawaran';

/*
 * Skema modul pengadaan: instansi pembeli, status darurat, paket, penawaran,
 * hasil, kontrak, dokumen; serta data perusahaan, pegawai, dan penggajian.
 */

const uuid = (label: string) =>
  z
    .string({ required_error: `Kolom ${label} wajib diisi.`, invalid_type_error: `Kolom ${label} wajib diisi.` })
    .trim()
    .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, `Kolom ${label} tidak valid.`);

const enumOf = <T extends readonly [string, ...string[]]>(values: T, label: string) =>
  z.enum(values, { errorMap: () => ({ message: `${label} harus salah satu dari: ${values.join(', ')}.` }) });

/** Teks opsional; string kosong dianggap tidak diisi. */
const optText = (label: string, max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() || undefined : v === null ? undefined : v),
    z
      .string({ invalid_type_error: `${label} harus berupa teks.` })
      .max(max, `${label} maksimal ${max} karakter.`)
      .optional(),
  );

/** Angka rupiah opsional (boleh dikirim kosong). */
const optMoney = (label: string) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), positiveMoney(label).optional());

const optDateField = (label: string) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), dateField(label).optional());

// ------------------------------------------------------------ instansi
export const JENIS_INSTANSI = [
  'SEKOLAH',
  'KEMENTERIAN_LEMBAGA',
  'PEMERINTAH_DAERAH',
  'BUMN_BUMD',
  'PEMERINTAH_DESA',
  'SWASTA',
  'PERORANGAN',
  'LAINNYA',
] as const;

export const createBuyerSchema = z.object({
  nama: requiredString('Nama Instansi', 150),
  jenis: enumOf(JENIS_INSTANSI, 'Jenis instansi'),
  alamat: optText('Alamat', 300),
  kontak: optText('Kontak', 100),
});

export const updateBuyerSchema = z
  .object({
    nama: requiredString('Nama Instansi', 150).optional(),
    jenis: enumOf(JENIS_INSTANSI, 'Jenis instansi').optional(),
    alamat: optText('Alamat', 300),
    kontak: optText('Kontak', 100),
    status: enumOf(['AKTIF', 'NONAKTIF'] as const, 'Status').optional(),
  })
  .superRefine((d, ctx) => {
    if (Object.values(d).every((v) => v === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

export const listBuyersQuerySchema = z.object({
  q: optionalSearch('q', 150),
  jenis: z.preprocess((v) => (v === '' ? undefined : v), enumOf(JENIS_INSTANSI, 'Jenis instansi').optional()),
  semua: z.preprocess((v) => v === 'true' || v === '1', z.boolean()),
});

// ------------------------------------------------------------- darurat
export const JENIS_BENCANA = ['BENCANA_ALAM', 'BENCANA_NON_ALAM', 'BENCANA_SOSIAL', 'LAINNYA'] as const;

export const createEmergencySchema = z
  .object({
    jenis_bencana: enumOf(JENIS_BENCANA, 'Jenis bencana'),
    nama_kejadian: requiredString('Nama Kejadian', 150),
    no_sk: requiredString('Nomor SK', 100),
    tanggal_sk: dateField('Tanggal SK'),
    penetap: enumOf(['PUSAT', 'DAERAH'] as const, 'Penetap'),
    wilayah: requiredString('Wilayah', 150),
    berlaku_dari: dateField('Berlaku Dari'),
    berlaku_sampai: optDateField('Berlaku Sampai'),
  })
  .superRefine((d, ctx) => {
    if (d.berlaku_sampai && d.berlaku_sampai < d.berlaku_dari) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['berlaku_sampai'],
        message: 'Tanggal berlaku sampai tidak boleh sebelum tanggal berlaku dari.',
        params: { code: 'ERR-VAL-05' },
      });
    }
  });

// --------------------------------------------------------------- paket
const noDokumen = optText('Nomor dokumen', 100);

export const createPackageSchema = z.object({
  nama_paket: requiredString('Nama Paket', 200),
  instansi_id: uuid('Instansi'),
  jenis_pengadaan: enumOf(JENIS_PENGADAAN, 'Jenis pengadaan'),
  kondisi: enumOf(KONDISI, 'Kondisi').default('NORMAL'),
  darurat_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid.nullable().optional()),
  metode: enumOf(METODE, 'Metode'),
  saluran: enumOf(SALURAN, 'Saluran'),
  no_dokumen: noDokumen,
  hps: optMoney('HPS'),
  tanggal_paket: correctionDate('Tanggal Paket'),
  batas_penawaran: optDateField('Batas Penawaran'),
  catatan: optText('Catatan', 300),
});

/** Paket hanya dapat diubah sebagian; metode / kondisi / instansi terkunci setelah ada penawaran. */
export const updatePackageSchema = z
  .object({
    nama_paket: requiredString('Nama Paket', 200).optional(),
    instansi_id: uuid('Instansi').optional(),
    jenis_pengadaan: enumOf(JENIS_PENGADAAN, 'Jenis pengadaan').optional(),
    kondisi: enumOf(KONDISI, 'Kondisi').optional(),
    darurat_id: z.preprocess((v) => (v === '' ? null : v), optionalUuid.nullable().optional()),
    metode: enumOf(METODE, 'Metode').optional(),
    saluran: enumOf(SALURAN, 'Saluran').optional(),
    no_dokumen: noDokumen,
    hps: optMoney('HPS'),
    batas_penawaran: optDateField('Batas Penawaran'),
    catatan: optText('Catatan', 300),
  })
  .superRefine((d, ctx) => {
    if (Object.values(d).every((v) => v === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

const STATUS_PAKET = ['PERSIAPAN', 'DIAJUKAN', 'MENANG', 'KALAH', 'GUGUR', 'DITUNJUK', 'BERKONTRAK'] as const;

export const listPackagesQuerySchema = z
  .object({
    q: optionalSearch('q', 150),
    metode: z.preprocess((v) => (v === '' ? undefined : v), enumOf(METODE, 'Metode').optional()),
    kondisi: z.preprocess((v) => (v === '' ? undefined : v), enumOf(KONDISI, 'Kondisi').optional()),
    status: z.preprocess((v) => (v === '' ? undefined : v), enumOf(STATUS_PAKET, 'Status').optional()),
    instansi_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid),
    tanggal_awal: optionalDate('Tanggal Awal'),
    tanggal_akhir: optionalDate('Tanggal Akhir'),
    /** true = hanya paket berkontrak buatan pengguna (dapat dipilih saat mencatat penjualan). */
    siap_dijual: z.preprocess((v) => v === 'true' || v === '1', z.boolean()),
    ...pageFields,
  })
  .superRefine(refinePeriod);

// ------------------------------------------------------------ penawaran
export const createBidSchema = z.object({
  no_penawaran: optText('Nomor penawaran', 100),
  tanggal_penawaran: dateField('Tanggal Penawaran').superRefine((v, ctx) => {
    if (v > new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Tanggal tidak boleh lebih dari hari ini.',
        params: { code: 'ERR-VAL-05' },
      });
    }
  }),
  nilai_penawaran: positiveMoney('Nilai Penawaran'),
});

export const bidResultSchema = z.object({
  status: enumOf(['MENANG', 'KALAH', 'GUGUR', 'DITUNJUK'] as const, 'Hasil'),
  alasan: optText('Alasan', 300),
  tanggal_hasil: correctionDate('Tanggal Hasil'),
  no_sppbj: optText('Nomor SPPBJ', 100),
  tanggal_sppbj: optDateField('Tanggal SPPBJ'),
});

export const ALASAN_MIN_PESAN = `minimal ${ALASAN_MIN} karakter`;

// -------------------------------------------------------------- kontrak
export const createContractSchema = z.object({
  jenis_dokumen: enumOf(JENIS_KONTRAK, 'Jenis dokumen'),
  no_kontrak: optText('Nomor kontrak', 100),
  tanggal_kontrak: correctionDate('Tanggal Kontrak'),
  nilai_kontrak: positiveMoney('Nilai Kontrak'),
  tanggal_mulai: optDateField('Tanggal Mulai'),
  tanggal_selesai: optDateField('Tanggal Selesai'),
});

// -------------------------------------------------------------- dokumen
export const JENIS_DOKUMEN = [
  'PENAWARAN_ADMINISTRASI',
  'PENAWARAN_TEKNIS',
  'PENAWARAN_HARGA',
  'BUKTI_HASIL',
  'KONTRAK',
  'LAINNYA',
] as const;

/** Field teks yang menyertai unggahan berkas (multipart). */
export const uploadDocumentSchema = z.object({
  jenis: enumOf(JENIS_DOKUMEN, 'Jenis dokumen'),
  keterangan: optText('Keterangan', 150),
  penawaran_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid),
});

export const reviewDocumentSchema = z
  .object({
    status: enumOf(['DITERIMA', 'DITOLAK'] as const, 'Keputusan'),
    catatan: optText('Catatan', 500),
  })
  .superRefine((d, ctx) => {
    if (d.status === 'DITOLAK' && (d.catatan ?? '').length < ALASAN_MIN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['catatan'],
        message: `Catatan wajib diisi saat menolak dokumen (minimal ${ALASAN_MIN} karakter).`,
      });
    }
  });

// ----------------------------------------------------------- penjualan
/** Paket baru langsung dari form penjualan ("Paket otomatis"). Hanya metode langsung. */
export const autoPackageSchema = z.object({
  instansi_id: uuid('Instansi'),
  kondisi: enumOf(KONDISI, 'Kondisi').default('NORMAL'),
  darurat_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid.nullable().optional()),
  metode: enumOf(METODE, 'Metode').refine((m) => (METODE_LANGSUNG as readonly string[]).includes(m), {
    message: 'Paket otomatis hanya untuk metode langsung. Untuk tender, buat dulu di menu Paket Pengadaan.',
  }),
  saluran: enumOf(SALURAN, 'Saluran'),
  no_dokumen: noDokumen,
  jenis_dokumen: enumOf(JENIS_KONTRAK, 'Jenis dokumen').default('KUITANSI'),
  no_kontrak: optText('Nomor kontrak', 100),
  jenis_pengadaan: enumOf(JENIS_PENGADAAN, 'Jenis pengadaan').default('BARANG'),
  nama_paket: optText('Nama paket', 200),
});

// ----------------------------------------------------------- perusahaan
export const updateCompanySchema = z.object({
  nama: requiredString('Nama Perusahaan', 150),
  bentuk_usaha: enumOf(['CV', 'PT', 'FIRMA', 'UD', 'LAINNYA'] as const, 'Bentuk usaha'),
  nib: optText('NIB', 20),
  npwp: optText('NPWP', 25),
  alamat: optText('Alamat', 300),
  telepon: optText('Telepon', 30),
  email: optText('Email', 100),
  nama_direktur: optText('Nama Direktur', 100),
  kbli: z
    .array(
      z
        .string()
        .trim()
        .regex(/^\d{2,5}$/, 'Kode KBLI harus 2 sampai 5 angka.'),
      {
        invalid_type_error: 'Daftar KBLI tidak valid.',
      },
    )
    .max(30, 'Maksimal 30 bidang usaha.')
    .default([]),
});

// ------------------------------------------------------------- pegawai
export const createEmployeeSchema = z.object({
  nama: requiredString('Nama Pegawai', 100),
  jabatan: requiredString('Jabatan', 100),
  tanggal_masuk: dateField('Tanggal Masuk'),
  gaji_pokok: positiveMoney('Gaji Pokok'),
  tunjangan: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z
      .number({ invalid_type_error: 'Tunjangan harus berupa angka.' })
      .min(0, 'Tunjangan tidak boleh negatif.')
      .max(999_999_999_999, 'Tunjangan terlalu besar.')
      .default(0),
  ),
  npwp: optText('NPWP', 25),
  user_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid.nullable().optional()),
});

export const updateEmployeeSchema = z
  .object({
    nama: requiredString('Nama Pegawai', 100).optional(),
    jabatan: requiredString('Jabatan', 100).optional(),
    gaji_pokok: positiveMoney('Gaji Pokok').optional(),
    tunjangan: z
      .number({ invalid_type_error: 'Tunjangan harus berupa angka.' })
      .min(0, 'Tunjangan tidak boleh negatif.')
      .max(999_999_999_999, 'Tunjangan terlalu besar.')
      .optional(),
    npwp: optText('NPWP', 25),
    status: enumOf(['AKTIF', 'NONAKTIF'] as const, 'Status').optional(),
    user_id: z.preprocess((v) => (v === '' ? null : v), optionalUuid.nullable().optional()),
  })
  .superRefine((d, ctx) => {
    if (Object.values(d).every((v) => v === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

/** Periode gaji: YYYY-MM. */
export const periodeField = z
  .string({ required_error: 'Kolom Periode wajib diisi.', invalid_type_error: 'Kolom Periode wajib diisi.' })
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format Periode harus YYYY-MM.');

export const generatePayrollSchema = z.object({ periode: periodeField });
export const listPayrollQuerySchema = z.object({ periode: periodeField });

// --------------------------------------------------------------- laporan
export const tenderReportQuerySchema = z
  .object({
    tanggal_awal: dateField('Tanggal Awal'),
    tanggal_akhir: dateField('Tanggal Akhir'),
  })
  .superRefine(refinePeriod);

export type CreateBuyerInput = z.infer<typeof createBuyerSchema>;
export type UpdateBuyerInput = z.infer<typeof updateBuyerSchema>;
export type ListBuyersQuery = z.infer<typeof listBuyersQuerySchema>;
export type CreateEmergencyInput = z.infer<typeof createEmergencySchema>;
export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
export type ListPackagesQuery = z.infer<typeof listPackagesQuerySchema>;
export type CreateBidInput = z.infer<typeof createBidSchema>;
export type BidResultInput = z.infer<typeof bidResultSchema>;
export type CreateContractInput = z.infer<typeof createContractSchema>;
export type UploadDocumentInput = z.infer<typeof uploadDocumentSchema>;
export type ReviewDocumentInput = z.infer<typeof reviewDocumentSchema>;
export type AutoPackageInput = z.infer<typeof autoPackageSchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type TenderReportQuery = z.infer<typeof tenderReportQuerySchema>;
