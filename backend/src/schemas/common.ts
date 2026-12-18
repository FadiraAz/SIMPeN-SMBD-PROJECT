import { z } from 'zod';
import { MAX_JUMLAH, MSG_JUMLAH_BESAR } from '../domain/Pencatatan';

export const MSG_PASSWORD_CONFIRM =
  'Kata sandi minimal 8 karakter berisi huruf dan angka, dan harus sama dengan konfirmasi.';
export const MSG_PASSWORD = 'Kata sandi minimal 8 karakter berisi huruf dan angka.';

/** String wajib diisi, di-trim, dengan batas panjang. Pesan mengikuti TSD (ERR-VAL-01). */
export const requiredString = (label: string, max: number) => {
  const required = `Kolom ${label} wajib diisi.`;
  return z
    .string({ required_error: required, invalid_type_error: required })
    .trim()
    .min(1, required)
    .max(max, `${label} maksimal ${max} karakter.`);
};

export const MSG_EMAIL = 'Format email tidak valid. Contoh: nama@perusahaan.com';

/** Email wajib diisi, format valid, disimpan dalam huruf kecil. */
export const emailField = requiredString('Email', 100).email(MSG_EMAIL).toLowerCase();

/** Min 8 karakter, minimal 1 huruf dan 1 angka (ERR-VAL-06). */
export const strongPassword = (message: string) =>
  z.string({ required_error: message, invalid_type_error: message }).superRefine((val, ctx) => {
    if (val.length < 8 || !/[A-Za-z]/.test(val) || !/\d/.test(val)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message, params: { code: 'ERR-VAL-06' } });
    }
  });

export const pesanPeran = 'Peran harus SUPERADMIN, ADMIN, atau KASIR.';

// ---------------------------------------------------------------------------
// Dipakai modul produk, transaksi, supply, histori harga, dan laporan.
// ---------------------------------------------------------------------------

export const MSG_PERIODE = 'Tanggal awal tidak boleh lebih dari tanggal akhir.';

const intParam = (name: string) =>
  z.coerce
    .number({ invalid_type_error: `Parameter ${name} tidak valid.` })
    .int(`Parameter ${name} tidak valid.`)
    .min(1, `Parameter ${name} tidak valid.`);

/** page (default 1) & per_page (default 15, maks 100) — TSD 7.2. */
export const pageFields = {
  page: intParam('page').default(1),
  per_page: intParam('per_page').max(100, 'Parameter per_page maksimal 100.').default(15),
};

/** Teks pencarian opsional (kosong = tanpa filter). */
export const optionalSearch = (name: string, max = 100) =>
  z
    .string()
    .trim()
    .max(max, `Parameter ${name} maksimal ${max} karakter.`)
    .optional()
    .transform((v) => (v ? v : undefined));

