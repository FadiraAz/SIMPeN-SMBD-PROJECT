// Bentuk data mengikuti respons backend SIMPeN (lihat Swagger: http://localhost:3000/docs).

export type Peran = 'SUPERADMIN' | 'ADMIN' | 'KASIR';
export type StatusAktif = 'AKTIF' | 'NONAKTIF';
export type Kedudukan = 'PERORANGAN' | 'KELOMPOK';
export type JalurPengadaan = 'LANGSUNG' | 'TIDAK_LANGSUNG';
export type Kondisi = 'NORMAL' | 'KHUSUS';
export type Metode = 'E_PURCHASING' | 'PENGADAAN_LANGSUNG' | 'PENUNJUKAN_LANGSUNG' | 'TENDER';
export type MetodeLangsung = Exclude<Metode, 'TENDER'>;
export type Saluran = 'SIPLAH' | 'E_KATALOG' | 'SPSE' | 'TATAP_MUKA';
export type JenisKontrak = 'KUITANSI' | 'SPK' | 'SURAT_PERJANJIAN';
export type StatusPenawaran = 'DIAJUKAN' | 'MENANG' | 'KALAH' | 'GUGUR' | 'DITUNJUK';
export type StatusPaket = 'PERSIAPAN' | StatusPenawaran | 'BERKONTRAK';
export type JenisInstansi =
  | 'SEKOLAH'
  | 'KEMENTERIAN_LEMBAGA'
  | 'PEMERINTAH_DAERAH'
  | 'BUMN_BUMD'
  | 'PEMERINTAH_DESA'
  | 'SWASTA'
  | 'PERORANGAN'
  | 'LAINNYA';
export type JenisBencana = 'BENCANA_ALAM' | 'BENCANA_NON_ALAM' | 'BENCANA_SOSIAL' | 'LAINNYA';
export type JenisDokumen =
  | 'PENAWARAN_ADMINISTRASI'
  | 'PENAWARAN_TEKNIS'
  | 'PENAWARAN_HARGA'
  | 'BUKTI_HASIL'
  | 'KONTRAK'
  | 'LAINNYA';
export type JenisPengadaan = 'BARANG' | 'KONSTRUKSI' | 'KONSULTANSI' | 'JASA_LAINNYA';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface PageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

// ------------------------------------------------------------------- auth
export interface AuthUser {
  user_id: string;
  nama_lengkap: string;
  email: string;
  peran: Peran;
}

export interface Me extends AuthUser {
  menu: string[];
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  token: string;
  token_type: 'Bearer';
  expires_in: number;
  user: AuthUser;
  menu: string[];
}

export interface UpdateAccountInput {
  nama_lengkap?: string;
  email?: string;
  password_lama?: string;
  password_baru?: string;
  konfirmasi_password?: string;
}

// ------------------------------------------------------------------ users
export interface User {
  user_id: string;
  nama_lengkap: string;
  email: string;
  peran: Peran;
  status: StatusAktif;
  last_login_at: string | null;
  created_at: string;
}

export interface UserQuery {
  q?: string;
  peran?: Peran | '';
  status?: StatusAktif | '';
  page?: number;
  per_page?: number;
}

export interface CreateUserInput {
  nama_lengkap: string;
  email: string;
  password: string;
  peran: Peran;
}

export interface UpdateUserInput {
  nama_lengkap?: string;
  email?: string;
  peran?: Peran;
  password_baru?: string;
}

// ----------------------------------------------------------------- produk
export interface RincianHarga {
  harga_modal: number;
  biaya_operasional: number;
  untung: number;
  harga_sebelum_ppn: number;
  ppn: number;
  harga_jual: number;
}

export interface AturanHarga {
  persen_operasional: number;
  persen_untung: number;
  persen_ppn: number;
}

export interface Product {
  produk_id: string;
  nama_produk: string;
  kategori: string;
  satuan: string;
  jenis_pengadaan: JenisPengadaan;
  /** Harga masuk (harga beli dari supplier). null = data lama yang belum diisi. */
  harga_modal: number | null;
  /** Harga jual = harga masuk + operasional + untung + PPN (dihitung backend). */
  harga_jual: number;
  rincian_harga: RincianHarga | null;
  status: StatusAktif;
  created_at: string;
  updated_at: string;
}

