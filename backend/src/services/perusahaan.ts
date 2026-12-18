import { withTransaction } from '../config/db';
import * as repo from '../repositories/perusahaan';
import * as usersRepo from '../repositories/users';
import { AturanPajak, DomainError, hitungGaji, LAPISAN_PPH21, PTKP_TK0 } from '../domain';
import { todayJakarta } from '../schemas/common';
import { CreateEmployeeInput, UpdateCompanyInput, UpdateEmployeeInput } from '../schemas/procurement';
import { AuthUser } from '../types';
import { Errors } from '../utils/appError';
import { sameId, toDateOnly, toJakartaIso, toMoney } from '../utils/format';

// ================================================================ perusahaan
const toCompany = (p: repo.PerusahaanRow, kbli: string[]) => ({
  perusahaan_id: p.perusahaan_id,
  nama: p.nama,
  bentuk_usaha: p.bentuk_usaha,
  nib: p.nib,
  npwp: p.npwp,
  alamat: p.alamat,
  telepon: p.telepon,
  email: p.email,
  nama_direktur: p.nama_direktur,
  kbli,
  diubah_pada: toJakartaIso(p.updated_at),
});

/** Data perusahaan mitra + bidang usaha (KBLI) dan daftar pilihan KBLI. */
export const getCompany = async () => {
  const p = await repo.getPerusahaan();
  if (!p) throw Errors.notFound();
  const [kbli, opsi] = await Promise.all([repo.kbliPerusahaan(p.perusahaan_id), repo.listKbli()]);
  return { ...toCompany(p, kbli), opsi_kbli: opsi };
};

export const updateCompany = async (actor: AuthUser, input: UpdateCompanyInput) => {
  const p = await repo.getPerusahaan();
  if (!p) throw Errors.notFound();
  const kode = [...new Set(input.kbli)];
  const ada = await repo.kodeKbliAda(kode);
  const asing = kode.filter((k) => !ada.has(k));
  if (asing.length > 0) {
    throw new DomainError('kbli', `Kode KBLI tidak dikenal: ${asing.join(', ')}.`, 'ERR-VAL-04');
  }
  await withTransaction((newRequest) =>
    repo.updatePerusahaan(newRequest, p.perusahaan_id, {
      nama: input.nama,
      bentuk_usaha: input.bentuk_usaha,
      nib: input.nib ?? null,
      npwp: input.npwp ?? null,
      alamat: input.alamat ?? null,
      telepon: input.telepon ?? null,
      email: input.email ?? null,
      nama_direktur: input.nama_direktur ?? null,
      kbli: kode,
      updated_by: actor.user_id,
    }),
  );
  return getCompany();
};

// ================================================================== pajak
/** Aturan pajak dari tabel referensi; bila kosong, memakai nilai bawaan di domain/Gaji. */
const aturanPajak = async (): Promise<AturanPajak> => {
  const db = await repo.ambilAturanPajak();
  return { ptkp: db.ptkp ?? PTKP_TK0, lapisan: db.lapisan.length > 0 ? db.lapisan : LAPISAN_PPH21 };
};

export const rulesPajak = async () => {
  const a = await aturanPajak();
  return {
    ptkp_tahunan: a.ptkp,
    status_ptkp: 'TK/0',
    lapisan: a.lapisan.map((l, i) => ({ lapis: i + 1, batas_atas: l.batasAtas, tarif: l.tarif })),
    dasar_hukum: [
      'PTKP: Pasal 7 UU PPh, besarnya PMK 101/PMK.010/2016',
      'Tarif progresif: Pasal 17 UU PPh (diubah UU HPP 7/2021)',
    ],
    rumus:
      'PKP = max(0, bruto x 12 - PTKP); PPh setahun = tarif progresif atas PKP; PPh sebulan = PPh setahun : 12 (dibulatkan ke bawah)',
    batasan: [
      'Semua pegawai dianggap TK/0 (tanpa tanggungan).',
      'Tanpa biaya jabatan dan iuran pensiun/BPJS.',
      'Tidak memakai tarif efektif rata-rata (TER) PMK 168/2023 dan tanpa penyesuaian Desember.',
    ],
  };
};

// =============================================================== pegawai
const toEmployee = (r: repo.PegawaiRow, a: AturanPajak) => {
  const g = hitungGaji(Number(r.gaji_pokok), Number(r.tunjangan), a);
  return {
    pegawai_id: r.pegawai_id,
    user_id: r.user_id,
    akun_email: r.akun_email,
    nama: r.nama,
    jabatan: r.jabatan,
    tanggal_masuk: toDateOnly(r.tanggal_masuk),
    gaji_pokok: toMoney(r.gaji_pokok) as number,
    tunjangan: toMoney(r.tunjangan) as number,
    status_ptkp: r.status_ptkp,
    npwp: r.npwp,
    status: r.status,
    bruto: g.bruto,
    perkiraan_pph21: g.pph21,
    perkiraan_gaji_bersih: g.gaji_bersih,
  };
};

export const listEmployees = async () => {
  const [rows, a] = await Promise.all([repo.listPegawai(), aturanPajak()]);
  return rows.map((r) => toEmployee(r, a));
};

const cekAkun = async (userId: string | null | undefined, selfId?: string): Promise<void> => {
  if (!userId) return;
  const u = await usersRepo.findById(userId);
  if (!u) throw new DomainError('user_id', 'Akun tidak ditemukan.', 'ERR-VAL-04');
  const lain = (await repo.listPegawai()).find(
    (p) => p.user_id && sameId(p.user_id, userId) && (!selfId || !sameId(p.pegawai_id, selfId)),
  );
  if (lain) throw Errors.duplicate('user_id', 'Akun ini sudah terhubung ke pegawai lain.');
};

