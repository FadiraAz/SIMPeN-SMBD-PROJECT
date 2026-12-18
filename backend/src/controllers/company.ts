import { Request, Response } from 'express';
import * as service from '../services/perusahaan';
import {
  createEmployeeSchema,
  generatePayrollSchema,
  listPayrollQuerySchema,
  updateCompanySchema,
  updateEmployeeSchema,
} from '../schemas/procurement';
import { parse } from '../utils/validate';
import { created, success } from '../utils/response';
import { assertUuid, currentUser } from '../utils/format';
import { catatAudit, kolomDiubah, rupiah } from '../services/auditTrail';

// --------------------------------------------------------------- perusahaan
/** GET /company — SUPERADMIN. */
export const getCompany = async (_req: Request, res: Response): Promise<void> => {
  success(res, await service.getCompany());
};

/** PUT /company — SUPERADMIN. */
export const updateCompany = async (req: Request, res: Response): Promise<void> => {
  const data = await service.updateCompany(currentUser(res), parse(updateCompanySchema, req.body));
  await catatAudit(req, res, 'COMPANY_UPDATED', {
    dataId: data.perusahaan_id,
    keterangan: `${data.nama} · bidang usaha ${data.kbli.length} kode`,
  });
  success(res, data, 'Data perusahaan berhasil disimpan');
};

// ----------------------------------------------------------------- pegawai
/** GET /employees — SUPERADMIN. */
export const listEmployees = async (_req: Request, res: Response): Promise<void> => {
  success(res, await service.listEmployees());
};

/** POST /employees. */
export const createEmployee = async (req: Request, res: Response): Promise<void> => {
  const data = await service.createEmployee(parse(createEmployeeSchema, req.body));
  await catatAudit(req, res, 'EMPLOYEE_CREATED', {
    dataId: data.pegawai_id,
    keterangan: `${data.nama} · ${data.jabatan}`,
  });
  created(res, data, 'Pegawai berhasil ditambahkan');
};

/** PATCH /employees/{id}. */
export const updateEmployee = async (req: Request, res: Response): Promise<void> => {
  const id = assertUuid(String(req.params.id));
  const input = parse(updateEmployeeSchema, req.body);
  const data = await service.updateEmployee(id, input);
  await catatAudit(req, res, 'EMPLOYEE_UPDATED', {
    dataId: data.pegawai_id,
    keterangan: `${data.nama} · ${kolomDiubah(input, { nama: 'nama', jabatan: 'jabatan', gaji_pokok: 'gaji pokok', tunjangan: 'tunjangan', npwp: 'NPWP', status: 'status', user_id: 'akun' })}`,
  });
  success(res, data, 'Data pegawai berhasil diperbarui');
};

// --------------------------------------------------------------- penggajian
/** GET /payrolls?periode=YYYY-MM. */
export const listPayroll = async (req: Request, res: Response): Promise<void> => {
  const { periode } = parse(listPayrollQuerySchema, req.query);
  success(res, await service.listPayroll(periode));
};

/** GET /payrolls/rules — aturan PTKP, tarif, rumus, dan batasan. */
export const payrollRules = async (_req: Request, res: Response): Promise<void> => {
  success(res, await service.rulesPajak());
};

/** POST /payrolls/generate — hitung & simpan gaji bulan itu untuk pegawai aktif. */
export const generatePayroll = async (req: Request, res: Response): Promise<void> => {
  const { periode } = parse(generatePayrollSchema, req.body);
  const data = await service.generatePayroll(currentUser(res), periode);
  await catatAudit(req, res, 'PAYROLL_GENERATED', {
    keterangan: `periode ${periode} · ${data.baru} pegawai baru dihitung, ${data.dilewati} dilewati · PPh 21 ${rupiah(data.ringkasan.total_pph21)}`,
  });
  success(
    res,
    data,
    data.baru === 0 ? 'Semua pegawai sudah dihitung untuk periode ini' : 'Gaji berhasil dihitung',
    data.baru === 0 ? 200 : 201,
  );
};
