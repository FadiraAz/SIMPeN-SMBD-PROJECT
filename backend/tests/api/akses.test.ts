import { hashSync } from 'bcryptjs';
import { promises as fs } from 'fs';
import path from 'path';
import request from 'supertest';
import { findUserById, tokenFor, USERS } from './helpers';

jest.mock('../../src/config/db', () => jest.requireActual('../fakeDb').fakeDb());
jest.mock('../../src/repositories/audit', () => ({ insertAudit: jest.fn(), list: jest.fn() }));
jest.mock('../../src/repositories/users', () => ({
  findById: jest.fn(),
  findUser: jest.fn(),
  touchLastLogin: jest.fn(),
}));
jest.mock('../../src/repositories/sales', () => ({
  findById: jest.fn(),
  setNotaPath: jest.fn(),
  setNotaVerifikasi: jest.fn(),
}));
jest.mock('../../src/repositories/supplies', () => ({ findById: jest.fn(), setNotaPath: jest.fn() }));
jest.mock('../../src/repositories/products', () => ({ findById: jest.fn(), update: jest.fn() }));

import app from '../../src/app';
import * as usersRepo from '../../src/repositories/users';
import * as salesRepo from '../../src/repositories/sales';
import * as auditRepo from '../../src/repositories/audit';
import * as suppliesRepo from '../../src/repositories/supplies';
import * as productsRepo from '../../src/repositories/products';
import { resetSemuaBatasLogin } from '../../src/middleware/loginLimiter';
import { MENU_BY_ROLE } from '../../src/config/roles';
import { AUDIT_ACTIONS } from '../../src/types';

const mUsers = usersRepo as jest.Mocked<typeof usersRepo>;
const mSales = salesRepo as jest.Mocked<typeof salesRepo>;
const mAudit = auditRepo as jest.Mocked<typeof auditRepo>;
const mSupplies = suppliesRepo as jest.Mocked<typeof suppliesRepo>;
const mProducts = productsRepo as jest.Mocked<typeof productsRepo>;
const PASSWORD = 'Kasir123';
const HASH = hashSync(PASSWORD, 4);
const SALE_ID = 'A4187BF5-3B36-5569-9443-095A423FACBC';

beforeEach(() => {
  resetSemuaBatasLogin();
  mUsers.findById.mockImplementation(findUserById);
  (mUsers.findUser as jest.Mock).mockImplementation(async (email: string) =>
    email === USERS.KASIR.email ? { ...USERS.KASIR, password_hash: HASH } : null,
  );
});

describe('Login', () => {
  it('positif: kredensial benar -> 200 + token + menu kasir tanpa rekap & pengguna', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: USERS.KASIR.email, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.menu).toContain('catat-transaksi');
    expect(res.body.data.menu).not.toContain('laporan-penjualan');
    expect(res.body.data.menu).not.toContain('manajemen-pengguna');
  });

  it('negatif: kata sandi salah -> 401 ERR-AUTH-02', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: USERS.KASIR.email, password: 'salah123' });
    expect(res.status).toBe(401);
    expect(res.body.error_code).toBe('ERR-AUTH-02');
  });

  it('negatif: gagal 5 kali -> percobaan ke-6 ditolak 429, walau kata sandi benar', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/v1/auth/login').send({ email: USERS.KASIR.email, password: 'salah123' });
    }
    const res = await request(app).post('/api/v1/auth/login').send({ email: USERS.KASIR.email, password: PASSWORD });
    expect(res.status).toBe(429);
    expect(res.body.error_code).toBe('ERR-AUTH-06');
  });

  it('negatif: tanpa token -> 401', async () => {
    const res = await request(app).get('/api/v1/products');
    expect(res.status).toBe(401);
  });
});

