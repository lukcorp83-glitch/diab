import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  maxWidthClass?: string;
}

/**
 * Reużywalny BottomSheet w stylu Google Pixel / Material 3:
 * - Na telefonie wysuwa się z dołu z dedykowanym uchwytem do ściągnięcia palcem w dół.
 * - Na desktopie (sm+) wyśrodkowany modal ze sprężyną.
 * - Używa dragControls na uchwycie, aby nie kolidować ze scrollowaniem treści wewnątrz okna.
 */
export default function BottomSheet({
  isOpen,
  onClose,
  children,
  className,
  maxWidthClass = 'max-w-md',
}: BottomSheetProps) {
  const dragControls = useDragControls();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 pt-safe pb-safe z-[100] flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-md p-2 sm:p-4"
        >
          <motion.div
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.5 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 90 || info.velocity.y > 450) {
                Haptics.light();
                onClose();
              }
            }}
            initial={{ y: '24%', opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: '24%', opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'glass w-full rounded-t-[2.5rem] sm:rounded-[3rem] p-6 sm:p-10 shadow-2xl border border-white/20 dark:border-white/10 overflow-hidden',
              maxWidthClass,
              className
            )}
          >
            {/* Dedykowany obszar uchwytu do ściągania w dół (tylko mobile) */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="sm:hidden -mt-3 pt-2 pb-4 -mx-6 px-6 flex justify-center touch-none cursor-grab active:cursor-grabbing"
              aria-hidden="true"
            >
              <div className="w-12 h-1.5 bg-slate-400/50 dark:bg-slate-500/50 rounded-full" />
            </div>

            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
