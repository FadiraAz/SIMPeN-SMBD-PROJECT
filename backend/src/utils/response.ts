import { Response } from 'express';
import { FieldError, PageMeta } from '../types';

/** Envelope sukses standar (AC-03): { status, data, message, errors } (+ meta bila ada paginasi). */
export const success = (res: Response, data: unknown, message = 'OK', statusCode = 200, meta?: PageMeta): Response =>
  res.status(statusCode).json({
    status: 'success',
    data,
    ...(meta ? { meta } : {}),
    message,
    errors: null,
  });

export const created = (res: Response, data: unknown, message = 'Berhasil dibuat'): Response =>
  success(res, data, message, 201);

/** Envelope error standar: ditambah error_code. */
export const failure = (
  res: Response,
  statusCode: number,
  errorCode: string,
  message: string,
  errors: FieldError[] | null = null,
): Response =>
  res.status(statusCode).json({
    status: 'error',
    error_code: errorCode,
    message,
    errors,
  });