describe('Hak akses per peran (403)', () => {
  const PRODUK = '5113BBE5-C869-5987-B41C-C4C91F5FD89E';
  const kasus: [string, 'get' | 'post' | 'patch', string, keyof typeof USERS][] = [
    [
      'kasir tidak boleh membuka rekap penjualan',
      'get',
      '/api/v1/reports/sales?tanggal_awal=2026-01-01&tanggal_akhir=2026-01-31',
      'KASIR',
    ],
    [
      'kasir tidak boleh membuka rekap supply',
      'get',
      '/api/v1/reports/supplies?tanggal_awal=2026-01-01&tanggal_akhir=2026-01-31',
      'KASIR',
    ],
    ['kasir tidak boleh kelola pengguna', 'get', '/api/v1/users', 'KASIR'],
    ['admin tidak boleh mencatat penjualan', 'post', '/api/v1/sales', 'ADMIN'],
    ['admin tidak boleh mencatat supply', 'post', '/api/v1/supplies', 'ADMIN'],
    ['admin tidak boleh membuka riwayat penjualan', 'get', '/api/v1/sales', 'ADMIN'],
    ['admin tidak boleh tambah produk', 'post', '/api/v1/products', 'ADMIN'],
    ['admin tidak boleh ubah produk / harga masuk', 'patch', `/api/v1/products/${PRODUK}`, 'ADMIN'],
    ['admin tidak boleh nonaktifkan produk', 'patch', `/api/v1/products/${PRODUK}/status`, 'ADMIN'],
    ['admin tidak boleh membuka histori harga', 'get', '/api/v1/price-histories', 'ADMIN'],
    ['admin tidak boleh koreksi supply', 'patch', `/api/v1/supplies/${PRODUK}`, 'ADMIN'],
    ['admin tidak boleh membuka audit log', 'get', '/api/v1/audit-logs', 'ADMIN'],
    ['kasir tidak boleh membuka audit log', 'get', '/api/v1/audit-logs', 'KASIR'],
    [
      'admin tidak boleh membuka rekap',
      'get',
      '/api/v1/reports/sales?tanggal_awal=2026-01-01&tanggal_akhir=2026-01-31',
      'ADMIN',
    ],
  ];

  it.each(kasus)('negatif: %s', async (_judul, method, url, peran) => {
    const res = await request(app)[method](url).set('Authorization', tokenFor(peran)).send({});
    expect(res.status).toBe(403);
    expect(res.body.error_code).toBe('ERR-AUTH-03');
  });

  it('positif: superadmin lolos otorisasi rekap (lalu validasi tanggal 422)', async () => {
    const res = await request(app)
      .get('/api/v1/reports/sales?tanggal_awal=2026-02-01&tanggal_akhir=2026-01-01')
      .set('Authorization', tokenFor('SUPERADMIN'));
    expect(res.status).toBe(422);
    expect(res.body.error_code).toBe('ERR-VAL-05');
  });

  it('positif: kasir lolos otorisasi catat penjualan (lalu validasi 422)', async () => {
    const res = await request(app).post('/api/v1/sales').set('Authorization', tokenFor('KASIR')).send({});
    expect(res.status).toBe(422);
  });

  it('positif: kasir lolos otorisasi kelola produk (lalu validasi 422)', async () => {
    const res = await request(app).post('/api/v1/products').set('Authorization', tokenFor('KASIR')).send({});
    expect(res.status).toBe(422);
  });

  it('positif: admin lolos otorisasi kelola pengguna (lalu validasi 422)', async () => {
    const res = await request(app).post('/api/v1/users').set('Authorization', tokenFor('ADMIN')).send({});
    expect(res.status).toBe(422);
  });

  it('positif: hanya 3 peran dengan menu sesuai aturan', () => {
    expect(Object.keys(MENU_BY_ROLE).sort()).toEqual(['ADMIN', 'KASIR', 'SUPERADMIN']);
    expect(MENU_BY_ROLE.ADMIN).toEqual(['dashboard', 'produk', 'manajemen-pengguna', 'akun']);
    expect(MENU_BY_ROLE.KASIR).not.toEqual(expect.arrayContaining(['laporan-penjualan']));
    expect(MENU_BY_ROLE.KASIR).not.toContain('manajemen-pengguna');
    expect(MENU_BY_ROLE.SUPERADMIN).toEqual(expect.arrayContaining(MENU_BY_ROLE.KASIR));
  });
});