const isRealDate = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** Tanggal YYYY-MM-DD. Format salah -> ERR-VAL-05 (FSD Bagian 6). */
export const dateField = (label: string) => {
  const required = `Kolom ${label} wajib diisi.`;
  return z
    .string({ required_error: required, invalid_type_error: required })
    .trim()
    .min(1, required)
    .superRefine((v, ctx) => {
      if (!isRealDate(v)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Format ${label} harus YYYY-MM-DD.`,
          params: { code: 'ERR-VAL-05' },
        });
      }
    });
};

/** Tanggal hari ini menurut waktu Jakarta (WIB, UTC+7), format YYYY-MM-DD. */
export const todayJakarta = (now: Date = new Date()): string =>
  new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const MSG_TANGGAL_DEPAN = 'Tanggal tidak boleh lebih dari hari ini.';

/** Tanggal transaksi/supply paling lama 14 hari ke belakang dari hari ini (WIB). */
export const BATAS_HARI_LALU = 14;

/** Geser tanggal YYYY-MM-DD sebanyak `hari` (negatif = mundur). */
export const geserTanggal = (tanggal: string, hari: number): string => {
  const [y, m, d] = tanggal.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + hari)).toISOString().slice(0, 10);
};

/** Tanggal paling awal yang boleh diisi pada transaksi/supply. */
export const tanggalPalingAwal = (now: Date = new Date()): string => geserTanggal(todayJakarta(now), -BATAS_HARI_LALU);

const keDMY = (s: string): string => s.split('-').reverse().join('/');

export const msgTanggalLama = (now: Date = new Date()): string =>
  `Tanggal hanya boleh diisi paling lama ${BATAS_HARI_LALU} hari ke belakang (mulai ${keDMY(tanggalPalingAwal(now))}).`;

/** Tanggal tidak boleh setelah hari ini (WIB). */
const cekTidakKeDepan = (v: string, ctx: z.RefinementCtx): void => {
  if (isRealDate(v) && v > todayJakarta()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: MSG_TANGGAL_DEPAN, params: { code: 'ERR-VAL-05' } });
  }
};

/**
 * Tanggal transaksi/supply baru: hanya hari ini sampai 14 hari ke belakang (WIB).
 * Tanggal seperti tahun 1900 atau tanggal depan ditolak (ERR-VAL-05).
 */
export const transactionDate = (label: string) =>
  dateField(label).superRefine((v, ctx) => {
    cekTidakKeDepan(v, ctx);
    if (isRealDate(v) && v < tanggalPalingAwal()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: msgTanggalLama(), params: { code: 'ERR-VAL-05' } });
    }
  });

/**
 * Tanggal pada koreksi: tidak boleh ke depan. Batas 14 hari dicek di service HANYA
 * bila tanggal diubah, supaya data lama tetap bisa dikoreksi tanpa mengganti tanggalnya.
 */
export const correctionDate = (label: string) => dateField(label).superRefine(cekTidakKeDepan);

/** Tanggal opsional untuk filter; string kosong dianggap tidak diisi. */
export const optionalDate = (label: string) =>
  z.preprocess((v) => (v === '' ? undefined : v), dateField(label).optional());

/** Tambahkan cek tanggal_awal <= tanggal_akhir (ERR-VAL-05). */
export const refinePeriod = (d: { tanggal_awal?: string; tanggal_akhir?: string }, ctx: z.RefinementCtx): void => {
  if (d.tanggal_awal && d.tanggal_akhir && d.tanggal_awal > d.tanggal_akhir) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['tanggal_awal'],
      message: MSG_PERIODE,
      params: { code: 'ERR-VAL-05' },
    });
  }
};

/** Angka > 0 (ERR-VAL-02), maks sesuai DECIMAL(14,2). */
export const positiveMoney = (label: string) => {
  const required = `Kolom ${label} wajib diisi.`;
  const positive = `${label} harus berupa angka lebih dari 0.`;
  return z
    .number({ required_error: required, invalid_type_error: positive })
    .refine((v) => Number.isFinite(v) && v > 0, { message: positive, params: { code: 'ERR-VAL-02' } })
    .refine((v) => v <= 999_999_999_999.99, {
      message: `${label} terlalu besar.`,
      params: { code: 'ERR-VAL-02' },
    })
    .transform((v) => Math.round(v * 100) / 100);
};

/** Bilangan bulat > 0 (ERR-VAL-02). */
export const positiveInt = (label: string) => {
  const required = `Kolom ${label} wajib diisi.`;
  const positive = `${label} harus berupa angka lebih dari 0.`;
  return z
    .number({ required_error: required, invalid_type_error: positive })
    .refine((v) => Number.isInteger(v) && v > 0 && v <= 2_147_483_647, {
      message: positive,
      params: { code: 'ERR-VAL-02' },
    });
};

/** Jumlah per baris barang: bilangan bulat 1 s.d. 100.000. */
export const itemQuantity = (label: string) =>
  positiveInt(label).refine((v) => v <= MAX_JUMLAH, { message: MSG_JUMLAH_BESAR, params: { code: 'ERR-VAL-02' } });

/** produk_id pada item: harus UUID; selain itu dianggap produk tidak terdaftar (ERR-VAL-04). */
export const produkIdField = z
  .string({
    required_error: 'Kolom Produk wajib diisi.',
    invalid_type_error: 'Kolom Produk wajib diisi.',
  })
  .trim()
  .min(1, 'Kolom Produk wajib diisi.')
  .superRefine((v, ctx) => {
    if (v && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Produk ini sudah tidak tersedia. Pilih produk lain.',
        params: { code: 'ERR-VAL-04' },
      });
    }
  });

export const optionalUuid = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  .optional();
