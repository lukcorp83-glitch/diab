import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Syringe, ArrowRight, RotateCcw, Zap, Waves, Feather, Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Haptics } from '../../lib/haptics';
import { CURE_SPRING_SOFT, CURE_EASE } from '../../lib/cureMotion';
import { cn } from '../../lib/utils';

interface NewYearIntroModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ACT1_DURATION_MS = 4500;

const SLIDE_DURATIONS = [
  { key: 'title', startMs: 5300, endMs: 7700 },
  { key: 'fast', startMs: 7900, endMs: 10300 },
  { key: 'motion', startMs: 10500, endMs: 12900 },
  { key: 'calm', startMs: 13100, endMs: 15500 },
] as const;

const FINALE_MS = 15900;

const BENTO_LAYOUTS: Record<
  string,
  Array<{ left: string; top: string; width: string; height: string }>
> = {
  title: [
    { left: '0%', top: '0%', width: '57%', height: '48%' },
    { left: '60%', top: '0%', width: '40%', height: '31%' },
    { left: '60%', top: '34%', width: '40%', height: '66%' },
    { left: '0%', top: '51%', width: '32%', height: '49%' },
    { left: '35%', top: '51%', width: '22%', height: '49%' },
  ],
  fast: [
    { left: '0%', top: '0%', width: '40%', height: '32%' },
    { left: '43%', top: '0%', width: '57%', height: '48%' },
    { left: '0%', top: '35%', width: '40%', height: '65%' },
    { left: '43%', top: '51%', width: '27%', height: '49%' },
    { left: '73%', top: '51%', width: '27%', height: '49%' },
  ],
  motion: [
    { left: '0%', top: '0%', width: '100%', height: '30%' },
    { left: '0%', top: '33%', width: '32%', height: '67%' },
    { left: '35%', top: '33%', width: '30%', height: '32%' },
    { left: '68%', top: '33%', width: '32%', height: '67%' },
    { left: '35%', top: '68%', width: '30%', height: '32%' },
  ],
  calm: [
    { left: '0%', top: '0%', width: '32%', height: '65%' },
    { left: '35%', top: '0%', width: '65%', height: '31%' },
    { left: '35%', top: '34%', width: '31%', height: '31%' },
    { left: '69%', top: '34%', width: '31%', height: '31%' },
    { left: '0%', top: '68%', width: '100%', height: '32%' },
  ],
  finale: [
    { left: '0%', top: '0%', width: '48.5%', height: '48%' },
    { left: '51.5%', top: '0%', width: '48.5%', height: '31%' },
    { left: '51.5%', top: '34%', width: '48.5%', height: '66%' },
    { left: '0%', top: '51%', width: '23%', height: '49%' },
    { left: '26%', top: '51%', width: '22.5%', height: '49%' },
  ],
};

const BENTO_COLORS = [
  'bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]',
  'bg-emerald-500/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]',
  'bg-indigo-500/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]',
  'bg-sky-500/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]',
  'bg-amber-500/[0.075] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]',
];

const SLIDE_META: Record<
  string,
  {
    icon: React.ReactNode;
    accentBg: string;
    initial: { opacity: number; y?: number; x?: number; scale?: number };
    exit: { opacity: number; y?: number; x?: number; scale?: number };
  }
