import { Request, Response } from 'express';
import * as reportsService from '../services/reports';
import { reportQuerySchema } from '../schemas/transactions';
import { tenderReportQuerySchema } from '../schemas/procurement';
import { tenderReport as tenderReportService } from '../services/paket';
import { parse } from '../utils/validate';
import { success } from '../utils/response';

/** GET /reports/sales — hanya SUPERADMIN (pemilik). Tidak dipaginasi (TSD 7.2). */
export const salesReport = async (req: Request, res: Response): Promise<void> => {
  const { data, message } = await reportsService.salesReport(parse(reportQuerySchema, req.query));
  success(res, data, message);
};

/** GET /reports/supplies — hanya SUPERADMIN (pemilik). */
export const suppliesReport = async (req: Request, res: Response): Promise<void> => {
  const { data, message } = await reportsService.suppliesReport(parse(reportQuerySchema, req.query));
  success(res, data, message);
};

/** GET /reports/tenders — hanya SUPERADMIN (pemilik): rekap penawaran tender + ringkasan per metode. */
export const tenderReport = async (req: Request, res: Response): Promise<void> => {
  const { data, message } = await tenderReportService(parse(tenderReportQuerySchema, req.query));
  success(res, data, message);
};
