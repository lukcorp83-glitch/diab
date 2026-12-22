import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { ApkDownloadStatus, getApkDownloadStatus } from '../../utils/apkDownloader';
import { cn } from '../../lib/utils';

interface ApkDownloadProgressBarProps {
  active: boolean;
  className?: string;
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ApkDownloadProgressBar({ active, className }: ApkDownloadProgressBarProps) {
  const { t } = useTranslation();
  const isNative = Capacitor.isNativePlatform();
  const [status, setStatus] = useState<ApkDownloadStatus>({
    status: 'pending',
    progress: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
  });

  useEffect(() => {
    if (!active || !isNative) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setInterval> | null = null;

    const poll = async () => {
      const next = await getApkDownloadStatus();
      if (cancelled) return;
      setStatus(next);
      if ((next.status === 'successful' || next.status === 'failed') && timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    poll();
    timerId = setInterval(poll, 450);

    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
    };
  }, [active, isNative]);

  if (!active) return null;

  if (!isNative) {
    return (
      <div className={cn('p-3 rounded-2xl bg-sky-500/10 dark:bg-sky-500/15 border border-sky-500/25 space-y-2 text-left', className)}>
        <div className="flex items-center justify-between text-[11px] font-bold text-sky-700 dark:text-sky-300">
          <span className="flex items-center gap-1.5">
            <Loader2 size={13} className="animate-spin shrink-0" />
            {t('auto.apk_bar_browser', { defaultValue: 'Pobieranie rozpoczęte w przeglądarce...' })}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-sky-500/20 overflow-hidden relative">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '200%' }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
            className="h-full w-1/2 rounded-full bg-sky-500"
          />
        </div>
      </div>
    );
  }

  const isFailed = status.status === 'failed';
  const isDone = status.status === 'successful';
  const isIndeterminate = !isDone && !isFailed && (status.status === 'pending' || status.status === 'idle' || status.totalBytes <= 0);
  const pct = isDone ? 100 : Math.max(0, Math.min(100, status.progress));

  const label = isFailed
    ? t('auto.apk_bar_failed', { defaultValue: 'Błąd pobierania — użyj linku awaryjnego poniżej' })
    : isDone
      ? t('auto.apk_bar_done', { defaultValue: 'Pobrano! Uruchamiam instalator...' })
      : status.status === 'paused'
        ? t('auto.apk_bar_paused', { defaultValue: 'Pobieranie wstrzymane...' })
        : isIndeterminate
          ? t('auto.apk_bar_prep', { defaultValue: 'Przygotowywanie pobierania...' })
          : t('auto.apk_bar_dl', { defaultValue: 'Pobieranie aplikacji...' });

  return (
    <div
      className={cn(
        'p-3.5 rounded-2xl border text-left space-y-2',
        isFailed
          ? 'bg-rose-500/10 dark:bg-rose-500/20 border-rose-500/30'
          : 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500/30',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-bold">
        <span
          className={cn(
            'flex items-center gap-1.5 min-w-0 truncate',
            isFailed ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'
          )}
        >
          {isFailed ? (
            <AlertTriangle size={15} className="shrink-0" />
          ) : isDone ? (
            <CheckCircle2 size={15} className="shrink-0" />
          ) : (
            <Loader2 size={15} className="animate-spin shrink-0" />
          )}
          <span className="truncate">{label}</span>
        </span>
        {!isFailed && !isIndeterminate && (
          <span className="text-[11px] font-black tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0">
            {pct}%
          </span>
        )}
      </div>

      <div
        className={cn(
          'h-2.5 w-full rounded-full overflow-hidden relative',
          isFailed ? 'bg-rose-500/20' : 'bg-emerald-500/20 dark:bg-emerald-950/60'
        )}
      >
        {isIndeterminate ? (
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '200%' }}
            transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
            className="h-full w-1/2 rounded-full bg-emerald-500"
          />
        ) : (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${isFailed ? 100 : pct}%` }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className={cn(
              'h-full rounded-full',
              isFailed ? 'bg-rose-500' : 'bg-emerald-500'
            )}
          />
        )}
      </div>

      {status.totalBytes > 0 && !isFailed && (
        <div className="flex justify-between items-center text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
          <span>{formatMb(status.bytesDownloaded)} / {formatMb(status.totalBytes)}</span>
          {!isDone && <span>{t('auto.apk_bar_mgr', { defaultValue: 'Systemowy menedżer pobierania' })}</span>}
        </div>
      )}
    </div>
  );
}
