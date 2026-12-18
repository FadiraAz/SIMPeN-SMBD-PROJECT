import { Request, Response } from 'express';
import * as service from '../services/paket';
import {
  bidResultSchema,
  createBidSchema,
  createBuyerSchema,
  createContractSchema,
  createEmergencySchema,
  createPackageSchema,
  listBuyersQuerySchema,
  listPackagesQuerySchema,
  reviewDocumentSchema,
  updateBuyerSchema,
  updatePackageSchema,
  uploadDocumentSchema,
} from '../schemas/procurement';
import { parse } from '../utils/validate';
import { created, success } from '../utils/response';
import { assertUuid, currentUser } from '../utils/format';
import { catatAudit, kolomDiubah, rupiah } from '../services/auditTrail';

const LABEL_PAKET: Record<string, string> = {
  nama_paket: 'nama paket',
  instansi_id: 'instansi',
  jenis_pengadaan: 'jenis pengadaan',
  kondisi: 'kondisi',
  darurat_id: 'status darurat',
  metode: 'metode',
  saluran: 'saluran',
  no_dokumen: 'nomor dokumen',
  hps: 'HPS',
  batas_penawaran: 'batas penawaran',
  catatan: 'catatan',
};

const paketId = (req: Request): string => assertUuid(String(req.params.id));

// ----------------------------------------------------------- instansi pembeli
/** GET /buyers — SUPERADMIN, KASIR. */
export const listBuyers = async (req: Request, res: Response): Promise<void> => {
  success(res, await service.listBuyers(parse(listBuyersQuerySchema, req.query)));
};

/** POST /buyers — daftarkan instansi pembeli baru. */
export const createBuyer = async (req: Request, res: Response): Promise<void> => {
  const data = await service.createBuyer(currentUser(res), parse(createBuyerSchema, req.body));
  await catatAudit(req, res, 'BUYER_CREATED', { dataId: data.instansi_id, keterangan: `${data.nama} · ${data.jenis}` });
  created(res, data, 'Instansi berhasil ditambahkan');
};

/** PATCH /buyers/{id}. */
export const updateBuyer = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(updateBuyerSchema, req.body);
  const data = await service.updateBuyer(id, input);
  await catatAudit(req, res, 'BUYER_UPDATED', {
    dataId: data.instansi_id,
    keterangan: `${data.nama} · ${kolomDiubah(input, { nama: 'nama', jenis: 'jenis', alamat: 'alamat', kontak: 'kontak', status: 'status' })}`,
  });
  success(res, data, 'Instansi berhasil diperbarui');
};

// ------------------------------------------------------------- status darurat
/** GET /emergencies. */
export const listEmergencies = async (_req: Request, res: Response): Promise<void> => {
  success(res, await service.listEmergencies());
};

/** POST /emergencies — catat status darurat (dasar kondisi khusus). */
export const createEmergency = async (req: Request, res: Response): Promise<void> => {
  const data = await service.createEmergency(currentUser(res), parse(createEmergencySchema, req.body));
  await catatAudit(req, res, 'EMERGENCY_CREATED', {
    dataId: data.darurat_id,
    keterangan: `${data.nama_kejadian} · SK ${data.no_sk}`,
  });
  created(res, data, 'Status darurat berhasil dicatat');
};

// ---------------------------------------------------------------------- paket
/** GET /packages. */
export const listPackages = async (req: Request, res: Response): Promise<void> => {
  const { data, meta } = await service.listPackages(parse(listPackagesQuerySchema, req.query));
  success(res, data, data.length === 0 ? 'Data tidak ditemukan.' : 'OK', 200, meta);
};

/** GET /packages/{id}. */
export const getPackage = async (req: Request, res: Response): Promise<void> => {
  success(res, await service.getPackage(paketId(req)));
};

/** POST /packages. */
export const createPackage = async (req: Request, res: Response): Promise<void> => {
  const data = await service.createPackage(currentUser(res), parse(createPackageSchema, req.body));
  await catatAudit(req, res, 'PACKAGE_CREATED', {
    dataId: data.paket_id,
    keterangan: `${data.no_paket} · ${data.nama_instansi} · ${data.metode}${data.kondisi === 'KHUSUS' ? ' · khusus' : ''}`,
  });
  created(res, data, 'Paket berhasil dibuat');
};

/** PATCH /packages/{id}. */
export const updatePackage = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const input = parse(updatePackageSchema, req.body);
  const data = await service.updatePackage(id, input);
  await catatAudit(req, res, 'PACKAGE_UPDATED', {
    dataId: data.paket_id,
    keterangan: `${data.no_paket} · ${kolomDiubah(input, LABEL_PAKET)}`,
  });
  success(res, data, 'Paket berhasil diperbarui');
};