> = {
  title: {
    icon: <Layers size={28} className="text-emerald-200" />,
    accentBg: 'bg-emerald-500/18 shadow-[0_0_32px_rgba(52,211,153,0.28)]',
    initial: { opacity: 0, y: 22, scale: 0.92 },
    exit: { opacity: 0, y: -18, scale: 0.96 },
  },
  fast: {
    icon: <Zap size={28} className="text-amber-200" />,
    accentBg: 'bg-amber-500/18 shadow-[0_0_32px_rgba(251,191,36,0.28)]',
    initial: { opacity: 0, x: -28, scale: 0.94 },
    exit: { opacity: 0, x: 24, scale: 0.96 },
  },
  motion: {
    icon: <Waves size={28} className="text-sky-200" />,
    accentBg: 'bg-sky-500/18 shadow-[0_0_32px_rgba(56,189,248,0.28)]',
    initial: { opacity: 0, scale: 0.88, y: 14 },
    exit: { opacity: 0, scale: 1.04, y: -10 },
  },
  calm: {
    icon: <Feather size={28} className="text-indigo-200" />,
    accentBg: 'bg-indigo-500/20 shadow-[0_0_32px_rgba(129,140,248,0.28)]',
    initial: { opacity: 0, y: -20, scale: 0.94 },
    exit: { opacity: 0, y: 18, scale: 0.96 },
  },
};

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

            <AnimatePresence mode="wait">
              {phase === 'act1' && (
                <motion.div
                  key={`act1-${runKey}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.55, ease: CURE_EASE } }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.65, ease: CURE_EASE } }}
                  className="relative w-full h-full flex flex-col items-center justify-center px-6 text-center"
                >
                  {/* Strzykawka lecąca w górę jak rakieta (dłuższy, płynny przelot) */}
                  <motion.div
                    initial={{ y: 230, x: -38, scale: 0.85, opacity: 0, rotate: -45 }}
                    animate={{
                      y: [230, 48, -70, -260],
                      x: [-38, -6, 12, 30],
                      scale: [0.85, 1.15, 1.05, 0.92],
                      opacity: [0, 1, 1, 0],
                      rotate: -45,
                    }}
                    transition={{
                      duration: 3.1,
                      times: [0, 0.35, 0.72, 1],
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
                  {/* Puste kafelki Bento płynnie przesuwające się bez przeskoku siatki */}
                  <div className="absolute inset-6 pointer-events-none">
                    {(BENTO_LAYOUTS[phase === 'finale' ? 'finale' : activeSlide || 'title'] || BENTO_LAYOUTS.title).map(
                      (rect, idx) => (
                        <motion.div
                          key={`bento-tile-${idx}`}
                          initial={{ ...rect, opacity: 0, scale: 0.96 }}
                          animate={{ ...rect, opacity: 1, scale: 1 }}
                          transition={{
                            left: { duration: 0.95, delay: idx * 0.04, ease: CURE_EASE },
                            top: { duration: 0.95, delay: idx * 0.04, ease: CURE_EASE },
                            width: { duration: 0.95, delay: idx * 0.04, ease: CURE_EASE },
                            height: { duration: 0.95, delay: idx * 0.04, ease: CURE_EASE },
                            opacity: { duration: 0.7, delay: idx * 0.05, ease: CURE_EASE },
                            scale: { duration: 0.7, delay: idx * 0.05, ease: CURE_EASE },
                          }}
                          className={cn('absolute rounded-[1.75rem] will-change-[left,top,width,height]', BENTO_COLORS[idx])}
                        />
                      )
                    )}
                  </div>

                  {/* Pojawiające się po sobie i znikające napisy z własną animacją i ikoną */}
                  <div className="relative z-10 w-full flex flex-col items-center justify-center text-center px-4">
                    <AnimatePresence mode="wait">
                      {phase === 'act2' && activeSlide && (() => {
                        const meta = SLIDE_META[activeSlide];
                        return (
                          <motion.div
                            key={activeSlide}
                            initial={meta.initial}
                            animate={{ opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0.68, ease: CURE_EASE } }}
                            exit={{ ...meta.exit, transition: { duration: 0.52, ease: [0.32, 0.72, 0, 1] } }}
                            className="flex flex-col items-center gap-4"
                          >
                            <motion.div
                              initial={{ scale: 0.6, rotate: -14, opacity: 0 }}
                              animate={{ scale: 1, rotate: 0, opacity: 1, transition: { duration: 0.65, ease: CURE_EASE, delay: 0.08 } }}
                              className={cn('w-16 h-16 rounded-[1.5rem] flex items-center justify-center', meta.accentBg)}
                            >
                              {meta.icon}
                            </motion.div>
                            <h3
                              className={cn(
                                'text-2xl sm:text-3xl font-black tracking-tight leading-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]',
                                activeSlide === 'title'
                                  ? 'bg-gradient-to-r from-emerald-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent'
                                  : 'text-white'
                              )}
                            >
                              {slides[activeSlide]}
                            </h3>
                          </motion.div>
                        );
                      })()}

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
