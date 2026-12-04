import React, { useEffect, useRef } from 'react';
import { animate } from 'motion/react';

interface AnimatedNumberProps {
  value: number | null | undefined;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  fallback?: string;
  duration?: number;
  className?: string;
}

/**
 * Lekki licznik animujący zmianę wartości liczbowej bezpośrednio w węźle DOM (bez re-renderów Reacta).
 * Respektuje prefers-reduced-motion oraz tryb .eco-mode.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  fallback = '--',
  duration = 0.45,
  className,
}: AnimatedNumberProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const isValid = value !== null && value !== undefined && Number.isFinite(value);
  const prevValueRef = useRef<number>(isValid ? (value as number) : 0);

  const format = (num: number) => {
    const safe = Number.isFinite(num) ? num : 0;
    const formatted = decimals > 0 ? safe.toFixed(decimals) : Math.round(safe).toString();
    return `${prefix}${formatted}${suffix}`;
  };

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (value === null || value === undefined || !Number.isFinite(value)) {
      el.textContent = fallback;
      return;
    }

    const target = value;
    const from = prevValueRef.current;
    prevValueRef.current = target;

    const isEco = typeof document !== 'undefined' && document.documentElement.classList.contains('eco-mode');
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (isEco || prefersReduced || Math.abs(target - from) < 0.001) {
      el.textContent = format(target);
      return;
    }

    const controls = animate(from, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = format(latest);
        }
      },
    });

    return () => controls.stop();
  }, [value, decimals, suffix, prefix, fallback, duration]);

  return (
    <span ref={spanRef} className={className}>
      {isValid ? format(value as number) : fallback}
    </span>
  );
}

export default AnimatedNumber;
