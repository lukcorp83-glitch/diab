import React, { useId } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { CURE_SPRING } from '../../lib/cureMotion';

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
        "relative flex items-center gap-1 p-1 rounded-full bg-slate-100/90 dark:bg-slate-900/75 border-0 shadow-inner select-none w-full overflow-hidden",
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
              "relative z-10 flex-1 min-w-0 flex items-center justify-center rounded-full transition-colors duration-200 font-black text-center uppercase tracking-tight active:scale-[0.97]",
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
                transition={CURE_SPRING}
                className="absolute inset-0 bg-white dark:bg-slate-800 rounded-full shadow-sm shadow-slate-900/10 dark:shadow-black/30 z-[-1]"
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
