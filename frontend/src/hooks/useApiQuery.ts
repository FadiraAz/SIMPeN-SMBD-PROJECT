import { useCallback, useEffect, useState } from 'react';
import type { ApiResponse } from '../lib/api';
import { toError } from '../lib/errors';
import type { PageMeta } from '../types';

interface Settled<T> {
  /** Kunci request yang menghasilkan data ini (parameter + nomor reload). */
  key: string;
  data: T | null;
  meta: PageMeta | null;
  message: string;
  error: Error | null;
}

/**
 * Mengambil data dari satu endpoint GET.
 *
 * - `params` di-serialisasi menjadi kunci; saat berubah, request baru dikirim.
 * - Status loading diturunkan dari perbandingan kunci, bukan disimpan manual,
 *   sehingga data lama tetap tampil sampai data baru datang.
 * - `enabled = false` menunda request (mis. menunggu pengguna menekan "Tampilkan").
 */
export function useApiQuery<T, P>(
  fetcher: (params: P) => Promise<ApiResponse<T>>,
  params: P,
  enabled = true,
) {
  const paramsKey = JSON.stringify(params ?? null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${paramsKey}#${reloadKey}`;
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    fetcher(JSON.parse(paramsKey) as P)
      .then((response) => {
        if (!active) return;
        setSettled({ key: requestKey, data: response.data, meta: response.meta, message: response.message, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSettled({ key: requestKey, data: null, meta: null, message: '', error: toError(error) });
      });

    return () => {
      active = false;
    };
    // fetcher sengaja tidak dimasukkan: fungsi API bersifat statis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey, requestKey, enabled]);

  const reload = useCallback(() => setReloadKey((current) => current + 1), []);
  const isCurrent = settled?.key === requestKey;

  return {
    data: settled?.data ?? null,
    meta: settled?.meta ?? null,
    message: settled?.message ?? '',
    isLoading: enabled && !isCurrent,
    error: isCurrent ? (settled?.error ?? null) : null,
    reload,
  };
}
