import * as salesRepo from '../repositories/sales';
import * as suppliesRepo from '../repositories/supplies';
import { toDateOnly, toMoney } from '../utils/format';
import { ReportQuery } from '../schemas/transactions';
import { METODE } from '../domain/Pengadaan';

const KOSONG = 'Tidak ada data pada periode terpilih.';

/*
 * FSD-2.15 / 2.16. Ringkasan (total & per tanggal) berasal dari stored procedure
 * sesuai TSD. Field `rincian` (daftar per transaksi/supply) adalah tambahan untuk
 * tabel rekap di mockup SCR-12/13 (kolom Tanggal, No., Pihak, Total, Detail).
 */

export const salesReport = async (q: ReportQuery) => {
  const [rekap, rincian] = await Promise.all([
    salesRepo.rekap(q.tanggal_awal, q.tanggal_akhir),
    salesRepo.listForPeriod(q.tanggal_awal, q.tanggal_akhir),
  ]);
  return {
    data: {
      tanggal_awal: q.tanggal_awal,
      tanggal_akhir: q.tanggal_akhir,
      total_transaksi: rekap.total,
      total_nilai: toMoney(rekap.nilai) as number,
      items: rekap.perTanggal.map((r) => ({
        tanggal: toDateOnly(r.tanggal),
        jumlah_transaksi: r.jumlah_transaksi,
        total_nilai: toMoney(r.total_nilai) as number,
      })),
      per_metode: METODE.map((metode) => {
        const baris = rincian.filter((r) => r.metode === metode);
        return {
          metode,
          jumlah_transaksi: baris.length,
          // Dijumlahkan dalam sen agar tidak meleset karena pecahan desimal.
          total_nilai: baris.reduce((s, r) => s + Math.round(Number(r.total_harga) * 100), 0) / 100,
        };
      }),
      rincian: rincian.map((r) => ({
        transaksi_id: r.transaksi_id,
        no_transaksi: r.no_transaksi,
        tanggal: toDateOnly(r.tanggal),
        nama_konsumen: r.nama_konsumen,
        kedudukan_konsumen: r.kedudukan_konsumen,
        no_paket: r.no_paket,
        metode: r.metode,
        kondisi: r.kondisi,
        total_harga: toMoney(r.total_harga) as number,
      })),
    },
    message: rekap.total === 0 ? KOSONG : 'OK',
  };
};

export const suppliesReport = async (q: ReportQuery) => {
  const [rekap, rincian] = await Promise.all([
    suppliesRepo.rekap(q.tanggal_awal, q.tanggal_akhir),
    suppliesRepo.listForPeriod(q.tanggal_awal, q.tanggal_akhir),
  ]);
  return {
    data: {
      tanggal_awal: q.tanggal_awal,
      tanggal_akhir: q.tanggal_akhir,
      total_supply: rekap.total,
      total_nilai: toMoney(rekap.nilai) as number,
      items: rekap.perTanggal.map((r) => ({
        tanggal: toDateOnly(r.tanggal),
        jumlah_supply: r.jumlah_supply,
        total_nilai: toMoney(r.total_nilai) as number,
      })),
      rincian: rincian.map((r) => ({
        supply_id: r.supply_id,
        no_supply: r.no_supply,
        tanggal: toDateOnly(r.tanggal),
        nama_supplier: r.nama_supplier,
        total_harga: toMoney(r.total_harga) as number,
      })),
    },
    message: rekap.total === 0 ? KOSONG : 'OK',
  };
};
