import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import {
  Utensils,
  Settings,
  X,
  Activity,
  Calculator,
  Bell,
  Pill,
  Globe,
  HelpCircle,
  Smartphone,
  Signal,
  ShoppingBag,
  Trophy,
  Facebook,
  BarChart2,
  Dumbbell,
  User,
  Droplets,
  FileText,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { APP_VERSION, IS_BETA_CHANNEL, FACEBOOK_GROUP_URL, FACEBOOK_GROUP_URL_EN } from '../constants';
import { UserSettings } from '../types';
import { useLogsStore } from '../stores/useLogsStore';
import { InfusionAnalysisService } from '../services/infusionAnalysisService';
import Logo from './Logo';
import { Haptics } from '../lib/haptics';
import { useTranslation } from 'react-i18next';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  changeTab: (tab: string) => void;
  onAction?: (action: string) => void;
  theme: 'light' | 'dark' | 'system';
  isChildMode?: boolean;
  settings?: UserSettings;
}

interface SidebarTileItem {
  id: string;
  label: string;
  tab: string;
  action: string;
  icon: React.ReactNode;
  accentClass: string;
}

export default function Sidebar({
  isOpen,
  onClose,
  changeTab,
  onAction,
  theme,
  isChildMode,
  settings,
}: SidebarProps) {
  const { t, i18n } = useTranslation();
  const dragControls = useDragControls();
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isFollower = Boolean(settings?.followerMode);
  const logs = useLogsStore((state) => state.logs);
  const showInfusionTile = !isFollower && (!settings?.treatmentMode || settings.treatmentMode === 'pump');

  // Statystyka bieżącego wkłucia (liczona wyłącznie gdy menu jest otwarte)
  const infusionSummary = useMemo(() => {
    if (!isOpen || !showInfusionTile) return null;
    try {
      return InfusionAnalysisService.analyze(logs, settings).currentSite;
    } catch {
      return null;
    }
  }, [isOpen, showInfusionTile, logs, settings]);

  // Najbliższy termin refundacji (tylko jeśli użytkownik ma ustawioną datę)
  const reimbursementInfo = useMemo(() => {
    if (!isOpen || !settings) return null;
    const now = Date.now();
    let bestDays: number | null = null;
    let bestLabel = '';

    if (settings.reimbursementEndDate) {
      const ts = new Date(settings.reimbursementEndDate).getTime();
      if (Number.isFinite(ts)) {
        bestDays = Math.ceil((ts - now) / (1000 * 60 * 60 * 24));
        bestLabel = settings.reimbursementNotes?.trim() || t('sidebar.reimbursement_label', { defaultValue: 'Refundacja' });
      }
    }

    if (Array.isArray(settings.inventory)) {
      for (const item of settings.inventory) {
        if (item?.isReimbursed && item?.reimbursementEndDate) {
          const ts = new Date(item.reimbursementEndDate).getTime();
          if (Number.isFinite(ts)) {
            const d = Math.ceil((ts - now) / (1000 * 60 * 60 * 24));
            if (bestDays === null || d < bestDays) {
              bestDays = d;
              bestLabel = item.name || t('sidebar.reimbursement_label', { defaultValue: 'Refundacja' });
            }
          }
        }
      }
    }

    if (bestDays === null) return null;
    return { daysLeft: bestDays, label: bestLabel };
  }, [isOpen, settings, t]);

  const allCategories: SidebarTileItem[] = [
    {
      id: 'tutorial',
      label: t('auto.baza_wiedzy', { defaultValue: 'Baza Wiedzy' }),
      tab: 'profile',
      action: 'tutorial',
      icon: <HelpCircle size={16} />,
      accentClass: 'bg-indigo-500/12 text-indigo-500',
    },
    {
      id: 'account',
      label: t('auto.profil_i_zakresy', { defaultValue: 'Profil i Zakresy' }),
      tab: 'profile',
      action: 'account',
      icon: <User size={16} />,
      accentClass: 'bg-blue-500/12 text-blue-500',
    },
    {
      id: 'training',
      label: t('auto.trening', { defaultValue: 'Trening' }),
      tab: 'profile',
      action: 'training',
      icon: <Dumbbell size={16} />,
      accentClass: 'bg-emerald-500/12 text-emerald-500',
    },
    ...(isChildMode
      ? [
          {
            id: 'shop',
            label: t('auto.sklepik', { defaultValue: 'Sklepik' }),
            tab: 'profile',
            action: 'shop',
            icon: <ShoppingBag size={16} />,
            accentClass: 'bg-amber-500/12 text-amber-500',
          },
          {
            id: 'achievements',
            label: t('sidebar.items.achievements', { defaultValue: 'Osiągnięcia' }),
            tab: 'achievements',
            action: '',
            icon: <Trophy size={16} />,
            accentClass: 'bg-orange-500/12 text-orange-500',
          },
        ]
      : []),
    {
      id: 'notifications',
      label: t('auto.centrum_powiadomien', { defaultValue: 'Centrum powiadomień' }),
      tab: 'profile',
      action: 'notifications',
      icon: <Bell size={16} />,
      accentClass: 'bg-amber-500/12 text-amber-500',
    },
    {
      id: 'devices',
      label: t('auto.osprzęt', { defaultValue: 'Osprzęt' }),
      tab: 'profile',
      action: 'devices',
      icon: <Signal size={16} />,
      accentClass: 'bg-indigo-500/12 text-indigo-500',
    },
    {
      id: 'stats',
      label: t('auto.statystyki_i_dziennik', { defaultValue: 'Statystyki i Dziennik' }),
      tab: 'profile',
      action: 'stats',
      icon: <BarChart2 size={16} />,
      accentClass: 'bg-indigo-600/12 text-indigo-500',
    },
    {
      id: 'meds',
      label: t('auto.leki', { defaultValue: 'Leki' }),
      tab: 'profile',
      action: 'meds',
      icon: <Pill size={16} />,
      accentClass: 'bg-teal-500/12 text-teal-500',
    },
    {
      id: 'api',
      label: t('auto.polaczenia_i_parowanie', { defaultValue: 'Połączenia i Parowanie' }),
      tab: 'profile',
      action: 'api',
      icon: <Globe size={16} />,
      accentClass: 'bg-sky-500/12 text-sky-500',
    },
    {
      id: 'android',
      label: t('auto.aplikacja', { defaultValue: 'Aplikacja' }),
      tab: 'profile',
      action: 'android',
      icon: <Smartphone size={16} />,
      accentClass: 'bg-green-500/12 text-green-500',
    },
    {
      id: 'system',
      label: t('profile.tab_system', { defaultValue: 'Ustawienia' }),
      tab: 'profile',
      action: 'system',
      icon: <Settings size={16} />,
      accentClass: 'bg-slate-500/12 text-slate-600 dark:text-slate-300',
    },
  ];

  const items = isFollower
    ? allCategories.filter((c) => ['system', 'android', 'account', 'devices', 'notifications'].includes(c.id))
    : allCategories;

  const handleTileClick = (item: SidebarTileItem) => {
    Haptics.light();
    changeTab(item.tab);
    if (item.action && onAction) {
      onAction(item.action);
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 pt-safe pb-safe bg-slate-900/55 z-[100]"
          />

          <motion.div
            initial={isMobile ? { y: '22%', scale: 0.9, opacity: 0 } : { x: '-100%', opacity: 0.9 }}
            animate={isMobile ? { y: 0, scale: 1, opacity: 1 } : { x: 0, opacity: 1 }}
            exit={isMobile ? { y: '20%', scale: 0.92, opacity: 0 } : { x: '-100%', opacity: 0.9 }}
            transition={{ type: 'spring', damping: 30, stiffness: 320, mass: 0.85 }}
            style={isMobile ? { transformOrigin: '92% 92%' } : undefined}
            drag={isMobile ? 'y' : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.55 }}
            onDragEnd={(_e, info) => {
              if (isMobile && (info.offset.y > 85 || info.velocity.y > 420)) {
                Haptics.light();
                onClose();
              }
            }}
            className={cn(
              'gpu-layer will-change-transform fixed z-[110] flex flex-col shadow-2xl bg-white dark:bg-[var(--app-bg-dark,#0f172a)]',
              isMobile
                ? 'left-0 right-0 bottom-0 max-h-[86dvh] rounded-t-[2.25rem] pb-safe overflow-hidden'
                : 'top-0 left-0 bottom-0 w-[86%] max-w-sm p-6 pt-safe pb-safe overflow-y-auto rounded-r-[2.5rem]'
            )}
          >
            {isMobile && (
              <div
                onPointerDown={(e) => dragControls.start(e)}
                className="flex justify-center pt-3 pb-2 shrink-0 touch-none cursor-grab active:cursor-grabbing"
                aria-hidden="true"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300/80 dark:bg-slate-600/80" />
              </div>
            )}

            <div className={cn('flex flex-col flex-1 min-h-0', isMobile && 'px-5 pb-5 overflow-y-auto custom-scrollbar')}>
            <div className={cn('flex items-center justify-between mb-4 pb-2', isMobile && 'pt-1')}>
              <div className="flex items-center gap-3">
                <Logo className="w-10 h-10 rounded-2xl shadow-lg shadow-accent-600/20" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2
                      className='text-lg font-black tracking-tighter leading-none uppercase font-display text-slate-900 dark:text-white'
                    >
                      {t('auto.glikocontrol', { defaultValue: 'GlikoControl' })}
                    </h2>
                    {IS_BETA_CHANNEL && (
                      <span className="px-1.5 py-0.5 text-[7px] font-black rounded bg-amber-500/20 text-amber-500 dark:text-amber-400">
                        BETA
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 font-mono">v{APP_VERSION}</span>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-accent-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-90 flex items-center justify-center cursor-pointer"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTileClick(item)}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl text-left transition-all active:scale-95 cursor-pointer bg-slate-100/85 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200/75 dark:hover:bg-slate-800"
                >
                  <span
                    className={cn(
                      'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                      item.accentClass
                    )}
                  >
                    {item.icon}
                  </span>
                  <span className="text-[11px] font-extrabold leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            {(infusionSummary || reimbursementInfo) && (
              <div
                className={cn(
                  'grid gap-2 mt-3',
                  infusionSummary && reimbursementInfo ? 'grid-cols-2' : 'grid-cols-1'
                )}
              >
                {infusionSummary && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      Haptics.light();
                      try { sessionStorage.setItem('gliko_devices_subtab', 'changes'); } catch {}
                      changeTab('profile');
                      onAction?.('devices');
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        Haptics.light();
                        try { sessionStorage.setItem('gliko_devices_subtab', 'changes'); } catch {}
                        changeTab('profile');
                        onAction?.('devices');
                        onClose();
                      }
                    }}
                    className={cn(
                      'p-3 rounded-[1.5rem] text-left transition-all active:scale-[0.97] cursor-pointer flex flex-col gap-2',
                      infusionSummary.statusLevel === 'optimal' || infusionSummary.statusLevel === 'good'
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/12'
                        : infusionSummary.statusLevel === 'degraded'
                        ? 'bg-amber-500/12 dark:bg-amber-500/15'
                        : 'bg-rose-500/12 dark:bg-rose-500/15'
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          'w-7 h-7 rounded-xl flex items-center justify-center shrink-0',
                          infusionSummary.statusLevel === 'optimal' || infusionSummary.statusLevel === 'good'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : infusionSummary.statusLevel === 'degraded'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        )}
                      >
                        <Droplets size={14} />
                      </span>
                      <span
                        className={cn(
                          'text-sm font-black tabular-nums',
                          infusionSummary.statusLevel === 'optimal' || infusionSummary.statusLevel === 'good'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : infusionSummary.statusLevel === 'degraded'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {infusionSummary.currentEfficiency}%
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-black text-slate-800 dark:text-white leading-tight truncate">
                        {t('sidebar.infusion_status', { defaultValue: 'Stan wkłucia' })}
                      </p>
                      <p className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {infusionSummary.statusLevel === 'optimal' && t('auto.stan_optymalny', { defaultValue: 'Świeże wkłucie' })}
                        {infusionSummary.statusLevel === 'good' && t('auto.stan_dobry', { defaultValue: 'Stabilne odczyty' })}
                        {infusionSummary.statusLevel === 'degraded' && t('auto.spadek_wchlaniania', { defaultValue: 'Wyższe odczyty' })}
                        {infusionSummary.statusLevel === 'expired' && t('auto.wymagane_nowe', { defaultValue: 'Upłynął czas' })}
                      </p>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/70 dark:bg-slate-900/60 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          infusionSummary.statusLevel === 'optimal' || infusionSummary.statusLevel === 'good'
                            ? 'bg-emerald-500'
                            : infusionSummary.statusLevel === 'degraded'
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                        )}
                        style={{ width: `${Math.max(6, Math.min(100, infusionSummary.currentEfficiency))}%` }}
                      />
                    </div>
                  </div>
                )}

                {reimbursementInfo && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      Haptics.light();
                      try { sessionStorage.setItem('gliko_devices_subtab', 'inventory'); } catch {}
                      changeTab('profile');
                      onAction?.('devices');
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        Haptics.light();
                        try { sessionStorage.setItem('gliko_devices_subtab', 'inventory'); } catch {}
                        changeTab('profile');
                        onAction?.('devices');
                        onClose();
                      }
                    }}
                    className={cn(
                      'p-3 rounded-[1.5rem] text-left transition-all active:scale-[0.97] cursor-pointer flex flex-col gap-2',
                      reimbursementInfo.daysLeft <= 14
                        ? 'bg-rose-500/12 dark:bg-rose-500/15'
                        : reimbursementInfo.daysLeft <= 30
                        ? 'bg-amber-500/12 dark:bg-amber-500/15'
                        : 'bg-indigo-500/10 dark:bg-indigo-500/12'
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          'w-7 h-7 rounded-xl flex items-center justify-center shrink-0',
                          reimbursementInfo.daysLeft <= 14
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : reimbursementInfo.daysLeft <= 30
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                        )}
                      >
                        <FileText size={14} />
                      </span>
                      <span
                        className={cn(
                          'text-sm font-black tabular-nums whitespace-nowrap',
                          reimbursementInfo.daysLeft <= 14
                            ? 'text-rose-600 dark:text-rose-400'
                            : reimbursementInfo.daysLeft <= 30
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-indigo-600 dark:text-indigo-400'
                        )}
                      >
                        {reimbursementInfo.daysLeft < 0 ? '!' : `${reimbursementInfo.daysLeft}d`}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-black text-slate-800 dark:text-white leading-tight truncate">
                        {t('sidebar.reimbursement_label', { defaultValue: 'Refundacja' })}
                      </p>
                      <p className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {reimbursementInfo.daysLeft < 0
                          ? t('sidebar.reimbursement_expired', { defaultValue: 'Po terminie' })
                          : reimbursementInfo.label}
                      </p>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/70 dark:bg-slate-900/60 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          reimbursementInfo.daysLeft <= 14
                            ? 'bg-rose-500'
                            : reimbursementInfo.daysLeft <= 30
                            ? 'bg-amber-400'
                            : 'bg-indigo-500'
                        )}
                        style={{
                          width: `${
                            reimbursementInfo.daysLeft <= 0
                              ? 100
                              : Math.max(8, Math.min(100, (reimbursementInfo.daysLeft / 90) * 100))
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-auto pt-5">
              <div className="px-4 py-3 rounded-2xl bg-blue-500/10">
                <div className="flex items-center gap-2 mb-1">
                  <Facebook size={14} className="text-blue-500" />
                  <span className="text-[10px] font-black text-blue-600 dark:text-blue-400">
                    {t('sidebar.join_us')}
                  </span>
                </div>
                <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t('sidebar.fb_desc')}
                </p>
                <button
                  onClick={() => {
                    const fbGroupUrl = i18n.language.startsWith('en') ? FACEBOOK_GROUP_URL_EN : FACEBOOK_GROUP_URL;
                    window.open(fbGroupUrl, '_blank');
                  }}
                  className="mt-2 text-[9px] font-black text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t('sidebar.open_group')}
                </button>
              </div>
            </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
