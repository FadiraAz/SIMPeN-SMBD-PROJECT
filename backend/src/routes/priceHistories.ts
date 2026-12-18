import { Router } from 'express';
import { listPriceHistories } from '../controllers/priceHistories';
import { authorize } from '../middleware/authorize';
import { KELOLA_PRODUK } from '../config/roles';

// Sudah dipasang di belakang `authenticate` pada routes/index.ts.
const router = Router();

/**
 * @swagger
 * /price-histories:
 *   get:
 *     summary: Histori perubahan harga per barang (SUPERADMIN, KASIR; read-only)
 *     description: |
 *       Urut terbaru di atas; nama produk termasuk produk NONAKTIF.
 *       Hasil kosong tetap 200 dengan data [] dan pesan 'Belum ada perubahan harga.' atau 'Data tidak ditemukan.'
 *     tags: [Price Histories]
 *     parameters:
 *       - { in: query, name: produk_id, schema: { type: string, format: uuid } }
 *       - $ref: '#/components/parameters/TanggalAwal'
 *       - $ref: '#/components/parameters/TanggalAkhir'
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
 *                     data: { type: array, items: { $ref: '#/components/schemas/PriceHistory' } }
 *                     meta: { $ref: '#/components/schemas/PageMeta' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422: { $ref: '#/components/responses/PeriodError' }
 */
router.get('/', authorize(...KELOLA_PRODUK), listPriceHistories);

export default router;
