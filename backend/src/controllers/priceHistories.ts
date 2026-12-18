import { Request, Response } from 'express';
import * as productsService from '../services/products';
import { listPriceHistoriesQuerySchema } from '../schemas/products';
import { parse } from '../utils/validate';
import { success } from '../utils/response';

/** GET /price-histories — semua peran, read-only. */
export const listPriceHistories = async (req: Request, res: Response): Promise<void> => {
  const query = parse(listPriceHistoriesQuerySchema, req.query);
  const { data, meta, message } = await productsService.listPriceHistories(query);
  success(res, data, message, 200, meta);
};
