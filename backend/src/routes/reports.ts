import { Router } from 'express';
import { salesReport, suppliesReport, tenderReport } from '../controllers/reports';
import { authorize } from '../middleware/authorize';
import { AKSES_REKAP } from '../config/roles';

// Sudah dipasang di belakang `authenticate` pada routes/index.ts.
const router = Router();

/**
 * @swagger
 * /reports/sales:
 *   get:
 *     summary: Rekap penjualan per periode (hanya SUPERADMIN / pemilik)
 *     description: Tidak dipaginasi. Tanpa data pada periode -> total 0, items [] dan pesan 'Tidak ada data pada periode terpilih.'
 *     tags: [Reports]
 *     parameters:
 *       - $ref: '#/components/parameters/TanggalAwalWajib'
 *       - $ref: '#/components/parameters/TanggalAkhirWajib'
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
 *                     data: { $ref: '#/components/schemas/SalesReport' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422:
 *         description: ERR-VAL-01 (tanggal wajib diisi) / ERR-VAL-05 (tanggal awal > tanggal akhir)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
router.get('/sales', authorize(...AKSES_REKAP), salesReport);

/**
 * @swagger
 * /reports/supplies:
 *   get:
 *     summary: Rekap supply per periode (hanya SUPERADMIN / pemilik)
 *     description: Tidak dipaginasi. Tanpa data pada periode -> total 0, items [] dan pesan 'Tidak ada data pada periode terpilih.'
 *     tags: [Reports]
 *     parameters:
 *       - $ref: '#/components/parameters/TanggalAwalWajib'
 *       - $ref: '#/components/parameters/TanggalAkhirWajib'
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
 *                     data: { $ref: '#/components/schemas/SuppliesReport' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422:
 *         description: ERR-VAL-01 (tanggal wajib diisi) / ERR-VAL-05 (tanggal awal > tanggal akhir)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
router.get('/supplies', authorize(...AKSES_REKAP), suppliesReport);

export default router;

/**
 * @swagger
 * /reports/tenders:
 *   get:
 *     summary: Rekap tender per periode (hanya SUPERADMIN / pemilik)
 *     description: |
 *       Periode = tanggal penawaran. Berisi jumlah diikuti, menang, kalah, gugur, masih diajukan,
 *       tingkat menang (menang / (menang + kalah + gugur), persen) dan nilai menang; ringkasan semua paket per metode
 *       dan kondisi; serta rincian tiap penawaran tender (alasan untuk kalah / gugur).
 *     tags: [Reports]
 *     parameters:
 *       - $ref: '#/components/parameters/TanggalAwalWajib'
 *       - $ref: '#/components/parameters/TanggalAkhirWajib'
 *     responses:
 *       200: { description: OK }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422: { description: ERR-VAL-01 / ERR-VAL-05 }
 */
router.get('/tenders', authorize(...AKSES_REKAP), tenderReport);
