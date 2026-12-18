import i18n from "../i18n";

export interface ChangeEntry {
  categoryKey: string;
  icon: string;
  colorClass: string;
  descriptionKey: string;
}

export interface VersionEntry {
  version: string;
  date: string;
  title: string;
  changes: (string | ChangeEntry)[];
}

export const CURRENT_VERSION = '7.0.10';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.10",
    date: "2026-12-19",
    title: "Styl 2.0 Bez Ramek, Synergia Cure × GlikoSense × Gemini 4 i Eksport AI",
    changes: [
      "Odświeżono Profil, Ustawienia, Raporty AI, Bazę produktów, Treningi, Towarzysza Gliko oraz modale do bezramkowego stylu 2.0 z separacją warstw tła",
      "Połączono GlikoSense, Cure i Gemini 4: historia stabilności posiłków widoczna już w skanerze zdjęć i menu, obserwacja trendu przy wysokiej pewności modelu oraz wspólny kontekst dla czatu i raportów",
      "Ulepszono GlikoSense 4.1 bez utraty wyuczonych wag: filtr luk CGM (> 25 min), pełne 14 dni (600 próbek) w trybie full oraz ochrona wag przed pogorszeniem",
      "Naprawiono obsługę modeli Gemini 4 (poziom myślenia medium) oraz dodano eksport czystych danych treningowych AI (JSON) i naprawiono zapis logów w kopii lokalnej"
    ]
  },
  {
    version: "7.0.9",
    date: "2026-12-18",
    title: "Cure 2.0, Historia 10 Skanów, Jasny Motyw Talerza i Uproszczony Wykres",
    changes: [
      "Dodano kartę kontekstową Cure z unikatową ikoną i przełącznikiem w Ustawieniach oraz minimalistyczny, czytelniejszy wykres glikemii",
      "Rozbudowano sekcję ostatnich skanów AI do 10 pozycji z wszystkich źródeł (Posiłki, Menu, Etykiety, Kody) w rozwijanej liście z zakładkami",
      "Dostosowano «Twój Talerz», karty matrycy posiłku, trafność prognoz i wzory w trybie jasnym do palety 2.0 i kolorów systemu",
      "Naprawiono otwieranie stron i Ustawień od samej góry, odczyt miejsca wkłucia w Pulpicie 2.0 oraz odświeżanie kart osprzętu na żywo",
      "Wzmocniono zabezpieczenia RODO (pełne czyszczenie SQLite/localStorage przy usuwaniu konta i wylogowaniu Gościa, wygaszanie kodów parowania) oraz zastąpiono systemowe okna alert() powiadomieniami toast"
    ]
  },
  {
    version: "7.0.8",
    date: "2026-12-18",
    title: "Animowany Skaner AI 2.0, Pełna Wersja EN (3149 kluczy) i Timeouty Sieciowe",
    changes: [
      "Nowa płynna animacja skanowania AI: okrągły podgląd pojawia się centralnie, przesuwa na bok i odsłania postęp analizy, przechodząc do odświeżonego okna wyników 2.0",
      "Dodano skaner kodów kreskowych bezpośrednio do menu trybów aparatu, wybór zdjęć z galerii dla talerza i menu restauracji oraz limit rozdzielczości 1600px",
      "Uzupełniono i zsynchronizowano wszystkie brakujące tłumaczenia angielskie (3149 kluczy PL = 3149 kluczy EN) oraz usunięto ponad 1000 martwych wpisów",
      "Dodano bezpieczne timeouty sieciowe (AbortController) dla zapytań Nightscout i OpenFoodFacts oraz poprawiono obsługę zamykania natywnego skanera",
      "Rozszerzono testy jednostkowe kluczowych obliczeń (IOB, COB, trendy CGM, czas pre-bolus) oraz ujednolicono komunikaty i prompty pod kątem zgodności MDR/SaMD"
    ]
  },
  {
    version: "7.0.7",
    date: "2026-12-18",
    title: "Towarzysz 2.0 (Panda, Ewolucje, Wyprawy), Cichszy Minimalizm 2.0 i Szybszy Start",
    changes: [
      "Nowy towarzysz 2.0 (ruda panda) na wszystkich ekranach czatu, z 4 etapami ewolucji, ekranem awansu, żywymi reakcjami w Quizie i trybem pełnoekranowym na telefonie",
      "Bezpośredni przycisk «Wyprawy» na karcie towarzysza, ekwipunek wspomagający wyprawy, blokady poziomów oraz synchronizacja albumu i wypraw z chmurą",
      "Wyciszony minimalizm 2.0: spokojniejsze ikony w szybkich akcjach i menu «Więcej», odświeżony Nocny Stolik 2.0 OLED, lżejszy Osprzęt i pełnoekranowa Rotacja Wkłuć",
      "Grupowanie osobnego bolusa i posiłku z tej samej minuty w Historii, pamięć podzakładki w Centrum Żywienia oraz pusty stan wykresu 2.0",
      "Poprawki obliczeń GlikoSense, deduplikacji wchłaniania, timera pre-bolusa i wykresu w Talerzu, a także ~45% lżejszy start aplikacji dzięki React.lazy"
    ]
  },
  {
    version: "7.0.6",
    date: "2026-12-14",
    title: "Dashboard 2.0: Pasek Talerza, Rozsuwane Skróty 4+4, Nowa Historia i Pasek Pobierania",
    changes: [
      "Odświeżono Dashboard 2.0: unoszące się karty bez ramek, przełącznik zakresu (3h/6h/12h/24h), GlikoSense ON/OFF i pełny ekran na wykresie",
      "Uproszczono dolny pasek w trybie 2.0 do samego Talerza (płynnie rozsuwana w lewo kapsuła) i dodano powrót «← Pulpit» w nagłówku",
      "Dodano rozsuwany pasek szybkich akcji (4 główne ikony + 4 w wysuwanym rzędzie, edycja kolejności i 2 własne sloty «+»)",
      "Zsynchronizowano nawodnienie (1 szklanka = 250 ml) między górną pigułką a karuzelą oraz dodano przycisk «-»",
      "Odświeżono Historię (wyszukiwarka, filtr dni, nagłówki dat, czystsze karty), Bazę produktów, Czat AI i Centrum Powiadomień (9+, Wstecz, Wyczyść wszystko)",
      "Dodano pasek postępu pobierania aktualizacji, skanowanie etykiet z aparatu oraz diagnostykę testu klucza Gemini AI"
    ]
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.10",
    date: "2026-12-19",
    title: "Styl 2.0 Bez Ramek, Synergia Cure × GlikoSense × Gemini 4 i Eksport AI",
    changes: [
      "Odświeżono Profil, Ustawienia, Raporty AI, Bazę produktów, Treningi, Towarzysza Gliko oraz modale do bezramkowego stylu 2.0 z separacją warstw tła",
      "Połączono GlikoSense, Cure i Gemini 4: historia stabilności posiłków widoczna już w skanerze zdjęć i menu, obserwacja trendu przy wysokiej pewności modelu oraz wspólny kontekst dla czatu i raportów",
      "Ulepszono GlikoSense 4.1 bez utraty wyuczonych wag: filtr luk CGM (> 25 min), pełne 14 dni (600 próbek) w trybie full oraz ochrona wag przed pogorszeniem",
      "Naprawiono obsługę modeli Gemini 4 (poziom myślenia medium) oraz dodano eksport czystych danych treningowych AI (JSON) i naprawiono zapis logów w kopii lokalnej"
    ]
  },
  {
    version: "7.0.9",
    date: "2026-12-18",
    title: "Cure 2.0, Historia 10 Skanów, Jasny Motyw Talerza i Uproszczony Wykres",
    changes: [
      "Dodano kartę kontekstową Cure z unikatową ikoną i przełącznikiem w Ustawieniach oraz minimalistyczny, czytelniejszy wykres glikemii",
      "Rozbudowano sekcję ostatnich skanów AI do 10 pozycji z wszystkich źródeł (Posiłki, Menu, Etykiety, Kody) w rozwijanej liście z zakładkami",
      "Dostosowano «Twój Talerz», karty matrycy posiłku, trafność prognoz i wzory w trybie jasnym do palety 2.0 i kolorów systemu",
      "Naprawiono otwieranie stron i Ustawień od samej góry, odczyt miejsca wkłucia w Pulpicie 2.0 oraz odświeżanie kart osprzętu na żywo",
      "Wzmocniono zabezpieczenia RODO (pełne czyszczenie SQLite/localStorage przy usuwaniu konta i wylogowaniu Gościa, wygaszanie kodów parowania) oraz zastąpiono systemowe okna alert() powiadomieniami toast"
    ]
  },
  {
    version: "7.0.8",
    date: "2026-12-18",
    title: "Animowany Skaner AI 2.0, Pełna Wersja EN (3149 kluczy) i Timeouty Sieciowe",
    changes: [
      "Nowa płynna animacja skanowania AI: okrągły podgląd pojawia się centralnie, przesuwa na bok i odsłania postęp analizy, przechodząc do odświeżonego okna wyników 2.0",
      "Dodano skaner kodów kreskowych bezpośrednio do menu trybów aparatu, wybór zdjęć z galerii dla talerza i menu restauracji oraz limit rozdzielczości 1600px",
      "Uzupełniono i zsynchronizowano wszystkie brakujące tłumaczenia angielskie (3149 kluczy PL = 3149 kluczy EN) oraz usunięto ponad 1000 martwych wpisów",
      "Dodano bezpieczne timeouty sieciowe (AbortController) dla zapytań Nightscout i OpenFoodFacts oraz poprawiono bezpieczne zamykanie natywnego skanera ML Kit",
      "Rozszerzono testy jednostkowe kluczowych obliczeń (IOB, COB, trendy CGM, czas pre-bolus) oraz ujednolicono komunikaty i prompty pod kątem zgodności MDR/SaMD"
    ]
  },
  {
    version: "7.0.7",
    date: "2026-12-18",
    title: "Towarzysz 2.0 (Panda, Ewolucje, Wyprawy), Cichszy Minimalizm 2.0 i Poprawki Android 14+",
    changes: [
      "Nowy towarzysz 2.0 (ruda panda) na wszystkich ekranach czatu, z 4 etapami ewolucji, ekranem awansu, żywymi reakcjami w Quizie i trybem pełnoekranowym na telefonie",
      "Bezpośredni przycisk «Wyprawy» na karcie towarzysza, ekwipunek wspomagający wyprawy, blokady poziomów oraz synchronizacja albumu i wypraw z chmurą",
      "Wyciszony minimalizm 2.0: spokojniejsze ikony w szybkich akcjach i menu «Więcej», odświeżony Nocny Stolik 2.0 OLED, lżejszy Osprzęt i pełnoekranowa Rotacja Wkłuć",
      "Grupowanie osobnego bolusa i posiłku z tej samej minuty w Historii oraz ~45% lżejszy start aplikacji dzięki React.lazy",
      "Naprawiono zamykanie aplikacji po kliknięciu kafelka szybkich ustawień na Androidzie 14/15 (GlucoseTileService) oraz zgodność odbiornika w tle (GlikoForegroundService)"
    ]
  },
  {
    version: "7.0.6",
    date: "2026-12-14",
    title: "Dashboard 2.0: Pasek Talerza, Rozsuwane Skróty 4+4, Nowa Historia i Pasek Pobierania",
    changes: [
      "Odświeżono Dashboard 2.0: unoszące się karty bez ramek, przełącznik zakresu (3h/6h/12h/24h), GlikoSense ON/OFF i pełny ekran na wykresie",
      "Uproszczono dolny pasek w trybie 2.0 do samego Talerza (płynnie rozsuwana w lewo kapsuła) i dodano powrót «← Pulpit» w nagłówku",
      "Dodano rozsuwany pasek szybkich akcji (4 główne ikony + 4 w wysuwanym rzędzie, edycja kolejności i 2 własne sloty «+»)",
      "Zsynchronizowano nawodnienie (1 szklanka = 250 ml) między górną pigułką a karuzelą oraz dodano przycisk «-»",
      "Odświeżono Historię (wyszukiwarka, filtr dni, nagłówki dat, czystsze karty), Bazę produktów, Czat AI i Centrum Powiadomień (9+, Wstecz, Wyczyść wszystko)",
      "Dodano natywny pasek postępu pobierania pliku APK (Android DownloadManager), skanowanie etykiet z aparatu oraz diagnostykę testu klucza Gemini AI"
    ]
  }
];