export interface ProductQuery {
  q?: string;
  kategori?: string;
  jenis_pengadaan?: JenisPengadaan | '';
  status?: StatusAktif | '';
  page?: number;
  per_page?: number;
}

export interface ProductInput {
  nama_produk: string;
  kategori: string;
  satuan: string;
  jenis_pengadaan: JenisPengadaan;
  /** Harga jual tidak dikirim: dihitung backend dari harga masuk. */
  harga_modal: number;
  status: StatusAktif;
}

export interface PriceHistory {
  riwayat_id: string;
  produk_id: string;
  nama_produk: string;
  harga_lama: number | null;
  harga_baru: number;
  harga_modal_lama: number | null;
  harga_modal_baru: number | null;
  waktu_perubahan: string;
  diubah_oleh: string;
}

export interface PriceHistoryQuery {
  produk_id?: string;
  tanggal_awal?: string;
  tanggal_akhir?: string;
  page?: number;
  per_page?: number;
}

// ------------------------------------------------------ transaksi & supply
export interface SaleItem {
  detail_id: string;
  produk_id: string;
  nama_produk: string;
  satuan: string;
  jumlah: number;
  harga_satuan: number;
  subtotal: number;
}

/** Info paket pengadaan yang melekat pada setiap penjualan. */
export interface PaketInfo {
  paket_id: string;
  no_paket: string;
  nama_paket: string;
  metode: Metode;
  kondisi: Kondisi;
  jalur_pengadaan: JalurPengadaan;
}

export interface Sale extends PaketInfo {
  /** true = paket dibuat otomatis bersama penjualan ini. */
  paket_otomatis: boolean;
  /** Peringatan (hanya pada respons simpan baru): kombinasi janggal, tidak menolak penyimpanan. */
  peringatan?: string[];
  transaksi_id: string;
  no_transaksi: string;
  tanggal: string;
  nama_konsumen: string;
  kedudukan_konsumen: Kedudukan;
  items: SaleItem[];
  total_harga: number;
  waktu_pencatatan: string;
  dicatat_oleh: string;
  pencatat: string;
  nota_tipe: NotaTipe | null;
  /** null = belum ada nota. */
  nota_status: NotaStatus | null;
  /** Catatan Superadmin saat memeriksa (wajib bila ditolak). */
  nota_catatan: string | null;
  nota_pemeriksa: string | null;
  nota_diperiksa_pada: string | null;
}

export type NotaTipe = 'image/jpeg' | 'image/png' | 'application/pdf';
export type NotaStatus = 'MENUNGGU' | 'DITERIMA' | 'DITOLAK';
/** Filter Riwayat: BELUM = belum ada nota. */
export type NotaStatusFilter = NotaStatus | 'BELUM';

export interface SaleListItem extends PaketInfo {
  transaksi_id: string;
  no_transaksi: string;
  tanggal: string;
  nama_konsumen: string;
  kedudukan_konsumen: Kedudukan;
  total_harga: number;
  daftar_produk: string;
  waktu_pencatatan: string;
  pencatat: string;
  nota_status: NotaStatus | null;
}

/** Paket otomatis: dibuat server bersama penjualan (hanya metode langsung). */
export interface AutoPackageInput {
  instansi_id: string;
  kondisi: Kondisi;
  darurat_id?: string | null;
  metode: MetodeLangsung;
  saluran: Saluran;
  no_dokumen?: string;
  jenis_dokumen: JenisKontrak;
  no_kontrak?: string;
  jenis_pengadaan: JenisPengadaan;
}

/** No. transaksi tidak dikirim: dibuat otomatis oleh backend. Isi tepat satu: paket_id atau paket_baru. */
export interface SaleInput {
  tanggal: string;
  paket_id?: string;
  paket_baru?: AutoPackageInput;
  items: { detail_id?: string; produk_id: string; jumlah: number }[];
}

/** Koreksi hanya tanggal dan item. */
export interface SaleUpdateInput {
  tanggal?: string;
  items?: { detail_id?: string; produk_id: string; jumlah: number }[];
}

