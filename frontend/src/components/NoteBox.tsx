import type { ReactNode } from 'react';
import Icon, { type IconName } from './Icon';

interface NoteBoxProps {
  icon?: IconName;
  className?: string;
  children: ReactNode;
}

/** Kotak catatan ungu muda dengan garis tebal di kiri (mockup: info hak akses, aturan isian). */
export default function NoteBox({ icon = 'info', className = '', children }: NoteBoxProps) {
  return (
    <div
      className={`flex items-start gap-3 rounded-control border border-border border-l-4 border-l-primary bg-note-gradient px-4 py-3.5 text-sm leading-relaxed text-text ${className}`}
    >
      <Icon name={icon} size={17} className="mt-0.5 shrink-0 text-primary-dark" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}
