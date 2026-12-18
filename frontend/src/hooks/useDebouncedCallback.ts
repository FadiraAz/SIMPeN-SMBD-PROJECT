import { useCallback, useEffect, useRef } from 'react';

/**
 * Menunda pemanggilan `fn` sampai pengguna berhenti mengetik selama `delay` ms.
 * Dipakai untuk pencarian langsung: hasil muncul tanpa menekan Enter/Terapkan,
 * tetapi server tidak dibebani satu permintaan per huruf.
 * Timer dibersihkan otomatis saat halaman ditutup.
 */
export function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => void, delay = 350) {
  const latest = useRef(fn);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  const cancel = useCallback(() => clearTimeout(timer.current), []);
  const run = useCallback(
    (...args: A) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => latest.current(...args), delay);
    },
    [delay],
  );

  return { run, cancel };
}
