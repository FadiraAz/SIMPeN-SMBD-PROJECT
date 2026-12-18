import type {
  ApiErrorDetail,
  Buyer,
  BuyerInput,
  Company,
  CompanyInput,
  Emergency,
  EmergencyInput,
  Employee,
  EmployeeInput,
  HasilInput,
  JenisDokumen,
  KontrakInput,
  Paket,
  PaketDetail,
  PaketInput,
  PaketQuery,
  Payroll,
  PayrollRules,
  PenawaranInput,
  SaleUpdateInput,
  TenderReport,
  AturanHarga,
  AuditLog,
  AuditLogQuery,
  CreateUserInput,
  HistoryQuery,
  LoginInput,
  LoginResult,
  Me,
  PageMeta,
  PriceHistory,
  PriceHistoryQuery,
  Product,
  ProductInput,
  ProductQuery,
  ReportQuery,
  Sale,
  SaleInput,
  SaleListItem,
  SalesReport,
  StatusAktif,
  SuppliesReport,
  Supply,
  SupplyInput,
  SupplyListItem,
  UpdateAccountInput,
  UpdateUserInput,
  User,
  UserQuery,
} from '../types';
import { readToken } from './session';

// ---------------------------------------------------------------------------
// Konfigurasi base URL. Sumbernya file .env (VITE_API_BASE_URL).
// ---------------------------------------------------------------------------
const fallbackBaseUrl = 'http://localhost:3000/api/v1';
const envBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (envBaseUrl || fallbackBaseUrl).replace(/\/+$/, '');

// ---------------------------------------------------------------------------
// Error yang dilempar ke UI. status = 0 berarti jaringan / server tidak terjangkau.
// code = error_code dari backend (mis. ERR-VAL-03), kosong bila tidak ada.
// ---------------------------------------------------------------------------
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];

  constructor(message: string, status: number, code = '', details: ApiErrorDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiResponse<T> {
  data: T;
  meta: PageMeta | null;
  message: string;
}

interface RequestOptions extends RequestInit {
  /** false = jangan kirim token. Dipakai untuk login. */
  auth?: boolean;
}

// Dipasang oleh AuthProvider. Dipanggil saat backend menjawab 401 untuk request
// yang sudah membawa token (ERR-AUTH-01/04: token kedaluwarsa atau tidak valid).
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isErrorDetail(value: unknown): value is ApiErrorDetail {
  return isRecord(value) && typeof value.field === 'string' && typeof value.message === 'string';
}

function isPageMeta(value: unknown): value is PageMeta {
  return (
    isRecord(value) &&
    typeof value.current_page === 'number' &&
    typeof value.per_page === 'number' &&
    typeof value.total === 'number' &&
    typeof value.last_page === 'number'
  );
}

const statusFallbackMessages: Partial<Record<number, string>> = {
  401: 'Silakan masuk terlebih dahulu untuk membuka halaman ini.',
  403: 'Anda tidak memiliki izin untuk mengakses ini.',
  404: 'Data tidak ditemukan.',
  405: 'Data tidak dapat dihapus.',
  409: 'Data yang sama sudah ada.',
  422: 'Data yang diisi belum sesuai. Periksa kembali isian Anda.',
  500: 'Data gagal disimpan. Silakan coba lagi.',
  503: 'Sistem sedang tidak dapat diakses. Silakan coba beberapa saat lagi.',
};

/**
 * Pembungkus fetch() untuk seluruh komunikasi HTTP aplikasi.
 *
 * - Menambahkan header `Authorization: Bearer <token>` bila ada token tersimpan.
 * - Membaca envelope backend { status, data, meta?, message, errors, error_code? }.
 * - Melempar ApiError bila status bukan 2xx, dengan error_code dan error per field.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { auth = true, headers: rawHeaders, ...init } = options;
  const headers = new Headers(rawHeaders);

  headers.set('Accept', 'application/json');

  // FormData (upload file): biarkan browser mengisi Content-Type multipart beserta boundary.
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = auth ? readToken() : null;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers, cache: 'no-store' });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke sistem. Periksa koneksi internet Anda lalu coba lagi.', 0);
  }

  const rawBody = await response.text();
  let payload: unknown = null;

  if (rawBody) {
    try {
      payload = JSON.parse(rawBody);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const failure = isRecord(payload) ? payload : {};
    const message =
      typeof failure.message === 'string'
        ? failure.message
        : (statusFallbackMessages[response.status] ?? 'Terjadi gangguan pada sistem. Silakan coba lagi.');
    const code = typeof failure.error_code === 'string' ? failure.error_code : '';
    const details = Array.isArray(failure.errors) ? failure.errors.filter(isErrorDetail) : [];

    if (response.status === 401 && token) {
      unauthorizedHandler?.();
    }

    throw new ApiError(message, response.status, code, details);
  }

  if (!isRecord(payload) || !('data' in payload)) {
    throw new ApiError('Terjadi gangguan pada sistem. Silakan coba lagi.', response.status);
  }

  return {
    data: payload.data as T,
    meta: isPageMeta(payload.meta) ? payload.meta : null,
    message: typeof payload.message === 'string' ? payload.message : 'OK',
  };
}

/** Mengubah objek parameter menjadi query string. Nilai kosong/undefined dilewati. */
export function toQueryString(params: object): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params) as [string, unknown][]) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }

  const text = search.toString();
  return text ? `?${text}` : '';
}

