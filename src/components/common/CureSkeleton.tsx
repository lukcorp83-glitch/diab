import React from 'react';
import { cn } from '../../lib/utils';

interface CureSkeletonProps {
  className?: string;
}

export function CureSkeleton({ className }: CureSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('cure-shimmer rounded-full', className)}
    />
  );
}

export function CureCardSkeleton({ className }: CureSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-[1.75rem] bg-slate-100/80 dark:bg-slate-900/65 p-5 space-y-3',
        className
      )}
    >
      <CureSkeleton className="h-3.5 w-28" />
      <CureSkeleton className="h-7 w-2/3 rounded-2xl" />
      <CureSkeleton className="h-3 w-full" />
      <CureSkeleton className="h-3 w-4/5" />
    </div>
  );
}

export function CureListSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('space-y-3', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-[1.5rem] bg-slate-100/80 dark:bg-slate-900/65 p-4 flex items-center gap-3"
        >
          <CureSkeleton className="w-10 h-10 rounded-2xl shrink-0" />
          <div className="flex-1 space-y-2">
            <CureSkeleton className="h-3.5 w-1/2" />
            <CureSkeleton className="h-2.5 w-3/4" />
          </div>
          <CureSkeleton className="h-6 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function CureWaveLoader({ className }: CureSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('inline-flex items-center gap-2', className)}
    >
      <svg
        viewBox="0 0 120 28"
        fill="none"
        className="w-24 h-7 overflow-visible"
      >
        <path
          d="M2 18 C 18 18, 22 6, 36 8 C 48 10, 52 22, 66 19 C 80 16, 86 4, 102 10 C 110 13, 114 15, 118 14"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-emerald-500/20 dark:text-emerald-400/20"
        />
        <path
          d="M2 18 C 18 18, 22 6, 36 8 C 48 10, 52 22, 66 19 C 80 16, 86 4, 102 10 C 110 13, 114 15, 118 14"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-emerald-500 dark:text-emerald-400 cure-wave-draw"
        />
      </svg>
    </div>
  );
}

export function CureViewFallback() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="w-full space-y-4 py-2 px-1"
    >
      <div className="flex items-center justify-center py-1">
        <CureWaveLoader />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <CureCardSkeleton className="lg:col-span-7 min-h-[156px]" />
        <CureCardSkeleton className="lg:col-span-5 min-h-[156px]" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <CureCardSkeleton className="min-h-[120px]" />
        <CureCardSkeleton className="min-h-[120px] hidden md:block" />
        <CureCardSkeleton className="min-h-[120px] hidden lg:block" />
      </div>
      <span className="sr-only">Ładowanie…</span>
    </div>
  );
}
