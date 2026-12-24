const STORAGE_KEY = 'gliko_tab_usage_v1';
const DEFAULT_PREFETCH_TABS = ['meal', 'profile', 'ai'] as const;

/**
 * Single deduplicated map of dynamic imports for all lazy-loaded tabs.
 * Both React.lazy() in AppContent and smart/pointer-down prefetching share this map.
 */
export const TAB_LOADERS = {
  bolus: () => import('../components/BolusCalculator'),
  meal: () => import('../components/MealPlate'),
  database: () => import('../components/FoodDatabase'),
  nutrition: () => import('../components/nutrition/NutritionHub'),
  ai: () => import('../components/AiReports'),
  profile: () => import('../components/Profile'),
  achievements: () => import('../components/Achievements'),
  history: () => import('../components/HistoryView'),
  games: () => import('../components/GlikoGames'),
  chat: () => import('../components/GlikoChat'),
  assistant: () => import('../components/GlikoAssistant'),
  insulin_detective: () => import('../components/InsulinDetective'),
  diets: () => import('../components/Diets').then((m) => ({ default: m.Diets })),
  travel: () => import('../components/JetLagMode'),
};

export type PrefetchableTab = keyof typeof TAB_LOADERS;

const prefetchedTabs = new Set<string>();

/** Maps user-facing activeTab keys to the actual chunk key(s) needed to render them. */
function resolveLoaderKeys(tab: string): PrefetchableTab[] {
  if (tab === 'meal' || tab === 'database') {
    return ['nutrition'];
  }
  if (tab in TAB_LOADERS) {
    return [tab as PrefetchableTab];
  }
  return [];
}

/** Triggers a background dynamic import for a tab chunk at most once per session. */
export function prefetchTab(tab: string): void {
  const keys = resolveLoaderKeys(tab);
  for (const key of keys) {
    if (prefetchedTabs.has(key)) continue;
    prefetchedTabs.add(key);
    try {
      TAB_LOADERS[key]().catch(() => {
        prefetchedTabs.delete(key);
      });
    } catch {
      prefetchedTabs.delete(key);
    }
  }
}

function readTabUsage(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Counts visits to lazy tabs so prefetching adapts to each user's real habits. */
export function recordTabVisit(tab: string): void {
  if (resolveLoaderKeys(tab).length === 0) return;
  try {
    const counts = readTabUsage();
    counts[tab] = (Number(counts[tab]) || 0) + 1;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(counts));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

/** Returns the current user's most frequently visited lazy tabs. */
export function getTopTabs(limit = 3): string[] {
  const counts = readTabUsage();
  const sorted = Object.entries(counts)
    .filter(([tab, count]) => resolveLoaderKeys(tab).length > 0 && Number(count) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .map(([tab]) => tab);

  if (sorted.length === 0) {
    return DEFAULT_PREFETCH_TABS.slice(0, limit);
  }
  return sorted.slice(0, limit);
}

/**
 * Silently prefetches the user's top lazy tabs after initial mount during idle time.
 * Skips when Data Saver or a 2G connection is detected.
 */
export function scheduleSmartPrefetch(delayMs = 2500): () => void {
  if (typeof window === 'undefined') return () => {};

  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const conn = nav.connection;
  if (conn?.saveData || conn?.effectiveType?.includes('2g')) {
    return () => {};
  }

  let cancelled = false;
  let idleId: number | null = null;

  const runPrefetch = () => {
    if (cancelled) return;
    const tabs = getTopTabs(3);
    tabs.forEach((tab) => prefetchTab(tab));
  };

  const timerId = window.setTimeout(() => {
    if (cancelled) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(runPrefetch, { timeout: 2000 });
    } else {
      runPrefetch();
    }
  }, delayMs);

  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
    const win = window as Window & {
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleId);
    }
  };
}
