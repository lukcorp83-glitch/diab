import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Camera, Utensils, BookOpen, Tag, X, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import CureIcon from '../CureIcon';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../stores/useAppStore';
import { Haptics } from '../../lib/haptics';

const DEFAULT_STATUS_STEPS: Record<string, string[]> = {
  plate: [
    'camera.step_detecting',
    'camera.step_estimating',
    'camera.step_glycemic',
    'camera.step_finalizing'
  ],
  menu: [
    'camera.step_menu_reading',
    'camera.step_menu_analyzing',
    'camera.step_menu_matching',
    'camera.step_finalizing'
  ],
  label: [
    'camera.step_label_reading',
    'camera.step_label_extracting',
    'camera.step_label_calculating',
    'camera.step_finalizing'
  ],
  product: [
    'camera.step_product_identifying',
    'camera.step_product_matching',
    'camera.step_finalizing'
  ],
  bolus: [
    'camera.step_bolus_analyzing',
    'camera.step_estimating',
    'camera.step_finalizing'
  ],
  general: [
    'camera.step_detecting',
    'camera.step_estimating',
    'camera.step_finalizing'
  ]
};

const DEFAULT_FALLBACK_TEXTS: Record<string, string> = {
  'camera.step_detecting': 'Wykrywanie potraw i składników na talerzu...',
  'camera.step_estimating': 'Szacowanie gramatury i makroskładników (W / B / T)...',
  'camera.step_glycemic': 'Wyliczanie indeksu glikemicznego i wchłaniania...',
  'camera.step_finalizing': 'Przygotowywanie podsumowania i wyników...',
  'camera.step_menu_reading': 'Odczytywanie pozycji z karty menu...',
  'camera.step_menu_analyzing': 'Analiza składników i węglowodanów w daniach...',
  'camera.step_menu_matching': 'Dopasowywanie do Twojej diety i profilu...',
  'camera.step_label_reading': 'Skanowanie tabeli wartości odżywczych...',
  'camera.step_label_extracting': 'Ekstrakcja węglowodanów, błonnika i polioli...',
  'camera.step_label_calculating': 'Przeliczanie wartości na 100g i porcję...',
  'camera.step_product_identifying': 'Identyfikacja produktu i składu...',
  'camera.step_product_matching': 'Przeszukiwanie bazy żywności AI...',
  'camera.step_bolus_analyzing': 'Analiza składników i makroskładników posiłku...'
};

