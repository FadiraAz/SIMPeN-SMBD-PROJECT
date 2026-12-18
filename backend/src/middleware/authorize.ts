import { NextFunction, Request, RequestHandler, Response } from 'express';
import { Errors } from '../utils/appError';
import { currentUser } from '../utils/format';
import { Peran } from '../types';

/**
 * RBAC (AC-06). Pakai SETELAH authenticate.
 * Peran tidak diizinkan -> 403 ERR-AUTH-03 (dan errorHandler menulis ACCESS_DENIED ke audit_log).
 *
 *   router.get('/', authenticate, authorize('SUPERADMIN', 'ADMIN'), handler)
 */
export const authorize =
  (...allowed: Peran[]): RequestHandler =>
  (_req: Request, res: Response, next: NextFunction): void => {
    const user = currentUser(res);
    if (!allowed.includes(user.peran)) throw Errors.forbidden();
    next();
  };
