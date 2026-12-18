import React from 'react';
import { cn } from '../../lib/utils';

export type EmptyStateVariant = 'history' | 'shortcuts' | 'reports' | 'notifications';

interface EmptyStateIllustrationProps {
  variant: EmptyStateVariant;
  className?: string;
}

export default function EmptyStateIllustration({ variant, className }: EmptyStateIllustrationProps) {
  return (
    <div
      className={cn(
        'relative flex items-center justify-center w-20 h-20 rounded-[1.75rem] bg-accent-500/10 dark:bg-accent-500/15 text-accent-500',
        className
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-1.5 rounded-[1.35rem] bg-white/70 dark:bg-slate-900/60" />

      {variant === 'history' && (
        <svg viewBox="0 0 64 64" className="relative z-10 w-12 h-12" fill="none">
          <rect x="14" y="10" width="36" height="44" rx="8" className="fill-accent-500/15 stroke-accent-500" strokeWidth="2.5" />
          <path d="M22 22h20M22 31h14" className="stroke-accent-500" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M22 42l5-4 4 3 7-6 4 3" className="stroke-emerald-500" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="46" cy="46" r="7" className="fill-white dark:fill-slate-900 stroke-accent-500" strokeWidth="2.2" />
          <path d="M46 42.5v3.5l2.5 1.5" className="stroke-accent-500" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}

      {variant === 'shortcuts' && (
        <svg viewBox="0 0 64 64" className="relative z-10 w-12 h-12" fill="none">
          <circle cx="32" cy="34" r="18" className="fill-amber-500/15 stroke-amber-500" strokeWidth="2.5" />
          <circle cx="32" cy="34" r="11" className="stroke-amber-500/50" strokeWidth="2" strokeDasharray="3 3" />
          <path d="M24 14v8M28 14v8M26 14v20" className="stroke-accent-500" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M39 14c2.5 0 4 2 4 5v15" className="stroke-emerald-500" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}

      {variant === 'reports' && (
        <svg viewBox="0 0 64 64" className="relative z-10 w-12 h-12" fill="none">
          <rect x="12" y="14" width="40" height="36" rx="9" className="fill-indigo-500/15 stroke-indigo-500" strokeWidth="2.5" />
          <path d="M18 39l8-9 7 5 9-11 4 4" className="stroke-indigo-500" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="42" cy="24" r="3" className="fill-emerald-500" />
          <path d="M48 11l1.2 2.8 2.8 1.2-2.8 1.2L48 19l-1.2-2.8L44 15l2.8-1.2L48 11z" className="fill-amber-400" />
        </svg>
      )}

      {variant === 'notifications' && (
        <svg viewBox="0 0 64 64" className="relative z-10 w-12 h-12" fill="none">
          <path
            d="M32 13c-7.5 0-13 5.5-13 13v8l-3.5 5.5A1.5 1.5 0 0 0 16.8 42h30.4a1.5 1.5 0 0 0 1.3-2.5L45 34v-8c0-7.5-5.5-13-13-13Z"
            className="fill-accent-500/15 stroke-accent-500"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M27.5 46a4.5 4.5 0 0 0 9 0" className="stroke-accent-500" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="44" cy="18" r="4" className="fill-emerald-500" />
        </svg>
      )}
    </div>
  );
}
