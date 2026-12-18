import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditLogs';
import { authorize } from '../middleware/authorize';
import { AKSES_AUDIT } from '../config/roles';

// Sudah dipasang di belakang `authenticate` pada routes/index.ts.
const router = Router();

/**
 * @swagger
 * /audit-logs:
 *   get:
 *     summary: Audit log (hanya SUPERADMIN, read-only)
 *     description: |
 *       Semua catatan audit, terbaru di atas: login berhasil/gagal, logout, akses ditolak,
 *       ubah akun & kata sandi, kelola pengguna, serta koreksi transaksi (SALE_UPDATED)
 *       dan supply (SUPPLY_UPDATED). Baris koreksi membawa `tautan` ke data terkait.
 *       Isi data sebelum/sesudah koreksi tidak dicatat.
 *     tags: [Audit Log]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string, maxLength: 100 }, description: Cari email }
 *       - in: query
 *         name: action_type
 *         schema:
 *           type: string
 *           enum: [LOGIN_SUCCESS, LOGIN_FAILED, LOGOUT, ACCESS_DENIED, ACCOUNT_UPDATED, PASSWORD_CHANGED, USER_CREATED, USER_UPDATED, USER_STATUS_CHANGED, SALE_UPDATED, SUPPLY_UPDATED]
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
 *                     data:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           log_id: { type: string, format: uuid }
 *                           waktu: { type: string, example: '2026-12-10T00:40:00.000+07:00' }
 *                           user_id: { type: string, format: uuid, nullable: true }
 *                           email: { type: string }
 *                           action_type: { type: string, example: SALE_UPDATED }
 *                           endpoint: { type: string, nullable: true, example: 'PATCH /api/v1/sales/<id>' }
 *                           ip_address: { type: string }
 *                           tautan:
 *                             type: object
 *                             nullable: true
 *                             properties:
 *                               jenis: { type: string, enum: [penjualan, supply] }
 *                               id: { type: string, format: uuid }
 *                     meta: { $ref: '#/components/schemas/PageMeta' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422: { $ref: '#/components/responses/PeriodError' }
 */
router.get('/', authorize(...AKSES_AUDIT), listAuditLogs);

export default router;
