import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Utensils,
  Settings,
  X,
  Activity,
  Calculator,
  History,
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
  Share2,
  User,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { APP_VERSION, IS_BETA_CHANNEL, FACEBOOK_GROUP_URL, FACEBOOK_GROUP_URL_EN } from '../constants';
import { UserSettings } from '../types';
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
  const isFollower = Boolean(settings?.followerMode);

  const allCategories: SidebarTileItem[] = [
    {
      id: 'tutorial',
      label: t('auto.samouczek', { defaultValue: 'Samouczek' }),
      tab: 'profile',
      action: 'tutorial',
      icon: <HelpCircle size={16} />,
      accentClass: 'bg-indigo-500/12 text-indigo-500',
    },
    {
      id: 'simulator',
      label: t('auto.symulator', { defaultValue: 'Symulator' }),
      tab: 'profile',
      action: 'simulator',
      icon: <Calculator size={16} />,
      accentClass: 'bg-orange-500/12 text-orange-500',
    },
    {
      id: 'account',
      label: t('auto.profil', { defaultValue: 'Profil' }),
      tab: 'profile',
      action: 'account',
      icon: <User size={16} />,
      accentClass: 'bg-blue-500/12 text-blue-500',
    },
    {
      id: 'therapy',
      label: t('auto.terapia', { defaultValue: 'Cele i przeliczniki' }),
      tab: 'profile',
      action: 'therapy',
      icon: <Activity size={16} />,
      accentClass: 'bg-emerald-500/12 text-emerald-500',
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
      label: t('auto.statystyki', { defaultValue: 'Statystyki' }),
      tab: 'profile',
      action: 'stats',
      icon: <BarChart2 size={16} />,
      accentClass: 'bg-indigo-600/12 text-indigo-500',
    },
    {
      id: 'history',
      label: t('sidebar.items.history_list', { defaultValue: 'Dziennik' }),
      tab: 'profile',
      action: 'history',
      icon: <History size={16} />,
      accentClass: 'bg-sky-500/12 text-sky-500',
    },
    {
      id: 'food',
      label: t('auto.skróty', { defaultValue: 'Skróty' }),
      tab: 'profile',
      action: 'food',
      icon: <Utensils size={16} />,
      accentClass: 'bg-amber-500/12 text-amber-500',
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
      label: t('profile.tab_api', { defaultValue: 'Połączenia' }),
      tab: 'profile',
      action: 'api',
      icon: <Globe size={16} />,
      accentClass: 'bg-sky-500/12 text-sky-500',
    },
    {
      id: 'pairing',
      label: t('auto.parowanie', { defaultValue: 'Parowanie' }),
      tab: 'profile',
      action: 'pairing',
      icon: <Share2 size={16} />,
      accentClass: 'bg-blue-500/12 text-blue-500',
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
    if (item.action === 'tutorial') {
      onAction && onAction('tutorial');
    } else {
      changeTab(item.tab);
      if (item.action && onAction) {
        onAction(item.action);
      }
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
            initial={{ x: '-100%', opacity: 0.9 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0.9 }}
            transition={{ type: 'spring', damping: 32, stiffness: 360, mass: 0.8 }}
            className={cn(
              'gpu-layer will-change-transform fixed top-0 left-0 bottom-0 w-[86%] max-w-sm z-[110] flex flex-col p-6 pt-safe pb-safe shadow-2xl overflow-y-auto rounded-r-[2.5rem]',
              theme === 'dark' ? 'bg-[#020617]' : 'bg-white'
            )}
          >
            <div className="flex items-center justify-between mb-5 pb-3">
              <div className="flex items-center gap-3">
                <Logo className="w-10 h-10 rounded-2xl shadow-lg shadow-accent-600/20" />
                <div>
                  <div className="flex items-center gap-2">
                    <h2
                      className={cn(
                        'text-lg font-black tracking-tighter leading-none uppercase font-display',
                        theme === 'dark' ? 'text-white' : 'text-slate-900'
                      )}
                    >
                      {t('auto.glikocontrol', { defaultValue: 'GlikoControl' })}
                    </h2>
                    {IS_BETA_CHANNEL && (
                      <span className="px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider rounded bg-amber-500/20 text-amber-500 dark:text-amber-400">
                        BETA
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 font-mono">v{APP_VERSION}</span>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-accent-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-90 cursor-pointer"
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
                  <span className="text-[11px] font-extrabold leading-tight truncate">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-auto pt-5">
              <div className="px-4 py-3 rounded-2xl bg-blue-500/10">
                <div className="flex items-center gap-2 mb-1">
                  <Facebook size={14} className="text-blue-500" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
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
                  className="mt-2 text-[9px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t('sidebar.open_group')}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
