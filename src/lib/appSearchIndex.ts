export interface AppSearchItem {
  id: string;
  tab: string;
  profileCategory?: string;
  devicesSubTab?: 'changes' | 'inventory';
  icon:
    | 'home'
    | 'utensils'
    | 'search'
    | 'history'
    | 'diet'
    | 'chart'
    | 'brain'
    | 'book'
    | 'bell'
    | 'signal'
    | 'box'
    | 'bar'
    | 'pill'
    | 'globe'
    | 'smartphone'
    | 'palette'
    | 'shield'
    | 'plane'
    | 'activity'
    | 'user'
    | 'droplets'
    | 'sparkles';
  accentClass: string;
  titlePl: string;
  titleEn: string;
  subPl: string;
  subEn: string;
  keywords: string[];
  popular?: boolean;
}

export const APP_SEARCH_INDEX: AppSearchItem[] = [
  {
    id: 'dashboard',
    tab: 'dashboard',
    icon: 'home',
    accentClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    titlePl: 'Pulpit główny',
    titleEn: 'Dashboard',
    subPl: 'Odczyt, podsumowanie dnia i widżety',
    subEn: 'Current reading, daily summary and widgets',
    keywords: ['pulpit', 'start', 'glowny', 'dom', 'home', 'dashboard', 'cukier', 'odczyt', 'glance', 'widzety', 'skrot', 'strumien']
  },
  {
    id: 'plate',
    tab: 'meal',
    icon: 'utensils',
    accentClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    titlePl: 'Talerz i posiłek',
    titleEn: 'Meal Plate',
    subPl: 'Komponowanie posiłku i makroskładniki',
    subEn: 'Meal builder and macros',
    keywords: ['talerz', 'posilek', 'jedzenie', 'ww', 'wbt', 'wegle', 'weglowodany', 'bialko', 'tluszcz', 'kalorie', 'kcal', 'plate', 'meal', 'carbs', 'food', 'skaner', 'aparat', 'zdjecie'],
    popular: true
  },
  {
    id: 'food_db',
    tab: 'meal',
    icon: 'search',
    accentClass: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
    titlePl: 'Baza produktów',
    titleEn: 'Food Database',
    subPl: 'Wyszukiwanie produktów i skan kodów kreskowych',
    subEn: 'Search foods and scan barcodes',
    keywords: ['produkty', 'baza', 'kod', 'kreskowy', 'barcode', 'sklep', 'etykieta', 'ig', 'indeks', 'glikemiczny', 'database', 'product']
  },
  {
    id: 'diets',
    tab: 'diets',
    icon: 'diet',
    accentClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    titlePl: 'Diety i plany posiłków',
    titleEn: 'Diets & Meal Plans',
    subPl: 'Jadłospisy, post przerywany i nawodnienie',
    subEn: 'Meal plans, intermittent fasting and hydration',
    keywords: ['dieta', 'diety', 'jadlospis', 'plan', 'post', 'przerywany', 'woda', 'nawodnienie', 'ketony', 'diet', 'fasting', 'hydration', 'przepisy', 'recipe']
  },
  {
    id: 'meal_history',
    tab: 'meal_history',
    icon: 'history',
    accentClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
    titlePl: 'Historia posiłków',
    titleEn: 'Meal History',
    subPl: 'Zapisane posiłki i wcześniejsze wpisy',
    subEn: 'Saved meals and past entries',
    keywords: ['historia', 'posilkow', 'wczesniejsze', 'zjedzone', 'szablony', 'history', 'saved', 'meals']
  },
  {
    id: 'chart',
    tab: 'chart',
    icon: 'chart',
    accentClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    titlePl: 'Pełny wykres glikemii',
    titleEn: 'Full Glucose Chart',
    subPl: 'Szczegółowy przebieg odczytów z osią czasu',
    subEn: 'Detailed readings timeline chart',
    keywords: ['wykres', 'chart', 'glikemia', 'cukier', 'trend', 'historia', 'os', 'krzywa', 'cgm', 'odczyty', 'agp'],
    popular: true
  },
  {
    id: 'ai_reports',
    tab: 'ai',
    icon: 'sparkles',
    accentClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
    titlePl: 'Raporty AI i AGP',
    titleEn: 'AI Reports & AGP',
    subPl: 'Dobowy profil odczytów (AGP) i podsumowania',
    subEn: 'Daily reading profile (AGP) and summaries',
    keywords: ['raport', 'raporty', 'ai', 'agp', 'pdf', 'podsumowanie', 'analiza', 'profil', 'dobowy', 'report', 'summary', 'tir']
  },
  {
    id: 'insulin_detective',
    tab: 'insulin_detective',
    icon: 'droplets',
    accentClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
    titlePl: 'Detektyw insuliny',
    titleEn: 'Insulin Detective',
    subPl: 'Sprawdzenie możliwych przyczyn wyższych odczytów',
    subEn: 'Check possible causes of higher readings',
    keywords: ['detektyw', 'insulina', 'nie dziala', 'wysoki', 'wklucie', 'kaniula', 'okluzja', 'detective', 'high']
  },
  {
    id: 'travel',
    tab: 'travel',
    icon: 'plane',
    accentClass: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
    titlePl: 'Asystent podróży',
    titleEn: 'Travel Assistant',
    subPl: 'Strefy czasowe, wyjazdy i checklista',
    subEn: 'Time zones, trips and checklist',
    keywords: ['podroz', 'lot', 'samolot', 'wyjazd', 'wakacje', 'strefa', 'czasowa', 'jetlag', 'travel', 'trip', 'flight']
  },
  {
    id: 'training',
    tab: 'training',
    icon: 'activity',
    accentClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    titlePl: 'GlikoTrening i sport',
    titleEn: 'GlikoTraining & Sports',
    subPl: 'Aktywność fizyczna, treningi i kroki',
    subEn: 'Workouts, sports and steps',
    keywords: ['trening', 'sport', 'bieg', 'rower', 'silownia', 'kroki', 'aktywnosc', 'cwiczenia', 'workout', 'fitness', 'steps']
  },
  {
    id: 'tutorial',
    tab: 'tutorial',
    icon: 'book',
    accentClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    titlePl: 'Baza wiedzy i poradnik',
    titleEn: 'Knowledge Base & Guide',
    subPl: 'Słownik, instrukcje i symulator pompy',
    subEn: 'Dictionary, guides and pump simulator',
    keywords: ['baza', 'wiedzy', 'poradnik', 'pomoc', 'instrukcja', 'samouczek', 'tutorial', 'slownik', 'pompa', 'symulator', 'help', 'guide', 'faq']
  },
  {
    id: 'profile_account',
    tab: 'profile',
    profileCategory: 'account',
    icon: 'user',
    accentClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    titlePl: 'Profil i zakresy',
    titleEn: 'Profile & Target Ranges',
    subPl: 'Konto, progi glikemii i tryb korzystania',
    subEn: 'Account, target ranges and mode',
    keywords: ['profil', 'konto', 'zakres', 'zakresy', 'cel', 'prog', 'hipo', 'hiper', 'pen', 'pompa', 'profile', 'account', 'range', 'target']
  },
  {
    id: 'profile_devices',
    tab: 'profile',
    profileCategory: 'devices',
    devicesSubTab: 'changes',
    icon: 'signal',
    accentClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    titlePl: 'Wymiana osprzętu',
    titleEn: 'Equipment Replacement',
    subPl: 'Sensor CGM, wkłucie i zbiorniczek',
    subEn: 'CGM sensor, infusion set and reservoir',
    keywords: ['osprzet', 'sensor', 'cgm', 'wklucie', 'kaniula', 'dren', 'zestaw', 'infuzyjny', 'zbiorniczek', 'bateria', 'wymiana', 'rotacja', 'miejsc', 'site', 'reservoir', 'device'],
    popular: true
  },
  {
    id: 'profile_inventory',
    tab: 'profile',
    profileCategory: 'devices',
    devicesSubTab: 'inventory',
    icon: 'box',
    accentClass: 'bg-purple-500/12 text-purple-600 dark:text-purple-400',
    titlePl: 'Apteczka i zapasy',
    titleEn: 'Supplies & Stock',
    subPl: 'Ilość sensorów, wkłuć, pasków i refundacje',
    subEn: 'Sensor, cannula and supply counts',
    keywords: ['apteczka', 'zapasy', 'zapas', 'magazyn', 'refundacja', 'zlecenie', 'recepta', 'paski', 'igly', 'peny', 'inventory', 'stock', 'supplies']
  },
  {
    id: 'profile_stats',
    tab: 'profile',
    profileCategory: 'stats',
    icon: 'bar',
    accentClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
    titlePl: 'Statystyki i dziennik',
    titleEn: 'Statistics & Journal',
    subPl: 'TIR, średnie, odchylenia i lista wpisów',
    subEn: 'TIR, averages and entry log',
    keywords: ['statystyki', 'dziennik', 'wpisy', 'tir', 'srednia', 'hba1c', 'eksport', 'csv', 'pdf', 'stats', 'journal', 'log', 'average']
  },
  {
    id: 'profile_meds',
    tab: 'profile',
    profileCategory: 'meds',
    icon: 'pill',
    accentClass: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
    titlePl: 'Leki i przypomnienia',
    titleEn: 'Medications & Reminders',
    subPl: 'Lista leków, harmonogram i interakcje',
    subEn: 'Medication list, schedule and notes',
    keywords: ['leki', 'lek', 'tabletki', 'przypomnienie', 'godziny', 'dawka', 'meds', 'medication', 'pills']
  },
  {
    id: 'profile_api',
    tab: 'profile',
    profileCategory: 'api',
    icon: 'globe',
    accentClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    titlePl: 'Połączenia i parowanie',
    titleEn: 'Connections & Pairing',
    subPl: 'Nightscout, xDrip+, AAPS i parowanie urządzeń',
    subEn: 'Nightscout, xDrip+, AAPS and device pairing',
    keywords: ['polaczenia', 'nightscout', 'xdrip', 'aaps', 'api', 'parowanie', 'rodzic', 'obserwator', 'follower', 'sync', 'synchronizacja', 'import', 'token', 'url', 'sekret', 'connections', 'pairing'],
    popular: true
  },
  {
    id: 'profile_notifications',
    tab: 'profile',
    profileCategory: 'notifications',
    icon: 'bell',
    accentClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    titlePl: 'Centrum powiadomień',
    titleEn: 'Notification Center',
    subPl: 'Alarmy, dźwięki, wibracje i czytanie głosowe',
    subEn: 'Alerts, sounds, haptics and voice readout',
    keywords: ['powiadomienia', 'alarm', 'alarmy', 'dzwiek', 'wibracje', 'glos', 'lektor', 'czytaj', 'sluchawki', 'push', 'cisza', 'notifications', 'alert', 'sound', 'voice', 'tts'],
    popular: true
  },
  {
    id: 'profile_android',
    tab: 'profile',
    profileCategory: 'android',
    icon: 'smartphone',
    accentClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    titlePl: 'Aplikacja i aktualizacje',
    titleEn: 'App & Updates',
    subPl: 'Wersja APK, kanał beta, uprawnienia i widżety',
    subEn: 'APK version, beta channel, permissions and widgets',
    keywords: ['aplikacja', 'android', 'apk', 'aktualizacja', 'ota', 'beta', 'wersja', 'widzet', 'widzety', 'uprawnienia', 'bateria', 'update', 'version', 'widget']
  },
  {
    id: 'profile_system',
    tab: 'profile',
    profileCategory: 'system',
    icon: 'palette',
    accentClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
    titlePl: 'Wygląd i ustawienia',
    titleEn: 'Appearance & Settings',
    subPl: 'Motyw, tapeta, OLED, język, Eko i pasek «W skrócie»',
    subEn: 'Theme, wallpaper, OLED, language, Eco and Glance bar',
    keywords: ['wyglad', 'motyw', 'kolor', 'kolory', 'tapeta', 'material', 'ciemny', 'jasny', 'oled', 'czern', 'szklo', 'blur', 'jezyk', 'eko', 'eco', 'glance', 'w skrocie', 'wyszukiwarka', 'ustawienia', 'theme', 'dark', 'light', 'appearance', 'wallpaper', 'language', 'settings'],
    popular: true
  },
  {
    id: 'profile_privacy',
    tab: 'profile',
    profileCategory: 'account',
    icon: 'shield',
    accentClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    titlePl: 'Prywatność i dane (RODO)',
    titleEn: 'Privacy & Data (GDPR)',
    subPl: 'Eksport, kopia zapasowa i usuwanie danych',
    subEn: 'Export, backup and data deletion',
    keywords: ['prywatnosc', 'rodo', 'gdpr', 'dane', 'eksport', 'kopia', 'backup', 'usun', 'konto', 'privacy', 'export', 'delete']
  },
  {
    id: 'profile_glikosense',
    tab: 'glikosense',
    icon: 'brain',
    accentClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
    titlePl: 'GlikoSense',
    titleEn: 'GlikoSense',
    subPl: 'Wzorce, obserwacje i prognozy trendów',
    subEn: 'Patterns, observations and trend insights',
    keywords: ['glikosense', 'wzorce', 'obserwacje', 'prognoza', 'uczenie', 'ml', 'ai', 'neural', 'trendy', 'patterns']
  }
];

