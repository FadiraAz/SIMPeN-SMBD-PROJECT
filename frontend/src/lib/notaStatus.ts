import type { NotaStatusFilter } from '../types';

/** Label status pemeriksaan nota (BELUM = belum ada nota). */
export const notaStatusLabel: Record<NotaStatusFilter, string> = {
  BELUM: 'Belum ada nota',
  MENUNGGU: 'Menunggu pemeriksaan',
  DITERIMA: 'Diterima',
  DITOLAK: 'Ditolak',
};
