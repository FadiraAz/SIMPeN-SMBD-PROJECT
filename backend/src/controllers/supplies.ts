import { Request, Response } from 'express';
import * as suppliesService from '../services/supplies';
import {
  createSupplySchema,
  listSuppliesQuerySchema,
  updateSupplySchema,
  verifikasiNotaSchema,
} from '../schemas/transactions';
import { parse } from '../utils/validate';
import { created, success } from '../utils/response';
import { assertUuid, currentUser } from '../utils/format';
import { catatAudit, kolomDiubah, rupiah } from '../services/auditTrail';
import { keteranganNota, keteranganPeriksa } from '../services/nota';

const LABEL_KOLOM: Record<string, string> = {
  tanggal: 'tanggal',
  nama_supplier: 'nama supplier',
  kedudukan_konsumen: 'kedudukan',
  items: 'item barang',
};
import { Errors } from '../utils/appError';

/** POST /supplies — SUPERADMIN, KASIR. */
export const createSupply = async (req: Request, res: Response): Promise<void> => {
  const input = parse(createSupplySchema, req.body);
  const data = await suppliesService.createSupply(currentUser(res), input);
  await catatAudit(req, res, 'SUPPLY_CREATED', {
    dataId: data.supply_id,
    keterangan: `${data.no_supply} · ${data.nama_supplier} · ${rupiah(data.total_harga)}`,
  });
  created(res, data, 'Supply berhasil dicatat');
};

/** GET /supplies — SUPERADMIN, KASIR. */
export const listSupplies = async (req: Request, res: Response): Promise<void> => {
  const query = parse(listSuppliesQuerySchema, req.query);
  const { data, meta } = await suppliesService.listSupplies(query);
  success(res, data, data.length === 0 ? 'Data tidak ditemukan.' : 'OK', 200, meta);
};

/** GET /supplies/{id} — SUPERADMIN, KASIR. */
export const getSupply = async (req: Request, res: Response): Promise<void> => {
  success(res, await suppliesService.getSupply(assertUuid(String(req.params.id))));
};

/** PATCH /supplies/{id} — SUPERADMIN, KASIR (koreksi). */
export const updateSupply = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(updateSupplySchema, req.body);
  const data = await suppliesService.updateSupply(id, input);
  // Setiap koreksi dicatat di audit_log (siapa, kapan, data mana, kolom apa).
  await catatAudit(req, res, 'SUPPLY_UPDATED', {
    dataId: data.supply_id,
    keterangan: `${data.no_supply} · ${kolomDiubah(input, LABEL_KOLOM)} · total ${rupiah(data.total_harga)}`,
  });
  success(res, data, 'Koreksi supply berhasil disimpan');
};

/** DELETE /supplies/{id} — selalu 405 ERR-BIZ-01. */
export const deleteSupply = async (_req: Request, _res: Response): Promise<void> => {
  throw Errors.cannotDelete();
};

/**
 * PUT /supplies/{id}/nota — unggah nota (JPG, PNG, PDF, maks. 2 MB), atau unggah ulang
 * nota yang DITOLAK. Unggahan Kasir menunggu pemeriksaan Superadmin; unggahan Superadmin langsung diterima.
 */
export const uploadNota = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const file = req.file as Express.Multer.File;
  const { data, hasil } = await suppliesService.uploadNota(currentUser(res), id, {
    buffer: file.buffer,
    size: file.size,
  });
  await catatAudit(req, res, 'SUPPLY_NOTA_UPLOADED', {
    dataId: data.supply_id,
    keterangan: keteranganNota(data.no_supply, file.buffer, hasil),
  });
  success(
    res,
    data,
    hasil.status === 'DITERIMA'
      ? 'Nota berhasil diunggah'
      : 'Nota berhasil diunggah dan menunggu pemeriksaan Superadmin',
  );
};

/** PATCH /supplies/{id}/nota/verifikasi — SUPERADMIN menerima / menolak nota (catatan wajib bila ditolak). */
export const verifikasiNota = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(verifikasiNotaSchema, req.body);
  const data = await suppliesService.verifikasiNota(currentUser(res), id, input);
  await catatAudit(req, res, 'SUPPLY_NOTA_VERIFIED', {
    dataId: data.supply_id,
    keterangan: keteranganPeriksa(data.no_supply, input.status, input.catatan ?? null),
  });
  success(res, data, input.status === 'DITERIMA' ? 'Nota diterima' : 'Nota ditolak');
};

/** GET /supplies/{id}/nota — tampilkan file nota (butuh login). */
export const getNota = async (req: Request, res: Response): Promise<void> => {
  const nota = await suppliesService.notaFile(assertUuid(String(req.params.id)));
  res.setHeader('Content-Type', nota.contentType);
  res.setHeader('Content-Disposition', `inline; filename="${nota.downloadName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(nota.path);
};