describe('Upload nota lewat API', () => {
  beforeEach(() => {
    mSales.findById.mockResolvedValue({
      header: {
        transaksi_id: SALE_ID,
        no_transaksi: 'TRX-20261205-0001',
        tanggal: new Date('2026-12-05T00:00:00'),
        nama_konsumen: 'SD 1',
        kedudukan_konsumen: 'KELOMPOK',
        paket_id: 'C0000000-0000-4000-8000-000000000001',
        no_paket: 'PKT-20261201-0001',
        nama_paket: 'Paket uji',
        metode: 'PENGADAAN_LANGSUNG' as const,
        kondisi: 'NORMAL' as const,
        jalur_pengadaan: 'LANGSUNG' as const,
        paket_otomatis: false,
        total_harga: 1000,
        waktu_pencatatan: new Date(),
        dicatat_oleh: USERS.KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: null,
        nota_status: null,
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [],
    });
  });

  it('negatif: file .txt ditolak 422 ERR-VAL-08', async () => {
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', Buffer.from('halo'), { filename: 'nota.txt', contentType: 'text/plain' });
    expect(res.status).toBe(422);
    expect(res.body.error_code).toBe('ERR-VAL-08');
  });

  it('negatif: teks yang menyamar sebagai PNG ditolak 422 ERR-VAL-08', async () => {
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', Buffer.from('bukan png'), { filename: 'nota.png', contentType: 'image/png' });
    expect(res.status).toBe(422);
    expect(res.body.error_code).toBe('ERR-VAL-08');
  });

  it('negatif: file lebih dari 2 MB ditolak 422 ERR-VAL-09', async () => {
    const besar = Buffer.alloc(2 * 1024 * 1024 + 10, 0);
    besar.write('%PDF-');
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', besar, { filename: 'nota.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(422);
    expect(res.body.error_code).toBe('ERR-VAL-09');
  });

  it('negatif: tanpa file ditolak 422', async () => {
    const res = await request(app).put(`/api/v1/sales/${SALE_ID}/nota`).set('Authorization', tokenFor('KASIR'));
    expect(res.status).toBe(422);
  });

  it('negatif: admin tidak boleh upload nota (403)', async () => {
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('ADMIN'))
      .attach('nota', Buffer.from('%PDF-1.4'), { filename: 'nota.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(403);
  });

  const denganNota = async (status: 'MENUNGGU' | 'DITERIMA' | 'DITOLAK' | null, isi?: Buffer): Promise<string> => {
    const rel = `nota/transaksi/lama-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`;
    if (isi) {
      const full = path.join(process.env.UPLOAD_DIR as string, rel);
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, isi);
    }
    const found = await mSales.findById(SALE_ID);
    mSales.findById.mockResolvedValue({
      ...found!,
      header: {
        ...found!.header,
        nota_path: rel,
        nota_status: status,
        nota_catatan: status === 'DITOLAK' ? 'Buram' : null,
      },
    });
    return rel;
  };
  const pdf = (isi: string) =>
    [Buffer.from(`%PDF-1.4 ${isi}`), { filename: 'nota.pdf', contentType: 'application/pdf' }] as const;

  it('negatif: nota MENUNGGU pemeriksaan belum bisa diganti (409)', async () => {
    await denganNota('MENUNGGU');
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', ...pdf('baru'));
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Nota sedang menunggu pemeriksaan Superadmin dan belum dapat diganti.');
    expect(mSales.setNotaPath).not.toHaveBeenCalled();
  });

  it('negatif: nota lama tanpa status (sebelum migrasi 06) dianggap MENUNGGU (409)', async () => {
    await denganNota(null);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .attach('nota', ...pdf('baru'));
    expect(res.status).toBe(409);
  });

  it('negatif: nota DITERIMA tidak bisa diganti (409)', async () => {
    await denganNota('DITERIMA');
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .attach('nota', ...pdf('baru'));
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Nota sudah diterima Superadmin dan tidak dapat diganti.');
  });

  it('negatif: unggah ulang nota DITOLAK dengan file yang sama persis ditolak 422', async () => {
    const [isi] = pdf('sama');
    await denganNota('DITOLAK', isi);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', isi, { filename: 'nota.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(422);
    expect(mSales.setNotaPath).not.toHaveBeenCalled();
  });

  it('positif: kasir unggah ulang nota DITOLAK -> MENUNGGU, nota lama tetap disimpan', async () => {
    const [isiLama] = pdf('lama');
    const rel = await denganNota('DITOLAK', isiLama);
    mSales.setNotaPath.mockResolvedValue(true);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', ...pdf('perbaikan'));
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Nota berhasil diunggah dan menunggu pemeriksaan Superadmin');
    expect(mSales.setNotaPath).toHaveBeenCalledWith(SALE_ID, {
      baru: expect.stringMatching(/^nota\/transaksi\/.*\.pdf$/),
      lama: rel,
      status: 'MENUNGGU',
      pemeriksa: null,
    });
    await expect(fs.readFile(path.join(process.env.UPLOAD_DIR as string, rel))).resolves.toEqual(isiLama);
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SALE_NOTA_UPLOADED',
        keterangan: `TRX-20261205-0001 · nota diunggah ulang (PDF) · menunggu pemeriksaan · nota ditolak: ${path.posix.basename(rel)}`,
      }),
    );
  });

  it('positif: nota yang diunggah superadmin langsung DITERIMA', async () => {
    mSales.setNotaPath.mockResolvedValue(true);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .attach('nota', ...pdf('owner'));
    expect(res.status).toBe(200);
    expect(mSales.setNotaPath).toHaveBeenCalledWith(
      SALE_ID,
      expect.objectContaining({ lama: null, status: 'DITERIMA', pemeriksa: USERS.SUPERADMIN.user_id }),
    );
  });

  it('negatif: nota sudah diganti pengguna lain ditolak 409 ERR-BIZ-04', async () => {
    await denganNota('DITOLAK');
    mSales.setNotaPath.mockResolvedValue(false);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', ...pdf('baru'));
    expect(res.status).toBe(409);
    expect(res.body.error_code).toBe('ERR-BIZ-04');
  });

  it('negatif: dua unggahan bersamaan, yang kalah ditolak 409 dan filenya dibuang', async () => {
    mSales.setNotaPath.mockResolvedValue(false);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', Buffer.from('%PDF-1.4 balapan'), { filename: 'nota.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(409);
    const relPath = mSales.setNotaPath.mock.calls[0][1].baru;
    await expect(fs.access(path.join(process.env.UPLOAD_DIR as string, relPath))).rejects.toThrow();
  });

  it('positif: PDF valid tersimpan', async () => {
    mSales.setNotaPath.mockResolvedValue(true);
    const res = await request(app)
      .put(`/api/v1/sales/${SALE_ID}/nota`)
      .set('Authorization', tokenFor('KASIR'))
      .attach('nota', Buffer.from('%PDF-1.4 isi'), { filename: 'nota.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(200);
    expect(mSales.setNotaPath).toHaveBeenCalledWith(SALE_ID, {
      baru: expect.stringMatching(/^nota\/transaksi\/.*\.pdf$/),
      lama: null,
      status: 'MENUNGGU',
      pemeriksa: null,
    });
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SALE_NOTA_UPLOADED',
        dataId: SALE_ID,
        keterangan: 'TRX-20261205-0001 · nota diunggah (PDF) · menunggu pemeriksaan',
      }),
    );
  });
});