export interface SupplyItem {
  detail_id: string;
  produk_id: string;
  nama_produk: string;
  satuan: string;
  jumlah: number;
  harga_beli_satuan: number;
  subtotal: number;
}

export interface Supply {
  supply_id: string;
  no_supply: string;
  tanggal: string;
  nama_supplier: string;
  items: SupplyItem[];
  total_harga: number;
  waktu_pencatatan: string;
  dicatat_oleh: string;
  pencatat: string;
  nota_tipe: NotaTipe | null;
  /** null = belum ada nota. */
  nota_status: NotaStatus | null;
  /** Catatan Superadmin saat memeriksa (wajib bila ditolak). */
  nota_catatan: string | null;
  nota_pemeriksa: string | null;
  nota_diperiksa_pada: string | null;
}

export interface SupplyListItem {
  supply_id: string;
  no_supply: string;
  tanggal: string;
  nama_supplier: string;
  total_harga: number;
  daftar_produk: string;
  waktu_pencatatan: string;
  pencatat: string;
  nota_status: NotaStatus | null;
}

/** No. supply tidak dikirim: dibuat otomatis oleh backend. */
export interface SupplyInput {
  tanggal: string;
  nama_supplier: string;
  /** Harga beli tidak dikirim: diambil dari harga masuk produk. */
  items: { detail_id?: string; produk_id: string; jumlah: number }[];
}

export interface HistoryQuery {
  q?: string;
  tanggal_awal?: string;
  tanggal_akhir?: string;
  nota_status?: NotaStatusFilter;
  /** Hanya untuk penjualan. */
  metode?: Metode;
  kondisi?: Kondisi;
  paket_id?: string;
  page?: number;
  per_page?: number;
}

// ---------------------------------------------------------------- laporan
export interface ReportQuery {
  tanggal_awal: string;
  tanggal_akhir: string;
}

export interface SalesReport {
  tanggal_awal: string;
  tanggal_akhir: string;
  total_transaksi: number;
  total_nilai: number;
  items: { tanggal: string; jumlah_transaksi: number; total_nilai: number }[];
  per_metode: { metode: Metode; jumlah_transaksi: number; total_nilai: number }[];
  rincian: {
    no_paket: string;
    metode: Metode;
    kondisi: Kondisi;
    transaksi_id: string;
    no_transaksi: string;
    tanggal: string;
    nama_konsumen: string;
    kedudukan_konsumen: Kedudukan;
    total_harga: number;
  }[];
}

export interface SuppliesReport {
  tanggal_awal: string;
  tanggal_akhir: string;
  total_supply: number;
  total_nilai: number;
  items: { tanggal: string; jumlah_supply: number; total_nilai: number }[];
  rincian: {
    supply_id: string;
    no_supply: string;
    tanggal: string;
    nama_supplier: string;
    total_harga: number;
  }[];
}

// -------------------------------------------------------------- audit log
export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'ACCESS_DENIED'
  | 'ACCOUNT_UPDATED'
  | 'PASSWORD_CHANGED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_STATUS_CHANGED'
  | 'SALE_CREATED'
  | 'SALE_UPDATED'
  | 'SALE_NOTA_UPLOADED'
  | 'SALE_NOTA_VERIFIED'
  | 'SUPPLY_CREATED'
  | 'SUPPLY_UPDATED'
  | 'SUPPLY_NOTA_UPLOADED'
  | 'SUPPLY_NOTA_VERIFIED'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'PRODUCT_STATUS_CHANGED'
  | 'BUYER_CREATED'
  | 'BUYER_UPDATED'
  | 'EMERGENCY_CREATED'
  | 'PACKAGE_CREATED'
  | 'PACKAGE_UPDATED'
  | 'BID_CREATED'
  | 'BID_RESULT'
  | 'CONTRACT_CREATED'
  | 'DOCUMENT_UPLOADED'
  | 'DOCUMENT_REVIEWED'
  | 'COMPANY_UPDATED'
  | 'EMPLOYEE_CREATED'
  | 'EMPLOYEE_UPDATED'
  | 'PAYROLL_GENERATED';

