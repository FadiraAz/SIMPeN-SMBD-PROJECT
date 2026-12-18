const TOKEN_KEY = 'simpen.token';

/*
 * Token JWT disimpan di localStorage supaya sesi tetap ada setelah halaman di-refresh.
 * Setiap akses storage dibungkus try/catch: di jendela privat atau saat situs
 * diblokir, browser bisa melempar error. Bila itu terjadi, sesi hanya hidup
 * selama halaman belum di-refresh.
 */

let memoryToken: string | null = null;

export function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export function writeToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Storage tidak tersedia. Token tetap disimpan di memori.
  }
}
