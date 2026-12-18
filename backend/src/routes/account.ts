import { Router } from 'express';
import { getAccount, updateAccount } from '../controllers/account';
import { authenticate } from '../middleware/authenticate';

const router = Router();

// Semua peran (SUPERADMIN, ADMIN, KASIR) hanya bisa mengakses akun miliknya sendiri.
router.use(authenticate);

/**
 * @swagger
 * /account:
 *   get:
 *     summary: Lihat data akun sendiri
 *     tags: [Account]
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
 *                     data: { $ref: '#/components/schemas/User' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/', getAccount);

/**
 * @swagger
 * /account:
 *   patch:
 *     summary: Ubah profil dan/atau kata sandi sendiri
 *     description: |
 *       Semua field opsional, tapi minimal satu harus diisi.
 *       Jika `password_baru` diisi maka `password_lama` dan `konfirmasi_password` wajib.
 *       Peran dan status tidak bisa diubah lewat endpoint ini.
 *     tags: [Account]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nama_lengkap: { type: string, maxLength: 100, example: Mujazin }
 *               email: { type: string, format: email, maxLength: 100, example: budi.santoso@simpen.test }
 *               password_lama: { type: string, example: User12345 }
 *               password_baru: { type: string, minLength: 8, example: Baru12345 }
 *               konfirmasi_password: { type: string, example: Baru12345 }
 *     responses:
 *       200:
 *         description: Perubahan akun berhasil disimpan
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
 *                         user_id: { type: string, format: uuid }
 *                         nama_lengkap: { type: string }
 *                         email: { type: string }
 *                         peran: { type: string, enum: [SUPERADMIN, ADMIN, KASIR] }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       409:
 *         description: ERR-VAL-07 - Email sudah digunakan
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422:
 *         description: ERR-VAL-01 / ERR-VAL-06 (format kata sandi) / ERR-AUTH-05 (kata sandi lama salah)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
router.patch('/', updateAccount);

export default router;
