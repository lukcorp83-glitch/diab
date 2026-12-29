import type React from 'react';

/**
 * Gliko UI Motion Signature ("Soft Spring")
 * Jedno źródło prawdy dla płynnych, spójnych przejść w całej aplikacji.
 */

export const CURE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.78,
};

export const CURE_SPRING_SOFT = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 30,
  mass: 0.9,
};

export const CURE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const CURE_DURATION = {
  fast: 0.16,
  normal: 0.28,
  slow: 0.42,
} as const;

export const CURE_TAP = {
  scale: 0.97,
};

/**
 * Organiczne, lekko nieregularne opóźnienia wejścia kafelków Bento (Gliko UI)
 * — daje naturalne wrażenie głębi zamiast mechanicznego pojawiania się po kolei.
 */
const BENTO_DELAY_STEPS = [0, 0.22, 0.1, 0.34, 0.16, 0.44, 0.28, 0.52];

export function cureBentoEnter(slot: number, enabled: boolean = true, cycle: number = 0) {
  if (!enabled) {
    return { className: '', style: undefined };
  }
  const delayMs = Math.round((BENTO_DELAY_STEPS[slot % BENTO_DELAY_STEPS.length] ?? 0) * 1000);
  return {
    className: cycle % 2 === 0 ? 'cure-bento-in-a' : 'cure-bento-in-b',
    style: { animationDelay: `${delayMs}ms` } as React.CSSProperties,
  };
}

export function cureStaggerDelay(delayMs: number, enabled: boolean = true, cycle: number = 0) {
  if (!enabled) {
    return { className: '', style: undefined };
  }
  return {
    className: cycle % 2 === 0 ? 'cure-bento-in-a' : 'cure-bento-in-b',
    style: { animationDelay: `${delayMs}ms` } as React.CSSProperties,
  };
}

/**
 * Kierunkowe wejście kolumn Bento (lewo / prawo / delikatne powiększenie ze środka)
 * — idealne do układów wielokolumnowych typu „Profil i Zakresy”.
 */
export function cureBentoDirectional(
  direction: 'left' | 'right' | 'scale',
  delayMs: number,
  enabled: boolean = true
) {
  if (!enabled) {
    return { className: '', style: undefined };
  }
  const className =
    direction === 'left'
      ? 'cure-bento-left'
      : direction === 'right'
        ? 'cure-bento-right'
        : 'cure-bento-scale';
  return {
    className,
    style: { animationDelay: `${delayMs}ms` } as React.CSSProperties,
  };
}
