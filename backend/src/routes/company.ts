import { Router } from 'express';
import {
  createEmployee,
  generatePayroll,
  getCompany,
  listEmployees,
  listPayroll,
  payrollRules,
  updateCompany,
  updateEmployee,
} from '../controllers/company';
import { authorize } from '../middleware/authorize';
import { AKSES_PEMILIK } from '../config/roles';

// Dipasang di belakang `authenticate`. Seluruhnya hanya SUPERADMIN (pemilik).
export const companyRouter = Router();
export const employeesRouter = Router();
export const payrollsRouter = Router();

/**
 * @swagger
 * /company:
 *   get:
 *     summary: Data perusahaan mitra + bidang usaha (hanya SUPERADMIN)
 *     description: Termasuk `kbli` (kode terpilih) dan `opsi_kbli` (daftar pilihan dropdown).
 *     tags: [Company]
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
 *                     data: { $ref: '#/components/schemas/Company' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *   put:
 *     summary: Simpan data perusahaan + bidang usaha (hanya SUPERADMIN)
 *     description: Daftar `kbli` menggantikan seluruh bidang usaha sebelumnya. Kode harus ada di tabel kbli.
 *     tags: [Company]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CompanyUpdate' }
 *     responses:
 *       200: { description: Data perusahaan berhasil disimpan }
 *       422: { description: ERR-VAL-01 / ERR-VAL-04 (kode KBLI tidak dikenal) }
 */
companyRouter.get('/', authorize(...AKSES_PEMILIK), getCompany);
companyRouter.put('/', authorize(...AKSES_PEMILIK), updateCompany);

/**
 * @swagger
 * /employees:
 *   get:
 *     summary: Daftar pegawai + perkiraan gaji bersih (hanya SUPERADMIN)
 *     tags: [Company]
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
 *                     data: { type: array, items: { $ref: '#/components/schemas/Employee' } }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *   post:
 *     summary: Tambah pegawai (hanya SUPERADMIN)
 *     tags: [Company]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/EmployeeCreate' }
 *     responses:
 *       201: { description: Pegawai berhasil ditambahkan }
 *       409: { description: ERR-VAL-12 akun sudah terhubung ke pegawai lain }
 *       422: { description: ERR-VAL-01 / ERR-VAL-02 }
 */
employeesRouter.get('/', authorize(...AKSES_PEMILIK), listEmployees);
employeesRouter.post('/', authorize(...AKSES_PEMILIK), createEmployee);

/**
 * @swagger
 * /employees/{id}:
 *   patch:
 *     summary: Ubah data pegawai (hanya SUPERADMIN)
 *     description: Perubahan gaji hanya berlaku untuk bulan yang belum dihitung; gaji yang sudah dihitung tidak berubah.
 *     tags: [Company]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/EmployeeCreate' }
 *     responses:
 *       200: { description: Data pegawai berhasil diperbarui }
 *       404: { description: ERR-DATA-01 }
 */
employeesRouter.patch('/:id', authorize(...AKSES_PEMILIK), updateEmployee);

/**
 * @swagger
 * /payrolls:
 *   get:
 *     summary: Gaji yang sudah dihitung pada satu bulan (hanya SUPERADMIN)
 *     tags: [Company]
 *     parameters:
 *       - { in: query, name: periode, required: true, schema: { type: string, example: '2026-12' } }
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
 *                     data: { $ref: '#/components/schemas/Payroll' }
 *       422: { description: ERR-VAL-01 format periode YYYY-MM }
 */
payrollsRouter.get('/', authorize(...AKSES_PEMILIK), listPayroll);

/**
 * @swagger
 * /payrolls/rules:
 *   get:
 *     summary: Aturan PTKP, tarif PPh 21, rumus, dan batasan (hanya SUPERADMIN)
 *     tags: [Company]
 *     responses:
 *       200: { description: OK }
 */
payrollsRouter.get('/rules', authorize(...AKSES_PEMILIK), payrollRules);

/**
 * @swagger
 * /payrolls/generate:
 *   post:
 *     summary: Hitung gaji bulan tertentu untuk pegawai aktif (hanya SUPERADMIN)
 *     description: |
 *       PKP = max(0, bruto x 12 - PTKP Rp54.000.000); PPh 21 setahun = tarif progresif Pasal 17 atas PKP; sebulan = setahun : 12 (dibulatkan ke bawah).
 *       Pegawai yang sudah dihitung pada periode itu dilewati. Gaji yang tersimpan tidak dapat diubah atau dihitung ulang.
 *     tags: [Company]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [periode]
 *             properties:
 *               periode: { type: string, example: '2026-12' }
 *     responses:
 *       201: { description: Gaji berhasil dihitung }
 *       200: { description: Semua pegawai sudah dihitung }
 *       409: { description: ERR-BIZ-05 tidak ada pegawai aktif }
 *       422: { description: ERR-VAL-01 / ERR-VAL-05 }
 */
payrollsRouter.post('/generate', authorize(...AKSES_PEMILIK), generatePayroll);
