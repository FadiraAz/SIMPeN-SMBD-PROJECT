import { z } from 'zod';
import {
  dateField,
  transactionDate,
  correctionDate,
  optionalDate,
  optionalSearch,
  optionalUuid,
  pageFields,
  itemQuantity,
  produkIdField,
  refinePeriod,
  requiredString,
} from './common';
import { autoPackageSchema } from './procurement';
import { METODE, KONDISI } from '../domain/Pengadaan';

/*
 * Skema transaksi penjualan (sales) dan supply. Keduanya berbentuk
 * header + daftar item, jadi dikumpulkan di satu file.
 */

const itemsArray = <T extends z.ZodTypeAny>(item: T) =>
  z
    .array(item, {
      required_error: 'Minimal satu item produk wajib diisi.',
      invalid_type_error: 'Minimal satu item produk wajib diisi.',
    })
    .min(1, 'Minimal satu item produk wajib diisi.')
    .max(200, 'Maksimal 200 item per data.');

// ------------------------------------------------------------------- nota
const notaStatusFilter = z.preprocess(
  (v) => (v === '' ? undefined : v),
  z
    .enum(['BELUM', 'MENUNGGU', 'DITERIMA', 'DITOLAK'], {
      errorMap: () => ({ message: 'Status nota harus BELUM, MENUNGGU, DITERIMA, atau DITOLAK.' }),
    })
    .optional(),
);

export const CATATAN_NOTA_MIN = 5;

/** Pemeriksaan nota oleh Superadmin. Catatan opsional bila diterima, wajib (min. 5 karakter) bila ditolak. */
export const verifikasiNotaSchema = z
  .object({
    status: z.enum(['DITERIMA', 'DITOLAK'], {
      errorMap: () => ({ message: 'Pilih keputusan: DITERIMA atau DITOLAK.' }),
    }),
    catatan: z.preprocess(
      (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() || undefined : v),
      z
        .string({ invalid_type_error: 'Catatan harus berupa teks.' })
        .max(500, 'Catatan maksimal 500 karakter.')
        .optional(),
    ),
  })
  .superRefine((d, ctx) => {
    if (d.status === 'DITOLAK' && (d.catatan ?? '').length < CATATAN_NOTA_MIN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['catatan'],
        message: `Catatan wajib diisi saat menolak nota (minimal ${CATATAN_NOTA_MIN} karakter).`,
      });
    }
  });

// ------------------------------------------------------------------ sales
const saleItem = z.object({
  detail_id: optionalUuid,
  produk_id: produkIdField,
  jumlah: itemQuantity('Jumlah'),
});

/*
 * Setiap penjualan terhubung ke satu paket pengadaan berkontrak. Dua cara:
 *   paket_id   : memakai paket yang sudah ada (mis. hasil tender)
 *   paket_baru : "Paket otomatis" untuk jalur langsung (instansi, metode, kontrak, dst.
 *                dibuat server dalam satu transaksi DB bersama penjualannya)
 * Tepat satu dari keduanya wajib diisi. No. transaksi dibuat server (TRX-YYYYMMDD-0001,
 * YYYYMMDD = tanggal pencatatan).
 */
export const createSaleSchema = z
  .object({
    tanggal: transactionDate('Tanggal'),
    paket_id: optionalUuid,
    paket_baru: autoPackageSchema.optional(),
    items: itemsArray(saleItem.omit({ detail_id: true })),
  })
  .superRefine((d, ctx) => {
    if (!d.paket_id && !d.paket_baru) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paket_id'],
        message: 'Pilih paket pengadaan, atau isi data paket baru.',
        params: { code: 'ERR-VAL-01' },
      });
    }
    if (d.paket_id && d.paket_baru) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paket_baru'],
        message: 'Pilih salah satu: paket yang sudah ada atau paket baru.',
      });
    }
  });

// Instansi, metode, dan kontrak diubah lewat menu Paket Pengadaan, bukan di penjualan.
export const updateSaleSchema = z
  .object({
    tanggal: correctionDate('Tanggal').optional(),
    items: itemsArray(saleItem).optional(),
  })
  .superRefine((d, ctx) => {
    if (Object.values(d).every((v) => v === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

export const listSalesQuerySchema = z
  .object({
    q: optionalSearch('q'),
    no_transaksi: optionalSearch('no_transaksi', 50),
    nama_konsumen: optionalSearch('nama_konsumen', 150),
    produk: optionalSearch('produk', 150),
    tanggal_awal: optionalDate('Tanggal Awal'),
    tanggal_akhir: optionalDate('Tanggal Akhir'),
    nota_status: notaStatusFilter,
    metode: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .enum(METODE, { errorMap: () => ({ message: `Metode harus salah satu dari: ${METODE.join(', ')}.` }) })
        .optional(),
    ),
    kondisi: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.enum(KONDISI, { errorMap: () => ({ message: 'Kondisi harus NORMAL atau KHUSUS.' }) }).optional(),
    ),
    paket_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid),
    ...pageFields,
  })
  .superRefine(refinePeriod);

// --------------------------------------------------------------- supplies
// Harga beli tidak dikirim: diambil dari harga masuk produk di Daftar Produk.
const supplyItem = z.object({
  detail_id: optionalUuid,
  produk_id: produkIdField,
  jumlah: itemQuantity('Jumlah'),
});

// No. supply dibuat server (SUP-YYYYMMDD-0001, YYYYMMDD = tanggal pencatatan).
export const createSupplySchema = z.object({
  tanggal: transactionDate('Tanggal'),
  nama_supplier: requiredString('Nama Supplier', 150),
  items: itemsArray(supplyItem.omit({ detail_id: true })),
});

export const updateSupplySchema = z
  .object({
    tanggal: correctionDate('Tanggal').optional(),
    nama_supplier: requiredString('Nama Supplier', 150).optional(),
    items: itemsArray(supplyItem).optional(),
  })
  .superRefine((d, ctx) => {
    if (Object.values(d).every((v) => v === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

export const listSuppliesQuerySchema = z
  .object({
    q: optionalSearch('q'),
    no_supply: optionalSearch('no_supply', 50),
    nama_supplier: optionalSearch('nama_supplier', 150),
    produk: optionalSearch('produk', 150),
    tanggal_awal: optionalDate('Tanggal Awal'),
    tanggal_akhir: optionalDate('Tanggal Akhir'),
    nota_status: notaStatusFilter,
    ...pageFields,
  })
  .superRefine(refinePeriod);

// ---------------------------------------------------------------- reports
export const reportQuerySchema = z
  .object({
    tanggal_awal: dateField('Tanggal Awal'),
    tanggal_akhir: dateField('Tanggal Akhir'),
  })
  .superRefine(refinePeriod);

export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type UpdateSaleInput = z.infer<typeof updateSaleSchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
export type CreateSupplyInput = z.infer<typeof createSupplySchema>;
export type UpdateSupplyInput = z.infer<typeof updateSupplySchema>;
export type ListSuppliesQuery = z.infer<typeof listSuppliesQuerySchema>;
export type VerifikasiNotaInput = z.infer<typeof verifikasiNotaSchema>;
export type ReportQuery = z.infer<typeof reportQuerySchema>;
