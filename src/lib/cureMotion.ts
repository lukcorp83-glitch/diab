/**
 * cureOS Motion Signature ("Soft Spring")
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
const BENTO_DELAY_STEPS = [0, 0.18, 0.08, 0.28, 0.13, 0.36, 0.23, 0.42];

export function cureBentoEnter(slot: number, enabled: boolean = true) {
  if (!enabled) {
    return { initial: false as const, animate: { opacity: 1, y: 0, scale: 1 } };
  }
  const delay = BENTO_DELAY_STEPS[slot % BENTO_DELAY_STEPS.length] ?? 0;
  return {
    initial: { opacity: 0, y: 22, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: { ...CURE_SPRING_SOFT, delay },
  };
}
