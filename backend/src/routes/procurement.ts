import { Router } from 'express';
import {
  correctBidResult,
  createBid,
  createBuyer,
  createContract,
  createEmergency,
  createPackage,
  getDocumentFile,
  getPackage,
  listBuyers,
  listEmergencies,
  listPackages,
  recordBidResult,
  reviewDocument,
  updateBuyer,
  updatePackage,
  uploadDocument,
} from '../controllers/procurement';
import { authorize } from '../middleware/authorize';
import { AKSES_PENGADAAN, VERIFIKASI_DOKUMEN } from '../config/roles';
import { uploadDokumen } from '../middleware/uploadDokumen';

// Dipasang di belakang `authenticate` pada routes/index.ts. ADMIN tidak punya akses (403).
export const buyersRouter = Router();
export const emergenciesRouter = Router();
export const packagesRouter = Router();

/**
 * @swagger
 * /buyers:
 *   get:
 *     summary: Daftar instansi pembeli (SUPERADMIN, KASIR)
 *     description: Untuk pilihan dropdown. Default hanya instansi AKTIF; `semua=true` menyertakan yang nonaktif.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: jenis, schema: { type: string } }
 *       - { in: query, name: semua, schema: { type: boolean } }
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
 *                     data: { type: array, items: { $ref: '#/components/schemas/Buyer' } }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *   post:
 *     summary: Daftarkan instansi pembeli baru (SUPERADMIN, KASIR)
 *     description: Nama dianggap sama tanpa membedakan huruf besar-kecil (409 ERR-VAL-12 bila sudah ada).
 *     tags: [Procurement]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/BuyerCreate' }
 *     responses:
 *       201: { description: Instansi berhasil ditambahkan }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409: { description: ERR-VAL-12 nama instansi sudah terdaftar }
 *       422: { description: ERR-VAL-01 }
 */
buyersRouter.get('/', authorize(...AKSES_PENGADAAN), listBuyers);
buyersRouter.post('/', authorize(...AKSES_PENGADAAN), createBuyer);

/**
 * @swagger
 * /buyers/{id}:
 *   patch:
 *     summary: Ubah data instansi pembeli (SUPERADMIN, KASIR)
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/BuyerCreate' }
 *     responses:
 *       200: { description: Instansi berhasil diperbarui }
 *       404: { description: ERR-DATA-01 }
 *       409: { description: ERR-VAL-12 }
 */
buyersRouter.patch('/:id', authorize(...AKSES_PENGADAAN), updateBuyer);

/**
 * @swagger
 * /emergencies:
 *   get:
 *     summary: Daftar status darurat (SUPERADMIN, KASIR)
 *     description: Dasar resmi kondisi KHUSUS (SK penetapan bencana). Satu status darurat dapat dipakai banyak paket.
 *     tags: [Procurement]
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
 *                     data: { type: array, items: { $ref: '#/components/schemas/Emergency' } }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *   post:
 *     summary: Catat status darurat baru (SUPERADMIN, KASIR)
 *     tags: [Procurement]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/EmergencyCreate' }
 *     responses:
 *       201: { description: Status darurat berhasil dicatat }
 *       409: { description: ERR-VAL-12 nomor SK sudah tercatat }
 *       422: { description: ERR-VAL-01 / ERR-VAL-05 }
 */
emergenciesRouter.get('/', authorize(...AKSES_PENGADAAN), listEmergencies);
emergenciesRouter.post('/', authorize(...AKSES_PENGADAAN), createEmergency);