const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

// ---------------------------------------------------------------------------
// Auth & akun sendiri
// ---------------------------------------------------------------------------
export const login = (input: LoginInput) =>
  apiFetch<LoginResult>('/auth/login', { ...jsonBody('POST', input), auth: false });

export const logout = () => apiFetch<null>('/auth/logout', { method: 'POST' });

export const getMe = () => apiFetch<Me>('/auth/me');

export const getAccount = () => apiFetch<User>('/account');

export const updateAccount = (input: UpdateAccountInput) =>
  apiFetch<User>('/account', jsonBody('PATCH', input));

// ---------------------------------------------------------------------------
// Pengguna (SUPERADMIN & ADMIN)
// ---------------------------------------------------------------------------
export const listUsers = (query: UserQuery = {}) => apiFetch<User[]>(`/users${toQueryString(query)}`);

export const createUser = (input: CreateUserInput) => apiFetch<User>('/users', jsonBody('POST', input));

export const updateUser = (id: string, input: UpdateUserInput) =>
  apiFetch<User>(`/users/${id}`, jsonBody('PATCH', input));

export const setUserStatus = (id: string, status: StatusAktif) =>
  apiFetch<User>(`/users/${id}/status`, jsonBody('PATCH', { status }));

// ---------------------------------------------------------------------------
// Produk & histori harga
// ---------------------------------------------------------------------------
export const listProducts = (query: ProductQuery = {}) =>
  apiFetch<Product[]>(`/products${toQueryString(query)}`);

/** Semua produk (mengikuti seluruh halaman). Dipakai untuk dropdown. */
export async function listAllProducts(query: Omit<ProductQuery, 'page' | 'per_page'> = {}): Promise<Product[]> {
  const all: Product[] = [];
  let page = 1;
  let lastPage: number;

  do {
    const response = await listProducts({ ...query, page, per_page: 100 });
    all.push(...response.data);
    lastPage = response.meta?.last_page ?? 1;
    page += 1;
  } while (page <= lastPage);

  return all;
}

export const listCategories = () => apiFetch<string[]>('/products/categories');

export const getProduct = (id: string) => apiFetch<Product>(`/products/${id}`);

export const createProduct = (input: ProductInput) =>
  apiFetch<Product>('/products', jsonBody('POST', input));

export const updateProduct = (id: string, input: Partial<Omit<ProductInput, 'status'>>) =>
  apiFetch<Product>(`/products/${id}`, jsonBody('PATCH', input));

export const setProductStatus = (id: string, status: StatusAktif) =>
  apiFetch<Pick<Product, 'produk_id' | 'status' | 'updated_at'>>(
    `/products/${id}/status`,
    jsonBody('PATCH', { status }),
  );

export const getPricingRules = () => apiFetch<AturanHarga>('/products/pricing');

export const listPriceHistories = (query: PriceHistoryQuery = {}) =>
  apiFetch<PriceHistory[]>(`/price-histories${toQueryString(query)}`);

// ---------------------------------------------------------------------------
// Transaksi penjualan
// ---------------------------------------------------------------------------
export const listSales = (query: HistoryQuery = {}) =>
  apiFetch<SaleListItem[]>(`/sales${toQueryString(query)}`);

