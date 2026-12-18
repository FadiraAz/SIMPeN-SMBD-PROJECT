/*
 * Alur pengadaan lewat API dengan repository di-mock:
 * hak akses per peran, urutan paket -> penawaran -> hasil -> kontrak -> penjualan,
 * "paket otomatis", dan penggajian PPh 21.
 */
jest.mock('../../src/config/db', () =>
  jest.requireActual('../fakeDb').fakeDb(jest.fn(async (work: (r: () => unknown) => unknown) => work(() => ({})))),
);
jest.mock('../../src/repositories/audit', () => ({ insertAudit: jest.fn(), list: jest.fn() }));
jest.mock('../../src/repositories/users', () => ({
  findById: jest.fn(),
  findUser: jest.fn(),
  touchLastLogin: jest.fn(),
}));
jest.mock('../../src/repositories/paket');
jest.mock('../../src/repositories/perusahaan');
jest.mock('../../src/repositories/nomor');
jest.mock('../../src/repositories/sales');
jest.mock('../../src/repositories/products');

import request from 'supertest';
import app from '../../src/app';
import { withTransaction } from '../../src/config/db';
import { findUserById, tokenFor } from './helpers';
import * as usersRepo from '../../src/repositories/users';
import * as paketRepo from '../../src/repositories/paket';
import * as perusahaanRepo from '../../src/repositories/perusahaan';
import * as nomorRepo from '../../src/repositories/nomor';
import * as salesRepo from '../../src/repositories/sales';
import * as productsRepo from '../../src/repositories/products';
import * as auditRepo from '../../src/repositories/audit';
import { Produk } from '../../src/domain';
import { todayJakarta } from '../../src/schemas/common';

const mUsers = usersRepo as jest.Mocked<typeof usersRepo>;
const mPaket = paketRepo as jest.Mocked<typeof paketRepo>;
const mPerusahaan = perusahaanRepo as jest.Mocked<typeof perusahaanRepo>;
const mNomor = nomorRepo as jest.Mocked<typeof nomorRepo>;
const mSales = salesRepo as jest.Mocked<typeof salesRepo>;
const mProducts = productsRepo as jest.Mocked<typeof productsRepo>;
const mAudit = auditRepo as jest.Mocked<typeof auditRepo>;

const PAKET = 'C0000000-0000-4000-8000-000000000001';
const BID = 'C0000000-0000-4000-8000-000000000002';
const INSTANSI = 'C0000000-0000-4000-8000-000000000003';
const DARURAT = 'C0000000-0000-4000-8000-000000000004';
const DOK = 'C0000000-0000-4000-8000-000000000005';
const P1 = '5113BBE5-C869-5987-B41C-C4C91F5FD89E';
const API = '/api/v1';
const HARI_INI = todayJakarta();

const paketRow = (o: Partial<paketRepo.PaketRow> = {}): paketRepo.PaketRow => ({
  paket_id: PAKET,
  no_paket: 'PKT-20261205-0001',
  nama_paket: 'Buku perpustakaan',
  perusahaan_id: 'P',
  instansi_id: INSTANSI,
  nama_instansi: 'SD Negeri 1',
  jenis_instansi: 'SEKOLAH',
  jenis_pengadaan: 'BARANG',
  kondisi: 'NORMAL',
  darurat_id: null,
  nama_darurat: null,
  no_sk_darurat: null,
  metode: 'TENDER',
  jalur: 'TIDAK_LANGSUNG',
  saluran: 'SPSE',
  no_dokumen: 'TND-1',
  hps: 50_000_000,
  tanggal_paket: new Date('2026-12-01T00:00:00'),
  batas_penawaran: null,
  catatan: null,
  dibuat_otomatis: false,
  created_at: new Date('2026-12-01T08:00:00'),
  updated_at: new Date('2026-12-01T08:00:00'),
  penawaran_id: null,
  nilai_penawaran: null,
  status_penawaran: null,
  kontrak_id: null,
  nilai_kontrak: null,
  tanggal_kontrak: null,
  status_paket: 'PERSIAPAN',
  terjual: 0,
  jumlah_transaksi: 0,
  ...o,
});

const bidRow = (o: Partial<paketRepo.PenawaranRow> = {}): paketRepo.PenawaranRow => ({
  penawaran_id: BID,
  paket_id: PAKET,
  no_penawaran: 'PNW/1',
  tanggal_penawaran: new Date('2026-12-03T00:00:00'),
  nilai_penawaran: 48_000_000,
  status: 'DIAJUKAN',
  alasan: null,
  tanggal_hasil: null,
  no_sppbj: null,
  tanggal_sppbj: null,
  hasil_dicatat_pada: null,
  dicatat_oleh: 'U',
  pencatat: 'Kasir',
  created_at: new Date('2026-12-03T08:00:00'),
  ...o,
});

