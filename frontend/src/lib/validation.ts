// Validasi form di sisi klien. Pesan disamakan dengan FSD Bagian 6 / backend (zod),
// supaya pengguna melihat teks yang sama dari mana pun error berasal.
// Backend tetap memvalidasi ulang setiap request.

export type FormErrors<K extends string = string> = Partial<Record<K, string>>;

export const required = (label: string) => `Kolom ${label} wajib diisi.`;
export const positive = (label: string) => `${label} harus berupa angka lebih dari 0.`;
export const MSG_PERIODE = 'Tanggal awal tidak boleh lebih dari tanggal akhir.';
export const MSG_PASSWORD_CONFIRM =
  'Kata sandi minimal 8 karakter berisi huruf dan angka, dan harus sama dengan konfirmasi.';
export const MSG_PASSWORD = 'Kata sandi minimal 8 karakter berisi huruf dan angka.';
export const MSG_EMAIL = 'Format email tidak valid. Contoh: nama@perusahaan.com';

export function checkText(value: string, label: string, max: number): string | undefined {
  const text = value.trim();
  if (!text) return required(label);
  if (text.length > max) return `${label} maksimal ${max} karakter.`;
  return undefined;
}

/** Angka dari input teks; '' atau bukan angka -> NaN. */
export function toNumber(value: string): number {
  if (value.trim() === '') return Number.NaN;
  return Number(value.replace(',', '.'));
}

export function checkPositive(value: string, label: string, integer = false): string | undefined {
  if (value.trim() === '') return required(label);
  const n = toNumber(value);
  if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isInteger(n))) return positive(label);
  return undefined;
}

export function checkPeriod(awal: string, akhir: string): string | undefined {
  if (awal && akhir && awal > akhir) return MSG_PERIODE;
  return undefined;
}

export function isStrongPassword(value: string): boolean {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

export function checkEmail(value: string): string | undefined {
  const base = checkText(value, 'Email', 100);
  if (base) return base;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())) return MSG_EMAIL;
  return undefined;
}

/** Hapus kunci yang nilainya undefined, supaya `Object.keys(errors).length` akurat. */
export function compact<T extends Record<string, string | undefined>>(errors: T): FormErrors<Extract<keyof T, string>> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v !== undefined)) as FormErrors<
    Extract<keyof T, string>
  >;
}