export interface AuditLog {
  log_id: string;
  waktu: string;
  user_id: string | null;
  email: string;
  action_type: AuditAction;
  endpoint: string | null;
  ip_address: string;
  /** Ringkasan, mis. "TRX-20261210-0001 · diubah: tanggal". null untuk catatan lama. */
  keterangan: string | null;
  /** Data terkait (transaksi, supply, produk). */
  tautan: { jenis: 'penjualan' | 'supply' | 'produk' | 'paket'; id: string } | null;
}

export interface AuditLogQuery {
  q?: string;
  action_type?: AuditAction | '';
  tanggal_awal?: string;
  tanggal_akhir?: string;
  page?: number;
  per_page?: number;
}

// -------------------------------------------------------------- pengadaan
export interface Buyer {
  instansi_id: string;
  nama: string;
  jenis: JenisInstansi;
  alamat: string | null;
  kontak: string | null;
  status: StatusAktif;
}

export interface BuyerInput {
  nama: string;
  jenis: JenisInstansi;
  alamat?: string;
  kontak?: string;
}

export interface Emergency {
  darurat_id: string;
  jenis_bencana: JenisBencana;
  nama_kejadian: string;
  no_sk: string;
  tanggal_sk: string;
  penetap: 'PUSAT' | 'DAERAH';
  wilayah: string;
  berlaku_dari: string;
  berlaku_sampai: string | null;
}

export interface EmergencyInput {
  jenis_bencana: JenisBencana;
  nama_kejadian: string;
  no_sk: string;
  tanggal_sk: string;
  penetap: 'PUSAT' | 'DAERAH';
  wilayah: string;
  berlaku_dari: string;
  berlaku_sampai?: string;
}

export interface Paket {
  paket_id: string;
  no_paket: string;
  nama_paket: string;
  instansi_id: string;
  nama_instansi: string;
  jenis_instansi: JenisInstansi;
  jenis_pengadaan: JenisPengadaan;
  kondisi: Kondisi;
  darurat_id: string | null;
  nama_darurat: string | null;
  no_sk_darurat: string | null;
  metode: Metode;
  jalur: JalurPengadaan;
  saluran: Saluran;
  no_dokumen: string | null;
  hps: number | null;
  tanggal_paket: string;
  batas_penawaran: string | null;
  catatan: string | null;
  paket_otomatis: boolean;
  status_paket: StatusPaket;
  nilai_penawaran: number | null;
  nilai_kontrak: number | null;
  tanggal_kontrak: string | null;
  terjual: number;
  sisa_kontrak: number | null;
  jumlah_transaksi: number;
  created_at: string;
}

export interface Penawaran {
  penawaran_id: string;
  no_penawaran: string | null;
  tanggal_penawaran: string;
  nilai_penawaran: number;
  status: StatusPenawaran;
  alasan: string | null;
  tanggal_hasil: string | null;
  no_sppbj: string | null;
  tanggal_sppbj: string | null;
  pencatat: string;
}

export interface Kontrak {
  kontrak_id: string;
  penawaran_id: string;
  jenis_dokumen: JenisKontrak;
  no_kontrak: string | null;
  tanggal_kontrak: string;
  nilai_kontrak: number;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
}

export interface DokumenPengadaan {
  dokumen_id: string;
  penawaran_id: string | null;
  jenis: JenisDokumen;
  keterangan: string | null;
  tipe: NotaTipe;
  status: NotaStatus;
  catatan: string | null;
  pemeriksa: string | null;
  diperiksa_pada: string | null;
  pengunggah: string;
  diunggah_pada: string;
}

export interface PaketDetail extends Paket {
  penawaran: Penawaran[];
  kontrak: Kontrak | null;
  dokumen: DokumenPengadaan[];
  transaksi: { transaksi_id: string; no_transaksi: string; tanggal: string; total_harga: number }[];
  peringatan: string[];
}

export interface PaketInput {
  nama_paket: string;
  instansi_id: string;
  jenis_pengadaan: JenisPengadaan;
  kondisi: Kondisi;
  darurat_id?: string | null;
  metode: Metode;
  saluran: Saluran;
  no_dokumen?: string;
  hps?: number;
  tanggal_paket: string;
  batas_penawaran?: string;
  catatan?: string;
}

