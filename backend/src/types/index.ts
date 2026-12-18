export const PERAN = ['SUPERADMIN', 'ADMIN', 'KASIR'] as const;
export type Peran = (typeof PERAN)[number];

/** Baris tabel dbo.users. */
export interface UserRow {
  user_id: string;
  nama_lengkap: string;
  email: string;
  password_hash: string;
  peran: Peran;
  is_active: boolean;
  last_login_at: Date | null;
  created_at: Date;
}

/** Identitas pengguna yang sedang login (disimpan di res.locals.user). */
export interface AuthUser {
  user_id: string;
  nama_lengkap: string;
  email: string;
  peran: Peran;
}

export const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGOUT',
  'ACCESS_DENIED',
  'ACCOUNT_UPDATED',
  'PASSWORD_CHANGED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_STATUS_CHANGED',
  'SALE_CREATED',
  'SALE_UPDATED',
  'SALE_NOTA_UPLOADED',
  'SALE_NOTA_VERIFIED',
  'SUPPLY_CREATED',
  'SUPPLY_UPDATED',
  'SUPPLY_NOTA_UPLOADED',
  'SUPPLY_NOTA_VERIFIED',
  'PRODUCT_CREATED',
  'PRODUCT_UPDATED',
  'PRODUCT_STATUS_CHANGED',
  'BUYER_CREATED',
  'BUYER_UPDATED',
  'EMERGENCY_CREATED',
  'PACKAGE_CREATED',
  'PACKAGE_UPDATED',
  'BID_CREATED',
  'BID_RESULT',
  'CONTRACT_CREATED',
  'DOCUMENT_UPLOADED',
  'DOCUMENT_REVIEWED',
  'COMPANY_UPDATED',
  'EMPLOYEE_CREATED',
  'EMPLOYEE_UPDATED',
  'PAYROLL_GENERATED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface FieldError {
  field: string;
  message: string;
}

export interface PageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

/** Konteks request yang dipakai service untuk audit log. */
export interface RequestContext {
  ip: string;
  endpoint: string;
}
