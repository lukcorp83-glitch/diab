import React from 'react';
import { cn } from '../../lib/utils';

interface SkeletonProps {
  className?: string;
}

/**
 * Karta-szkielet z łagodnym efektem połysku (shimmer), wyciszonym automatycznie w trybie .eco-mode.
 */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'skeleton-shimmer relative overflow-hidden rounded-2xl bg-slate-200/75 dark:bg-slate-800/75',
        'before:absolute before:inset-0 before:-translate-x-full before:bg-gradient-to-r before:from-transparent before:via-white/40 dark:before:via-white/10 before:to-transparent before:animate-[shimmer_1.6s_infinite]',
        className
      )}
    />
  );
}

export function SkeletonCardList({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 bg-white/60 dark:bg-slate-900/60 flex items-center gap-3"
        >
          <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3 rounded-lg" />
            <Skeleton className="h-2.5 w-1/3 rounded-lg" />
          </div>
          <Skeleton className="w-12 h-7 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
  );
}
