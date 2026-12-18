import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { getMe, login as loginRequest, logout as logoutRequest, setUnauthorizedHandler } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import { navigate } from '../lib/router';
import { readToken, writeToken } from '../lib/session';
import type { AuthUser, LoginInput } from '../types';
import { AuthContext, type AuthContextValue, type AuthStatus } from './authContext';
import { useToast } from './toastContext';

/**
 * Mengelola sesi login (FSD-2.1, 2.2).
 *
 * - Token JWT disimpan di localStorage dan dikirim lewat header Authorization.
 * - Saat aplikasi dibuka, token diverifikasi ke GET /auth/me.
 * - Bila backend menjawab 401 untuk request yang membawa token, sesi dihapus
 *   dan pengguna diarahkan ke halaman login (ERR-AUTH-01/04).
 */
export default function AuthProvider({ children }: PropsWithChildren) {
  const { show } = useToast();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() => (readToken() ? 'checking' : 'guest'));
  const statusRef = useRef<AuthStatus>(status);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // 1) Tangani 401 dari request mana pun yang membawa token.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      const wasAuthenticated = statusRef.current === 'authenticated';
      writeToken(null);
      setUser(null);
      setStatus('guest');
      if (wasAuthenticated) {
        show({ type: 'error', message: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [show]);

  // 2) Verifikasi token yang tersimpan saat aplikasi pertama dibuka.
  useEffect(() => {
    let active = true;
    if (!readToken()) return;

    getMe()
      .then((response) => {
        if (!active) return;
        const { user_id, nama_lengkap, email, peran } = response.data;
        setUser({ user_id, nama_lengkap, email, peran });
        setStatus('authenticated');
      })
      .catch((error: unknown) => {
        if (!active) return;
        // 401 sudah ditangani handler di atas. Di sini kegagalan lain (mis. server mati).
        setUser(null);
        setStatus('guest');
        show({ type: 'error', message: `Gagal memuat data akun. ${getErrorMessage(error)}` });
      });

    return () => {
      active = false;
    };
  }, [show]);

  const login = useCallback(async (input: LoginInput): Promise<AuthUser> => {
    const response = await loginRequest(input);
    writeToken(response.data.token);
    setUser(response.data.user);
    setStatus('authenticated');
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    // Backend mencatat LOGOUT ke audit log. Bila gagal, logout di klien tetap jalan (FSD-2.1 EF-1).
    try {
      await logoutRequest();
    } catch {
      // abaikan
    }
    writeToken(null);
    setUser(null);
    setStatus('guest');
    show({ type: 'success', message: 'Anda sudah keluar.' });
    navigate('/login');
  }, [show]);

  const updateUser = useCallback((next: AuthUser) => setUser(next), []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, logout, updateUser }),
    [user, status, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
