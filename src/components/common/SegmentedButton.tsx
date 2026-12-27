import React, { useId } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedButtonProps<T extends string | number> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  size?: 'sm' | 'md';
  layoutId?: string;
}

export default function SegmentedButton<T extends string | number>({
  options,
  value,
  onChange,
  className,
  size = 'md',
  layoutId,
}: SegmentedButtonProps<T>) {
  const autoId = useId();
  const indicatorId = layoutId || `segmented-indicator-${autoId}`;

  const isCompactMulti = options.length >= 4;

  return (
    <div
      className={cn(
        "relative flex items-center gap-1 p-1.5 rounded-2xl bg-slate-100/95 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800/80 shadow-inner select-none w-full overflow-hidden",
        className
      )}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            onClick={() => {
              if (!isSelected) {
                Haptics.tick();
                onChange(option.value);
              }
            }}
            className={cn(
              "relative z-10 flex-1 min-w-0 flex items-center justify-center rounded-xl transition-colors duration-200 font-black text-center uppercase tracking-tight active:scale-[0.97]",
              isCompactMulti ? "flex-col sm:flex-row gap-0.5 sm:gap-1.5" : "gap-1.5",
              size === 'sm' ? "py-2 px-1.5 sm:px-2.5 text-[9.5px] sm:text-[10px]" : "py-2.5 px-2 sm:px-3 text-[10px] sm:text-[11px]",
              isSelected
                ? "text-slate-900 dark:text-white"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            )}
          >
            {isSelected && (
              <motion.div
                layoutId={indicatorId}
                transition={{
                  type: "spring",
                  stiffness: 420,
                  damping: 30,
                  mass: 0.7
                }}
                className="absolute inset-0 bg-white dark:bg-slate-800 rounded-xl shadow-md shadow-accent-500/10 border border-accent-500/20 ring-1 ring-black/5 dark:ring-white/10 z-[-1]"
              />
            )}
            {option.icon && (
              <span
                className={cn(
                  "shrink-0 transition-transform duration-200",
                  isSelected ? "text-accent-600 dark:text-accent-400 scale-110" : "opacity-75"
                )}
              >
                {option.icon}
              </span>
            )}
            <span className="truncate max-w-full leading-tight">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
