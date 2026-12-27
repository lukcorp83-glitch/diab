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

export const CURRENT_VERSION = '7.0.23';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.23",
    date: "2026-12-27",
    title: "Naprawiony tryb automatyczny, stabilniejszy Talerz i czytelniejsze menu",
    changes: [
      "Naprawiliśmy białe tło w trybie automatycznym w głównym widoku oraz w menu bocznym",
      "Wykres główny i raport AGP dopasowują teraz kolory do trybu ciemnego również w ustawieniu automatycznym",
      "Usunęliśmy błąd, który potrafił zawiesić ekran Talerza podczas ładowania konta",
      "Nazwy w menu bocznym zawijają się czytelnie do dwóch linii zamiast ucinać się w połowie",
      "Zaktualizowaliśmy wewnętrzne składniki aplikacji dla lepszego bezpieczeństwa i zgodności licencji"
    ]
  },
  {
    version: "7.0.22",
    date: "2026-12-27",
    title: "Szybszy pulpit, prawdziwa czerń OLED i porządek w historii",
    changes: [
      "Powrót z zakładek na pulpit jest teraz natychmiastowy, a aplikacja działa płynniej na telefonie",
      "Prawdziwa czerń OLED daje głęboko czarne tło również w stylu Material, a przy uruchomieniu w trybie ciemnym i automatycznym nie ma już białego błysku",
      "Na zwiniętym pasku powiadomień od razu widać aktywną insulinę, węglowodany, zmianę i godzinę odczytu",
      "Usunęliśmy powielanie posiłków i zawyżone węglowodany po połączeniu wpisu z pompy z talerzem",
      "Poprawiliśmy czytelność ikon paska systemowego w jasnym motywie, odstępy liczb na osi wykresu oraz wygląd Celów i przeliczników, Parowania i nowego pulpitu"
    ]
  },
  {
    version: "7.0.21",
    date: "2026-12-23",
    title: "Ciemny Start Android, Chmurka Wykresu, Ikony Ultra/3.0, Alerty Mrozu i AGP w Cure",
    changes: [
      "Wyeliminowano biały błysk przy zimnym starcie aplikacji w trybie ciemnym na Androidzie (values-night/styles.xml, #020617 w capacitor.config.ts i MainActivity.java)",
      "Naprawiono natychmiastowe zamykanie chmurki na wykresie przy szybkim stuknięciu na telefonie (ochrona przed czyszczeniem z touchstart i zsyntetyzowanego click)",
      "Ujednolicono okno wpisywania dań do AI z pigułki talerza pod styl 2.1 i podpięto prawdziwe ostatnie produkty z getRecentProducts()",
      "Poprawiono alerty mrozowe w widżecie pogody (progi na min./aktualnej temperaturze we wszystkich oknach dnia + przypomnienie o ochronie insuliny przed zamarznięciem)",
      "Dodano okno potwierdzenia wymiany sensora (styl 2.1), unikatowe ikony wektorowe SVG dla GlikoSense Ultra i 3.0 oraz przekierowanie karty porannej krzywej w Cure bezpośrednio do AGP"
    ]
  },
  {
    version: "7.0.20",
    date: "2026-12-22",
    title: "Pełna Lokalizacja PL/EN, Talerz Gotowe/Własne, Zestawy i Karta Leków AI",
    changes: [
      "Przetłumaczono ponad 330 par kluczy PL/EN w całej aplikacji (Profil, Parowanie, Baza Żywności, Talerz, Historia, Statystyki, AGP, Osiągnięcia, GlikoQuiz, JetLag, GlikoGarden, Widżety, UpdateModal, NotificationCenter i inne) oraz ujednolicono neutralne komunikaty w GlucoseAlarmModal",
      "W Talerzu dodano przełącznik «Gotowe / Własne» z automatycznym wykrywaniem posiłków z aparatu AI, menu restauracji i zapisanych zestawów (obróbka termiczna widoczna tylko dla «Własne»)",
      "Naprawiono przeliczanie makroskładników i ważonego IG na 100g w saveMealSet oraz dodano natychmiastowe odświeżanie listy savedMeals po zapisie",
      "Poprawiono układ karty analizy AI leków w Profilu na pełną szerokość karty z wyrównaną plakietką wpływu i czytelniejszym tekstem",
      "Dodano 30-dniowe podsumowanie wzorców ze wszystkich posiłków w GlikoSense Nutri"
    ]
  },
  {
    version: "7.0.19",
    date: "2026-12-22",
    title: "Naprawiona Chmura i JSON Modeli, Replay Buffer, Błąd (+1h) i Styl 2.1",
    changes: [
      "Naprawiono eksport, przywracanie z chmury oraz pobieranie/wgrywanie plików JSON modeli GlikoSense Ultra i 3.0 (surowe artefakty IndexedDB + bezpieczny Blob, zachowanie engineMode, datasetSize i ultraSessions)",
      "Dodano warstwowy Replay Buffer (36 okien w osobnym IndexedDB: calm / low / high), chroniący model przed zapominaniem spokojnych nocy podczas lokalnego douczania",
      "Ograniczono splajn Catmull-Rom, nałożono ogranicznik fizjologiczny po korekcie avgBias (koniec z gwałtowną «piłą» na wykresie) oraz poprawiono odstęp etykiety TERAZ na osi X",
      "Dodano kafelek «Błąd na nowych danych (+1h)» z oceny przed treningiem (prevHoldoutMae), uzupełnianie do 6h punktów wstecznych WST. bez mieszania ich w statystykach na żywo oraz wyrównano targetTime prognozy",
      "Zamieniono pasek po osiągnięciu 100% na «Aktywna adaptacja Ultra» oraz odświeżono karty Trafność, Kierunek za 2h i Nocna Ochrona pod styl 2.1 (bez pulsujących ikon, emoji i zdublowanego błędu)"
    ]
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.23",
    date: "2026-12-27",
    title: "Naprawiony tryb automatyczny, stabilniejszy Talerz i czytelniejsze menu",
    changes: [
      "Naprawiliśmy białe tło w trybie automatycznym w głównym widoku oraz w menu bocznym",
      "Wykres główny i raport AGP dopasowują teraz kolory do trybu ciemnego również w ustawieniu automatycznym",
      "Usunęliśmy błąd, który potrafił zawiesić ekran Talerza podczas ładowania konta",
      "Nazwy w menu bocznym zawijają się czytelnie do dwóch linii zamiast ucinać się w połowie",
      "Zaktualizowaliśmy wewnętrzne składniki aplikacji dla lepszego bezpieczeństwa i zgodności licencji"
    ]
  },
  {
    version: "7.0.22",
    date: "2026-12-27",
    title: "Szybszy pulpit, prawdziwa czerń OLED i porządek w historii",
    changes: [
      "Powrót z zakładek na pulpit jest teraz natychmiastowy, a aplikacja działa płynniej na telefonie",
      "Prawdziwa czerń OLED daje głęboko czarne tło również w stylu Material, a przy uruchomieniu w trybie ciemnym i automatycznym nie ma już białego błysku",
      "Na zwiniętym pasku powiadomień od razu widać aktywną insulinę, węglowodany, zmianę i godzinę odczytu",
      "Usunęliśmy powielanie posiłków i zawyżone węglowodany po połączeniu wpisu z pompy z talerzem",
      "Poprawiliśmy czytelność ikon paska systemowego w jasnym motywie, odstępy liczb na osi wykresu oraz wygląd Celów i przeliczników, Parowania i nowego pulpitu"
    ]
  },
  {
    version: "7.0.21",
    date: "2026-12-23",
    title: "Ciemny Start Android, Chmurka Wykresu, Ikony Ultra/3.0, Alerty Mrozu i AGP w Cure",
    changes: [
      "Wyeliminowano biały błysk przy zimnym starcie aplikacji w trybie ciemnym na Androidzie (values-night/styles.xml, #020617 w capacitor.config.ts i MainActivity.java)",
      "Naprawiono natychmiastowe zamykanie chmurki na wykresie przy szybkim stuknięciu na telefonie (ochrona przed czyszczeniem z touchstart i zsyntetyzowanego click)",
      "Ujednolicono okno wpisywania dań do AI z pigułki talerza pod styl 2.1 i podpięto prawdziwe ostatnie produkty z getRecentProducts()",
      "Poprawiono alerty mrozowe w widżecie pogody (progi na min./aktualnej temperaturze we wszystkich oknach dnia + przypomnienie o ochronie insuliny przed zamarznięciem)",
      "Dodano okno potwierdzenia wymiany sensora (styl 2.1), unikatowe ikony wektorowe SVG dla GlikoSense Ultra i 3.0 oraz przekierowanie karty porannej krzywej w Cure bezpośrednio do AGP"
    ]
  },
  {
    version: "7.0.20",
    date: "2026-12-22",
    title: "Pełna Lokalizacja PL/EN, Talerz Gotowe/Własne, Zestawy i Karta Leków AI",
    changes: [
      "Przetłumaczono ponad 330 par kluczy PL/EN w całej aplikacji (Profil, Parowanie, Baza Żywności, Talerz, Historia, Statystyki, AGP, Osiągnięcia, GlikoQuiz, JetLag, GlikoGarden, Widżety, UpdateModal, NotificationCenter i inne) oraz ujednolicono neutralne komunikaty w GlucoseAlarmModal",
      "W Talerzu dodano przełącznik «Gotowe / Własne» z automatycznym wykrywaniem posiłków z aparatu AI, menu restauracji i zapisanych zestawów (obróbka termiczna widoczna tylko dla «Własne»)",
      "Naprawiono przeliczanie makroskładników i ważonego IG na 100g w saveMealSet oraz dodano natychmiastowe odświeżanie listy savedMeals po zapisie",
      "Poprawiono układ karty analizy AI leków w Profilu na pełną szerokość karty z wyrównaną plakietką wpływu i czytelniejszym tekstem",
      "Dodano 30-dniowe podsumowanie wzorców ze wszystkich posiłków w GlikoSense Nutri"
    ]
  },
  {
    version: "7.0.19",
    date: "2026-12-22",
    title: "Naprawiona Chmura i JSON Modeli, Replay Buffer, Błąd (+1h) i Styl 2.1",
    changes: [
      "Naprawiono eksport, przywracanie z chmury oraz pobieranie/wgrywanie plików JSON modeli GlikoSense Ultra i 3.0 (surowe artefakty IndexedDB + bezpieczny Blob, zachowanie engineMode, datasetSize i ultraSessions)",
      "Dodano warstwowy Replay Buffer (36 okien w osobnym IndexedDB: calm / low / high), chroniący model przed zapominaniem spokojnych nocy podczas lokalnego douczania",
      "Ograniczono splajn Catmull-Rom, nałożono ogranicznik fizjologiczny po korekcie avgBias (koniec z gwałtowną «piłą» na wykresie) oraz poprawiono odstęp etykiety TERAZ na osi X",
      "Dodano kafelek «Błąd na nowych danych (+1h)» z oceny przed treningiem (prevHoldoutMae), uzupełnianie do 6h punktów wstecznych WST. bez mieszania ich w statystykach na żywo oraz wyrównano targetTime prognozy",
      "Zamieniono pasek po osiągnięciu 100% na «Aktywna adaptacja Ultra» oraz odświeżono karty Trafność, Kierunek za 2h i Nocna Ochrona pod styl 2.1 (bez pulsujących ikon, emoji i zdublowanego błędu)"
    ]
  }
];