describe('Pemeriksaan nota oleh superadmin', () => {
  const REL = 'nota/transaksi/cek.pdf';
  beforeEach(() => {
    mSales.findById.mockResolvedValue({
      header: {
        transaksi_id: SALE_ID,
        no_transaksi: 'TRX-20261205-0001',
        tanggal: new Date('2026-12-05T00:00:00'),
        nama_konsumen: 'SD 1',
        kedudukan_konsumen: 'KELOMPOK',
        paket_id: 'C0000000-0000-4000-8000-000000000001',
        no_paket: 'PKT-20261201-0001',
        nama_paket: 'Paket uji',
        metode: 'PENGADAAN_LANGSUNG' as const,
        kondisi: 'NORMAL' as const,
        jalur_pengadaan: 'LANGSUNG' as const,
        paket_otomatis: false,
        total_harga: 1000,
        waktu_pencatatan: new Date(),
        dicatat_oleh: USERS.KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: REL,
        nota_status: 'MENUNGGU',
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [],
    });
    (mSales as unknown as { setNotaVerifikasi: jest.Mock }).setNotaVerifikasi.mockResolvedValue(true);
  });
  const verif = () => (mSales as unknown as { setNotaVerifikasi: jest.Mock }).setNotaVerifikasi;
  const patch = (role: 'SUPERADMIN' | 'KASIR' | 'ADMIN', body: object) =>
    request(app).patch(`/api/v1/sales/${SALE_ID}/nota/verifikasi`).set('Authorization', tokenFor(role)).send(body);

  it('negatif: kasir tidak boleh memeriksa nota (403)', async () => {
    expect((await patch('KASIR', { status: 'DITERIMA' })).status).toBe(403);
    expect((await patch('ADMIN', { status: 'DITERIMA' })).status).toBe(403);
    expect(verif()).not.toHaveBeenCalled();
  });

  it('negatif: menolak tanpa catatan ditolak 422', async () => {
    const res = await patch('SUPERADMIN', { status: 'DITOLAK', catatan: '  ' });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('catatan');
  });

  it('positif: superadmin menolak nota dengan catatan, tercatat di audit log', async () => {
    const res = await patch('SUPERADMIN', { status: 'DITOLAK', catatan: 'Nominal tidak terbaca, foto ulang' });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Nota ditolak');
    expect(verif()).toHaveBeenCalledWith(SALE_ID, {
      rel: REL,
      status: 'DITOLAK',
      catatan: 'Nominal tidak terbaca, foto ulang',
      pemeriksa: USERS.SUPERADMIN.user_id,
    });
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SALE_NOTA_VERIFIED',
        keterangan: 'TRX-20261205-0001 · nota ditolak · catatan: Nominal tidak terbaca, foto ulang',
      }),
    );
  });

  it('positif: superadmin menerima nota tanpa catatan', async () => {
    const res = await patch('SUPERADMIN', { status: 'DITERIMA' });
    expect(res.status).toBe(200);
    expect(verif()).toHaveBeenCalledWith(SALE_ID, expect.objectContaining({ status: 'DITERIMA', catatan: null }));
  });

  it('negatif: nota yang sudah diperiksa tidak bisa diperiksa lagi (409)', async () => {
    const found = await mSales.findById(SALE_ID);
    mSales.findById.mockResolvedValue({ ...found!, header: { ...found!.header, nota_status: 'DITERIMA' } });
    const res = await patch('SUPERADMIN', { status: 'DITOLAK', catatan: 'Salah klik terima' });
    expect(res.status).toBe(409);
    expect(verif()).not.toHaveBeenCalled();
  });

  it('negatif: belum ada nota -> 404', async () => {
    const found = await mSales.findById(SALE_ID);
    mSales.findById.mockResolvedValue({ ...found!, header: { ...found!.header, nota_path: null, nota_status: null } });
    expect((await patch('SUPERADMIN', { status: 'DITERIMA' })).status).toBe(404);
  });
});

