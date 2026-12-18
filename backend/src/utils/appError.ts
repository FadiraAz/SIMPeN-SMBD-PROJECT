import { FieldError } from '../types';

/** Bentuk body error yang dikirim ke klien. */
export interface ErrorBody {
  status: 'error';
  error_code: string;
  message: string;
  errors: FieldError[] | null;
}

/** Error terkontrol yang dipetakan ke envelope error_code (TSD 3.1 / FSD Bagian 6). */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly errorCode: string,
    message: string,
    public readonly errors: FieldError[] | null = null,
  ) {
    super(message);
    this.name = 'AppError';
  }

  /**
   * Body JSON error untuk klien (envelope AC-03). Subclass boleh menimpa (override)
   * method ini bila bentuk body-nya perlu disesuaikan.
   */
  toResponse(): ErrorBody {
    return {
      status: 'error',
      error_code: this.errorCode,
      message: this.message,
      errors: this.errors,
    };
  }
}

/** Data tidak ditemukan -> 404 ERR-DATA-01. Turunan AppError (IS-A). */
export class NotFoundError extends AppError {
  constructor() {
    super(404, 'ERR-DATA-01', 'Data tidak ditemukan.');
    this.name = 'NotFoundError';
  }
}

/** Input tidak valid -> 422. Selalu membawa daftar kesalahan per field. */
export class ValidationError extends AppError {
  constructor(errorCode: string, message: string, errors: FieldError[]) {
    super(422, errorCode, message, errors);
    this.name = 'ValidationError';
  }

  /** Menimpa AppError.toResponse(): `errors` dijamin berupa array (tidak pernah null). */
  override toResponse(): ErrorBody {
    return { ...super.toResponse(), errors: this.errors ?? [] };
  }
}