/**
 * @swagger
 * /packages:
 *   get:
 *     summary: Daftar paket pengadaan + filter (SUPERADMIN, KASIR)
 *     description: |
 *       `status` = PERSIAPAN, DIAJUKAN, MENANG, KALAH, GUGUR, DITUNJUK, atau BERKONTRAK (diturunkan dari penawaran dan kontrak).
 *       `siap_dijual=true` hanya paket berkontrak buatan pengguna yang nilai kontraknya belum habis dijual.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string } }
 *       - { in: query, name: metode, schema: { type: string, enum: [E_PURCHASING, PENGADAAN_LANGSUNG, PENUNJUKAN_LANGSUNG, TENDER] } }
 *       - { in: query, name: kondisi, schema: { type: string, enum: [NORMAL, KHUSUS] } }
 *       - { in: query, name: status, schema: { type: string } }
 *       - { in: query, name: instansi_id, schema: { type: string, format: uuid } }
 *       - { in: query, name: siap_dijual, schema: { type: boolean } }
 *       - { in: query, name: tanggal_awal, schema: { type: string, format: date } }
 *       - { in: query, name: tanggal_akhir, schema: { type: string, format: date } }
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: per_page, schema: { type: integer } }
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
 *                     data: { type: array, items: { $ref: '#/components/schemas/Package' } }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *   post:
 *     summary: Buat paket pengadaan (SUPERADMIN, KASIR)
 *     description: |
 *       Dua sumbu terpisah: `kondisi` (NORMAL / KHUSUS = darurat, wajib `darurat_id`) dan `metode`
 *       (E_PURCHASING, PENGADAAN_LANGSUNG, PENUNJUKAN_LANGSUNG = jalur langsung; TENDER = tidak langsung).
 *       `no_dokumen` wajib untuk kondisi khusus dan tender. Kombinasi janggal (darurat + tender, SPSE tanpa tender,
 *       HPS di atas batas pengadaan langsung) hanya memberi `peringatan`, tidak menolak.
 *     tags: [Procurement]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PackageCreate' }
 *     responses:
 *       201:
 *         description: Paket berhasil dibuat
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiSuccess'
 *                 - type: object
 *                   properties:
 *                     data: { $ref: '#/components/schemas/PackageDetail' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       422: { description: ERR-VAL-01 / ERR-VAL-04 (instansi atau status darurat tidak ada) / ERR-VAL-05 }
 */
packagesRouter.get('/', authorize(...AKSES_PENGADAAN), listPackages);
packagesRouter.post('/', authorize(...AKSES_PENGADAAN), createPackage);

/**
 * @swagger
 * /packages/{id}:
 *   get:
 *     summary: Detail paket + penawaran, kontrak, dokumen, penjualan terkait (SUPERADMIN, KASIR)
 *     tags: [Procurement]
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
 *                     data: { $ref: '#/components/schemas/PackageDetail' }
 *       404: { description: ERR-DATA-01 }
 *   patch:
 *     summary: Ubah paket (SUPERADMIN, KASIR)
 *     description: |
 *       Metode, kondisi, instansi, status darurat, dan jenis pengadaan terkunci setelah ada penawaran (409 ERR-BIZ-05).
 *       Paket otomatis tidak dapat diubah dari sini (ikut penjualannya).
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PackageCreate' }
 *     responses:
 *       200: { description: Paket berhasil diperbarui }
 *       409: { description: ERR-BIZ-05 }
 *       422: { description: ERR-VAL-* }
 */
packagesRouter.get('/:id', authorize(...AKSES_PENGADAAN), getPackage);
packagesRouter.patch('/:id', authorize(...AKSES_PENGADAAN), updatePackage);

/**
 * @swagger
 * /packages/{id}/bids:
 *   post:
 *     summary: Catat penawaran perusahaan untuk paket (SUPERADMIN, KASIR)
 *     description: Satu paket hanya boleh punya satu penawaran yang masih berlaku (DIAJUKAN / MENANG / DITUNJUK). Penawaran yang KALAH atau GUGUR membuka peluang penawaran baru.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/BidCreate' }
 *     responses:
 *       201: { description: Penawaran berhasil dicatat }
 *       409: { description: ERR-BIZ-05 sudah ada penawaran yang berlaku / paket otomatis }
 *       422: { description: ERR-VAL-* }
 */
packagesRouter.post('/:id/bids', authorize(...AKSES_PENGADAAN), createBid);

