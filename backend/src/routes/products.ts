import { Router } from 'express';
import {
  createProduct,
  deleteProduct,
  getProduct,
  listCategories,
  listProducts,
  pricingRules,
  updateProduct,
  updateProductStatus,
} from '../controllers/products';
import { authorize } from '../middleware/authorize';
import { KELOLA_PRODUK, LIHAT_PRODUK } from '../config/roles';

// Sudah dipasang di belakang `authenticate` pada routes/index.ts.
const router = Router();

/**
 * @swagger
 * /products:
 *   get:
 *     summary: Daftar produk + cari/filter (semua peran)
 *     description: Termasuk produk AKTIF & NONAKTIF. Beberapa filter digabung logika AND. Hasil kosong tetap 200 dengan data [].
 *     tags: [Products]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string, maxLength: 100 }, description: Cari nama produk }
 *       - { in: query, name: kategori, schema: { type: string, maxLength: 50 }, example: Buku }
 *       - { in: query, name: status, schema: { type: string, enum: [AKTIF, NONAKTIF] } }
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/PerPage'
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { type: array, items: { $ref: '#/components/schemas/Product' } }
 *                     meta: { $ref: '#/components/schemas/PageMeta' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 */
router.get('/', authorize(...LIHAT_PRODUK), listProducts);

/**
 * @swagger
 * /products/categories:
 *   get:
 *     summary: Daftar kategori unik untuk dropdown (semua peran)
 *     tags: [Products]
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { type: array, items: { type: string }, example: [ALPER, ATK, Buku, Elektronik] }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
// Harus didaftarkan SEBELUM '/:id' agar "categories" tidak dianggap id.
router.get('/categories', authorize(...LIHAT_PRODUK), listCategories);

/**
 * @swagger
 * /products/pricing:
 *   get:
 *     summary: Persentase operasional, untung, dan PPN untuk menghitung harga jual
 *     tags: [Products]
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         persen_operasional: { type: number, example: 5 }
 *                         persen_untung: { type: number, example: 10 }
 *                         persen_ppn: { type: number, example: 11 }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/pricing', authorize(...LIHAT_PRODUK), pricingRules);

/**
 * @swagger
 * /products/{id}:
 *   get:
 *     summary: Detail satu produk (semua peran)
 *     tags: [Products]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/Product' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', authorize(...LIHAT_PRODUK), getProduct);

/**
 * @swagger
 * /products:
 *   post:
 *     summary: Tambah produk baru (SUPERADMIN, KASIR)
 *     description: |
 *       Isi `harga_modal` (harga masuk). Server menghitung `harga_jual` =
 *       (harga masuk + operasional 5% + untung 10%) + PPN 11%.
 *       Histori harga awal (harga_lama = NULL) dicatat otomatis dalam transaksi DB yang sama.
 *     tags: [Products]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProductCreate' }
 *     responses:
 *       201:
 *         description: Produk berhasil ditambahkan
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/Product' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422:
 *         description: ERR-VAL-01 (kolom wajib) / ERR-VAL-02 (harga harus > 0)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       500: { $ref: '#/components/responses/SaveFailed' }
 */
router.post('/', authorize(...KELOLA_PRODUK), createProduct);

/**
 * @swagger
 * /products/{id}:
 *   patch:
 *     summary: Ubah data produk / harga masuk (SUPERADMIN, KASIR)
 *     description: Jika harga_modal berubah, harga_jual dihitung ulang otomatis dan satu baris histori harga dibuat. Transaksi penjualan baru langsung memakai harga jual baru.
 *     tags: [Products]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProductUpdate' }
 *     responses:
 *       200:
 *         description: Perubahan produk berhasil disimpan
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/Product' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 *       500: { $ref: '#/components/responses/SaveFailed' }
 */
router.patch('/:id', authorize(...KELOLA_PRODUK), updateProduct);

/**
 * @swagger
 * /products/{id}/status:
 *   patch:
 *     summary: Nonaktifkan / aktifkan kembali produk (SUPERADMIN, KASIR)
 *     description: Produk NONAKTIF tidak bisa dipilih pada transaksi/supply baru, tapi tetap tampil di riwayat.
 *     tags: [Products]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [AKTIF, NONAKTIF], example: NONAKTIF }
 *     responses:
 *       200:
 *         description: Status produk diperbarui
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         produk_id: { type: string, format: uuid }
 *                         status: { type: string, enum: [AKTIF, NONAKTIF] }
 *                         updated_at: { type: string }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 *       500: { $ref: '#/components/responses/SaveFailed' }
 */
router.patch('/:id/status', authorize(...KELOLA_PRODUK), updateProductStatus);

/**
 * @swagger
 * /products/{id}:
 *   delete:
 *     summary: Hapus produk - SELALU ditolak (405)
 *     description: Produk tidak pernah dihapus, hanya dinonaktifkan lewat PATCH /products/{id}/status.
 *     tags: [Products]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     responses:
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       405: { $ref: '#/components/responses/DeleteRejected' }
 */
router.delete('/:id', deleteProduct);

export default router;
