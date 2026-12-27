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

export const CURRENT_VERSION = '7.0.26';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

const ENTRY_7026: VersionEntry = {
  version: "7.0.26",
  date: "2026-12-27",
  title: "Prostsze menu, nowy układ Talerza i Statystyk oraz stabilniejszy GlikoSense",
  changes: [
    "Połączyliśmy powiązane zakładki w Profil i Zakresy, Bazę Wiedzy (razem z Symulatorem), Statystyki i Dziennik oraz Połączenia i Parowanie",
    "Odświeżyliśmy układ kart w Talerzu — nowe podsumowanie składników, kompaktowy pusty talerz z rozwijaną historią zdjęć z aparatu oraz wygodniejszy widżet wchłaniania",
    "W Statystykach pojawił się asymetryczny widok miesiąca, wyróżnienie dzisiejszego dnia, szybki przycisk raportu AGP i przejście do wpisów z wybranego dnia",
    "Sekcja refundacji w Apteczce znajduje się teraz na dole listy, a okna potwierdzeń i przyciski są spójnie zaokrąglone",
    "Wzmocniliśmy ochronę wyuczonego modelu GlikoSense Ultra przy chwilowych błędach i dodaliśmy podsumowanie tygodnia w niedzielę wieczór oraz poniedziałek rano"
  ]
};

const ENTRY_7025: VersionEntry = {
  version: "7.0.25",
  date: "2026-12-27",
  title: "Nowe karty wymiany, zaokrąglona Apteczka i czystsza czerń OLED",
  changes: [
    "Odświeżyliśmy wygląd kart wymiany sensora, wkłucia i zbiorniczka — z dużym licznikiem czasu i wygodnymi przyciskami",
    "Apteczka i okna potwierdzeń zyskały miękkie, zaokrąglone przyciski bez zbędnych pasków postępu",
    "Pola daty i edycji są teraz w pełni zaokrąglone na telefonie, również w stylu Material 3",
    "Prawdziwa czerń OLED usuwa teraz niechcianą poświatę koloru tapety z kart na Pulpicie i w Talerzu",
    "Uprościliśmy komunikaty o trendzie odczytów, poprawiliśmy opis prywatności oraz zdublowaną nazwę GlikoSense Ultra"
  ]
};

export const PWA_VERSIONS: VersionEntry[] = [
  ENTRY_7026,
  ENTRY_7025,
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
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  ENTRY_7026,
  ENTRY_7025,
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
  }
];
