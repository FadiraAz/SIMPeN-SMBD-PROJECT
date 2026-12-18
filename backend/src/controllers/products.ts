import { Request, Response } from 'express';
import * as productsService from '../services/products';
import {
  createProductSchema,
  listProductsQuerySchema,
  productStatusSchema,
  updateProductSchema,
} from '../schemas/products';
import { parse } from '../utils/validate';
import { created, success } from '../utils/response';
import { assertUuid, currentUser } from '../utils/format';
import { Errors } from '../utils/appError';
import { catatAudit, rupiah } from '../services/auditTrail';

/** GET /products — semua peran. */
export const listProducts = async (req: Request, res: Response): Promise<void> => {
  const query = parse(listProductsQuerySchema, req.query);
  const { data, meta } = await productsService.listProducts(query);
  success(res, data, data.length === 0 ? 'Data tidak ditemukan.' : 'OK', 200, meta);
};

/** GET /products/categories — semua peran. */
export const listCategories = async (_req: Request, res: Response): Promise<void> => {
  success(res, await productsService.listCategories());
};

/** GET /products/pricing — persentase operasional, untung, PPN (untuk pratinjau harga). */
export const pricingRules = async (_req: Request, res: Response): Promise<void> => {
  success(res, productsService.aturanHarga());
};

/** GET /products/{id} — semua peran. */
export const getProduct = async (req: Request, res: Response): Promise<void> => {
  success(res, await productsService.getProduct(assertUuid(String(req.params.id))));
};

/** POST /products — SUPERADMIN, KASIR. */
export const createProduct = async (req: Request, res: Response): Promise<void> => {
  const input = parse(createProductSchema, req.body);
  const data = await productsService.createProduct(currentUser(res), input);
  await catatAudit(req, res, 'PRODUCT_CREATED', {
    dataId: data.produk_id,
    keterangan: `${data.nama_produk} (${data.satuan}) · harga masuk ${rupiah(data.harga_modal)} · harga jual ${rupiah(data.harga_jual)}`,
  });
  created(res, data, 'Produk berhasil ditambahkan');
};

/** PATCH /products/{id} — SUPERADMIN, KASIR. */
export const updateProduct = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(updateProductSchema, req.body);
  const sebelum = await productsService.getProduct(id);
  const data = await productsService.updateProduct(currentUser(res), id, input);
  const perubahan: string[] = [];
  if (sebelum.nama_produk !== data.nama_produk) perubahan.push(`nama "${sebelum.nama_produk}" → "${data.nama_produk}"`);
  if (sebelum.kategori !== data.kategori) perubahan.push(`kategori ${sebelum.kategori} → ${data.kategori}`);
  if (sebelum.jenis_pengadaan !== data.jenis_pengadaan) {
    perubahan.push(`jenis pengadaan ${sebelum.jenis_pengadaan} → ${data.jenis_pengadaan}`);
  }
  if (sebelum.satuan !== data.satuan) perubahan.push(`satuan ${sebelum.satuan} → ${data.satuan}`);
  if (sebelum.harga_modal !== data.harga_modal) {
    perubahan.push(
      `harga masuk ${rupiah(sebelum.harga_modal)} → ${rupiah(data.harga_modal)} (harga jual ${rupiah(sebelum.harga_jual)} → ${rupiah(data.harga_jual)})`,
    );
  }
  await catatAudit(req, res, 'PRODUCT_UPDATED', {
    dataId: id,
    keterangan: `${data.nama_produk} · ${perubahan.length ? perubahan.join('; ') : 'tanpa perubahan'}`,
  });
  success(res, data, 'Perubahan produk berhasil disimpan');
};

/** PATCH /products/{id}/status — SUPERADMIN, KASIR. */
export const updateProductStatus = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const { status } = parse(productStatusSchema, req.body);
  const sebelum = await productsService.getProduct(id);
  const data = await productsService.setProductStatus(id, status);
  await catatAudit(req, res, 'PRODUCT_STATUS_CHANGED', {
    dataId: id,
    keterangan: `${sebelum.nama_produk} · ${sebelum.status} → ${data.status}`,
  });
  success(res, data, 'Status produk diperbarui');
};

/** DELETE /products/{id} — selalu 405 ERR-BIZ-01 (produk hanya dinonaktifkan). */
export const deleteProduct = async (_req: Request, _res: Response): Promise<void> => {
  throw Errors.cannotDelete();
};
