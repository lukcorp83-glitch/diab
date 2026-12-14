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

export const CURRENT_VERSION = '7.0.5';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.5",
    date: "2026-12-14",
    title: "Karuzela 2.0 (Kroki, Nawodnienie), Leki 1-Tap i Nowe Zakładki «Połączenia»",
    changes: [
      "Dodano poziomą karuzelę w Dashboard 2.0: Kroki dzisiaj, Bilans dnia, Nawodnienie (+250 ml), Miejsce wkłucia oraz Aktywność",
      "Dodano warunkową kartę Leków w Dashboard 2.0 oraz przypomnienia o lekach 1-tap na górnym pasku «W skrócie»",
      "Osadzono Dziennik bezpośrednio w menu «Więcej» z górnym paskiem skrótów i dodano strzałki przewijania paska na komputerze",
      "Odświeżono wygląd i sprężyste animacje przełącznika zakładek (SegmentedButton) w Osprzęcie, Ustawieniach i Połączeniach",
      "Przemianowano «Integracje» na «Połączenia» z podziałem na 3 zakładki (Chmura, Na telefonie, Serwer i AI) oraz podpięto bezpośrednie skoki z pigułek do Osprzętu"
    ]
  },
  {
    version: "7.0.4",
    date: "2026-12-14",
    title: "Wyższa Responsywność, Zakładki w Osprzęcie i Ustawieniach oraz Skrót Dziennika",
    changes: [
      "Przyspieszono responsywność interfejsu, płynność przewijania długich list w Historii i Bazie Produktów oraz nieblokujące wyszukiwanie",
      "Poprawiono dopasowanie czatu AI i widoków mobilnych do klawiatury ekranowej (100dvh) oraz spójną reakcję kafelków na dotyk",
      "Dodano kafelek «Dziennik» w sekcji «Więcej» oraz w jej górnym pasku szybkich akcji obok Statystyk",
      "Podzielono sekcję Osprzęt na dwie zakładki: «Wymiany» (od razu pod ręką) oraz «Apteczka i Zlecenia»",
      "Uporządkowano Ustawienia w 3 czytelne zakładki («Ogólne», «Wygląd», «Dane i System») oraz usunięto zdublowane i zbędne przyciski"
    ]
  },
  {
    version: "7.0.3",
    date: "2026-12-05",
    title: "Wsparcie dla Gemini 4 Hydrogen i Nowe Modele AI",
    changes: [
      "Dodano obsługę najnowszego modelu Gemini 4 Hydrogen jako domyślnego silnika AI dla asystenta i czatu",
      "Zaktualizowano listę modeli zapasowych (m.in. o Gemini 3.8 Flash)",
      "Ujednolicono formatowanie i wyświetlanie nazwy aktywnego modelu AI w interfejsie"
    ]
  },
  {
    version: "7.0.2",
    date: "2026-12-05",
    title: "Motywy i Smart Strzałka w Dashboard 2.0, Skróty Posiłków i Dokładny TIR Dnia",
    changes: [
      "Dostosowano Nowy Ekran Główny 2.0 do wszystkich motywów aplikacji (Szkło, Material 3, OLED, tryb Eco i kolor akcentu) wraz z pixelowymi animacjami",
      "Przywrócono animowaną Smart Strzałkę trendu bezpośrednio obok głównego odczytu w Dashboard 2.0",
      "Dodano karuzelę szybkich skrótów posiłków jednym kliknięciem w Dashboard 2.0",
      "Poprawiono wyliczanie dzisiejszego czasu w zakresie (TIR), aby pokazywał wyłącznie odczyty z dzisiejszego dnia",
      "Usprawniono obsługę błędów i tłumaczenia w module GlikoSense"
    ]
  },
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
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.5",
    date: "2026-12-14",
    title: "Karuzela 2.0 (Kroki, Nawodnienie), Leki 1-Tap i Nowe Zakładki «Połączenia»",
    changes: [
      "Dodano poziomą karuzelę w Dashboard 2.0: Kroki dzisiaj, Bilans dnia, Nawodnienie (+250 ml), Miejsce wkłucia oraz Aktywność",
      "Dodano warunkową kartę Leków w Dashboard 2.0 oraz przypomnienia o lekach 1-tap na górnym pasku «W skrócie»",
      "Osadzono Dziennik bezpośrednio w menu «Więcej» z górnym paskiem skrótów i dodano strzałki przewijania paska na komputerze",
      "Odświeżono wygląd i sprężyste animacje przełącznika zakładek (SegmentedButton) oraz przemianowano «Integracje» na «Połączenia» (3 zakładki)",
      "Usunięto 4 nieużywane uprawnienia Health Connect z AndroidManifest.xml"
    ]
  },
  {
    version: "7.0.4",
    date: "2026-12-14",
    title: "Wyższa Responsywność, Zakładki w Osprzęcie i Ustawieniach oraz Skrót Dziennika",
    changes: [
      "Przyspieszono responsywność interfejsu, płynność przewijania długich list w Historii i Bazie Produktów oraz nieblokujące wyszukiwanie",
      "Poprawiono dopasowanie czatu AI i widoków mobilnych do klawiatury ekranowej (100dvh) oraz spójną reakcję kafelków na dotyk",
      "Dodano kafelek «Dziennik» w sekcji «Więcej» oraz w jej górnym pasku szybkich akcji obok Statystyk",
      "Podzielono sekcję Osprzęt na dwie zakładki: «Wymiany» (od razu pod ręką) oraz «Apteczka i Zlecenia»",
      "Uporządkowano Ustawienia w 3 czytelne zakładki («Ogólne», «Wygląd», «Dane i System») oraz usunięto zdublowane i zbędne przyciski",
      "Poprawiono niezawodność budowania paczek Androida w GitHub Actions (mirror Maven Central i cache Gradle)"
    ]
  },
  {
    version: "7.0.3",
    date: "2026-12-05",
    title: "Wsparcie dla Gemini 4 Hydrogen i Nowe Modele AI",
    changes: [
      "Dodano obsługę najnowszego modelu Gemini 4 Hydrogen jako domyślnego silnika AI dla asystenta i czatu",
      "Zaktualizowano listę modeli zapasowych (m.in. o Gemini 3.8 Flash)",
      "Ujednolicono formatowanie i wyświetlanie nazwy aktywnego modelu AI w interfejsie"
    ]
  },
  {
    version: "7.0.2",
    date: "2026-12-05",
    title: "Motywy i Smart Strzałka w Dashboard 2.0, Skróty Posiłków i Dokładny TIR Dnia",
    changes: [
      "Dostosowano Nowy Ekran Główny 2.0 do wszystkich motywów aplikacji (Szkło, Material 3, OLED, tryb Eco i kolor akcentu) wraz z pixelowymi animacjami",
      "Przywrócono animowaną Smart Strzałkę trendu bezpośrednio obok głównego odczytu w Dashboard 2.0",
      "Dodano karuzelę szybkich skrótów posiłków jednym kliknięciem w Dashboard 2.0",
      "Poprawiono wyliczanie dzisiejszego czasu w zakresie (TIR), aby pokazywał wyłącznie odczyty z dzisiejszego dnia",
      "Usprawniono obsługę błędów i tłumaczenia w module GlikoSense"
    ]
  },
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
  }
];