const instansiRow = (o: Partial<paketRepo.InstansiRow> = {}): paketRepo.InstansiRow => ({
  instansi_id: INSTANSI,
  nama: 'SD Negeri 1',
  jenis: 'SEKOLAH',
  alamat: null,
  kontak: null,
  status: 'AKTIF',
  created_at: new Date(),
  ...o,
});

beforeEach(() => {
  jest.resetAllMocks();
  (withTransaction as jest.Mock).mockImplementation(async (work: (r: () => unknown) => unknown) => work(() => ({})));
  mUsers.findById.mockImplementation(findUserById);
  mAudit.insertAudit.mockResolvedValue(undefined as never);
  mPaket.findPaket.mockResolvedValue(paketRow());
  mPaket.listPenawaran.mockResolvedValue([]);
  mPaket.listDokumen.mockResolvedValue([]);
  mPaket.listTransaksiPaket.mockResolvedValue([]);
  mPaket.findKontrak.mockResolvedValue(null);
});

describe('Hak akses modul pengadaan', () => {
  it.each([
    ['GET', '/packages'],
    ['GET', '/buyers'],
    ['GET', '/emergencies'],
    ['GET', `/packages/${PAKET}`],
    ['GET', '/company'],
    ['GET', '/employees'],
    ['GET', '/payrolls?periode=2026-12'],
    ['GET', '/reports/tenders?tanggal_awal=2026-12-01&tanggal_akhir=2026-12-31'],
  ])('negatif: ADMIN %s %s -> 403', async (method, url) => {
    const res = await request(app)
      [method.toLowerCase() as 'get'](`${API}${url}`)
      .set('Authorization', tokenFor('ADMIN'));
    expect(res.status).toBe(403);
    expect(res.body.error_code).toBe('ERR-AUTH-03');
  });

  it.each([
    ['GET', '/company'],
    ['GET', '/employees'],
    ['GET', '/payrolls?periode=2026-12'],
    ['GET', '/payrolls/rules'],
    ['GET', '/reports/tenders?tanggal_awal=2026-12-01&tanggal_akhir=2026-12-31'],
  ])('negatif: KASIR %s %s -> 403 (khusus pemilik)', async (method, url) => {
    const res = await request(app)
      [method.toLowerCase() as 'get'](`${API}${url}`)
      .set('Authorization', tokenFor('KASIR'));
    expect(res.status).toBe(403);
  });

  it('negatif: KASIR tidak boleh koreksi hasil maupun memeriksa dokumen', async () => {
    const hasil = await request(app)
      .patch(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ status: 'MENANG', tanggal_hasil: HARI_INI });
    expect(hasil.status).toBe(403);
    const dok = await request(app)
      .patch(`${API}/packages/${PAKET}/documents/${DOK}/review`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ status: 'DITERIMA' });
    expect(dok.status).toBe(403);
  });

  it('negatif: tanpa token -> 401', async () => {
    const res = await request(app).get(`${API}/packages`);
    expect(res.status).toBe(401);
  });

  it('positif: KASIR dan SUPERADMIN boleh membuka daftar paket', async () => {
    mPaket.listPaket.mockResolvedValue({ rows: [paketRow()], total: 1 });
    for (const peran of ['KASIR', 'SUPERADMIN'] as const) {
      const res = await request(app).get(`${API}/packages`).set('Authorization', tokenFor(peran));
      expect(res.status).toBe(200);
      expect(res.body.data[0]).toMatchObject({
        no_paket: 'PKT-20261205-0001',
        metode: 'TENDER',
        status_paket: 'PERSIAPAN',
      });
    }
  });

  it('menu: kasir mendapat Paket Pengadaan, tapi bukan Data Perusahaan / Pegawai & Gaji / Laporan Tender', async () => {
    const { MENU_BY_ROLE } = await import('../../src/config/roles');
    expect(MENU_BY_ROLE.KASIR).toContain('paket-pengadaan');
    expect(MENU_BY_ROLE.KASIR).not.toContain('data-perusahaan');
    expect(MENU_BY_ROLE.KASIR).not.toContain('pegawai-gaji');
    expect(MENU_BY_ROLE.ADMIN).not.toContain('paket-pengadaan');
    expect(MENU_BY_ROLE.SUPERADMIN).toEqual(
      expect.arrayContaining(['paket-pengadaan', 'data-perusahaan', 'pegawai-gaji', 'laporan-tender']),
    );
  });
});

