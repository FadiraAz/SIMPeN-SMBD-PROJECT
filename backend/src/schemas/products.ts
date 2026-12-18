import { z } from 'zod';
import {
  optionalDate,
  optionalSearch,
  optionalUuid,
  pageFields,
  positiveMoney,
  refinePeriod,
  requiredString,
} from './common';
import { JENIS_PENGADAAN } from '../domain/Pengadaan';

const statusProduk = z.enum(['AKTIF', 'NONAKTIF'], {
  errorMap: () => ({ message: 'Status harus AKTIF atau NONAKTIF.' }),
});

const jenisPengadaan = z.enum(JENIS_PENGADAAN, {
  errorMap: () => ({ message: 'Jenis pengadaan harus BARANG, KONSTRUKSI, KONSULTANSI, atau JASA_LAINNYA.' }),
});

export const listProductsQuerySchema = z.object({
  q: optionalSearch('q'),
  kategori: optionalSearch('kategori', 50),
  jenis_pengadaan: z.preprocess((v) => (v === '' ? undefined : v), jenisPengadaan.optional()),
  status: z.preprocess((v) => (v === '' ? undefined : v), statusProduk.optional()),
  ...pageFields,
});

export const createProductSchema = z.object({
  nama_produk: requiredString('Nama Produk', 150),
  kategori: requiredString('Kategori', 50),
  satuan: requiredString('Satuan', 30),
  jenis_pengadaan: jenisPengadaan.optional(), // kosong = BARANG
  /** Harga masuk (harga beli dari supplier). Harga jual dihitung server. */
  harga_modal: positiveMoney('Harga Masuk'),
  status: statusProduk.default('AKTIF'),
});

export const updateProductSchema = z
  .object({
    nama_produk: requiredString('Nama Produk', 150).optional(),
    kategori: requiredString('Kategori', 50).optional(),
    satuan: requiredString('Satuan', 30).optional(),
    jenis_pengadaan: jenisPengadaan.optional(),
    harga_modal: positiveMoney('Harga Masuk').optional(),
  })
  .superRefine((d, ctx) => {
    if (Object.values(d).every((v) => v === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Tidak ada data yang diubah.' });
    }
  });

export const productStatusSchema = z.object({
  status: z.enum(['AKTIF', 'NONAKTIF'], { errorMap: () => ({ message: 'Pilih status produk.' }) }),
});

export const listPriceHistoriesQuerySchema = z
  .object({
    produk_id: z.preprocess((v) => (v === '' ? undefined : v), optionalUuid),
    tanggal_awal: optionalDate('Tanggal Awal'),
    tanggal_akhir: optionalDate('Tanggal Akhir'),
    ...pageFields,
  })
  .superRefine(refinePeriod);

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListPriceHistoriesQuery = z.infer<typeof listPriceHistoriesQuerySchema>;