// ------------------------------------------------------------------ penawaran
/** POST /packages/{id}/bids. */
export const createBid = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const input = parse(createBidSchema, req.body);
  const data = await service.createBid(currentUser(res), id, input);
  await catatAudit(req, res, 'BID_CREATED', {
    dataId: data.paket_id,
    keterangan: `${data.no_paket} · penawaran ${rupiah(input.nilai_penawaran)}`,
  });
  created(res, data, 'Penawaran berhasil dicatat');
};

/** POST /packages/{id}/bids/{bidId}/result — catat hasil (sekali). */
export const recordBidResult = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const bidId = assertUuid(String(req.params.bidId));
  const input = parse(bidResultSchema, req.body);
  const { data } = await service.recordBidResult(currentUser(res), id, bidId, input);
  await catatAudit(req, res, 'BID_RESULT', {
    dataId: data.paket_id,
    keterangan: `${data.no_paket} · hasil ${input.status}${input.alasan ? ` · ${input.alasan}` : ''}`.slice(0, 300),
  });
  success(res, data, 'Hasil penawaran berhasil dicatat');
};

/** PATCH /packages/{id}/bids/{bidId}/result — koreksi hasil (SUPERADMIN, selama belum berkontrak). */
export const correctBidResult = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const bidId = assertUuid(String(req.params.bidId));
  const input = parse(bidResultSchema, req.body);
  const { data } = await service.correctBidResult(currentUser(res), id, bidId, input);
  await catatAudit(req, res, 'BID_RESULT', {
    dataId: data.paket_id,
    keterangan:
      `${data.no_paket} · koreksi hasil jadi ${input.status}${input.alasan ? ` · ${input.alasan}` : ''}`.slice(0, 300),
  });
  success(res, data, 'Hasil penawaran berhasil dikoreksi');
};

// --------------------------------------------------------------------- kontrak
/** POST /packages/{id}/contract. */
export const createContract = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const input = parse(createContractSchema, req.body);
  const data = await service.createContract(currentUser(res), id, input);
  await catatAudit(req, res, 'CONTRACT_CREATED', {
    dataId: data.paket_id,
    keterangan: `${data.no_paket} · ${input.jenis_dokumen} · ${rupiah(input.nilai_kontrak)}`,
  });
  created(res, data, 'Kontrak berhasil dicatat');
};

// --------------------------------------------------------------------- dokumen
/** POST /packages/{id}/documents — multipart, field berkas `dokumen`. */
export const uploadDocument = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const input = parse(uploadDocumentSchema, req.body);
  const file = req.file as Express.Multer.File;
  const hasil = await service.uploadDocument(currentUser(res), id, { buffer: file.buffer, size: file.size }, input);
  await catatAudit(req, res, 'DOCUMENT_UPLOADED', {
    dataId: id,
    keterangan: `${hasil.paket.no_paket} · ${input.jenis} (${hasil.jenisFile}) · ${hasil.status === 'DITERIMA' ? 'langsung diterima' : 'menunggu pemeriksaan'}`,
  });
  created(
    res,
    hasil.data,
    hasil.status === 'DITERIMA'
      ? 'Dokumen berhasil diunggah'
      : 'Dokumen berhasil diunggah dan menunggu pemeriksaan Superadmin',
  );
};

/** PATCH /packages/{id}/documents/{docId}/review — SUPERADMIN. */
export const reviewDocument = async (req: Request, res: Response): Promise<void> => {
  const id = paketId(req);
  const docId = assertUuid(String(req.params.docId));
  const input = parse(reviewDocumentSchema, req.body);
  const { data, dokumen } = await service.reviewDocument(currentUser(res), id, docId, input);
  await catatAudit(req, res, 'DOCUMENT_REVIEWED', {
    dataId: id,
    keterangan:
      `${data.no_paket} · ${dokumen.jenis} ${input.status === 'DITERIMA' ? 'diterima' : 'ditolak'}${input.catatan ? ` · catatan: ${input.catatan}` : ''}`.slice(
        0,
        300,
      ),
  });
  success(res, data, input.status === 'DITERIMA' ? 'Dokumen diterima' : 'Dokumen ditolak');
};

/** GET /packages/{id}/documents/{docId}/file. */
export const getDocumentFile = async (req: Request, res: Response): Promise<void> => {
  const berkas = await service.documentFile(paketId(req), assertUuid(String(req.params.docId)));
  res.setHeader('Content-Type', berkas.contentType);
  res.setHeader('Content-Disposition', `inline; filename="${berkas.downloadName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(berkas.path);
};
