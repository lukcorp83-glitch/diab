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

export const CURRENT_VERSION = '7.0.13';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.13",
    date: "2026-12-21",
    title: "Kalibracja GlikoSense Ultra, Pulpit 2.1, Aparat AI i Pełna Haptyka",
    changes: [
      "Odblokowano pełną kalibrację GlikoSense Ultra (300+ odczytów CGM), dopasowano żółtą linię prognozy do aktywnego silnika oraz usunięto skrajne wartości (0 / 999) na kartach prognozy 2h i nocnej",
      "Odświeżono widżet pompy na Pulpicie 2.1, dodano czytelną pigułkę czasu odliczania przed posiłkiem, poprawiono start widoku od góry i płynne przewijanie nad wykresem",
      "Poprawiono otwieranie aparatu AI z Pulpitu 2.1 i widżetu (brak zawieszeń), naprawiono scalanie posiłku z bolusem z pompy oraz błąd pustej listy w Talerzu",
      "Rozszerzono aktywną haptykę (Haptics) na raport AGP, suwak osi czasu oraz przełącznik obserwacji ISF"
    ]
  },
  {
    version: "7.0.12",
    date: "2026-12-20",
    title: "GlikoSense Ultra 6h, Nowy Selektor Modeli i Nawigacja Karuzeli 2.1",
    changes: [
      "Dodano nowy silnik GlikoSense Ultra analizujący pełne 6 godzin historii (wytrenowany na dużej ilości danych, z bezpiecznym lokalnym douczaniem, ochroną wag i progiem kalibracji 300 odczytów CGM)",
      "Dodano pasek postępu kalibracji oraz poziomu wyuczenia modelu GlikoSense Ultra i zapis wersji silnika w statystykach trafności prognoz",
      "Usunięto koło zębate w GlikoSense i wyciągnięto na wierzch rozwijane menu wyboru modeli z czytelnymi opisami oraz wymaganiami na telefon",
      "Naprawiono przekierowania wszystkich kart w karuzeli na Pulpicie 2.1 (Pompa, Sensor, Wkłucie, Kroki, Bilans, Trening, Leki) do właściwych zakładek"
    ]
  },
  {
    version: "7.0.11",
    date: "2026-12-19",
    title: "Naprawa Nawigacji i Kart Cure, Powrót Strzałka+Domek, Licencje i Gemini 4",
    changes: [
      "Naprawiono wszystkie odnośniki z karty Cure (Talerz, Statystyki, Detektyw), usunięto duplikowanie obserwacji tej samej pory posiłku oraz ucinanie tekstu na telefonie",
      "Zastąpiono szeroki napis «Pulpit» w nagłówku na małych ekranach kompaktową ikoną strzałki i domku, aby nie przesuwać ikony profilu",
      "Zwiększono widoczność numeru wersji na dole Pulpitu (zarówno w widoku klasycznym, jak i 2.0)",
      "Przyspieszono test połączenia Gemini 4 (usunięto Timeout_AI na Ping) i podniesiono limit czasu dla czatu oraz asystenta",
      "Dodano pełny plik THIRD_PARTY_LICENSES.txt (MIT + Apache-2.0) widoczny w repozytorium dzięki wyjątkowi w .gitignore"
    ]
  },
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
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.13",
    date: "2026-12-21",
    title: "Kalibracja GlikoSense Ultra, Pulpit 2.1, Aparat AI i Pełna Haptyka",
    changes: [
      "Odblokowano pełną kalibrację GlikoSense Ultra (300+ odczytów CGM), dopasowano żółtą linię prognozy do aktywnego silnika oraz usunięto skrajne wartości (0 / 999) na kartach prognozy 2h i nocnej",
      "Odświeżono widżet pompy na Pulpicie 2.1, dodano czytelną pigułkę czasu odliczania przed posiłkiem, poprawiono start widoku od góry i płynne przewijanie nad wykresem",
      "Poprawiono otwieranie aparatu AI z Pulpitu 2.1 i widżetu (brak zawieszeń), naprawiono scalanie posiłku z bolusem z pompy oraz błąd pustej listy w Talerzu",
      "Rozszerzono aktywną haptykę (Haptics) na raport AGP, suwak osi czasu oraz przełącznik obserwacji ISF"
    ]
  },
  {
    version: "7.0.12",
    date: "2026-12-20",
    title: "GlikoSense Ultra 6h, Nowy Selektor Modeli i Nawigacja Karuzeli 2.1",
    changes: [
      "Dodano nowy silnik GlikoSense Ultra analizujący pełne 6 godzin historii (wytrenowany na dużej ilości danych, z bezpiecznym lokalnym douczaniem, ochroną wag i progiem kalibracji 300 odczytów CGM)",
      "Dodano pasek postępu kalibracji oraz poziomu wyuczenia modelu GlikoSense Ultra i zapis wersji silnika w statystykach trafności prognoz",
      "Usunięto koło zębate w GlikoSense i wyciągnięto na wierzch rozwijane menu wyboru modeli z czytelnymi opisami oraz wymaganiami na telefon",
      "Naprawiono przekierowania wszystkich kart w karuzeli na Pulpicie 2.1 (Pompa, Sensor, Wkłucie, Kroki, Bilans, Trening, Leki) do właściwych zakładek"
    ]
  },
  {
    version: "7.0.11",
    date: "2026-12-19",
    title: "Naprawa Nawigacji i Kart Cure, Powrót Strzałka+Domek, Licencje i Gemini 4",
    changes: [
      "Naprawiono wszystkie odnośniki z karty Cure (Talerz, Statystyki, Detektyw), usunięto duplikowanie obserwacji tej samej pory posiłku oraz ucinanie tekstu na telefonie",
      "Zastąpiono szeroki napis «Pulpit» w nagłówku na małych ekranach kompaktową ikoną strzałki i domku, aby nie przesuwać ikony profilu",
      "Zwiększono widoczność numeru wersji na dole Pulpitu (zarówno w widoku klasycznym, jak i 2.0)",
      "Przyspieszono test połączenia Gemini 4 (usunięto Timeout_AI na Ping) i podniesiono limit czasu dla czatu oraz asystenta",
      "Dodano pełny plik THIRD_PARTY_LICENSES.txt (MIT + Apache-2.0) widoczny w repozytorium dzięki wyjątkowi w .gitignore"
    ]
  },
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
  }
];