/** Normalizacja tekstu: bez polskich znaków, małe litery, pojedyncze spacje */
export function normalizeSearchText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Proste sprawdzanie 1 literówki dla słów >= 4 znaków */
function isOneEditAway(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

export function searchAppIndex(rawQuery: string, isPl: boolean): AppSearchItem[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) {
    return APP_SEARCH_INDEX.filter((item) => item.popular);
  }
  const tokens = q.split(' ').filter(Boolean);

  const scored: { item: AppSearchItem; score: number }[] = [];

  for (const item of APP_SEARCH_INDEX) {
    const title = normalizeSearchText(isPl ? item.titlePl : item.titleEn);
    const titleAlt = normalizeSearchText(isPl ? item.titleEn : item.titlePl);
    const sub = normalizeSearchText(isPl ? item.subPl : item.subEn);
    const kws = item.keywords.map(normalizeSearchText);

    let total = 0;
    let allTokensMatched = true;

    for (const tok of tokens) {
      let best = 0;
      if (title === tok || titleAlt === tok) best = 120;
      else if (title.startsWith(tok)) best = 95;
      else if (title.includes(tok) || titleAlt.includes(tok)) best = 80;
      else if (kws.some((k) => k === tok)) best = 70;
      else if (kws.some((k) => k.startsWith(tok))) best = 55;
      else if (kws.some((k) => k.includes(tok))) best = 42;
      else if (sub.includes(tok)) best = 30;
      else if (tok.length >= 4 && kws.some((k) => k.length >= 4 && isOneEditAway(tok, k))) best = 24;
      else if (tok.length >= 4 && title.split(' ').some((w) => w.length >= 4 && isOneEditAway(tok, w))) best = 28;

      if (best === 0) {
        allTokensMatched = false;
        break;
      }
      total += best;
    }

    if (allTokensMatched && total > 0) {
      scored.push({ item, score: total });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .map((s) => s.item);
}
