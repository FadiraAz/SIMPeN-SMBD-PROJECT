import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { NOTA_MAX_BYTES } from '../services/nota';
import { Errors } from '../utils/appError';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'application/pdf'];

/**
 * Terima satu file di field `nota` (multipart/form-data), disimpan di memori
 * dulu. Isi file dicek lagi (magic bytes) di services/nota.ts sebelum ditulis.
 * Nginx juga harus mengizinkan body > 2 MB: client_max_body_size 3m;
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: NOTA_MAX_BYTES, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) cb(null, true);
    else cb(Errors.notaInvalid());
  },
}).single('nota');

export const uploadNota = (req: Request, res: Response, next: NextFunction): void => {
  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(err.code === 'LIMIT_FILE_SIZE' ? Errors.notaTooLarge() : Errors.notaInvalid());
      return;
    }
    if (err) {
      next(err);
      return;
    }
    if (!req.file) {
      next(Errors.notaRequired());
      return;
    }
    next();
  });
};