export const createEmployee = async (input: CreateEmployeeInput) => {
  const p = await repo.getPerusahaan();
  if (!p) throw Errors.flow('Data perusahaan belum ada.');
  hitungGaji(input.gaji_pokok, input.tunjangan); // validasi angka
  await cekAkun(input.user_id ?? null);
  const id = await repo.insertPegawai({
    perusahaan_id: p.perusahaan_id,
    user_id: input.user_id ?? null,
    nama: input.nama,
    jabatan: input.jabatan,
    tanggal_masuk: input.tanggal_masuk,
    gaji_pokok: input.gaji_pokok,
    tunjangan: input.tunjangan,
    npwp: input.npwp ?? null,
  });
  const row = await repo.findPegawai(id);
  if (!row) throw Errors.notFound();
  return toEmployee(row, await aturanPajak());
};

export const updateEmployee = async (id: string, input: UpdateEmployeeInput) => {
  const lama = await repo.findPegawai(id);
  if (!lama) throw Errors.notFound();
  const gajiPokok = input.gaji_pokok ?? Number(lama.gaji_pokok);
  const tunjangan = input.tunjangan ?? Number(lama.tunjangan);
  hitungGaji(gajiPokok, tunjangan);
  const userId = input.user_id === undefined ? lama.user_id : input.user_id;
  if (input.user_id !== undefined) await cekAkun(input.user_id, id);
  await repo.updatePegawai(id, {
    user_id: userId,
    nama: input.nama ?? lama.nama,
    jabatan: input.jabatan ?? lama.jabatan,
    gaji_pokok: gajiPokok,
    tunjangan,
    npwp: input.npwp === undefined ? lama.npwp : input.npwp,
    status: input.status ?? lama.status,
  });
  const baru = await repo.findPegawai(id);
  if (!baru) throw Errors.notFound();
  return toEmployee(baru, await aturanPajak());
};

// ============================================================== penggajian
const toPayroll = (r: repo.PenggajianRow) => ({
  penggajian_id: r.penggajian_id,
  pegawai_id: r.pegawai_id,
  nama: r.nama,
  jabatan: r.jabatan,
  periode: (toDateOnly(r.periode) as string).slice(0, 7),
  gaji_pokok: toMoney(r.gaji_pokok) as number,
  tunjangan: toMoney(r.tunjangan) as number,
  bruto: toMoney(r.bruto) as number,
  ptkp_tahunan: toMoney(r.ptkp_tahunan) as number,
  pph21: toMoney(r.pph21) as number,
  gaji_bersih: toMoney(r.gaji_bersih) as number,
  pencatat: r.pencatat,
  dicatat_pada: toJakartaIso(r.dicatat_pada),
});

const ringkas = (rows: ReturnType<typeof toPayroll>[]) => ({
  jumlah_pegawai: rows.length,
  total_bruto: rows.reduce((s, r) => s + Math.round(r.bruto * 100), 0) / 100,
  total_pph21: rows.reduce((s, r) => s + Math.round(r.pph21 * 100), 0) / 100,
  total_bersih: rows.reduce((s, r) => s + Math.round(r.gaji_bersih * 100), 0) / 100,
});

export const listPayroll = async (periode: string) => {
  const rows = (await repo.listPenggajian(`${periode}-01`)).map(toPayroll);
  return { periode, items: rows, ringkasan: ringkas(rows) };
};

/**
 * Hitung & simpan gaji semua pegawai AKTIF untuk satu bulan. Pegawai yang sudah dihitung
 * pada periode itu dilewati (gaji yang sudah tersimpan tidak dihitung ulang: nilainya
 * adalah salinan gaji, PTKP, dan PPh saat itu). Periode tidak boleh di bulan depan.
 */
export const generatePayroll = async (actor: AuthUser, periode: string) => {
  if (periode > todayJakarta().slice(0, 7)) {
    throw new DomainError('periode', 'Periode gaji tidak boleh lebih dari bulan ini.', 'ERR-VAL-05');
  }
  const tgl = `${periode}-01`;
  const akhirBulan = new Date(Date.UTC(Number(periode.slice(0, 4)), Number(periode.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);
  const [pegawai, sudah, a] = await Promise.all([repo.listPegawai(), repo.pegawaiSudahDigaji(tgl), aturanPajak()]);
  const aktif = pegawai.filter((p) => p.status === 'AKTIF' && (toDateOnly(p.tanggal_masuk) as string) <= akhirBulan);
  const baru = aktif.filter((p) => !sudah.has(p.pegawai_id.toLowerCase()));
  if (aktif.length === 0) throw Errors.flow('Tidak ada pegawai aktif pada periode ini.');

  await withTransaction(async (newRequest) => {
    for (const p of baru) {
      const g = hitungGaji(Number(p.gaji_pokok), Number(p.tunjangan), a);
      await repo.insertPenggajian(newRequest, {
        pegawai_id: p.pegawai_id,
        periode: tgl,
        gaji_pokok: Number(p.gaji_pokok),
        tunjangan: Number(p.tunjangan),
        ptkp_tahunan: a.ptkp,
        pph21: g.pph21,
        dicatat_oleh: actor.user_id,
      });
    }
  });
  return { ...(await listPayroll(periode)), baru: baru.length, dilewati: aktif.length - baru.length };
};
