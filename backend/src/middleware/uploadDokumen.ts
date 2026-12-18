import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { Errors } from '../utils/appError';

export const DOKUMEN_MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'application/pdf'];

/**
 * Terima satu file di field `dokumen` (multipart/form-data) beserta field teks
 * (jenis, keterangan, penawaran_id). Disimpan di memori dulu; isi file dicek lagi
 * (magic bytes) di services/dokumen.ts. Nginx perlu: client_max_body_size 6m;
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: DOKUMEN_MAX_BYTES, files: 1, fields: 8 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) cb(null, true);
    else cb(Errors.dokumenInvalid());
  },
}).single('dokumen');

export const uploadDokumen = (req: Request, res: Response, next: NextFunction): void => {
  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(err.code === 'LIMIT_FILE_SIZE' ? Errors.dokumenTooLarge() : Errors.dokumenInvalid());
      return;
    }
    if (err) {
      next(err);
      return;
    }
    if (!req.file) {
      next(Errors.dokumenRequired());
      return;
    }
    next();
  });
};