describe('Buat paket', () => {
  const body = {
    nama_paket: 'Buku perpustakaan',
    instansi_id: INSTANSI,
    jenis_pengadaan: 'BARANG',
    metode: 'TENDER',
    saluran: 'SPSE',
    no_dokumen: 'TND-1',
    tanggal_paket: '2026-12-01',
  };

  beforeEach(() => {
    mPaket.findInstansi.mockResolvedValue(instansiRow());
    mPaket.perusahaanUtamaId.mockResolvedValue('P');
    mNomor.nextNumber.mockResolvedValue('PKT-20261205-0001');
    mPaket.insertPaket.mockResolvedValue(PAKET);
  });

  it('positif: nomor PKT dari server (tanggal pencatatan), audit PACKAGE_CREATED', async () => {
    const res = await request(app).post(`${API}/packages`).set('Authorization', tokenFor('KASIR')).send(body);
    expect(res.status).toBe(201);
    expect(mNomor.nextNumber).toHaveBeenCalledWith(expect.any(Function), 'PAKET', HARI_INI);
    expect(mPaket.insertPaket.mock.calls[0][1]).toMatchObject({
      no_paket: 'PKT-20261205-0001',
      metode: 'TENDER',
      dibuat_otomatis: false,
    });
    expect(mAudit.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PACKAGE_CREATED', dataId: PAKET }),
    );
  });

  it('negatif: tender tanpa kode tender -> 422', async () => {
    const res = await request(app)
      .post(`${API}/packages`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ ...body, no_dokumen: '' });
    expect(res.status).toBe(422);
    expect(mPaket.insertPaket).not.toHaveBeenCalled();
  });

  it('negatif: kondisi KHUSUS tanpa status darurat -> 422', async () => {
    const res = await request(app)
      .post(`${API}/packages`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ ...body, kondisi: 'KHUSUS' });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/status darurat/);
  });

  it('negatif: tanggal paket di luar masa berlaku status darurat -> 422', async () => {
    mPaket.findDarurat.mockResolvedValue({
      darurat_id: DARURAT,
      jenis_bencana: 'BENCANA_ALAM',
      nama_kejadian: 'Banjir',
      no_sk: 'SK/1',
      tanggal_sk: new Date('2026-11-01T00:00:00'),
      penetap: 'DAERAH',
      wilayah: 'Klaten',
      berlaku_dari: new Date('2026-12-10T00:00:00'),
      berlaku_sampai: new Date('2026-12-31T00:00:00'),
    });
    const res = await request(app)
      .post(`${API}/packages`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ ...body, kondisi: 'KHUSUS', darurat_id: DARURAT, metode: 'PENUNJUKAN_LANGSUNG', saluran: 'TATAP_MUKA' });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/masa berlaku/);
  });

  it('negatif: instansi tidak ada -> 422 ERR-VAL-04', async () => {
    mPaket.findInstansi.mockResolvedValue(null);
    const res = await request(app).post(`${API}/packages`).set('Authorization', tokenFor('KASIR')).send(body);
    expect(res.status).toBe(422);
    expect(res.body.error_code).toBe('ERR-VAL-04');
  });

  it('positif: kombinasi janggal (darurat + tender) tetap tersimpan dengan peringatan', async () => {
    mPaket.findDarurat.mockResolvedValue({
      darurat_id: DARURAT,
      jenis_bencana: 'BENCANA_ALAM',
      nama_kejadian: 'Banjir',
      no_sk: 'SK/1',
      tanggal_sk: new Date('2026-11-01T00:00:00'),
      penetap: 'DAERAH',
      wilayah: 'Klaten',
      berlaku_dari: new Date('2026-11-01T00:00:00'),
      berlaku_sampai: null,
    });
    mPaket.findPaket.mockResolvedValue(paketRow({ kondisi: 'KHUSUS', darurat_id: DARURAT }));
    const res = await request(app)
      .post(`${API}/packages`)
      .set('Authorization', tokenFor('KASIR'))
      .send({ ...body, kondisi: 'KHUSUS', darurat_id: DARURAT });
    expect(res.status).toBe(201);
    expect(res.body.data.peringatan.join(' ')).toMatch(/darurat/i);
  });
});

