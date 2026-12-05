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

export const CURRENT_VERSION = '7.0.1';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.1",
    date: "2026-12-05",
    title: "Nowy Ekran Główny 2.0 (Podgląd) z Interaktywną Osią Czasu",
    changes: [
      "Dodano przełącznik «Klasyczny / Nowy 2.0» na górze ekranu głównego – możesz swobodnie testować nowy układ i wracać do poprzedniego w dowolnej chwili",
      "Nowy widok łączy czytelniejszą Kartę Stanu (odczyt, trend, IOB, COB i pasek dzisiejszego zakresu) z paskiem 4 szybkich akcji pod kciukiem",
      "Wpięto pełny wykres (3h / 6h / 12h / 24h) z przesuwanym suwakiem Osi Czasu oraz przewijanym paskiem zdarzeń dnia otwierającym szybki podgląd i edycję",
      "Karty Sensora i Wkłucia odliczają teraz pozostały czas do końca działania, a paski pigułek z normalnej wersji są widoczne w obu układach"
    ]
  },
  {
    version: "6.1.6",
    date: "2026-12-04",
    title: "Powiększany Podgląd Dnia, Wysuwane Okna i Płynniejsze Animacje",
    changes: [
      "Dodano powiększany podgląd dnia w Statystykach z rozmyciem tła oraz przechodzeniem między dniami gestem przesunięcia w bok lub strzałkami",
      "Ujednolicono wysuwane z dołu okna z możliwością zamknięcia gestem przesunięcia w dół w całej aplikacji",
      "Poprawiono działanie przycisku sprawdzania aktualizacji – gdy masz już najnowszą wersję, aplikacja wyświetla jasny komunikat bez zbędnego przeładowywania",
      "Dodano płynne animowanie liczb w statystykach i na Talerzu, przesuwające się podświetlenie filtrów w Historii i Profilu oraz karty ładowania przy wyszukiwaniu produktów",
      "Dodano spójną, delikatną reakcję wibracyjną podczas przełączania filtrów i rozwijania sekcji"
    ]
  },
  {
    version: "6.1.5",
    date: "2026-12-04",
    title: "Płynniejsze Przejścia, Czytelniejsze Statystyki na PC i Szybsze Działanie",
    changes: [
      "Poprawiono układ kafelków węglowodanów i insuliny w statystykach miesięcznych na komputerze – wszystkie liczby mieszczą się teraz w swoich polach",
      "Dodano płynne, kierunkowe przejścia między zakładkami i ulepszono reakcję przycisków na dolnym pasku",
      "Udoskonalono okno ręcznego dodawania pomiaru cukru na telefonie – można je wygodnie zamknąć gestem przesunięcia w dół",
      "Przyspieszono uruchamianie aplikacji i ulepszono tryb oszczędzania baterii",
      "Wzmocniono bezpieczeństwo parowania urządzeń oraz poprawiono ogólną stabilność działania"
    ]
  },
  {
    version: "6.1.4",
    date: "2026-12-02",
    title: "Dyskretne Wibracje Kieszonkowe i IOB na Widżecie w Tle",
    changes: [
      "Dodano dyskretne wibracje kieszonkowe (2× krótkie poniżej dolnego progu, 1× długie powyżej górnego progu, 3× szybkie przy gwałtownej zmianie trendu) działające na otwartej aplikacji i w tle Androida",
      "Dodano kartę konfiguracji dyskretnych wibracji w Profilu z legendą kodów oraz przyciskami testowymi (Test 2×, Test 1×, Test 3×)",
      "Usprawniono aktualizację aktywnej insuliny (IOB) na widżecie w tle bez otwierania aplikacji (odczyt devicestatus.json, wyliczanie z treatments.json, SQLite oraz xDrip+ i powiadomień)"
    ]
  },
  {
    version: "6.1.3",
    date: "2026-12-01",
    title: "Wydanie Główne: Widżet Cukier + IOB, Trójklik Słuchawek i Baza 565 Produktów",
    changes: [
      "Dodano nowy widżet ekranu głównego Androida «Cukier + Aktywna Insulina (IOB)» z synchronizacją IOB z Nightscout, aplikacji i xDrip+",
      "Wdrożono wyzwalacz trójkliku słuchawek (3x) do odczytu glikemii bez zakłócania zmiany utworów przy dwukliku",
      "Rozszerzono bazę żywności do 565 unikalnych produktów i dodano strzałki oraz przeciąganie myszką na pasku kategorii",
      "Dodano usuwanie i odpinanie zleceń NFZ, poprawną deklinację dni («1 dzień») oraz pełny opis sytości w Talerzu",
      "Poprawiono kontrast trybu ciemnego w Centrum Powiadomień oraz przełącznikach PixelSwitch"
    ]
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.1",
    date: "2026-12-05",
    title: "Nowy Ekran Główny 2.0 (Podgląd) z Interaktywną Osią Czasu",
    changes: [
      "Dodano przełącznik «Klasyczny / Nowy 2.0» na górze ekranu głównego – możesz swobodnie testować nowy układ i wracać do poprzedniego w dowolnej chwili",
      "Nowy widok łączy czytelniejszą Kartę Stanu (odczyt, trend, IOB, COB i pasek dzisiejszego zakresu) z paskiem 4 szybkich akcji pod kciukiem",
      "Wpięto pełny wykres (3h / 6h / 12h / 24h) z przesuwanym suwakiem Osi Czasu oraz przewijanym paskiem zdarzeń dnia otwierającym szybki podgląd i edycję",
      "Karty Sensora i Wkłucia odliczają teraz pozostały czas do końca działania, a paski pigułek z normalnej wersji są widoczne w obu układach"
    ]
  },
  {
    version: "6.1.6",
    date: "2026-12-04",
    title: "Powiększany Podgląd Dnia, Wysuwane Okna i Płynniejsze Animacje",
    changes: [
      "Dodano powiększany podgląd dnia w Statystykach z rozmyciem tła oraz przechodzeniem między dniami gestem przesunięcia w bok lub strzałkami",
      "Ujednolicono wysuwane z dołu okna z możliwością zamknięcia gestem przesunięcia w dół w całej aplikacji",
      "Poprawiono działanie przycisku sprawdzania aktualizacji – gdy masz już najnowszą wersję, aplikacja wyświetla jasny komunikat bez zbędnego przeładowywania",
      "Dodano płynne animowanie liczb w statystykach i na Talerzu, przesuwające się podświetlenie filtrów w Historii i Profilu oraz karty ładowania przy wyszukiwaniu produktów",
      "Dodano spójną, delikatną reakcję wibracyjną podczas przełączania filtrów i rozwijania sekcji"
    ]
  },
  {
    version: "6.1.5",
    date: "2026-12-04",
    title: "Płynniejsze Przejścia, Czytelniejsze Statystyki na PC i Szybsze Działanie",
    changes: [
      "Poprawiono układ kafelków węglowodanów i insuliny w statystykach miesięcznych na komputerze – wszystkie liczby mieszczą się teraz w swoich polach",
      "Dodano płynne, kierunkowe przejścia między zakładkami i ulepszono reakcję przycisków na dolnym pasku",
      "Udoskonalono okno ręcznego dodawania pomiaru cukru na telefonie – można je wygodnie zamknąć gestem przesunięcia w dół",
      "Przyspieszono uruchamianie aplikacji i ulepszono tryb oszczędzania baterii",
      "Wzmocniono bezpieczeństwo parowania urządzeń oraz poprawiono ogólną stabilność działania"
    ]
  },
  {
    version: "6.1.4",
    date: "2026-12-02",
    title: "Dyskretne Wibracje Kieszonkowe i IOB na Widżecie w Tle",
    changes: [
      "Dodano dyskretne wibracje kieszonkowe (2× krótkie poniżej dolnego progu, 1× długie powyżej górnego progu, 3× szybkie przy gwałtownej zmianie trendu) działające na otwartej aplikacji i w tle Androida",
      "Dodano kartę konfiguracji dyskretnych wibracji w Profilu z legendą kodów oraz przyciskami testowymi (Test 2×, Test 1×, Test 3×)",
      "Usprawniono aktualizację aktywnej insuliny (IOB) na widżecie w tle bez otwierania aplikacji (odczyt devicestatus.json, wyliczanie z treatments.json, SQLite oraz xDrip+ i powiadomień)"
    ]
  },
  {
    version: "6.1.3",
    date: "2026-12-01",
    title: "Wydanie Główne: Widżet Cukier + IOB, Trójklik Słuchawek i Baza 565 Produktów",
    changes: [
      "Dodano nowy widżet ekranu głównego Androida «Cukier + Aktywna Insulina (IOB)» z synchronizacją IOB z Nightscout, aplikacji i xDrip+",
      "Wdrożono wyzwalacz trójkliku słuchawek (3x) do odczytu glikemii bez zakłócania zmiany utworów przy dwukliku",
      "Rozszerzono bazę żywności do 565 unikalnych produktów i dodano strzałki oraz przeciąganie myszką na pasku kategorii",
      "Dodano usuwanie i odpinanie zleceń NFZ, poprawną deklinację dni («1 dzień») oraz pełny opis sytości w Talerzu",
      "Poprawiono kontrast trybu ciemnego w Centrum Powiadomień oraz przełącznikach PixelSwitch"
    ]
  }
];