/**
 * @swagger
 * /packages/{id}/bids/{bidId}/result:
 *   post:
 *     summary: Catat hasil penawaran (SUPERADMIN, KASIR)
 *     description: |
 *       Jalur langsung: DITUNJUK atau GUGUR. Tender: MENANG, KALAH, atau GUGUR.
 *       Alasan wajib (min. 5 karakter) untuk KALAH dan GUGUR. Hasil dicatat sekali.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *       - { in: path, name: bidId, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/BidResult' }
 *     responses:
 *       200: { description: Hasil penawaran berhasil dicatat }
 *       409: { description: ERR-BIZ-05 hasil sudah dicatat }
 *       422: { description: ERR-VAL-01 / ERR-VAL-02 }
 *   patch:
 *     summary: Koreksi hasil penawaran (hanya SUPERADMIN, selama belum berkontrak)
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *       - { in: path, name: bidId, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/BidResult' }
 *     responses:
 *       200: { description: Hasil penawaran berhasil dikoreksi }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409: { description: ERR-BIZ-05 }
 */
packagesRouter.post('/:id/bids/:bidId/result', authorize(...AKSES_PENGADAAN), recordBidResult);
packagesRouter.patch('/:id/bids/:bidId/result', authorize(...VERIFIKASI_DOKUMEN), correctBidResult);

/**
 * @swagger
 * /packages/{id}/contract:
 *   post:
 *     summary: Catat kontrak paket (SUPERADMIN, KASIR)
 *     description: |
 *       Hanya dari penawaran MENANG atau DITUNJUK. Jenis dokumen KUITANSI / SPK / SURAT_PERJANJIAN
 *       (nomor kontrak wajib kecuali kuitansi). Kontrak adalah titik akhir pengadaan; BAST tidak dicatat.
 *       Penjualan baru dapat dicatat pada paket yang sudah berkontrak.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ContractCreate' }
 *     responses:
 *       201: { description: Kontrak berhasil dicatat }
 *       409: { description: ERR-BIZ-05 }
 *       422: { description: ERR-VAL-* }
 */
packagesRouter.post('/:id/contract', authorize(...AKSES_PENGADAAN), createContract);

/**
 * @swagger
 * /packages/{id}/documents:
 *   post:
 *     summary: Unggah dokumen paket (SUPERADMIN, KASIR)
 *     description: |
 *       multipart/form-data: berkas di field `dokumen` (JPG, PNG, PDF, maks. 5 MB) + `jenis`
 *       (PENAWARAN_ADMINISTRASI, PENAWARAN_TEKNIS, PENAWARAN_HARGA, BUKTI_HASIL, KONTRAK, LAINNYA),
 *       opsional `keterangan` dan `penawaran_id`. Unggahan Kasir menunggu pemeriksaan Superadmin; unggahan Superadmin langsung diterima.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [dokumen, jenis]
 *             properties:
 *               dokumen: { type: string, format: binary }
 *               jenis: { type: string }
 *               keterangan: { type: string }
 *               penawaran_id: { type: string, format: uuid }
 *     responses:
 *       201: { description: Dokumen berhasil diunggah }
 *       422: { description: ERR-VAL-01 / ERR-VAL-08 (jenis file) / ERR-VAL-09 (ukuran) }
 */
packagesRouter.post('/:id/documents', authorize(...AKSES_PENGADAAN), uploadDokumen, uploadDocument);

/**
 * @swagger
 * /packages/{id}/documents/{docId}/review:
 *   patch:
 *     summary: Periksa dokumen (hanya SUPERADMIN)
 *     description: DITERIMA atau DITOLAK. Catatan wajib (min. 5 karakter) bila ditolak.
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *       - { in: path, name: docId, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/DocumentReview' }
 *     responses:
 *       200: { description: Dokumen diperiksa }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       409: { description: ERR-BIZ-05 sudah diperiksa }
 */
packagesRouter.patch('/:id/documents/:docId/review', authorize(...VERIFIKASI_DOKUMEN), reviewDocument);

/**
 * @swagger
 * /packages/{id}/documents/{docId}/file:
 *   get:
 *     summary: Tampilkan berkas dokumen (SUPERADMIN, KASIR; butuh token)
 *     tags: [Procurement]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *       - { in: path, name: docId, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Berkas (JPG / PNG / PDF) }
 *       404: { description: ERR-DATA-01 }
 */
packagesRouter.get('/:id/documents/:docId/file', authorize(...AKSES_PENGADAAN), getDocumentFile);
