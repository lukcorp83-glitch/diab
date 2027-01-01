import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useDragControls, useMotionValue } from 'motion/react';
import { MessageSquare } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { CURE_SPRING_SOFT } from '../../lib/cureMotion';
import GlikoPetAvatar from '../GlikoPetAvatar';
import { useTranslation } from 'react-i18next';
import { CureWaveLoader } from './CureSkeleton';

const GlikoAssistant = React.lazy(() => import('../GlikoAssistant'));

interface FloatingChatCapsuleProps {
  settings?: any;
  petData?: any;
  onAddToPlate?: (item: any) => void;
  messages: any[];
  setMessages: React.Dispatch<React.SetStateAction<any[]>>;
  isTyping: boolean;
  onSend: (text: string) => void;
  activeTab: string;
}

const CHAT_FAB_POS_KEY = 'gliko_chat_fab_pos';

function loadSavedChatPos(): { x: number; y: number } {
  try {
    const raw = localStorage.getItem(CHAT_FAB_POS_KEY);
    if (!raw) return { x: 0, y: 0 };
    const parsed = JSON.parse(raw);
    const x = Number(parsed?.x);
    const y = Number(parsed?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
    // Bezpieczne ograniczenie do rozmiaru ekranu, aby ikona nigdy nie uciekła poza widok
    const maxOffsetX = typeof window !== 'undefined' ? Math.max(80, window.innerWidth - 76) : 320;
    const maxOffsetY = typeof window !== 'undefined' ? Math.max(120, window.innerHeight - 180) : 600;
    return {
      x: Math.max(-maxOffsetX, Math.min(20, x)),
      y: Math.max(-maxOffsetY, Math.min(90, y)),
    };
  } catch {
    return { x: 0, y: 0 };
  }
}

export default function FloatingChatCapsule({
  settings,
  petData,
  onAddToPlate,
  messages,
  setMessages,
  isTyping,
  onSend,
  activeTab
}: FloatingChatCapsuleProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const isDraggingRef = useRef(false);
  const sheetDragControls = useDragControls();
  const initialPos = useRef(loadSavedChatPos());
  const fabX = useMotionValue(initialPos.current.x);
  const fabY = useMotionValue(initialPos.current.y);

  // Zapisuj pozycję i pilnuj granic ekranu po zmianie rozmiaru okna
  useEffect(() => {
    const onResize = () => {
      const maxOffsetX = Math.max(80, window.innerWidth - 76);
      const maxOffsetY = Math.max(120, window.innerHeight - 180);
      const cx = Math.max(-maxOffsetX, Math.min(20, fabX.get()));
      const cy = Math.max(-maxOffsetY, Math.min(90, fabY.get()));
      if (cx !== fabX.get()) fabX.set(cx);
      if (cy !== fabY.get()) fabY.set(cy);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fabX, fabY]);

  // Ukryj pigułkę, jeśli wyłączono w ustawieniach lub aktywna jest pełna zakładka asystenta/czatu
  if (settings?.floatingChatEnabled === false) return null;
  if (activeTab === 'assistant' || activeTab === 'chat') return null;

  const isChild = settings?.childMode ?? false;

  // Mini-awatar nowej rudej pandy dla trybu dziecka
  const renderPetIcon = () => {
    return (
      <div className="relative w-9 h-9 rounded-full flex items-center justify-center overflow-hidden pointer-events-none">
        <GlikoPetAvatar
          mood="idle"
          level={petData?.level || 1}
          colorId={petData?.colorId || 'accent'}
          auraId={petData?.auraId || 'none'}
          accessoryId={petData?.currentAccessory || 'none'}
          size={36}
        />
      </div>
    );
  };

  return (
    <>
      {/* Pływający przycisk FAB z obsługą przeciągania (drag) oraz pozycją powyżej dolnej belki */}
      <motion.div
        drag
        dragMomentum={false}
        dragElastic={0.15}
        style={{ x: fabX, y: fabY }}
        onDragStart={() => {
          isDraggingRef.current = true;
        }}
        onDragEnd={() => {
          try {
            const maxOffsetX = Math.max(80, window.innerWidth - 76);
            const maxOffsetY = Math.max(120, window.innerHeight - 180);
            const clampedX = Math.max(-maxOffsetX, Math.min(20, fabX.get()));
            const clampedY = Math.max(-maxOffsetY, Math.min(90, fabY.get()));
            fabX.set(clampedX);
            fabY.set(clampedY);
            localStorage.setItem(CHAT_FAB_POS_KEY, JSON.stringify({ x: clampedX, y: clampedY }));
          } catch {}
          // Krótkie opóźnienie, aby kliknięcie nie odpalało się tuż po zakończeniu gestu przeciągania
          setTimeout(() => {
            isDraggingRef.current = false;
          }, 100);
        }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => {
          if (isDraggingRef.current) return;
          Haptics.light();
          setIsOpen(true);
        }}
        className={cn(
          "gpu-layer will-change-transform fixed bottom-[max(7rem,calc(env(safe-area-inset-bottom,0px)+6.5rem))] right-5 z-40 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none",
          "border transition-colors duration-200",
          isChild
            ? "bg-gradient-to-tr from-amber-400 to-orange-500 text-white border-white/40 shadow-orange-500/40"
            : cn(
                "bg-white dark:bg-slate-900 text-slate-800 dark:text-white",
                "border-slate-200/90 dark:border-slate-700/80 shadow-[0_10px_30px_rgba(0,0,0,0.18)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)]",
                "hover:border-indigo-500/50 dark:hover:border-indigo-400/50"
              )
        )}
        aria-label={t('auto.asystent_ai', { defaultValue: 'Czat Asystenta' })}
      >
        {isChild ? (
          renderPetIcon()
        ) : (
          <div className="relative flex items-center justify-center pointer-events-none">
            <MessageSquare size={24} className="text-slate-700 dark:text-slate-200" strokeWidth={2.2} />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
          </div>
        )}
      </motion.div>

      {/* Podręczne okno czatu z płynną animacją wejścia i wyjścia */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="floating-chat-root"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={settings?.ecoMode ? { duration: 0.12 } : { duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:justify-end md:p-6"
          >
            {/* Płynne tło (backdrop) */}
            <div
              className="absolute inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm"
              onClick={() => {
                Haptics.light();
                setIsOpen(false);
              }}
            />

            {/* Kontener czatu z animacją sprężynową (Slide up na mobile / Scale + fade na desktopie) */}
            <motion.div
              drag="y"
              dragControls={sheetDragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.5 }}
              onDragEnd={(_e, info) => {
                if (info.offset.y > 90 || info.velocity.y > 420) {
                  Haptics.light();
                  setIsOpen(false);
                }
              }}
              initial={{ y: "100%", opacity: 0.85, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: "100%", opacity: 0.85, scale: 0.96 }}
              transition={settings?.ecoMode ? { duration: 0.14 } : CURE_SPRING_SOFT}
              className={cn(
                "gpu-layer will-change-transform relative z-10 w-full md:w-[460px] h-[82vh] md:h-[700px] max-h-[90vh]",
                "bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100",
                "rounded-t-[2.2rem] md:rounded-[2.2rem] shadow-2xl overflow-hidden",
                "border border-slate-200 dark:border-slate-800/80 flex flex-col"
              )}
            >
              {/* Uchwyt do ściągania w dół gestem na telefonach (jak w BottomSheet) */}
              <div
                onPointerDown={(e) => sheetDragControls.start(e)}
                className="md:hidden w-full flex items-center justify-center pt-3 pb-2 touch-none cursor-grab active:cursor-grabbing shrink-0"
                aria-hidden="true"
              >
                <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              {/* Zawartość czatu */}
              <div className="flex-1 overflow-hidden p-3 md:p-4">
                <React.Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center">
                      <CureWaveLoader />
                    </div>
                  }
                >
                  <GlikoAssistant
                    settings={settings}
                    petData={petData}
                    onAddToPlate={onAddToPlate}
                    messages={messages}
                    setMessages={setMessages}
                    isTyping={isTyping}
                    onSend={onSend}
                    onClose={() => setIsOpen(false)}
                  />
                </React.Suspense>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
