import { promises as fs } from 'fs';
import path from 'path';
import { deteksiJenis, lokasiNota, simpanNota } from '../../src/services/nota';
import { ValidationError } from '../../src/utils/appError';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const PDF = Buffer.from('%PDF-1.7\n...');
const ID = 'A4187BF5-3B36-5569-9443-095A423FACBC';

describe('Upload nota', () => {
  it('positif: mengenali JPG, PNG, PDF dari isi file', () => {
    expect(deteksiJenis(PNG)).toBe('png');
    expect(deteksiJenis(JPG)).toBe('jpg');
    expect(deteksiJenis(PDF)).toBe('pdf');
  });

  it('negatif: file teks / exe yang diganti nama tidak dikenali', () => {
    expect(deteksiJenis(Buffer.from('halo dunia'))).toBeNull();
    expect(deteksiJenis(Buffer.from('MZ\x90\x00'))).toBeNull();
  });

  it('positif: file disimpan di UPLOAD_DIR dan bisa dibaca lagi', async () => {
    const rel = await simpanNota('transaksi', ID, { buffer: PDF, size: PDF.length });
    expect(rel).toMatch(/^nota\/transaksi\/a4187bf5-.*\.pdf$/);
    const lokasi = await lokasiNota(rel, 'TRX-20261205-0001');
    expect(lokasi.contentType).toBe('application/pdf');
    expect(await fs.readFile(lokasi.path)).toEqual(PDF);
    expect(lokasi.path.startsWith(path.resolve(process.env.UPLOAD_DIR as string))).toBe(true);
  });

  it('negatif: tipe salah ditolak ERR-VAL-08', async () => {
    const buf = Buffer.from('bukan gambar');
    await expect(simpanNota('supply', ID, { buffer: buf, size: buf.length })).rejects.toMatchObject({
      errorCode: 'ERR-VAL-08',
    });
  });

  it('negatif: lebih dari 2 MB ditolak ERR-VAL-09', async () => {
    await expect(simpanNota('supply', ID, { buffer: PNG, size: 2 * 1024 * 1024 + 1 })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('negatif: path di luar folder upload (path traversal) dianggap tidak ada', async () => {
    await expect(lokasiNota('../../etc/passwd', 'X')).rejects.toMatchObject({ statusCode: 404 });
  });

  afterAll(async () => {
    await fs.rm(process.env.UPLOAD_DIR as string, { recursive: true, force: true });
  });
});
