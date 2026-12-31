import React from 'react';
import { motion } from 'motion/react';
import { 
  Sparkles, 
  Smartphone, 
  Brain, 
  Utensils, 
  Layout, 
  Wrench, 
  ArrowRight,
  X,
  Bell,
  CloudCog,
  Zap,
  CheckCircle2,
  Gauge
} from 'lucide-react';
import { PWA_VERSIONS } from '../constants/versions';
import { IS_BETA_CHANNEL } from '../constants';
import { cn } from '../lib/utils';
import { CURE_SPRING_SOFT, CURE_EASE } from '../lib/cureMotion';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

export default function ChangelogPopup({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const current = PWA_VERSIONS[0] || { version: '6.0.45', changes: [] };
  const changesList = Array.isArray(current?.changes) ? current.changes : [];

  const itemDelays = [0.1, 0.24, 0.16, 0.32, 0.22, 0.38];

  return (
    <motion.div
      key="changelog-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.22, ease: CURE_EASE } }}
      exit={{ opacity: 0, transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
      className="fixed inset-0 pt-safe pb-safe z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md" 
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 24px) + 16px)', paddingBottom: 'calc(env(safe-area-inset-bottom, 24px) + 16px)' }}
    >
      <motion.div
        key="changelog-panel"
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: CURE_SPRING_SOFT }}
        exit={{ opacity: 0, scale: 0.94, y: 20, transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
        className="relative w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-[2.2rem] overflow-hidden shadow-2xl shadow-emerald-950/20 flex flex-col"
        id="changelog-popup-container"
      >
        {/* Subtle ambient glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-24 bg-gradient-to-b from-emerald-500/12 to-transparent blur-2xl pointer-events-none" />

        {/* Header Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.05, ease: CURE_EASE }}
          className="pt-6 px-6 pb-3 flex items-center justify-between relative z-10"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/12 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
              <Zap size={20} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  {t('auto.aktualizacja', { defaultValue: 'Aktualizacja' })}
                </h3>
                <span className="font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 tabular-nums">
                  v{current.version}
                </span>
                {IS_BETA_CHANNEL && (
                  <span className="px-2 py-0.5 text-[8.5px] font-black uppercase tracking-wider rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    BETA
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                {t('auto.co_nowego', { defaultValue: 'Co nowego w tej wersji?' })}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label={t('auto.zamknij', { defaultValue: 'Zamknij' })}
            id="changelog-close-btn"
          >
            <X size={18} />
          </button>
        </motion.div>

        {/* List of changes */}
        <div className="px-6 py-3 max-h-[55vh] overflow-y-auto custom-scrollbar space-y-2.5 relative z-10">
          {changesList.map((change: any, idx: number) => {
            let iconInfo: ChangeMeta;
            if (typeof change === 'string') {
              const translatedChange = t(change, { defaultValue: change });
              iconInfo = getChangeIconAndColor(translatedChange, t);
            } else {
              let IconComponent = Sparkles;
              if (change.icon === 'CloudCog') IconComponent = CloudCog;
              if (change.icon === 'Smartphone') IconComponent = Smartphone;
              if (change.icon === 'Brain') IconComponent = Brain;
              if (change.icon === 'Utensils') IconComponent = Utensils;
              if (change.icon === 'Layout') IconComponent = Layout;
              if (change.icon === 'Wrench') IconComponent = Wrench;
              if (change.icon === 'Bell') IconComponent = Bell;
              
              let extractedColor = 'text-slate-500';
              const colorParts = change.colorClass.split(' ');
              for (const part of colorParts) {
                if (part.startsWith('text-') && !part.startsWith('text-[')) {
                  extractedColor = part;
                  break;
                }
              }

              iconInfo = {
                icon: <IconComponent size={18} className={extractedColor} />,
                bgColor: change.colorClass,
                title: t(change.categoryKey, { defaultValue: change.categoryKey }),
                desc: t(change.descriptionKey, { defaultValue: change.descriptionKey })
              };
            }

            const itemDelay = itemDelays[idx] ?? Math.min(0.42 + (idx - itemDelays.length) * 0.07, 0.72);
            const fromX = idx % 3 === 2 ? 0 : idx % 2 === 0 ? -12 : 12;
            const fromScale = idx % 3 === 2 ? 0.96 : 0.985;

            return (
              <motion.div
                key={`change-${idx}`}
                initial={{ opacity: 0, x: fromX, y: 10, scale: fromScale }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                transition={{ delay: itemDelay, duration: 0.44, ease: CURE_EASE }}
                className="flex items-center gap-4 p-4 rounded-2xl bg-slate-100/85 dark:bg-slate-800/55 border-0 transition-all shadow-xs group"
              >
                <div className={cn(
                  "shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 shadow-sm",
                  iconInfo.bgColor
                )}>
                  {iconInfo.icon}
                </div>
                <div className="space-y-0.5 flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      {iconInfo.title}
                    </h4>
                    <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                  </div>
                  <p className="text-[12px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
                    {iconInfo.desc}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Footer with action button */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: Math.min(0.24 + changesList.length * 0.06, 0.52), ease: CURE_EASE }}
          className="px-6 pb-6 pt-3 relative z-10"
        >
          <button
            onClick={onClose}
            className="w-full flex items-center justify-center gap-2 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-full text-xs uppercase tracking-wider shadow-lg shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer"
            id="changelog-start-btn"
          >
            <span>{t('auto.przejdź_do_aplikacji', { defaultValue: i18n.t('auto.przejdz_do_aplikacji', { defaultValue: "Przejdź do aplikacji" }) })}</span>
            <ArrowRight size={15} />
          </button>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

interface ChangeMeta {
  icon: React.ReactNode;
  bgColor: string;
  title: string;
  desc: string;
}

function getChangeIconAndColor(text: string, tFunc: any): ChangeMeta {
  const t = text.toLowerCase();
  
  if (t.includes('optymalizac') || t.includes('przyspiesz') || t.includes('szybko') || t.includes('wydajno')) {
    return {
      icon: <Gauge size={18} className="text-emerald-500 dark:text-emerald-400" />,
      bgColor: "bg-emerald-500/12 dark:bg-emerald-500/15",
      title: "Wydajność & Płynność",
      desc: text
    };
  }

  if (t.includes('pop-up') || t.includes('powiadomie')) {
    return {
      icon: <Bell size={18} className="text-rose-500 dark:text-rose-400" />,
      bgColor: "bg-rose-500/12 dark:bg-rose-500/15",
      title: "Powiadomienia",
      desc: text
    };
  }

  if (t.includes('chmurze') || t.includes('cloud') || t.includes('sync')) {
    return {
      icon: <CloudCog size={18} className="text-purple-500 dark:text-purple-400" />,
      bgColor: "bg-purple-500/12 dark:bg-purple-500/15",
      title: "Synchronizacja",
      desc: text
    };
  }
  
  if (t.includes('apk') || t.includes('android')) {
    return {
      icon: <Smartphone size={18} className="text-teal-500 dark:text-teal-400" />,
      bgColor: "bg-teal-500/12 dark:bg-teal-500/15",
      title: "Wersja mobilna",
      desc: text
    };
  }
  
  if (t.includes(i18n.t('auto.wchlaniania', { defaultValue: i18n.t('auto.wchlaniania', { defaultValue: "wchłaniania" }) })) || t.includes(i18n.t('auto.posilkow', { defaultValue: i18n.t('auto.posilkow', { defaultValue: "posiłków" }) })) || t.includes(i18n.t('auto.makroskladnikow', { defaultValue: i18n.t('auto.makroskladnikow', { defaultValue: "makroskładników" }) }))) {
    return {
      icon: <Utensils size={18} className="text-amber-500 dark:text-amber-400" />,
      bgColor: "bg-amber-500/12 dark:bg-amber-500/15",
      title: i18n.t('auto.wchlanianie_posilkow', { defaultValue: i18n.t('auto.wchlanianie_posilkow', { defaultValue: "Wchłanianie posiłków" }) }),
      desc: text
    };
  }
  
  if (t.includes(i18n.t('auto.interfejs', { defaultValue: i18n.t('auto.interfejs', { defaultValue: "interfejs" }) })) || t.includes('ui') || t.includes('design') || t.includes('layout')) {
    return {
      icon: <Layout size={18} className="text-blue-500 dark:text-blue-400" />,
      bgColor: "bg-blue-500/12 dark:bg-blue-500/15",
      title: "Interfejs & Design",
      desc: text
    };
  }

  if (t.includes(i18n.t('auto.poprawka', { defaultValue: i18n.t('auto.poprawka', { defaultValue: "poprawka" }) })) || t.includes('fix') || t.includes(i18n.t('auto.stabilnosc', { defaultValue: i18n.t('auto.stabilnosc', { defaultValue: "stabilność" }) }))) {
    return {
      icon: <Wrench size={18} className="text-indigo-500 dark:text-indigo-400" />,
      bgColor: "bg-indigo-500/12 dark:bg-indigo-500/15",
      title: "Stabilność",
      desc: text
    };
  }

  return {
    icon: <Sparkles size={18} className="text-emerald-500 dark:text-emerald-400" />,
    bgColor: "bg-emerald-500/12 dark:bg-emerald-500/15",
    title: "Nowości",
    desc: text
  };
}
