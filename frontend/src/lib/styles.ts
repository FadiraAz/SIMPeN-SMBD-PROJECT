// Kumpulan kelas Tailwind yang dipakai berulang. Seluruh warna berasal dari @theme di index.css.

const inputBase =
  'w-full h-11 rounded-control border bg-surface px-3.5 text-sm text-text outline-none transition placeholder:text-text-muted/70 hover:border-primary/40 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-primary-softer disabled:opacity-70 disabled:hover:border-input';

export function inputClass(hasError: boolean): string {
  return `${inputBase} ${hasError ? 'border-danger hover:border-danger focus:border-danger focus:ring-danger/15' : 'border-input'}`;
}

export const buttonPrimary =
  'inline-flex h-11 items-center justify-center gap-2 rounded-control bg-primary bg-button-gradient px-5 text-sm font-bold text-white shadow-button transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none disabled:hover:brightness-100';

export const buttonSecondary =
  'inline-flex h-11 items-center justify-center gap-2 rounded-control border border-input bg-surface px-5 text-sm font-bold text-text transition hover:border-primary/40 hover:bg-primary-softer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60';

export const buttonDanger =
  'inline-flex h-11 items-center justify-center gap-2 rounded-control bg-danger px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgb(192_57_43_/_0.25)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none';

/** Tombol kecil bergaris di dalam tabel (Ubah, Detail, Lihat). */
export const buttonGhost =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-primary-softer px-2.5 text-[0.8rem] font-bold whitespace-nowrap text-primary-dark transition hover:border-primary/40 hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50';

/** Varian merah untuk aksi yang membatasi (mis. Nonaktifkan). */
export const buttonGhostDanger =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-danger/25 bg-danger-bg/60 px-2.5 text-[0.8rem] font-bold whitespace-nowrap text-danger transition hover:border-danger/50 hover:bg-danger-bg disabled:cursor-not-allowed disabled:opacity-50';

/** Varian terisi, dipakai untuk baris yang sedang dibuka. */
export const buttonGhostActive =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-primary-dark bg-primary-dark px-2.5 text-[0.8rem] font-bold whitespace-nowrap text-white transition hover:bg-primary';

export const cardBase = 'rounded-card border border-border bg-surface shadow-card';

/** Kartu filter di atas tabel. */
export const filterCard = `${cardBase} mb-5 grid gap-4 px-5 py-5 sm:px-6`;

/** Kotak ikon ungu muda (kartu Beranda). */
export const iconTile =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/10 bg-primary-soft text-primary-dark';

/** Chip kecil ungu muda (kategori, label). */
export const chip =
  'inline-flex items-center rounded-full border border-primary/15 bg-primary-soft px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-primary-dark';

// Tabel ala mockup: kepala ungu muda, baris dipisah garis tipis.
// `relative`: elemen sr-only (absolute) di dalam tabel ikut terpotong oleh area scroll,
// sehingga tidak melebarkan halaman di layar sempit.
export const tableWrap = 'relative overflow-x-auto rounded-card border border-border bg-surface shadow-card';
export const tableBase = 'w-full min-w-[640px] border-collapse text-left text-sm';
export const thBase = 'bg-surface-muted px-4 py-3.5 font-bold text-text';
export const tdBase = 'border-t border-line px-4 py-3.5 align-middle';
/** Baris jumlah di bawah tabel (Total, Total periode). */
export const tfootCell = 'border-t border-border bg-surface-muted px-4 py-3.5';