export const getSale = (id: string) => apiFetch<Sale>(`/sales/${id}`);

export const createSale = (input: SaleInput) => apiFetch<Sale>('/sales', jsonBody('POST', input));

export const updateSale = (id: string, input: SaleUpdateInput) =>
  apiFetch<Sale>(`/sales/${id}`, jsonBody('PATCH', input));

// ---------------------------------------------------------------------------
// Supply
// ---------------------------------------------------------------------------
export const listSupplies = (query: HistoryQuery = {}) =>
  apiFetch<SupplyListItem[]>(`/supplies${toQueryString(query)}`);

export const getSupply = (id: string) => apiFetch<Supply>(`/supplies/${id}`);

export const createSupply = (input: SupplyInput) => apiFetch<Supply>('/supplies', jsonBody('POST', input));

export const updateSupply = (id: string, input: Partial<SupplyInput>) =>
  apiFetch<Supply>(`/supplies/${id}`, jsonBody('PATCH', input));

// ---------------------------------------------------------------------------
// Laporan
// ---------------------------------------------------------------------------
export const getSalesReport = (query: ReportQuery) =>
  apiFetch<SalesReport>(`/reports/sales${toQueryString(query)}`);

export const getSuppliesReport = (query: ReportQuery) =>
  apiFetch<SuppliesReport>(`/reports/supplies${toQueryString(query)}`);

// ---------------------------------------------------------------------------
// Audit log (hanya SUPERADMIN, read-only)
// ---------------------------------------------------------------------------
export const listAuditLogs = (query: AuditLogQuery = {}) =>
  apiFetch<AuditLog[]>(`/audit-logs${toQueryString(query)}`);

// ---------------------------------------------------------------------------
// Nota (bukti) transaksi & supply: JPG, PNG, atau PDF, maksimal 2 MB
// ---------------------------------------------------------------------------
export type NotaJenis = 'sales' | 'supplies';

export const NOTA_MAX_BYTES = 2 * 1024 * 1024;
export const NOTA_ACCEPT = 'image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf';

/**
 * Unggah nota, atau unggah ulang nota yang DITOLAK. Unggahan Kasir menunggu pemeriksaan
 * Superadmin; unggahan Superadmin langsung diterima.
 */
export function uploadNota<T>(jenis: NotaJenis, id: string, file: File) {
  const body = new FormData();
  body.append('nota', file);
  return apiFetch<T>(`/${jenis}/${id}/nota`, { method: 'PUT', body });
}

/** Superadmin menerima / menolak nota. Catatan wajib bila ditolak. */
export function verifikasiNota<T>(jenis: NotaJenis, id: string, input: { status: 'DITERIMA' | 'DITOLAK'; catatan?: string }) {
  return apiFetch<T>(`/${jenis}/${id}/nota/verifikasi`, jsonBody('PATCH', input));
}

