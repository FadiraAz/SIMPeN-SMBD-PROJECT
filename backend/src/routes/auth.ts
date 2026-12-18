import { Router } from 'express';
import { login, logout, me } from '../controllers/auth';
import { authenticate } from '../middleware/authenticate';
import { cekBatasLogin } from '../middleware/loginLimiter';

const router = Router();

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login (public) - mengembalikan JWT
 *     description: |
 *       Salin nilai `data.token` dari respons, klik tombol **Authorize** di kanan atas,
 *       lalu tempel tokennya untuk menguji endpoint yang butuh login.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email, maxLength: 100, example: pemilik@simpen.test }
 *               password: { type: string, example: Pemilik123 }
 *     responses:
 *       200:
 *         description: Login berhasil
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/LoginResult' }
 *       401:
 *         description: ERR-AUTH-02 - Email atau kata sandi salah (juga untuk akun nonaktif)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 *       429:
 *         description: ERR-AUTH-06 - Lebih dari 5 kali gagal dalam 15 menit (per IP + email)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       503: { $ref: '#/components/responses/ServiceUnavailable' }
 */
router.post('/login', cekBatasLogin, login);

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     summary: Logout (semua peran)
 *     description: JWT stateless - klien membuang token. Server hanya mencatat LOGOUT di audit_log.
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Logout berhasil
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiSuccess' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.post('/logout', authenticate, logout);

/**
 * @swagger
 * /auth/me:
 *   get:
 *     summary: Identitas sesi aktif + daftar menu sesuai peran
 *     tags: [Auth]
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
 *                     data: { $ref: '#/components/schemas/Me' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.get('/me', authenticate, me);

export default router;