describe('Lingkungan', () => {
  it('CORS: origin asing tidak diberi izin', async () => {
    const res = await request(app).get('/').set('Origin', 'https://situs-lain.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('CORS: origin frontend sendiri diizinkan', async () => {
    const res = await request(app).get('/').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

describe('Audit log', () => {
  const saleHeader = {
    transaksi_id: SALE_ID,
    no_transaksi: 'TRX-20261205-0001',
    tanggal: new Date('2026-12-05T00:00:00'),
    nama_konsumen: 'SD 1',
    kedudukan_konsumen: 'KELOMPOK' as const,
    paket_id: 'C0000000-0000-4000-8000-000000000001',
    no_paket: 'PKT-20261201-0001',
    nama_paket: 'Paket uji',
    metode: 'PENGADAAN_LANGSUNG' as const,
    kondisi: 'NORMAL' as const,
    jalur_pengadaan: 'LANGSUNG' as const,
    paket_otomatis: false,
    total_harga: 1000,
    waktu_pencatatan: new Date(),
    dicatat_oleh: USERS.KASIR.user_id,
    pencatat: 'Kasir',
    nota_path: null,
    nota_status: null,
    nota_catatan: null,
    nota_diperiksa_oleh: null,
    nota_pemeriksa: null,
    nota_diperiksa_pada: null,
  };

  it('positif: koreksi transaksi menambah satu baris SALE_UPDATED', async () => {
    mSales.findById.mockResolvedValue({ header: saleHeader, items: [] });
    const res = await request(app)
      .patch(`/api/v1/sales/${SALE_ID}`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ tanggal: '2026-12-05' });
    expect(res.status).toBe(200);
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SALE_UPDATED',
        email: USERS.KASIR.email,
        endpoint: `PATCH /api/v1/sales/${SALE_ID}`,
        dataId: SALE_ID,
        keterangan: 'TRX-20261205-0001 · diubah: tanggal · total Rp 1.000',
      }),
    );
  });

  it('positif: koreksi supply menambah satu baris SUPPLY_UPDATED', async () => {
    const SUPPLY_ID = 'B4187BF5-3B36-5569-9443-095A423FACBC';
    mSupplies.findById.mockResolvedValue({
      header: {
        supply_id: SUPPLY_ID,
        no_supply: 'SUP-20261205-0001',
        tanggal: new Date('2026-12-05T00:00:00'),
        nama_supplier: 'CV Lama',
        total_harga: 1000,
        waktu_pencatatan: new Date(),
        dicatat_oleh: USERS.KASIR.user_id,
        pencatat: 'Kasir',
        nota_path: null,
        nota_status: null,
        nota_catatan: null,
        nota_diperiksa_oleh: null,
        nota_pemeriksa: null,
        nota_diperiksa_pada: null,
      },
      items: [],
    });
    const res = await request(app)
      .patch(`/api/v1/supplies/${SUPPLY_ID}`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ nama_supplier: 'CV Baru' });
    expect(res.status).toBe(200);
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SUPPLY_UPDATED',
        email: USERS.KASIR.email,
        endpoint: `PATCH /api/v1/supplies/${SUPPLY_ID}`,
      }),
    );
  });

  it('positif: superadmin melihat audit log, baris koreksi punya tautan', async () => {
    mAudit.list.mockResolvedValue({
      rows: [
        {
          log_id: '9B70867F-C326-5EA7-8E45-21CB229FF93C',
          user_id: USERS.KASIR.user_id,
          email: USERS.KASIR.email,
          action_type: 'SALE_UPDATED',
          endpoint: `PATCH /api/v1/sales/${SALE_ID}`,
          ip_address: '127.0.0.1',
          data_id: null, // baris lama: id dibaca dari endpoint
          keterangan: null,
          created_at: new Date('2026-12-10T00:40:00'),
        },
      ],
      total: 1,
    });
    const res = await request(app)
      .get('/api/v1/audit-logs?action_type=SALE_UPDATED')
      .set('Authorization', tokenFor('SUPERADMIN'));
    expect(res.status).toBe(200);
    expect(res.body.data[0].tautan).toEqual({ jenis: 'penjualan', id: SALE_ID });
    expect(mAudit.list).toHaveBeenCalledWith(expect.objectContaining({ action: 'SALE_UPDATED' }));
  });

  it('negatif: jenis aksi tidak dikenal ditolak 422', async () => {
    const res = await request(app)
      .get('/api/v1/audit-logs?action_type=HAPUS_SEMUA')
      .set('Authorization', tokenFor('SUPERADMIN'));
    expect(res.status).toBe(422);
  });

  it('positif: ubah status produk tercatat PRODUCT_STATUS_CHANGED', async () => {
    const PID = '5113BBE5-C869-5987-B41C-C4C91F5FD89E';
    const row = {
      produk_id: PID,
      nama_produk: 'Papan Tulis',
      kategori: 'ALPER',
      satuan: 'unit',
      jenis_pengadaan: 'BARANG' as const,
      harga_modal: 110000,
      harga_jual: 140415,
      status: 'AKTIF' as const,
      created_at: new Date(),
      updated_at: new Date(),
    };
    mProducts.findById
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce(row)
      .mockResolvedValue({ ...row, status: 'NONAKTIF' });
    const res = await request(app)
      .patch(`/api/v1/products/${PID}/status`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ status: 'NONAKTIF' });
    expect(res.status).toBe(200);
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PRODUCT_STATUS_CHANGED',
        dataId: PID,
        keterangan: 'Papan Tulis · AKTIF → NONAKTIF',
      }),
    );
  });

  it('positif: semua aksi tulis punya label aksi audit', () => {
    expect(AUDIT_ACTIONS).toEqual(
      expect.arrayContaining([
        'SALE_CREATED',
        'SALE_UPDATED',
        'SALE_NOTA_UPLOADED',
        'SUPPLY_CREATED',
        'SUPPLY_UPDATED',
        'SUPPLY_NOTA_UPLOADED',
        'PRODUCT_CREATED',
        'PRODUCT_UPDATED',
        'PRODUCT_STATUS_CHANGED',
      ]),
    );
  });
});