describe('Penawaran, hasil, kontrak', () => {
  const auth = () => ({ Authorization: tokenFor('KASIR') });

  it('negatif: paket sudah punya penawaran berlaku -> 409', async () => {
    mPaket.penawaranAktif.mockResolvedValue(bidRow());
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids`)
      .set(auth())
      .send({ tanggal_penawaran: '2026-12-03', nilai_penawaran: 48_000_000 });
    expect(res.status).toBe(409);
    expect(res.body.error_code).toBe('ERR-BIZ-05');
  });

  it('positif: penawaran tercatat DIAJUKAN; di atas HPS jadi peringatan', async () => {
    mPaket.penawaranAktif.mockResolvedValue(null);
    mPaket.insertPenawaran.mockResolvedValue(BID);
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids`)
      .set(auth())
      .send({ tanggal_penawaran: '2026-12-03', nilai_penawaran: 60_000_000 });
    expect(res.status).toBe(201);
    expect(mPaket.insertPenawaran.mock.calls[0][1]).toMatchObject({ status: 'DIAJUKAN', nilai_penawaran: 60_000_000 });
    expect(res.body.data.peringatan.join(' ')).toMatch(/melebihi HPS/);
    expect(mAudit.insertAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BID_CREATED' }));
  });

  it('negatif: paket otomatis tidak menerima penawaran manual', async () => {
    mPaket.findPaket.mockResolvedValue(paketRow({ dibuat_otomatis: true }));
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids`)
      .set(auth())
      .send({ tanggal_penawaran: '2026-12-03', nilai_penawaran: 1000 });
    expect(res.status).toBe(409);
  });

  it('negatif: tender KALAH tanpa alasan -> 422', async () => {
    mPaket.findPenawaran.mockResolvedValue(bidRow());
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set(auth())
      .send({ status: 'KALAH', tanggal_hasil: '2026-12-10' });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('alasan');
    expect(mPaket.setHasil).not.toHaveBeenCalled();
  });

  it('negatif: jalur langsung tidak mengenal MENANG', async () => {
    mPaket.findPaket.mockResolvedValue(paketRow({ metode: 'PENGADAAN_LANGSUNG', jalur: 'LANGSUNG' }));
    mPaket.findPenawaran.mockResolvedValue(bidRow());
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set(auth())
      .send({ status: 'MENANG', tanggal_hasil: '2026-12-10' });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/DITUNJUK atau GUGUR/);
  });

  it('positif: tender GUGUR dengan alasan tersimpan, audit BID_RESULT', async () => {
    mPaket.findPenawaran.mockResolvedValue(bidRow());
    mPaket.setHasil.mockResolvedValue(true);
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set(auth())
      .send({ status: 'GUGUR', alasan: 'Dokumen teknis tidak lengkap', tanggal_hasil: '2026-12-10' });
    expect(res.status).toBe(200);
    expect(mPaket.setHasil.mock.calls[0][2]).toMatchObject({
      status: 'GUGUR',
      alasan: 'Dokumen teknis tidak lengkap',
      dari: 'DIAJUKAN',
    });
    expect(mAudit.insertAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BID_RESULT' }));
  });

  it('negatif: hasil yang sudah dicatat tidak bisa dicatat lagi oleh kasir', async () => {
    mPaket.findPenawaran.mockResolvedValue(
      bidRow({ status: 'MENANG', tanggal_hasil: new Date('2026-12-10T00:00:00') }),
    );
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set(auth())
      .send({ status: 'KALAH', alasan: 'salah catat', tanggal_hasil: '2026-12-11' });
    expect(res.status).toBe(409);
  });

  it('positif: superadmin boleh koreksi hasil selama belum berkontrak; setelah berkontrak ditolak', async () => {
    mPaket.findPenawaran.mockResolvedValue(
      bidRow({ status: 'KALAH', alasan: 'salah catat sebelumnya', tanggal_hasil: new Date('2026-12-10T00:00:00') }),
    );
    mPaket.setHasil.mockResolvedValue(true);
    const ok = await request(app)
      .patch(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .send({ status: 'MENANG', tanggal_hasil: '2026-12-10' });
    expect(ok.status).toBe(200);

    mPaket.findKontrak.mockResolvedValue({ kontrak_id: 'K' } as paketRepo.KontrakRow);
    const ditolak = await request(app)
      .patch(`${API}/packages/${PAKET}/bids/${BID}/result`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .send({ status: 'MENANG', tanggal_hasil: '2026-12-10' });
    expect(ditolak.status).toBe(409);
  });

  it.each(['KALAH', 'GUGUR', 'DIAJUKAN'] as const)('negatif: kontrak dari penawaran %s ditolak', async (status) => {
    mPaket.penawaranAktif.mockResolvedValue(status === 'DIAJUKAN' ? bidRow() : null);
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/contract`)
      .set(auth())
      .send({ jenis_dokumen: 'SPK', no_kontrak: 'SPK/1', tanggal_kontrak: '2026-12-11', nilai_kontrak: 48_000_000 });
    expect([409, 422]).toContain(res.status);
    expect(mPaket.insertKontrak).not.toHaveBeenCalled();
  });

  it('positif: kontrak dari penawaran MENANG, audit CONTRACT_CREATED', async () => {
    mPaket.penawaranAktif.mockResolvedValue(
      bidRow({ status: 'MENANG', tanggal_hasil: new Date('2026-12-10T00:00:00') }),
    );
    mPaket.insertKontrak.mockResolvedValue('K');
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/contract`)
      .set(auth())
      .send({ jenis_dokumen: 'SPK', no_kontrak: 'SPK/1', tanggal_kontrak: '2026-12-11', nilai_kontrak: 48_000_000 });
    expect(res.status).toBe(201);
    expect(mPaket.insertKontrak.mock.calls[0][1]).toMatchObject({
      paket_id: PAKET,
      penawaran_id: BID,
      jenis_dokumen: 'SPK',
    });
    expect(mAudit.insertAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTRACT_CREATED' }));
  });

  it('negatif: paket yang sudah berkontrak tidak bisa dikontrakkan lagi', async () => {
    mPaket.findKontrak.mockResolvedValue({ kontrak_id: 'K' } as paketRepo.KontrakRow);
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/contract`)
      .set(auth())
      .send({ jenis_dokumen: 'KUITANSI', tanggal_kontrak: '2026-12-11', nilai_kontrak: 1000 });
    expect(res.status).toBe(409);
  });

  it('negatif: metode / kondisi paket terkunci setelah ada penawaran', async () => {
    mPaket.findPaket.mockResolvedValue(
      paketRow({ status_paket: 'DIAJUKAN', penawaran_id: BID, status_penawaran: 'DIAJUKAN' }),
    );
    const res = await request(app)
      .patch(`${API}/packages/${PAKET}`)
      .set(auth())
      .send({ metode: 'PENUNJUKAN_LANGSUNG' });
    expect(res.status).toBe(409);
    expect(res.body.error_code).toBe('ERR-BIZ-05');
    expect(mPaket.updatePaket).not.toHaveBeenCalled();
  });

  it('positif: nama paket tetap bisa diubah setelah ada penawaran', async () => {
    mPaket.findPaket.mockResolvedValue(
      paketRow({ status_paket: 'DIAJUKAN', penawaran_id: BID, status_penawaran: 'DIAJUKAN' }),
    );
    const res = await request(app)
      .patch(`${API}/packages/${PAKET}`)
      .set(auth())
      .send({ nama_paket: 'Buku perpustakaan 2026' });
    expect(res.status).toBe(200);
    expect(mPaket.updatePaket.mock.calls[0][2]).toMatchObject({
      nama_paket: 'Buku perpustakaan 2026',
      metode: 'TENDER',
    });
  });

  it('negatif: paket otomatis tidak bisa diubah dari menu paket', async () => {
    mPaket.findPaket.mockResolvedValue(paketRow({ dibuat_otomatis: true }));
    const res = await request(app).patch(`${API}/packages/${PAKET}`).set(auth()).send({ nama_paket: 'X' });
    expect(res.status).toBe(409);
  });
});

