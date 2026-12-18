import type { PageMeta } from '../types';
import Icon from './Icon';

interface PaginationProps {
  meta: PageMeta;
  onChange: (page: number) => void;
}

const baseButton =
  'inline-flex h-9 items-center justify-center rounded-lg border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40';
const navButton = `${baseButton} gap-1 border-border bg-surface px-3 text-text hover:border-primary/40 hover:bg-primary-softer`;
const pageButton = `${baseButton} min-w-9 px-2 tabular`;

/** Nomor halaman yang ditampilkan: semua bila sedikit, selain itu awal, akhir, dan sekitar halaman aktif. */
function pageList(current: number, last: number): (number | 'gap')[] {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const pages = new Set([1, last, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (current >= last - 2) [last - 3, last - 2, last - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b);
  const result: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push('gap');
    result.push(p);
  });
  return result;
}

export default function Pagination({ meta, onChange }: PaginationProps) {
  if (meta.total === 0) return null;
  const from = (meta.current_page - 1) * meta.per_page + 1;
  const to = Math.min(meta.current_page * meta.per_page, meta.total);

  return (
    <nav
      aria-label="Paginasi"
      className="mt-4 flex flex-col items-center justify-between gap-3 text-sm text-text-muted sm:flex-row"
    >
      <p>
        Menampilkan <span className="font-bold text-text">{from}</span>–<span className="font-bold text-text">{to}</span>{' '}
        dari <span className="font-bold text-text">{meta.total}</span> data
      </p>
      {meta.last_page > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            className={navButton}
            onClick={() => onChange(meta.current_page - 1)}
            disabled={meta.current_page <= 1}
          >
            <Icon name="chevronLeft" size={15} />
            Sebelumnya
          </button>
          {pageList(meta.current_page, meta.last_page).map((p, i) =>
            p === 'gap' ? (
              <span key={`gap-${i}`} className="px-1 text-text-muted" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                aria-current={p === meta.current_page ? 'page' : undefined}
                className={`${pageButton} ${
                  p === meta.current_page
                    ? 'border-primary-dark bg-primary-dark text-white shadow-button'
                    : 'border-border bg-surface text-text hover:border-primary/40 hover:bg-primary-softer'
                }`}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            className={navButton}
            onClick={() => onChange(meta.current_page + 1)}
            disabled={meta.current_page >= meta.last_page}
          >
            Berikutnya
            <Icon name="chevronRight" size={15} />
          </button>
        </div>
      ) : null}
    </nav>
  );
}