/** Ambil file nota (butuh token, jadi tidak bisa memakai <a href> biasa) lalu buka di tab baru. */
export async function openNota(jenis: NotaJenis, id: string): Promise<void> {
  const token = readToken();
  // Tab dibuka lebih dulu (masih dalam klik pengguna) agar tidak diblokir popup blocker.
  const tab = window.open('', '_blank');
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/${jenis}/${id}/nota`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
    });
  } catch {
    tab?.close();
    throw new ApiError('Tidak dapat terhubung ke sistem. Periksa koneksi internet Anda lalu coba lagi.', 0);
  }
  if (!response.ok) {
    tab?.close();
    let message = statusFallbackMessages[response.status] ?? 'Nota tidak dapat dibuka.';
    try {
      const body = (await response.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // bukan JSON
    }
    if (response.status === 401 && token) unauthorizedHandler?.();
    throw new ApiError(message, response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  if (tab) tab.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---------------------------------------------------------------------------
// Pengadaan: instansi pembeli, status darurat, paket, penawaran, hasil, kontrak, dokumen
// ---------------------------------------------------------------------------
export const listBuyers = (query: { q?: string; semua?: boolean } = {}) =>
  apiFetch<Buyer[]>(`/buyers${toQueryString(query)}`);
export const createBuyer = (input: BuyerInput) => apiFetch<Buyer>('/buyers', jsonBody('POST', input));

export const listEmergencies = () => apiFetch<Emergency[]>('/emergencies');
export const createEmergency = (input: EmergencyInput) =>
  apiFetch<Emergency>('/emergencies', jsonBody('POST', input));

export const listPackages = (query: PaketQuery = {}) => apiFetch<Paket[]>(`/packages${toQueryString(query)}`);
export const getPackage = (id: string) => apiFetch<PaketDetail>(`/packages/${id}`);
export const createPackage = (input: PaketInput) => apiFetch<PaketDetail>('/packages', jsonBody('POST', input));
export const updatePackage = (id: string, input: Partial<PaketInput>) =>
  apiFetch<PaketDetail>(`/packages/${id}`, jsonBody('PATCH', input));

export const createBid = (id: string, input: PenawaranInput) =>
  apiFetch<PaketDetail>(`/packages/${id}/bids`, jsonBody('POST', input));
export const recordBidResult = (id: string, bidId: string, input: HasilInput) =>
  apiFetch<PaketDetail>(`/packages/${id}/bids/${bidId}/result`, jsonBody('POST', input));
/** Koreksi hasil: hanya Superadmin, selama paket belum berkontrak. */
export const correctBidResult = (id: string, bidId: string, input: HasilInput) =>
  apiFetch<PaketDetail>(`/packages/${id}/bids/${bidId}/result`, jsonBody('PATCH', input));
export const createContract = (id: string, input: KontrakInput) =>
  apiFetch<PaketDetail>(`/packages/${id}/contract`, jsonBody('POST', input));

export const DOKUMEN_MAX_BYTES = 5 * 1024 * 1024;

export function uploadDokumen(
  id: string,
  file: File,
  input: { jenis: JenisDokumen; keterangan?: string; penawaran_id?: string },
) {
  const body = new FormData();
  body.append('jenis', input.jenis);
  if (input.keterangan) body.append('keterangan', input.keterangan);
  if (input.penawaran_id) body.append('penawaran_id', input.penawaran_id);
  body.append('dokumen', file);
  return apiFetch<PaketDetail>(`/packages/${id}/documents`, { method: 'POST', body });
}

export const reviewDokumen = (id: string, docId: string, input: { status: 'DITERIMA' | 'DITOLAK'; catatan?: string }) =>
  apiFetch<PaketDetail>(`/packages/${id}/documents/${docId}/review`, jsonBody('PATCH', input));

/** Buka berkas dokumen di tab baru (butuh token, jadi tidak bisa memakai <a href> biasa). */
export async function openDokumen(id: string, docId: string): Promise<void> {
  const token = readToken();
  const tab = window.open('', '_blank');
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/packages/${id}/documents/${docId}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
    });
  } catch {
    tab?.close();
    throw new ApiError('Tidak dapat terhubung ke sistem. Periksa koneksi internet Anda lalu coba lagi.', 0);
  }
  if (!response.ok) {
    tab?.close();
    let message = statusFallbackMessages[response.status] ?? 'Dokumen tidak dapat dibuka.';
    try {
      const body = (await response.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // bukan JSON
    }
    if (response.status === 401 && token) unauthorizedHandler?.();
    throw new ApiError(message, response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  if (tab) tab.location.href = url;
  else window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const getTenderReport = (query: ReportQuery) =>
  apiFetch<TenderReport>(`/reports/tenders${toQueryString(query)}`);

// ---------------------------------------------------------------------------
// Perusahaan, pegawai, penggajian (hanya SUPERADMIN)
// ---------------------------------------------------------------------------
export const getCompany = () => apiFetch<Company>('/company');
export const updateCompany = (input: CompanyInput) => apiFetch<Company>('/company', jsonBody('PUT', input));

export const listEmployees = () => apiFetch<Employee[]>('/employees');
export const createEmployee = (input: EmployeeInput) => apiFetch<Employee>('/employees', jsonBody('POST', input));
export const updateEmployee = (id: string, input: Partial<EmployeeInput> & { status?: 'AKTIF' | 'NONAKTIF' }) =>
  apiFetch<Employee>(`/employees/${id}`, jsonBody('PATCH', input));

export const listPayroll = (query: { periode: string }) => apiFetch<Payroll>(`/payrolls${toQueryString(query)}`);
export const getPayrollRules = () => apiFetch<PayrollRules>('/payrolls/rules');
export const generatePayroll = (periode: string) =>
  apiFetch<Payroll>('/payrolls/generate', jsonBody('POST', { periode }));