describe('Dokumen pengadaan', () => {
  it('negatif: tanpa berkas -> 422', async () => {
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/documents`)
      .set('Authorization', tokenFor('KASIR'))
      .field('jenis', 'PENAWARAN_HARGA');
    expect(res.status).toBe(422);
  });

  it('negatif: berkas bukan JPG/PNG/PDF -> 422', async () => {
    const res = await request(app)
      .post(`${API}/packages/${PAKET}/documents`)
      .set('Authorization', tokenFor('KASIR'))
      .field('jenis', 'PENAWARAN_HARGA')
      .attach('dokumen', Buffer.from('MZ-bukan-pdf'), { filename: 'x.exe', contentType: 'application/pdf' });
    expect(res.status).toBe(422);
    expect(res.body.error_code).toBe('ERR-VAL-08');
  });

  it('positif: kasir mengunggah PDF -> MENUNGGU; superadmin -> langsung DITERIMA', async () => {
    mPaket.insertDokumen.mockResolvedValue(DOK);
    const pdf = Buffer.from('%PDF-1.4 uji');
    const kasir = await request(app)
      .post(`${API}/packages/${PAKET}/documents`)
      .set('Authorization', tokenFor('KASIR'))
      .field('jenis', 'PENAWARAN_HARGA')
      .attach('dokumen', pdf, { filename: 'penawaran.pdf', contentType: 'application/pdf' });
    expect(kasir.status).toBe(201);
    expect(mPaket.insertDokumen.mock.calls[0][0]).toMatchObject({ status: 'MENUNGGU', jenis: 'PENAWARAN_HARGA' });

    const owner = await request(app)
      .post(`${API}/packages/${PAKET}/documents`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .field('jenis', 'KONTRAK')
      .attach('dokumen', pdf, { filename: 'kontrak.pdf', contentType: 'application/pdf' });
    expect(owner.status).toBe(201);
    expect(mPaket.insertDokumen.mock.calls[1][0]).toMatchObject({ status: 'DITERIMA' });
  });

  it('negatif: menolak dokumen tanpa catatan -> 422; dengan catatan -> 200', async () => {
    mPaket.findDokumen.mockResolvedValue({
      dokumen_id: DOK,
      paket_id: PAKET,
      status: 'MENUNGGU',
      jenis: 'KONTRAK',
    } as paketRepo.DokumenRow);
    mPaket.setDokumenReview.mockResolvedValue(true);
    const tanpa = await request(app)
      .patch(`${API}/packages/${PAKET}/documents/${DOK}/review`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .send({ status: 'DITOLAK' });
    expect(tanpa.status).toBe(422);
    const ok = await request(app)
      .patch(`${API}/packages/${PAKET}/documents/${DOK}/review`)
      .set('Authorization', tokenFor('SUPERADMIN'))
      .send({ status: 'DITOLAK', catatan: 'Scan kurang jelas' });
    expect(ok.status).toBe(200);
    expect(mAudit.insertAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'DOCUMENT_REVIEWED' }));
  });
});

describe('Paket otomatis dari form penjualan', () => {
  const produk = (modal: number) => ({
    produk_id: P1,
    nama_produk: 'Papan Tulis',
    kategori: 'ALPER',
    satuan: 'unit',
    jenis_pengadaan: 'BARANG' as const,
    harga_modal: modal,
    harga_jual: Produk.hitungHarga(modal).harga_jual,
    status: 'AKTIF' as const,
    created_at: new Date(),
    updated_at: new Date(),
  });
  const kasir = () => ({ Authorization: tokenFor('KASIR') });
  const paketBaru = { instansi_id: INSTANSI, metode: 'PENGADAAN_LANGSUNG', saluran: 'TATAP_MUKA' };

  beforeEach(() => {
    mProducts.findManyByIds.mockResolvedValue(new Map([[P1.toLowerCase(), produk(110000)]]));
    mPaket.findInstansi.mockResolvedValue(instansiRow());
    mPaket.perusahaanUtamaId.mockResolvedValue('P');
    mNomor.nextNumber.mockResolvedValueOnce('PKT-20261216-0001').mockResolvedValueOnce('TRX-20261216-0001');
    mPaket.insertPaket.mockResolvedValue(PAKET);
    mPaket.insertPenawaran.mockResolvedValue(BID);
    mPaket.insertKontrak.mockResolvedValue('K');
    mSales.insert.mockResolvedValue('SALE');
    mSales.findById.mockResolvedValue(null);
  });

  it('positif: paket + penawaran DITUNJUK + kontrak KUITANSI + transaksi dibuat sekaligus, nilainya = total penjualan', async () => {
    await request(app)
      .post(`${API}/sales`)
      .set(kasir())
      .send({ tanggal: HARI_INI, items: [{ produk_id: P1, jumlah: 2 }], paket_baru: paketBaru });

    const paket = mPaket.insertPaket.mock.calls[0][1];
    expect(paket).toMatchObject({
      no_paket: 'PKT-20261216-0001',
      dibuat_otomatis: true,
      metode: 'PENGADAAN_LANGSUNG',
      kondisi: 'NORMAL',
      jenis_pengadaan: 'BARANG',
    });
    expect(mPaket.insertPenawaran.mock.calls[0][1]).toMatchObject({
      status: 'DITUNJUK',
      nilai_penawaran: 280830,
      tanggal_hasil: HARI_INI,
    });
    expect(mPaket.insertKontrak.mock.calls[0][1]).toMatchObject({
      jenis_dokumen: 'KUITANSI',
      nilai_kontrak: 280830,
      paket_id: PAKET,
      penawaran_id: BID,
    });
    expect(mSales.insert.mock.calls[0][1]).toMatchObject({
      paket_id: PAKET,
      no_transaksi: 'TRX-20261216-0001',
      total_harga: 280830,
    });
  });

  it('negatif: instansi tidak terdaftar -> tidak ada yang tersimpan', async () => {
    mPaket.findInstansi.mockResolvedValue(null);
    const res = await request(app)
      .post(`${API}/sales`)
      .set(kasir())
      .send({ tanggal: HARI_INI, items: [{ produk_id: P1, jumlah: 1 }], paket_baru: paketBaru });
    expect(res.status).toBe(422);
    expect(mPaket.insertPaket).not.toHaveBeenCalled();
    expect(mSales.insert).not.toHaveBeenCalled();
  });

  it('negatif: metode TENDER lewat penjualan ditolak dengan arahan ke Paket Pengadaan', async () => {
    const res = await request(app)
      .post(`${API}/sales`)
      .set(kasir())
      .send({
        tanggal: HARI_INI,
        items: [{ produk_id: P1, jumlah: 1 }],
        paket_baru: { ...paketBaru, metode: 'TENDER', saluran: 'SPSE' },
      });
    expect(res.status).toBe(422);
    expect(JSON.stringify(res.body)).toMatch(/Paket Pengadaan/);
    expect(mPaket.insertPaket).not.toHaveBeenCalled();
  });

  it('negatif: kondisi KHUSUS wajib status darurat + nomor dokumen', async () => {
    const res = await request(app)
      .post(`${API}/sales`)
      .set(kasir())
      .send({
        tanggal: HARI_INI,
        items: [{ produk_id: P1, jumlah: 1 }],
        paket_baru: { ...paketBaru, kondisi: 'KHUSUS', metode: 'PENUNJUKAN_LANGSUNG' },
      });
    expect(res.status).toBe(422);
    expect(mSales.insert).not.toHaveBeenCalled();
  });

  it('negatif: SPK tanpa nomor kontrak ditolak', async () => {
    const res = await request(app)
      .post(`${API}/sales`)
      .set(kasir())
      .send({
        tanggal: HARI_INI,
        items: [{ produk_id: P1, jumlah: 1 }],
        paket_baru: { ...paketBaru, jenis_dokumen: 'SPK' },
      });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/Nomor kontrak/);
  });

  it('negatif: penjualan tanpa paket sama sekali ditolak', async () => {
    const res = await request(app)
      .post(`${API}/sales`)
      .set(kasir())
      .send({ tanggal: HARI_INI, items: [{ produk_id: P1, jumlah: 1 }] });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('paket_id');
  });
});

describe('Penggajian & PPh 21', () => {
  const owner = () => ({ Authorization: tokenFor('SUPERADMIN') });
  const pegawai = (
    id: string,
    nama: string,
    gaji: number,
    o: Partial<perusahaanRepo.PegawaiRow> = {},
  ): perusahaanRepo.PegawaiRow => ({
    pegawai_id: id,
    perusahaan_id: 'P',
    user_id: null,
    akun_email: null,
    nama,
    jabatan: 'Staf',
    tanggal_masuk: new Date('2026-01-05T00:00:00'),
    gaji_pokok: gaji,
    tunjangan: 0,
    status_ptkp: 'TK/0',
    npwp: null,
    status: 'AKTIF',
    ...o,
  });

  beforeEach(() => {
    mPerusahaan.ambilAturanPajak.mockResolvedValue({ ptkp: null, lapisan: [] }); // memakai nilai bawaan domain
    mPerusahaan.listPenggajian.mockResolvedValue([]);
  });

  it('positif: tiga pegawai contoh -> PPh 21 0 / 25.000 / 175.000', async () => {
    mPerusahaan.listPegawai.mockResolvedValue([
      pegawai('A0000000-0000-4000-8000-000000000001', 'Sari', 4_000_000),
      pegawai('A0000000-0000-4000-8000-000000000002', 'Rina', 5_000_000),
      pegawai('A0000000-0000-4000-8000-000000000003', 'Mujazin', 8_000_000),
    ]);
    mPerusahaan.pegawaiSudahDigaji.mockResolvedValue(new Set());
    const res = await request(app).post(`${API}/payrolls/generate`).set(owner()).send({ periode: '2026-11' });
    expect(res.status).toBe(201);
    const pph = mPerusahaan.insertPenggajian.mock.calls.map((c) => c[1].pph21);
    expect(pph).toEqual([0, 25_000, 175_000]);
    expect(mPerusahaan.insertPenggajian.mock.calls[0][1]).toMatchObject({
      periode: '2026-11-01',
      ptkp_tahunan: 54_000_000,
    });
    expect(mAudit.insertAudit).toHaveBeenCalledWith(expect.objectContaining({ action: 'PAYROLL_GENERATED' }));
  });

  it('positif: pegawai yang sudah dihitung di periode itu dilewati (tidak dihitung ulang)', async () => {
    mPerusahaan.listPegawai.mockResolvedValue([
      pegawai('A0000000-0000-4000-8000-000000000001', 'Sari', 4_000_000),
      pegawai('A0000000-0000-4000-8000-000000000002', 'Rina', 5_000_000),
    ]);
    mPerusahaan.pegawaiSudahDigaji.mockResolvedValue(new Set(['a0000000-0000-4000-8000-000000000001']));
    const res = await request(app).post(`${API}/payrolls/generate`).set(owner()).send({ periode: '2026-11' });
    expect(res.status).toBe(201);
    expect(mPerusahaan.insertPenggajian).toHaveBeenCalledTimes(1);
    expect(res.body.data).toMatchObject({ baru: 1, dilewati: 1 });
  });

  it('negatif: pegawai nonaktif atau belum masuk pada periode itu tidak digaji', async () => {
    mPerusahaan.listPegawai.mockResolvedValue([
      pegawai('A0000000-0000-4000-8000-000000000001', 'Keluar', 4_000_000, { status: 'NONAKTIF' }),
      pegawai('A0000000-0000-4000-8000-000000000002', 'Baru', 5_000_000, {
        tanggal_masuk: new Date('2026-12-20T00:00:00'),
      }),
    ]);
    mPerusahaan.pegawaiSudahDigaji.mockResolvedValue(new Set());
    const res = await request(app).post(`${API}/payrolls/generate`).set(owner()).send({ periode: '2026-11' });
    expect(res.status).toBe(409);
    expect(mPerusahaan.insertPenggajian).not.toHaveBeenCalled();
  });

  it('negatif: format periode salah / periode bulan depan ditolak', async () => {
    const salah = await request(app).post(`${API}/payrolls/generate`).set(owner()).send({ periode: '2026-13' });
    expect(salah.status).toBe(422);
    const depan = await request(app).post(`${API}/payrolls/generate`).set(owner()).send({ periode: '2099-01' });
    expect(depan.status).toBe(422);
  });

  it('positif: aturan pajak menampilkan PTKP, lapisan, dan batasan', async () => {
    const res = await request(app).get(`${API}/payrolls/rules`).set(owner());
    expect(res.status).toBe(200);
    expect(res.body.data.ptkp_tahunan).toBe(54_000_000);
    expect(res.body.data.lapisan[0]).toEqual({ lapis: 1, batas_atas: 60_000_000, tarif: 0.05 });
    expect(res.body.data.batasan.length).toBeGreaterThan(0);
  });
});

describe('Laporan tender', () => {
  it('positif: menghitung diikuti, menang, kalah, gugur, dan tingkat menang', async () => {
    const baris = (status: string, nilai: number): paketRepo.TenderRincianRow => ({
      penawaran_id: 'X',
      no_paket: 'PKT',
      nama_paket: 'N',
      nama_instansi: 'I',
      tanggal_penawaran: new Date('2026-12-02T00:00:00'),
      nilai_penawaran: nilai,
      hps: null,
      status: status as paketRepo.TenderRincianRow['status'],
      alasan: null,
      tanggal_hasil: null,
    });
    mPaket.rincianTender.mockResolvedValue([
      baris('MENANG', 1_000_000),
      baris('KALAH', 2_000_000),
      baris('GUGUR', 3_000_000),
      baris('DIAJUKAN', 4_000_000),
    ]);
    mPaket.rekapPerMetode.mockResolvedValue([]);
    const res = await request(app)
      .get(`${API}/reports/tenders?tanggal_awal=2026-12-01&tanggal_akhir=2026-12-31`)
      .set('Authorization', tokenFor('SUPERADMIN'));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      total_diikuti: 4,
      menang: 1,
      kalah: 1,
      gugur: 1,
      diajukan: 1,
      nilai_menang: 1_000_000,
    });
    expect(res.body.data.tingkat_menang).toBe(33.3);
  });
});
