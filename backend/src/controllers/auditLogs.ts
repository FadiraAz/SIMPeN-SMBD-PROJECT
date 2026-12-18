import { Request, Response } from 'express';
import * as auditLogsService from '../services/auditLogs';
import { listAuditQuerySchema } from '../schemas/audit';
import { parse } from '../utils/validate';
import { success } from '../utils/response';

/** GET /audit-logs — hanya SUPERADMIN. */
export const listAuditLogs = async (req: Request, res: Response): Promise<void> => {
  const { data, meta } = await auditLogsService.listAuditLogs(parse(listAuditQuerySchema, req.query));
  success(res, data, data.length === 0 ? 'Data tidak ditemukan.' : 'OK', 200, meta);
};