export const Errors = {
  unauthenticated: () => new AppError(401, 'ERR-AUTH-01', 'Silakan masuk terlebih dahulu untuk membuka halaman ini.'),
  invalidCredentials: () => new AppError(401, 'ERR-AUTH-02', 'Email atau kata sandi salah.'),
  forbidden: () => new AppError(403, 'ERR-AUTH-03', 'Anda tidak memiliki izin untuk mengakses ini.'),
  sessionExpired: () => new AppError(401, 'ERR-AUTH-04', 'Sesi Anda telah berakhir. Silakan masuk kembali.'),
  wrongOldPassword: () => new AppError(422, 'ERR-AUTH-05', 'Kata sandi lama tidak sesuai.'),
  emailTaken: () => new AppError(409, 'ERR-VAL-07', 'Email sudah digunakan oleh akun lain. Gunakan email lain.'),
  numberTaken: (jenis: 'transaksi' | 'supply' | 'paket') =>
    new AppError(409, 'ERR-VAL-03', `Nomor ${jenis} sudah digunakan. Gunakan nomor lain.`, [
      {
        field: jenis === 'transaksi' ? 'no_transaksi' : jenis === 'supply' ? 'no_supply' : 'no_paket',
        message: `Nomor ${jenis} sudah digunakan.`,
      },
    ]),
  /** Nama instansi pembeli / nomor SK darurat / pegawai sudah ada. */
  duplicate: (field: string, message: string) => new AppError(409, 'ERR-VAL-12', message, [{ field, message }]),
  /** Aturan alur pengadaan dilanggar (urutan paket -> penawaran -> hasil -> kontrak -> penjualan). */
  flow: (message: string, field?: string) =>
    new AppError(409, 'ERR-BIZ-05', message, field ? [{ field, message }] : null),
  /** Produk tidak terdaftar / nonaktif. `fields` menunjuk baris item yang bermasalah. */
  productUnavailable: (fields: string[]) =>
    new ValidationError(
      'ERR-VAL-04',
      'Produk ini sudah tidak tersedia. Pilih produk lain.',
      fields.map((field) => ({ field, message: 'Produk ini sudah tidak tersedia. Pilih produk lain.' })),
    ),
  /** Supply: produk belum punya harga masuk di Daftar Produk. */
  hargaMasukKosong: (fields: string[]) =>
    new ValidationError(
      'ERR-VAL-10',
      'Harga masuk produk belum diisi. Isi dulu di Kelola Data Produk.',
      fields.map((field) => ({ field, message: 'Harga masuk produk belum diisi. Isi dulu di Kelola Data Produk.' })),
    ),
  /** Nama + satuan produk sudah dipakai produk lain (tanpa membedakan huruf besar-kecil). */
  productDuplicate: (nama?: string, satuan?: string) => {
    const message =
      nama && satuan
        ? `Produk "${nama}" dengan satuan "${satuan}" sudah terdaftar. Ubah nama/satuan, atau edit produk yang sudah ada.`
        : 'Produk dengan nama dan satuan yang sama sudah terdaftar. Ubah nama/satuan, atau edit produk yang sudah ada.';
    return new AppError(409, 'ERR-VAL-11', message, [{ field: 'nama_produk', message }]);
  },
  notFound: () => new NotFoundError(),
  cannotDelete: () => new AppError(405, 'ERR-BIZ-01', 'Data tidak dapat dihapus.'),
  /** Tambahan di luar TSD: aturan bisnis user management. */
  selfProtection: (message: string) => new AppError(409, 'ERR-BIZ-02', message),
  notaInvalid: () =>
    new ValidationError('ERR-VAL-08', 'File nota harus berupa JPG, PNG, atau PDF.', [
      { field: 'nota', message: 'File nota harus berupa JPG, PNG, atau PDF.' },
    ]),
  notaTooLarge: () =>
    new ValidationError('ERR-VAL-09', 'Ukuran file nota maksimal 2 MB.', [
      { field: 'nota', message: 'Ukuran file nota maksimal 2 MB.' },
    ]),
  notaRequired: () =>
    new ValidationError('ERR-VAL-01', 'Pilih file nota terlebih dahulu.', [
      { field: 'nota', message: 'Pilih file nota terlebih dahulu.' },
    ]),
  notaSama: () =>
    new ValidationError(
      'ERR-VAL-08',
      'File nota sama dengan nota yang ditolak. Unggah file nota yang sudah diperbaiki.',
      [{ field: 'nota', message: 'File nota sama dengan nota yang ditolak. Unggah file nota yang sudah diperbaiki.' }],
    ),
  notaMenunggu: () =>
    new AppError(409, 'ERR-BIZ-04', 'Nota sedang menunggu pemeriksaan Superadmin dan belum dapat diganti.', [
      { field: 'nota', message: 'Nota sedang menunggu pemeriksaan Superadmin dan belum dapat diganti.' },
    ]),
  notaDiterima: () =>
    new AppError(409, 'ERR-BIZ-04', 'Nota sudah diterima Superadmin dan tidak dapat diganti.', [
      { field: 'nota', message: 'Nota sudah diterima Superadmin dan tidak dapat diganti.' },
    ]),
  notaSudahDiperiksa: () => new AppError(409, 'ERR-BIZ-04', 'Nota ini sudah diperiksa.'),
  /** Nota sudah diganti pengguna lain sejak halaman dibuka. */
  notaBerubah: () =>
    new AppError(409, 'ERR-BIZ-04', 'Nota sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.', [
      { field: 'nota', message: 'Nota sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.' },
    ]),
  dokumenRequired: () =>
    new ValidationError('ERR-VAL-01', 'Pilih file dokumen terlebih dahulu.', [
      { field: 'dokumen', message: 'Pilih file dokumen terlebih dahulu.' },
    ]),
  dokumenInvalid: () =>
    new ValidationError('ERR-VAL-08', 'File dokumen harus berupa JPG, PNG, atau PDF.', [
      { field: 'dokumen', message: 'File dokumen harus berupa JPG, PNG, atau PDF.' },
    ]),
  dokumenTooLarge: () =>
    new ValidationError('ERR-VAL-09', 'Ukuran file dokumen maksimal 5 MB.', [
      { field: 'dokumen', message: 'Ukuran file dokumen maksimal 5 MB.' },
    ]),
  tanggalLama: (message: string) => new ValidationError('ERR-VAL-05', message, [{ field: 'tanggal', message }]),
  notaNotFound: () => new AppError(404, 'ERR-DATA-01', 'Nota belum diunggah.'),
  /** Terlalu banyak percobaan login gagal (batas 5 kali per 15 menit). */
  tooManyLogins: (menit: number) =>
    new AppError(429, 'ERR-AUTH-06', `Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam ${menit} menit.`),
  saveFailed: () => new AppError(500, 'ERR-SYS-01', 'Data gagal disimpan. Silakan coba lagi.'),
  dbUnavailable: () =>
    new AppError(503, 'ERR-SYS-02', 'Sistem sedang tidak dapat diakses. Silakan coba beberapa saat lagi.'),
};
