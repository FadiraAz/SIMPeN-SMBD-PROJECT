import { Router } from 'express';
import {
  createSupply,
  deleteSupply,
  getSupply,
  getNota,
  listSupplies,
  updateSupply,
  uploadNota,
  verifikasiNota,
} from '../controllers/supplies';
import { authorize } from '../middleware/authorize';
import { AKSES_TRANSAKSI, VERIFIKASI_NOTA } from '../config/roles';
import { uploadNota as terimaNota } from '../middleware/uploadNota';

// Sudah dipasang di belakang `authenticate` pada routes/index.ts.
const router = Router();

/**
 * @swagger
 * /supplies:
 *   post:
 *     summary: Catat data supply (SUPERADMIN, KASIR)
 *     description: |
 *       Harga beli diambil dari harga masuk produk (Daftar Produk); total = Σ jumlah × harga_beli_satuan dihitung server. Sistem tidak mengelola stok/pembayaran.
 *       Produk harus AKTIF. ADMIN ditolak 403.
 *     tags: [Supplies]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/SupplyCreate' }
 *     responses:
 *       201:
 *         description: Supply berhasil dicatat
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/Supply' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422:
 *         description: ERR-VAL-01 (kolom wajib) / ERR-VAL-02 (jumlah / harga beli > 0) / ERR-VAL-04 (produk tidak terdaftar / nonaktif)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       500: { $ref: '#/components/responses/SaveFailed' }
 */
router.post('/', authorize(...AKSES_TRANSAKSI), createSupply);

/**
 * @swagger
 * /supplies:
 *   get:
 *     summary: Riwayat supply + cari/filter (SUPERADMIN, KASIR)
 *     description: Terbaru lebih dulu. Beberapa filter digabung logika AND. Hasil kosong tetap 200 dengan data [].
 *     tags: [Supplies]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string }, description: Cari parsial No. supply ATAU nama supplier }
 *       - { in: query, name: no_supply, schema: { type: string } }
 *       - { in: query, name: nama_supplier, schema: { type: string } }
 *       - { in: query, name: produk, schema: { type: string }, description: Nama produk }
 *       - $ref: '#/components/parameters/TanggalAwal'
 *       - $ref: '#/components/parameters/TanggalAkhir'
 *       - $ref: '#/components/parameters/NotaStatus'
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
 *                     data: { type: array, items: { $ref: '#/components/schemas/SupplyListItem' } }
 *                     meta: { $ref: '#/components/schemas/PageMeta' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       422: { $ref: '#/components/responses/PeriodError' }
 */
router.get('/', authorize(...AKSES_TRANSAKSI), listSupplies);

/**
 * @swagger
 * /supplies/{id}:
 *   get:
 *     summary: Detail supply (SUPERADMIN, KASIR)
 *     tags: [Supplies]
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
 *                     data: { $ref: '#/components/schemas/Supply' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', authorize(...AKSES_TRANSAKSI), getSupply);

/**
 * @swagger
 * /supplies/{id}:
 *   patch:
 *     summary: Koreksi supply, total dihitung ulang (SUPERADMIN, KASIR)
 *     description: Nomor milik supply ini sendiri tidak dianggap duplikat.
 *     tags: [Supplies]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/SupplyUpdate' }
 *     responses:
 *       200:
 *         description: Koreksi supply berhasil disimpan
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/Supply' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 *       500: { $ref: '#/components/responses/SaveFailed' }
 */
router.patch('/:id', authorize(...AKSES_TRANSAKSI), updateSupply);

/**
 * @swagger
 * /supplies/{id}:
 *   delete:
 *     summary: Hapus supply - SELALU ditolak (405)
 *     tags: [Supplies]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     responses:
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       405: { $ref: '#/components/responses/DeleteRejected' }
 */
router.delete('/:id', deleteSupply);

/**
 * @swagger
 * /supplies/{id}/nota:
 *   put:
 *     summary: Unggah nota supply, atau unggah ulang nota yang ditolak (SUPERADMIN, KASIR)
 *     description: >-
 *       multipart/form-data, field `nota`. Hanya JPG, PNG, atau PDF, maksimal 2 MB.
 *       Unggahan Kasir berstatus MENUNGGU pemeriksaan Superadmin; unggahan Superadmin langsung DITERIMA.
 *       Unggah ulang hanya untuk nota DITOLAK, dan file harus berbeda dari nota yang ditolak.
 *       File nota lama tetap disimpan di server.
 *     tags: [Supplies]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [nota]
 *             properties:
 *               nota: { type: string, format: binary }
 *     responses:
 *       200: { description: Nota berhasil diunggah (status MENUNGGU atau DITERIMA) }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409:
 *         description: ERR-BIZ-04 - Nota masih MENUNGGU pemeriksaan, sudah DITERIMA, atau diubah pengguna lain
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422:
 *         description: ERR-VAL-08 (bukan JPG/PNG/PDF, atau sama dengan nota yang ditolak) / ERR-VAL-09 (lebih dari 2 MB) / ERR-VAL-01 (file kosong)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *   get:
 *     summary: Lihat file nota supply (SUPERADMIN, KASIR)
 *     tags: [Supplies]
 *     parameters:
 *       - $ref: '#/components/parameters/IdPath'
 *     responses:
 *       200:
 *         description: File nota (image/jpeg, image/png, atau application/pdf)
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
/**
 * @swagger
 * /supplies/{id}/nota/verifikasi:
 *   patch:
 *     summary: Periksa nota supply — terima atau tolak dengan catatan (SUPERADMIN)
 *     description: >-
 *       Hanya nota berstatus MENUNGGU. Catatan opsional saat DITERIMA dan wajib (min. 5 karakter)
 *       saat DITOLAK. Nota yang ditolak dapat diunggah ulang oleh Kasir/Superadmin.
 *     tags: [Supplies]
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
 *               status: { type: string, enum: [DITERIMA, DITOLAK] }
 *               catatan: { type: string, maxLength: 500, example: 'Nominal di nota tidak terbaca, mohon foto ulang.' }
 *     responses:
 *       200: { description: Nota diterima / Nota ditolak }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { description: ERR-DATA-01 - Data atau nota tidak ditemukan }
 *       409: { description: ERR-BIZ-04 - Nota sudah diperiksa atau berubah }
 *       422: { description: ERR-VAL-01 - Keputusan tidak valid / catatan penolakan kosong }
 */
router.put('/:id/nota', authorize(...AKSES_TRANSAKSI), terimaNota, uploadNota);
router.patch('/:id/nota/verifikasi', authorize(...VERIFIKASI_NOTA), verifikasiNota);
router.get('/:id/nota', authorize(...AKSES_TRANSAKSI), getNota);

export default router;
