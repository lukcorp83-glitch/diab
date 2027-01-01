import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Syringe, X, ArrowRight, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Haptics } from '../../lib/haptics';
import { CURE_SPRING_SOFT, CURE_EASE } from '../../lib/cureMotion';
import { cn } from '../../lib/utils';

interface NewYearIntroModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ACT1_DURATION_MS = 3000;

const SLIDE_DURATIONS = [
  { key: 'title', startMs: 3450, endMs: 5150 },
  { key: 'fast', startMs: 5250, endMs: 6950 },
  { key: 'motion', startMs: 7050, endMs: 8750 },
  { key: 'calm', startMs: 8850, endMs: 10550 },
] as const;

const FINALE_MS = 10700;

export default function NewYearIntroModal({ isOpen, onClose }: NewYearIntroModalProps) {
  const { i18n } = useTranslation();
  const isPl = (i18n.language || 'pl').startsWith('pl');
  const [phase, setPhase] = useState<'act1' | 'act2' | 'finale'>('act1');
  const [activeSlide, setActiveSlide] = useState<string | null>(null);
  const [runKey, setRunKey] = useState(0);

  const startSequence = useCallback(() => {
    setPhase('act1');
    setActiveSlide(null);
    setRunKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    startSequence();
  }, [isOpen, startSequence]);

  useEffect(() => {
    if (!isOpen) return;
    const timers: ReturnType<typeof setTimeout>[] = [];

    timers.push(setTimeout(() => setPhase('act2'), ACT1_DURATION_MS));
    SLIDE_DURATIONS.forEach(({ key, startMs, endMs }) => {
      timers.push(setTimeout(() => setActiveSlide(key), startMs));
      timers.push(setTimeout(() => setActiveSlide((curr) => (curr === key ? null : curr)), endMs));
    });
    timers.push(setTimeout(() => {
      setActiveSlide(null);
      setPhase('finale');
    }, FINALE_MS));

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [isOpen, runKey]);

  const handleClose = () => {
    Haptics.light();
    try {
      localStorage.setItem('gliko_ny2027_seen', '1');
    } catch {}
    onClose();
  };

  const slides: Record<string, string> = isPl
    ? {
        title: 'Nowy Gliko UI 2.1',
        fast: 'Szybszy dostęp do opcji',
        motion: 'Nowe płynne animacje',
        calm: 'Bardziej stonowany wygląd aplikacji',
      }
    : {
        title: 'New Gliko UI 2.1',
        fast: 'Faster access to options',
        motion: 'New smooth animations',
        calm: 'A calmer, softer look',
      };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="ny2027-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.28, ease: CURE_EASE } }}
          exit={{ opacity: 0, transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }}
          className="fixed inset-0 pt-safe pb-safe z-[10100] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
        >
          <motion.div
            key="ny2027-card"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: CURE_SPRING_SOFT }}
            exit={{ opacity: 0, scale: 0.94, y: 18, transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
            className="relative w-full max-w-md h-[460px] sm:h-[500px] rounded-[2.5rem] bg-[#040712] text-white overflow-hidden shadow-2xl border-0 flex flex-col items-center justify-center"
          >
            {/* Pastel ambient halo (OLED-safe subtle glow) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -left-16 w-64 h-64 rounded-full bg-emerald-500/18 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-16 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl"
            />

            {/* Subtelny pasek postępu (jak Stories) pokazujący, że po życzeniach jest część o nowym UI */}
            <div className="absolute top-4 left-5 right-24 z-30 flex items-center gap-1.5" aria-hidden="true">
              {['act1', 'title', 'fast', 'motion', 'calm'].map((seg, idx) => {
                const currentIdx =
                  phase === 'finale'
                    ? 5
                    : phase === 'act1'
                    ? 0
                    : activeSlide
                    ? ['title', 'fast', 'motion', 'calm'].indexOf(activeSlide) + 1
                    : 1;
                const isDone = idx < currentIdx;
                const isCurrent = idx === currentIdx;
                const durSec = idx === 0 ? ACT1_DURATION_MS / 1000 : 1.7;
                return (
                  <div key={`${seg}-${runKey}`} className="h-1 flex-1 rounded-full bg-white/15 overflow-hidden">
                    <motion.div
                      initial={{ width: isDone ? '100%' : '0%' }}
                      animate={{ width: isDone || isCurrent ? '100%' : '0%' }}
                      transition={isCurrent ? { duration: durSec, ease: 'linear' } : { duration: 0.2 }}
                      className="h-full rounded-full bg-emerald-300/85"
                    />
                  </div>
                );
              })}
            </div>

            {/* Top Skip / Close button */}
            <button
              type="button"
              onClick={handleClose}
              aria-label={isPl ? 'Pomiń' : 'Skip'}
              className="absolute top-4 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-[10px] font-black text-white/75 transition-all active:scale-95 cursor-pointer"
            >
              <span>{phase === 'finale' ? (isPl ? 'Zamknij' : 'Close') : (isPl ? 'Pomiń' : 'Skip')}</span>
              <X size={13} />
            </button>

            <AnimatePresence mode="wait">
              {phase === 'act1' && (
                <motion.div
                  key={`act1-${runKey}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.45, ease: CURE_EASE } }}
                  className="relative w-full h-full flex flex-col items-center justify-center px-6 text-center"
                >
                  {/* Strzykawka lecąca w górę jak rakieta */}
                  <motion.div
                    initial={{ y: 220, x: -34, scale: 0.85, opacity: 0, rotate: -45 }}
                    animate={{
                      y: [220, 40, -250],
                      x: [-34, 0, 26],
                      scale: [0.85, 1.15, 0.9],
                      opacity: [0, 1, 0],
                      rotate: -45,
                    }}
                    transition={{
                      duration: 1.85,
                      times: [0, 0.48, 1],
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="pointer-events-none absolute z-20 flex flex-col items-center"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-400/25 via-sky-400/25 to-indigo-400/25 flex items-center justify-center shadow-[0_0_28px_rgba(52,211,153,0.45)]">
                      <Syringe size={26} className="text-emerald-200 drop-shadow-[0_0_10px_rgba(52,211,153,0.7)]" />
                    </div>
                    <div className="w-2.5 h-16 -mt-1 rounded-full bg-gradient-to-b from-emerald-300/75 via-sky-400/35 to-transparent blur-[3px] rotate-45 origin-top" />
                  </motion.div>

                  {/* Subtelne świetliste iskierki na torze lotu */}
                  {[
                    { x: -18, y: 80, delay: 0.35, color: 'bg-emerald-300' },
                    { x: 14, y: 25, delay: 0.55, color: 'bg-sky-300' },
                    { x: -10, y: -35, delay: 0.72, color: 'bg-indigo-300' },
                    { x: 22, y: -70, delay: 0.88, color: 'bg-amber-200' },
                  ].map((spark, i) => (
                    <motion.span
                      key={i}
                      aria-hidden="true"
                      initial={{ opacity: 0, scale: 0, x: spark.x, y: spark.y }}
                      animate={{ opacity: [0, 0.9, 0], scale: [0, 1.3, 0], y: spark.y + 18 }}
                      transition={{ duration: 1.1, delay: spark.delay, ease: CURE_EASE }}
                      className={cn('pointer-events-none absolute w-2 h-2 rounded-full blur-[0.5px]', spark.color)}
                    />
                  ))}

                  {/* Napisy schodzące miękko z góry na dół */}
                  <motion.div
                    initial={{ opacity: 0, y: -34, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.95, duration: 0.7, ease: CURE_EASE }}
                    className="font-display font-black text-7xl sm:text-8xl tracking-tighter tabular-nums bg-gradient-to-r from-emerald-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent leading-none"
                  >
                    2027
                  </motion.div>

                  <motion.h2
                    initial={{ opacity: 0, y: -22 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.32, duration: 0.62, ease: CURE_EASE }}
                    className="mt-4 text-xl sm:text-2xl font-black tracking-tight text-white"
                  >
                    {isPl ? 'Szczęśliwego Nowego Roku' : 'Happy New Year'}
                  </motion.h2>

                  <motion.p
                    initial={{ opacity: 0, y: -16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.65, duration: 0.6, ease: CURE_EASE }}
                    className="mt-2 text-sm font-semibold text-emerald-200/85"
                  >
                    {isPl ? 'i spokojnych cukrów ✨' : 'and calm, steady readings ✨'}
                  </motion.p>
                </motion.div>
              )}

              {(phase === 'act2' || phase === 'finale') && (
                <motion.div
                  key={`act2-${runKey}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.4, ease: CURE_EASE } }}
                  exit={{ opacity: 0 }}
                  className="relative w-full h-full flex items-center justify-center p-6"
                >
                  {/* Puste kafelki Bento wjeżdżające z różnych stron */}
                  <div className="absolute inset-6 grid grid-cols-12 grid-rows-6 gap-3 pointer-events-none">
                    <motion.div
                      initial={{ opacity: 0, x: -24, scale: 0.94 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      transition={{ delay: 0.05, duration: 0.72, ease: CURE_EASE }}
                      className="col-span-7 row-span-3 rounded-[1.75rem] bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    />
                    <motion.div
                      initial={{ opacity: 0, x: 24, scale: 0.94 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      transition={{ delay: 0.18, duration: 0.72, ease: CURE_EASE }}
                      className="col-span-5 row-span-2 rounded-[1.75rem] bg-emerald-500/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                    />
                    <motion.div
                      initial={{ opacity: 0, x: 22, scale: 0.94 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      transition={{ delay: 0.3, duration: 0.72, ease: CURE_EASE }}
                      className="col-span-5 row-span-4 rounded-[1.75rem] bg-indigo-500/[0.085] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 24, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: 0.24, duration: 0.72, ease: CURE_EASE }}
                      className="col-span-4 row-span-3 rounded-[1.75rem] bg-sky-500/[0.075] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 26, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: 0.38, duration: 0.72, ease: CURE_EASE }}
                      className="col-span-3 row-span-3 rounded-[1.75rem] bg-amber-500/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                    />
                  </div>

                  {/* Pojawiające się po sobie i znikające napisy */}
                  <div className="relative z-10 w-full flex flex-col items-center justify-center text-center px-4">
                    <AnimatePresence mode="wait">
                      {phase === 'act2' && activeSlide && (
                        <motion.h3
                          key={activeSlide}
                          initial={{ opacity: 0, y: 14, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.42, ease: CURE_EASE } }}
                          exit={{ opacity: 0, y: -12, scale: 0.97, transition: { duration: 0.32, ease: [0.32, 0.72, 0, 1] } }}
                          className={cn(
                            'text-2xl sm:text-3xl font-black tracking-tight leading-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]',
                            activeSlide === 'title'
                              ? 'bg-gradient-to-r from-emerald-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent'
                              : 'text-white'
                          )}
                        >
                          {slides[activeSlide]}
                        </motion.h3>
                      )}

                      {phase === 'finale' && (
                        <motion.div
                          key="finale-cta"
                          initial={{ opacity: 0, y: 14, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.48, ease: CURE_EASE } }}
                          className="flex flex-col items-center gap-4"
                        >
                          <div className="px-3.5 py-1 rounded-full bg-white/[0.08] text-[10px] font-bold text-emerald-300">
                            GlikoControl • 2027
                          </div>
                          <h3 className="text-2xl sm:text-3xl font-black tracking-tight bg-gradient-to-r from-emerald-200 via-sky-200 to-indigo-200 bg-clip-text text-transparent">
                            Gliko UI 2.1
                          </h3>
                          <div className="flex items-center gap-2.5 mt-1">
                            <button
                              type="button"
                              onClick={() => {
                                Haptics.light();
                                startSequence();
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-white/85 transition-all active:scale-95 cursor-pointer"
                            >
                              <RotateCcw size={14} />
                              <span>{isPl ? 'Odtwórz' : 'Replay'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleClose}
                              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-black text-emerald-200 transition-all active:scale-95 cursor-pointer"
                            >
                              <span>{isPl ? 'Wejdź do aplikacji' : 'Enter app'}</span>
                              <ArrowRight size={14} />
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