export default function AiScanningOverlay() {
  const { t } = useTranslation();
  const aiScanState = useAppStore((state) => state.aiScanState);
  const stopAiScan = useAppStore((state) => state.stopAiScan);
  const setAiScanMinimized = useAppStore((state) => state.setAiScanMinimized);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);

  const {
    isScanning,
    isMinimized = false,
    isCompleted = false,
    title,
    subtitle,
    completionTitle,
    completionSubtitle,
    mode = 'general',
    imagePreview,
    statusMessages,
    onCancel,
    onOpenResult
  } = aiScanState;

  // Pobierz listę kroków dla bieżącego trybu
  const steps = (statusMessages && statusMessages.length > 0)
    ? statusMessages 
    : (DEFAULT_STATUS_STEPS[mode] || DEFAULT_STATUS_STEPS.general || []);

  useEffect(() => {
    if (!isScanning) {
      setCurrentStepIndex(0);
      setIsExpanded(false);
      return;
    }

    Haptics.medium();

    const expandTimer = setTimeout(() => {
      setIsExpanded(true);
    }, 950);

    const totalSteps = steps?.length || 1;
    const interval = setInterval(() => {
      setCurrentStepIndex((prev) => (prev + 1) % totalSteps);
    }, 1800);

    return () => {
      clearTimeout(expandTimer);
      clearInterval(interval);
    };
  }, [isScanning, steps?.length]);

  if (!isScanning) return null;

  const handleCancel = () => {
    Haptics.light();
    if (onCancel) {
      onCancel();
    }
    stopAiScan();
  };

  const handleOpenCompleted = () => {
    Haptics.medium();
    const openFn = onOpenResult;
    stopAiScan();
    if (openFn) {
      openFn();
    }
  };

  const handleMinimize = () => {
    Haptics.light();
    setAiScanMinimized(true);
  };

  const handleExpandOrOpen = () => {
    if (isCompleted) {
      handleOpenCompleted();
    } else {
      Haptics.light();
      setAiScanMinimized(false);
    }
  };

  const getModeIcon = () => {
    switch (mode) {
      case 'plate':
        return <Utensils size={18} className="text-emerald-400" />;
      case 'menu':
        return <BookOpen size={18} className="text-indigo-400" />;
      case 'label':
        return <Tag size={18} className="text-amber-400" />;
      default:
        return <Sparkles size={18} className="text-cyan-400" />;
    }
  };

  const currentStepKey = steps[currentStepIndex];
  const stepText = currentStepKey.startsWith('camera.step')
    ? t(currentStepKey, { defaultValue: DEFAULT_FALLBACK_TEXTS[currentStepKey] || currentStepKey })
    : currentStepKey;

  const defaultTitle = mode === 'plate'
    ? t('camera.scanning_plate_title', { defaultValue: 'Analiza posiłku AI' })
    : mode === 'menu'
    ? t('camera.scanning_menu_title', { defaultValue: 'Analiza menu restauracji' })
    : mode === 'label'
    ? t('camera.scanning_label_title', { defaultValue: 'Odczyt etykiety odżywczej' })
    : mode === 'product'
    ? t('camera.scanning_food_title', { defaultValue: 'Identyfikacja produktu' })
    : t('camera.scanning_title', { defaultValue: 'Skanowanie wizyjne AI' });

  if (isMinimized) {
    return createPortal(
      <div className="fixed inset-x-0 bottom-[max(5.5rem,calc(env(safe-area-inset-bottom,0px)+5.2rem))] z-[9999] flex justify-center px-3 pointer-events-none select-none">
        <motion.div
          drag="y"
          dragConstraints={{ top: -80, bottom: 0 }}
          dragElastic={0.25}
          onDragEnd={(_e, info) => {
            if (info.offset.y < -28 || info.velocity.y < -220) {
              handleExpandOrOpen();
            }
          }}
          initial={{ y: 40, opacity: 0, scale: 0.96 }}
          animate={
            isCompleted
              ? {
                  y: [0, -6, 2, -4, 0],
                  opacity: 1,
                  scale: 1,
                  transition: {
                    y: { repeat: Infinity, repeatDelay: 1.7, duration: 0.55, ease: 'easeInOut' },
                    opacity: { duration: 0.2 },
                    scale: { duration: 0.2 }
                  }
                }
              : { y: 0, opacity: 1, scale: 1 }
          }
          onClick={handleExpandOrOpen}
          className={`pointer-events-auto w-full max-w-md rounded-2xl px-3.5 py-2.5 backdrop-blur-xl shadow-2xl border flex items-center gap-3 cursor-grab active:cursor-grabbing touch-none ${
            isCompleted
              ? 'bg-slate-900/95 border-emerald-400/55 shadow-[0_10px_30px_rgba(16,185,129,0.32)]'
              : 'bg-slate-900/95 border-cyan-500/30 shadow-[0_10px_28px_rgba(6,182,212,0.2)]'
          }`}
        >
          {/* Mini podgląd lub ikona */}
          <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-slate-950 border border-white/10 shrink-0 flex items-center justify-center">
            {imagePreview ? (
              <img src={imagePreview} alt="Scan" className="w-full h-full object-cover" />
            ) : (
              <CureIcon size={18} isActive />
            )}
            {isCompleted && (
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                <CheckCircle2 size={11} />
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <CureIcon size={12} isActive />
              <span className={`text-[10px] font-black uppercase tracking-wider ${isCompleted ? 'text-emerald-400' : 'text-cyan-400'}`}>
                {isCompleted
                  ? (completionTitle || t('camera.results_ready', { defaultValue: 'Wyniki Cure AI gotowe' }))
                  : (title || defaultTitle)}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-200 truncate mt-0.5">
              {isCompleted
                ? (completionSubtitle || t('camera.pull_up_results', { defaultValue: 'Pociągnij w górę, aby otworzyć wyniki' }))
                : stepText}
            </p>
            {!isCompleted && (
              <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-1.5">
                <motion.div
                  className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-indigo-500 rounded-full"
                  animate={{ x: ['-100%', '100%'] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className={`p-1.5 rounded-xl ${isCompleted ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-cyan-300'}`}>
              <ChevronUp size={16} />
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCancel();
              }}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-colors cursor-pointer"
              aria-label={t('camera.btn_cancel', { defaultValue: 'Anuluj' })}
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-end justify-center p-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] bg-slate-950/75 backdrop-blur-md select-none">
        {/* Tło z ambient glow */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-cyan-500/15 rounded-full blur-3xl animate-pulse" />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl animate-pulse" />
        </div>

        <motion.div
          drag="y"
          dragConstraints={{ top: 0, bottom: 240 }}
          dragElastic={{ top: 0.05, bottom: 0.45 }}
          onDragEnd={(_e, info) => {
            if (info.offset.y > 70 || info.velocity.y > 350) {
              handleMinimize();
            }
          }}
          initial={{ opacity: 0, y: 80, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 80, scale: 0.96 }}
          transition={{ type: 'spring', damping: 30, stiffness: 360 }}
          className="relative w-full max-w-md bg-slate-900/95 border border-cyan-500/25 rounded-[2rem] p-5 pt-3 shadow-[0_0_40px_rgba(6,182,212,0.22)] flex flex-col overflow-hidden touch-pan-x"
        >
          {/* Uchwyt do ściągnięcia w dół */}
          <div className="w-full flex justify-center pb-3 cursor-grab active:cursor-grabbing" onClick={handleMinimize}>
            <div className="w-12 h-1.5 rounded-full bg-slate-700/90" />
          </div>

          {/* Górna belka / Odznaka Cure AI */}
          <div className="flex items-center justify-between w-full mb-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold tracking-wide">
              <CureIcon size={15} isActive />
              <span>CURE VISION AI</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleMinimize}
                className="p-1.5 rounded-full text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-all active:scale-95 cursor-pointer"
                title={t('camera.btn_minimize', { defaultValue: 'Zjedź w dół (szukaj w tle)' })}
              >
                <ChevronDown size={15} />
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="p-1.5 rounded-full text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 transition-all active:scale-95 cursor-pointer"
                title={t('camera.btn_cancel', { defaultValue: 'Anuluj' })}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Układ animowany: najpierw kółko na środku, potem przesunięcie do boku i wejście informacji */}
          <div className={`flex items-center w-full text-left transition-all ${isExpanded ? 'gap-4 justify-start' : 'justify-center py-2'}`}>
            {/* Lewa strona / Start w centrum: Okrągły podgląd zdjęcia */}
            <motion.div
              layout
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                layout: { type: 'spring', stiffness: 155, damping: 22, mass: 1 },
                scale: { type: 'spring', stiffness: 260, damping: 22 },
                opacity: { duration: 0.28 }
              }}
              className="relative w-24 h-24 shrink-0 flex items-center justify-center"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 8, ease: 'linear' }}
                className="absolute inset-0 rounded-full border border-dashed border-cyan-400/50 pointer-events-none"
              />
              <div className="relative w-20 h-20 rounded-full overflow-hidden bg-slate-950 border-2 border-cyan-400/40 shadow-[0_0_20px_rgba(6,182,212,0.25)] flex items-center justify-center">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Scan preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera size={28} className="text-cyan-300 animate-pulse" />
                )}

                {/* Delikatna linia skanowania wewnątrz okręgu */}
                <motion.div
                  animate={{ y: ['-120%', '220%'] }}
                  transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
                  className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-cyan-300 to-transparent opacity-80 pointer-events-none"
                />
              </div>

              {/* Plakietka trybu na obwodzie */}
              <div className="absolute bottom-0.5 right-0.5 p-1.5 rounded-full bg-slate-900 shadow-md">
                {getModeIcon()}
              </div>
            </motion.div>

            {/* Prawa strona: Tytuł, status i pasek postępu (wjeżdża po przesunięciu kółka) */}
            {isExpanded && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.42, delay: 0.2, ease: 'easeOut' }}
                className="flex-1 min-w-0 space-y-2"
              >
                <h3 className="text-base font-black text-white tracking-tight leading-tight">
                  {title || defaultTitle}
                </h3>

                {/* Płynnie zmieniający się tekst kroków analizy */}
                <div className="min-h-[36px] flex items-center">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={currentStepIndex}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.25 }}
                      className="text-xs font-medium text-cyan-300 leading-snug"
                    >
                      {subtitle && currentStepIndex === 0 ? subtitle : stepText}
                    </motion.p>
                  </AnimatePresence>
                </div>

                {/* Pasek postępu */}
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden relative">
                  <motion.div
                    className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-indigo-500 rounded-full"
                    animate={{
                      x: ['-100%', '100%']
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.6,
                      ease: 'easeInOut'
                    }}
                  />
                </div>
              </motion.div>
            )}
          </div>

          {/* Dolny przycisk anulowania */}
          <div className="mt-4 w-full">
            <button
              onClick={handleCancel}
              type="button"
              className="w-full py-2.5 px-4 rounded-2xl bg-slate-800/80 hover:bg-slate-700 text-xs font-bold text-slate-300 hover:text-white transition-all active:scale-[0.98] cursor-pointer shadow-sm"
            >
              {t('camera.btn_cancel', { defaultValue: 'Anuluj skanowanie' })}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
