import Icon from '../components/Icon';
import Link from '../components/Link';
import NoteBox from '../components/NoteBox';
import { useAuth } from '../context/authContext';
import { menuFor } from '../lib/menu';
import { accessSummary, roleLabels } from '../lib/permissions';
import { cardBase, iconTile } from '../lib/styles';

/** SCR-02 Beranda: kartu pintasan sesuai hak akses (FSD-2.2). */
export default function BerandaPage() {
  const { user } = useAuth();
  if (!user) return null;
  const shortcuts = menuFor(user).filter((item) => item.to !== '/beranda');

  return (
    <>
      <section className="relative mb-6 flex flex-col gap-5 overflow-hidden rounded-card bg-primary bg-brand-gradient px-6 py-7 text-white shadow-button sm:px-7 md:flex-row md:items-center md:justify-between">
        <span
          className="pointer-events-none absolute -top-24 right-1/4 h-64 w-64 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div className="relative min-w-0">
          <h1 className="font-heading text-[1.75rem] leading-tight font-black tracking-tight sm:text-[2rem]">Beranda</h1>
          <p className="mt-1.5 text-sm text-white/85 sm:text-[0.95rem]">Pilih menu yang ingin Anda buka</p>
        </div>
        <div className="relative rounded-xl border border-white/20 bg-white/12 px-5 py-4 backdrop-blur-sm md:min-w-[15rem] md:max-w-[22rem]">
          <p className="text-lg leading-snug font-black">{user.nama_lengkap}</p>
          <p className="mt-1.5 inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
            {roleLabels[user.peran]}
          </p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shortcuts.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`${cardBase} group flex min-h-[10.5rem] flex-col px-6 py-5 transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_14px_30px_rgb(74_13_156_/_0.12)] focus-visible:outline-2 focus-visible:outline-primary`}
          >
            <span className={iconTile}>
              <Icon name={item.icon} size={19} />
            </span>
            <h2 className="mt-5 text-lg leading-snug font-black text-text">{item.label}</h2>
            <p className="mt-1 text-sm text-text-muted">{item.description}</p>
            <p className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-black text-primary-dark">
              Buka halaman
              <Icon name="arrowRight" size={15} className="transition group-hover:translate-x-0.5" />
            </p>
          </Link>
        ))}
      </div>

      <NoteBox icon="shield" className="mt-6">
        {accessSummary(user.peran)}
      </NoteBox>
    </>
  );
}
