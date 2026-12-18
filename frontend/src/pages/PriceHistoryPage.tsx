import { useState, type FormEvent } from 'react';
import FormField from '../components/FormField';
import { fieldA11y } from '../lib/fieldA11y';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../components/StatePanel';
import { useApiQuery } from '../hooks/useApiQuery';
import { listAllProducts, listPriceHistories } from '../lib/api';
import { formatRupiah, formatWaktu } from '../lib/format';
import { buttonPrimary, chip, filterCard, inputClass, tableBase, tableWrap, tdBase, thBase } from '../lib/styles';
import { checkPeriod } from '../lib/validation';
import type { PriceHistoryQuery } from '../types';

const fetchAllProducts = () => listAllProducts().then((data) => ({ data, meta: null, message: 'OK' }));

/** SCR-05 Histori Harga (FSD-2.17). Read-only, terbaru di atas. */
export default function PriceHistoryPage() {
  const [produkId, setProdukId] = useState('');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [periodError, setPeriodError] = useState('');
  const [query, setQuery] = useState<PriceHistoryQuery>({ page: 1, per_page: 15 });

  const products = useApiQuery(fetchAllProducts, null);
  const histories = useApiQuery(listPriceHistories, query);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const error = checkPeriod(awal, akhir);
    setPeriodError(error ?? '');
    if (error) return;
    setQuery({
      produk_id: produkId || undefined,
      tanggal_awal: awal || undefined,
      tanggal_akhir: akhir || undefined,
      page: 1,
      per_page: 15,
    });
  };

  return (
    <>
      <PageHeader title="Histori Harga" subtitle="Perubahan harga masuk dan harga jual (termasuk operasional, untung, PPN), terbaru di atas" />

      <form
        onSubmit={apply}
        noValidate
        className={`${filterCard} md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_auto] xl:items-start`}
      >
        <FormField id="produk" label="Produk">
          <select id="produk" className={inputClass(false)} value={produkId} onChange={(e) => setProdukId(e.target.value)}>
            <option value="">Semua produk</option>
            {(products.data ?? []).map((p) => (
              <option key={p.produk_id} value={p.produk_id}>
                {p.nama_produk}
                {p.status === 'NONAKTIF' ? ' (nonaktif)' : ''}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="tanggal_awal" label="Tanggal awal" error={periodError}>
          <input
            {...fieldA11y('tanggal_awal', periodError)}
            type="date"
            className={inputClass(Boolean(periodError))}
            value={awal}
            onChange={(e) => setAwal(e.target.value)}
          />
        </FormField>
        <FormField id="tanggal_akhir" label="Tanggal akhir">
          <input
            id="tanggal_akhir"
            type="date"
            className={inputClass(Boolean(periodError))}
            value={akhir}
            onChange={(e) => setAkhir(e.target.value)}
          />
        </FormField>
        <button type="submit" className={`${buttonPrimary} xl:mt-[1.625rem] xl:w-44`}>
          Tampilkan
        </button>
      </form>

      {histories.error ? (
        <ErrorState error={histories.error} onRetry={histories.reload} />
      ) : histories.isLoading && !histories.data ? (
        <LoadingState />
      ) : histories.data && histories.data.length === 0 ? (
        <EmptyState message={histories.message || 'Belum ada perubahan harga.'} />
      ) : histories.data ? (
        <>
          <div className={`${tableWrap} ${histories.isLoading ? 'opacity-60' : ''}`} aria-busy={histories.isLoading}>
            <table className={tableBase}>
              <thead>
                <tr>
                  <th className={thBase}>Waktu</th>
                  <th className={thBase}>Produk</th>
                  <th className={`${thBase} text-right`}>Harga masuk</th>
                  <th className={`${thBase} text-right`}>Harga jual lama</th>
                  <th className={`${thBase} text-right`}>Harga jual baru</th>
                  <th className={thBase}>Pengguna</th>
                </tr>
              </thead>
              <tbody>
                {histories.data.map((h) => {
                  // Arah perubahan: turun = hijau, naik = ungu (sesuai mockup).
                  const turun = h.harga_lama !== null && h.harga_baru < h.harga_lama;
                  const naik = h.harga_lama !== null && h.harga_baru > h.harga_lama;
                  return (
                    <tr key={h.riwayat_id} className="transition hover:bg-primary-softer/50">
                      <td className={`${tdBase} whitespace-nowrap text-text-muted`}>{formatWaktu(h.waktu_perubahan)}</td>
                      <td className={`${tdBase} font-bold`}>{h.nama_produk}</td>
                      <td className={`${tdBase} tabular text-right whitespace-nowrap`}>
                        {h.harga_modal_baru === null ? (
                          '-'
                        ) : h.harga_modal_lama !== null && h.harga_modal_lama !== h.harga_modal_baru ? (
                          <>
                            <span className="text-text-muted line-through decoration-text-muted/60">
                              {formatRupiah(h.harga_modal_lama)}
                            </span>{' '}
                            {formatRupiah(h.harga_modal_baru)}
                          </>
                        ) : (
                          formatRupiah(h.harga_modal_baru)
                        )}
                      </td>
                      <td className={`${tdBase} tabular text-right text-text-muted`}>
                        {h.harga_lama === null ? (
                          <span className={chip}>Harga awal</span>
                        ) : (
                          <span className="line-through decoration-text-muted/60">{formatRupiah(h.harga_lama)}</span>
                        )}
                      </td>
                      <td
                        className={`${tdBase} tabular text-right font-black ${
                          turun ? 'text-success' : naik ? 'text-primary-dark' : 'text-text'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {formatRupiah(h.harga_baru)}
                          {turun ? <Icon name="trendingDown" size={15} /> : naik ? <Icon name="trendingUp" size={15} /> : null}
                        </span>
                      </td>
                      <td className={tdBase}>{h.diubah_oleh}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {histories.meta ? (
            <Pagination meta={histories.meta} onChange={(page) => setQuery((q) => ({ ...q, page }))} />
          ) : null}
        </>
      ) : null}
    </>
  );
}