export interface PaketQuery {
  q?: string;
  metode?: Metode | '';
  kondisi?: Kondisi | '';
  status?: StatusPaket | '';
  instansi_id?: string;
  siap_dijual?: boolean;
  tanggal_awal?: string;
  tanggal_akhir?: string;
  page?: number;
  per_page?: number;
}

export interface PenawaranInput {
  no_penawaran?: string;
  tanggal_penawaran: string;
  nilai_penawaran: number;
}

export interface HasilInput {
  status: Exclude<StatusPenawaran, 'DIAJUKAN'>;
  alasan?: string;
  tanggal_hasil: string;
  no_sppbj?: string;
  tanggal_sppbj?: string;
}

export interface KontrakInput {
  jenis_dokumen: JenisKontrak;
  no_kontrak?: string;
  tanggal_kontrak: string;
  nilai_kontrak: number;
  tanggal_mulai?: string;
  tanggal_selesai?: string;
}

export interface TenderReport {
  tanggal_awal: string;
  tanggal_akhir: string;
  total_diikuti: number;
  menang: number;
  kalah: number;
  gugur: number;
  diajukan: number;
  /** Persen (menang / (menang + kalah + gugur)); null bila belum ada hasil. */
  tingkat_menang: number | null;
  nilai_menang: number;
  per_metode: { metode: Metode; kondisi: Kondisi; jumlah_paket: number; nilai_kontrak: number }[];
  rincian: {
    penawaran_id: string;
    no_paket: string;
    nama_paket: string;
    nama_instansi: string;
    tanggal_penawaran: string;
    nilai_penawaran: number;
    hps: number | null;
    status: StatusPenawaran;
    alasan: string | null;
    tanggal_hasil: string | null;
  }[];
}

// ------------------------------------------------ perusahaan, pegawai, gaji
export type BentukUsaha = 'CV' | 'PT' | 'FIRMA' | 'UD' | 'LAINNYA';

export interface Company {
  perusahaan_id: string;
  nama: string;
  bentuk_usaha: BentukUsaha;
  nib: string | null;
  npwp: string | null;
  alamat: string | null;
  telepon: string | null;
  email: string | null;
  nama_direktur: string | null;
  kbli: string[];
  diubah_pada?: string;
  opsi_kbli: { kode: string; nama: string }[];
}

export interface CompanyInput {
  nama: string;
  bentuk_usaha: BentukUsaha;
  nib?: string;
  npwp?: string;
  alamat?: string;
  telepon?: string;
  email?: string;
  nama_direktur?: string;
  kbli: string[];
}

export interface Employee {
  pegawai_id: string;
  user_id: string | null;
  akun_email: string | null;
  nama: string;
  jabatan: string;
  tanggal_masuk: string;
  gaji_pokok: number;
  tunjangan: number;
  status_ptkp: 'TK/0';
  npwp: string | null;
  status: StatusAktif;
  bruto: number;
  perkiraan_pph21: number;
  perkiraan_gaji_bersih: number;
}

export interface EmployeeInput {
  nama: string;
  jabatan: string;
  tanggal_masuk: string;
  gaji_pokok: number;
  tunjangan: number;
  npwp?: string;
}

export interface Payroll {
  periode: string;
  items: {
    penggajian_id: string;
    pegawai_id: string;
    nama: string;
    jabatan: string;
    gaji_pokok: number;
    tunjangan: number;
    bruto: number;
    ptkp_tahunan: number;
    pph21: number;
    gaji_bersih: number;
    pencatat?: string;
  }[];
  ringkasan: { jumlah_pegawai: number; total_bruto: number; total_pph21: number; total_bersih: number };
  /** Hanya pada hasil "Hitung gaji". */
  baru?: number;
  dilewati?: number;
}

export interface PayrollRules {
  ptkp_tahunan: number;
  status_ptkp: string;
  lapisan: { lapis: number; batas_atas: number | null; tarif: number }[];
  dasar_hukum: string[];
  rumus: string;
  batasan: string[];
}

// --------------------------------------------------------------------- UI
export interface ToastData {
  type: 'success' | 'error';
  message: string;
}
