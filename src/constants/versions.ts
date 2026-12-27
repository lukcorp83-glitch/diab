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

export const CURRENT_VERSION = '7.0.24';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

const ENTRY_7024: VersionEntry = {
  version: "7.0.24",
  date: "2026-12-27",
  title: "Wielka aktualizacja GlikoControl 7.0 (wydanie główne)",
  changes: [
    "Nowy Pulpit i Strumień dnia z czytelniejszym wykresem, podglądem dnia i znacznie szybszym przełączaniem zakładek",
    "GlikoSense Ultra — nowy lokalny silnik prognozowania działający od pierwszego uruchomienia i dopasowujący się do Twoich wzorców",
    "Odświeżony Talerz z podziałem na posiłki gotowe i własne, wygodnym skanowaniem, podpowiedziami ostatnich produktów oraz porządkiem w historii",
    "Nowe karty wymiany osprzętu z dużym licznikiem czasu, rotacją miejsc wkłucia i zaokrągloną Apteczką (również w stylu Material 3)",
    "Prawdziwa czerń OLED bez poświaty koloru tapety na kartach, poprawiony tryb automatyczny i ciemny start bez białego błysku",
    "Więcej informacji na zwiniętym pasku powiadomień, pełne tłumaczenia PL/EN oraz prostsze komunikaty o trendzie odczytów"
  ]
};

export const PWA_VERSIONS: VersionEntry[] = [
  ENTRY_7024,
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
    title: "Ciemny start, chmurka wykresu, ikony i alerty mrozu",
    changes: [
      "Ograniczyliśmy biały błysk przy zimnym starcie aplikacji w trybie ciemnym na Androidzie",
      "Poprawiliśmy działanie chmurki na wykresie przy szybkim stuknięciu na telefonie",
      "Ujednoliciliśmy okno wpisywania dań z podpowiedziami ostatnich produktów",
      "Poprawiliśmy powiadomienia o mrozie przypominające o ochronie insuliny przed zamarznięciem",
      "Dodaliśmy potwierdzenie wymiany sensora, nowe ikony dla modeli GlikoSense oraz lepsze przekierowanie do raportu AGP"
    ]
  },
  {
    version: "7.0.20",
    date: "2026-12-22",
    title: "Pełna lokalizacja PL/EN, Talerz Gotowe/Własne i karta leków",
    changes: [
      "Uzupełniliśmy tłumaczenia polskie i angielskie w całej aplikacji",
      "W Talerzu dodaliśmy wygodny podział na posiłki gotowe i własne",
      "Poprawiliśmy przeliczanie wartości odżywczych w zapisanych zestawach oraz odświeżanie listy posiłków",
      "Odświeżyliśmy kartę informacji o wpływie leków na pełną szerokość okna",
      "Dodaliśmy 30-dniowe podsumowanie wzorców ze wszystkich posiłków"
    ]
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  ENTRY_7024,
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
    title: "Ciemny start, chmurka wykresu, ikony i alerty mrozu",
    changes: [
      "Ograniczyliśmy biały błysk przy zimnym starcie aplikacji w trybie ciemnym na Androidzie",
      "Poprawiliśmy działanie chmurki na wykresie przy szybkim stuknięciu na telefonie",
      "Ujednoliciliśmy okno wpisywania dań z podpowiedziami ostatnich produktów",
      "Poprawiliśmy powiadomienia o mrozie przypominające o ochronie insuliny przed zamarznięciem",
      "Dodaliśmy potwierdzenie wymiany sensora, nowe ikony dla modeli GlikoSense oraz lepsze przekierowanie do raportu AGP"
    ]
  },
  {
    version: "7.0.20",
    date: "2026-12-22",
    title: "Pełna lokalizacja PL/EN, Talerz Gotowe/Własne i karta leków",
    changes: [
      "Uzupełniliśmy tłumaczenia polskie i angielskie w całej aplikacji",
      "W Talerzu dodaliśmy wygodny podział na posiłki gotowe i własne",
      "Poprawiliśmy przeliczanie wartości odżywczych w zapisanych zestawach oraz odświeżanie listy posiłków",
      "Odświeżyliśmy kartę informacji o wpływie leków na pełną szerokość okna",
      "Dodaliśmy 30-dniowe podsumowanie wzorców ze wszystkich posiłków"
    ]
  }
];
