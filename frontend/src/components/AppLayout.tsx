import { useState, type ReactNode } from 'react';
import { useAuth } from '../context/authContext';
import { menuFor } from '../lib/menu';
import { roleLabels } from '../lib/permissions';
import type { Route } from '../lib/router';
import Icon from './Icon';
import Link from './Link';

interface AppLayoutProps {
  route: Route;
  children: ReactNode;
}

/** Inisial nama untuk avatar bulat di bilah atas ("Rina Wulandari" -> "RW"). */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/** Kotak logo "S" ungu. */
export function BrandMark({ className = 'h-10 w-10 rounded-xl text-lg' }: { className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center border border-white/20 bg-linear-to-br from-[#8d4be8] to-[#5a1bc6] font-black text-white shadow-[0_4px_14px_rgb(0_0_0_/_0.25)] ${className}`}
      aria-hidden="true"
    >
      S
    </span>
  );
}

/** Kerangka halaman setelah login: menu samping ungu tua + bilah atas + area konten. */
export default function AppLayout({ route, children }: AppLayoutProps) {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (!user) return null;
  const items = menuFor(user);
  const current = items.find((item) => item.activeOn.includes(route.name));

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
  };

  const nav = (
    <nav aria-label="Menu utama" className="thin-scroll flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
      {items.map((item) => {
        const active = item.activeOn.includes(route.name);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            onClick={() => setDrawerOpen(false)}
            className={`relative flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[0.9rem] transition ${
              active
                ? 'border-white/15 bg-white/12 font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.06)] before:absolute before:top-1/2 before:-left-px before:h-6 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-accent'
                : 'border-transparent text-sidebar-text/85 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Icon name={item.icon} size={18} className={active ? 'text-white' : 'text-sidebar-text/80'} />
            <span className="min-w-0">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="px-5 pt-6 pb-5">
      <div className="flex items-center gap-3">
        <BrandMark />
        <div className="min-w-0">
          <p className="text-xl leading-tight font-black tracking-tight text-white">SIMPeN</p>
          <p className="truncate text-xs text-sidebar-text/75">CV. Barokah Media Globalindo</p>
        </div>
      </div>
      <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-white">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
        Masuk sebagai {roleLabels[user.peran]}
      </p>
    </div>
  );

  const logoutButton = (
    <div className="border-t border-white/10 p-3">
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="flex w-full items-center gap-3 rounded-xl bg-white/6 px-3.5 py-2.5 text-left text-[0.9rem] text-sidebar-text/90 transition hover:bg-white/12 hover:text-white disabled:opacity-60"
      >
        <Icon name="logout" size={17} />
        {loggingOut ? 'Keluar…' : 'Keluar'}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:font-bold"
      >
        Lewati ke konten
      </a>

      {/* Desktop: menu samping tetap */}
      <aside className="hidden w-[17.5rem] shrink-0 bg-sidebar bg-sidebar-gradient lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="border-b border-white/10">{brand}</div>
        {nav}
        {logoutButton}
      </aside>

      {/* Ponsel/tablet: bilah atas + laci menu */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-sidebar bg-sidebar-gradient px-4 py-3 lg:hidden">
        <div className="flex items-center gap-3">
          <BrandMark className="h-9 w-9 rounded-xl text-base" />
          <div>
            <p className="text-lg leading-tight font-black text-white">SIMPeN</p>
            <p className="text-xs text-sidebar-text/80">{roleLabels[user.peran]}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="rounded-control p-2 text-white hover:bg-white/10"
          aria-label="Buka menu"
          aria-expanded={drawerOpen}
        >
          <Icon name="menu" size={22} />
        </button>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-sidebar/60" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 flex w-[min(17.5rem,85vw)] flex-col bg-sidebar bg-sidebar-gradient shadow-dialog">
            <div className="flex items-start justify-between border-b border-white/10 pr-3">
              {brand}
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="mt-6 rounded-control p-2 text-white hover:bg-white/10"
                aria-label="Tutup menu"
              >
                <Icon name="close" size={22} />
              </button>
            </div>
            {nav}
            {logoutButton}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Bilah atas desktop: letak halaman + pengguna yang sedang masuk */}
        <header className="sticky top-0 z-20 hidden h-[3.75rem] items-center justify-between gap-4 border-b border-border bg-surface/90 px-9 backdrop-blur lg:flex">
          <p className="flex min-w-0 items-center gap-2 text-sm">
            <span className="text-text-muted">SIMPeN</span>
            {current ? (
              <>
                <Icon name="chevronRight" size={13} className="shrink-0 text-text-muted/70" />
                <span className="truncate font-bold text-text">{current.label}</span>
              </>
            ) : null}
          </p>
          <div className="flex shrink-0 items-center gap-2.5 rounded-full border border-border bg-surface py-1 pr-4 pl-1 shadow-[0_1px_3px_rgb(45_0_104_/_0.06)]">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full bg-linear-to-br from-primary to-primary-light text-[0.7rem] font-black text-white"
              aria-hidden="true"
            >
              {initials(user.nama_lengkap)}
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-black text-text">{user.nama_lengkap}</span>
              <span className="block text-xs font-bold text-primary">{roleLabels[user.peran]}</span>
            </span>
          </div>
        </header>

        <main id="konten" className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-9">
          <div className="mx-auto w-full max-w-[90rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
