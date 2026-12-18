import { ApiError } from './api';

/** Pesan yang aman ditampilkan ke pengguna dari error apa pun. */
export function getErrorMessage(error: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Mengubah error apa pun menjadi Error agar aman disimpan di state. */
export function toError(error: unknown, fallback = 'Data gagal dimuat. Silakan coba lagi.'): Error {
  return error instanceof Error ? error : new Error(fallback);
}

/** Pesan validasi per field dari backend (422/409), dipetakan ke nama field form. */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const result: Record<string, string> = {};
  for (const detail of error.details) {
    if (!result[detail.field]) result[detail.field] = detail.message;
  }
  return result;
}
