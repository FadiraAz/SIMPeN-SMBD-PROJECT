import { Router } from 'express';
import { createUser, deleteUser, getUser, listUsers, updateUser, updateUserStatus } from '../controllers/users';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { AKSES_PENGGUNA } from '../config/roles';

const router = Router();

router.use(authenticate);

/**
 * @swagger
 * /users:
 *   get:
 *     summary: Daftar pengguna + cari/filter (SUPERADMIN, ADMIN)
 *     description: |
 *       - **SUPERADMIN** melihat semua akun.
 *       - **ADMIN** hanya melihat akun berperan KASIR (filter `peran` diabaikan).
 *       - **KASIR** ditolak 403.
 *     tags: [Users]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string, maxLength: 100 }, description: Cari nama lengkap / email }
 *       - { in: query, name: peran, schema: { type: string, enum: [SUPERADMIN, ADMIN, KASIR] } }
 *       - { in: query, name: status, schema: { type: string, enum: [AKTIF, NONAKTIF] } }
 *       - { in: query, name: page, schema: { type: integer, default: 1, minimum: 1 } }
 *       - { in: query, name: per_page, schema: { type: integer, default: 15, minimum: 1, maximum: 100 } }
 *     responses:
 *       200:
 *         description: OK (hasil kosong tetap 200 dengan data [])
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items: { $ref: '#/components/schemas/User' }
 *                     meta: { $ref: '#/components/schemas/PageMeta' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 */
router.get('/', authorize(...AKSES_PENGGUNA), listUsers);

/**
 * @swagger
 * /users:
 *   post:
 *     summary: Tambah pengguna baru (SUPERADMIN, ADMIN)
 *     description: |
 *       - **SUPERADMIN** boleh membuat peran apa saja.
 *       - **ADMIN** hanya boleh membuat akun berperan KASIR (selain itu 403).
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nama_lengkap, email, password]
 *             properties:
 *               nama_lengkap: { type: string, maxLength: 100, example: Siti Aminah }
 *               email: { type: string, format: email, maxLength: 100, example: siti.aminah@simpen.test }
 *               password: { type: string, minLength: 8, example: Rahasia123 }
 *               peran: { type: string, enum: [SUPERADMIN, ADMIN, KASIR], default: KASIR }
 *     responses:
 *       201:
 *         description: Pengguna berhasil ditambahkan
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/User' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409:
 *         description: ERR-VAL-07 - Email sudah digunakan
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 */
router.post('/', authorize(...AKSES_PENGGUNA), createUser);

/**
 * @swagger
 * /users/{id}:
 *   get:
 *     summary: Detail satu pengguna (SUPERADMIN, ADMIN)
 *     description: ADMIN hanya dapat melihat akun berperan KASIR, selain itu 403.
 *     tags: [Users]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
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
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 */
router.get('/:id', authorize(...AKSES_PENGGUNA), getUser);

/**
 * @swagger
 * /users/{id}:
 *   patch:
 *     summary: Ubah data pengguna (SUPERADMIN, ADMIN)
 *     description: |
 *       - ADMIN hanya boleh mengubah akun KASIR, dan tidak boleh mengubah `peran`.
 *       - Hanya SUPERADMIN yang dapat mengubah `peran`, dan tidak untuk akunnya sendiri (409 ERR-BIZ-02).
 *       - `password_baru` = reset kata sandi pengguna tersebut.
 *     tags: [Users]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nama_lengkap: { type: string, maxLength: 100 }
 *               email: { type: string, format: email, maxLength: 100 }
 *               peran: { type: string, enum: [SUPERADMIN, ADMIN, KASIR] }
 *               password_baru: { type: string, minLength: 8 }
 *     responses:
 *       200:
 *         description: Perubahan pengguna berhasil disimpan
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/User' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409:
 *         description: ERR-VAL-07 (email dipakai) / ERR-BIZ-02 (mengubah peran akun sendiri)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 */
router.patch('/:id', authorize(...AKSES_PENGGUNA), updateUser);

/**
 * @swagger
 * /users/{id}/status:
 *   patch:
 *     summary: Aktifkan / nonaktifkan akun (SUPERADMIN, ADMIN)
 *     description: |
 *       Akun NONAKTIF tidak dapat login dan token lamanya langsung tidak berlaku.
 *       ADMIN hanya untuk akun KASIR. Tidak bisa menonaktifkan akun sendiri (409 ERR-BIZ-02).
 *     tags: [Users]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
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
 *         description: Status pengguna diperbarui
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/User' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409:
 *         description: ERR-BIZ-02 - Tidak dapat menonaktifkan akun sendiri
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422: { $ref: '#/components/responses/ValidationError' }
 */
router.patch('/:id/status', authorize(...AKSES_PENGGUNA), updateUserStatus);

/**
 * @swagger
 * /users/{id}:
 *   delete:
 *     summary: Hapus pengguna - SELALU ditolak (405)
 *     description: Akun tidak pernah dihapus, hanya dinonaktifkan lewat PATCH /users/{id}/status.
 *     tags: [Users]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       405:
 *         description: ERR-BIZ-01 - Data tidak dapat dihapus
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 */
router.delete('/:id', deleteUser);

export default router;
