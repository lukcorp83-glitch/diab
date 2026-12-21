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

export const CURRENT_VERSION = '7.0.16';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.16",
    date: "2026-12-21",
    title: "Powiadomienie z IOB/COB, Minimalizowany Cure AI, Grupy Leków i Pełne Dane Ultra",
    changes: [
      "Odświeżono wykres w powiadomieniu Androida (wyższa rozdzielczość, gradient strefowy, oś czasu, linie TIR) oraz dodano wskaźniki IOB i COB w nagłówku",
      "Przebudowano Cure Vision AI na arkusz od dołu z możliwością zjazdu w dół podczas analizy i drgającym paskiem gotowych wyników, dodano własny wybór Aparat/Galeria oraz gest rozsuwania historii skanów",
      "Dodano w widżecie leków sortowanie (niezażyte na górze, zażyte na dole), grupowanie po godzinie z akcją «Zażyj grupę» oraz zwijanie listy, a także gest ściągania w dół w oknie czatu",
      "Naprawiono przekazywanie węglowodanów z bolusa (linkedMeal), carbs i aktywności fizycznej do GlikoSense Ultra wraz z jednorazowym odświeżeniem lokalnych wag oraz poprawiono scalanie posiłku i bolusa w Strumieniu Dnia",
      "Dodano dynamiczne skalowanie osi Y w raporcie AGP, weryfikację pliku APK w GitHub Releases przed powiadomieniem o aktualizacji oraz usprawniono obsługę klawiatury na Androidzie"
    ]
  },
  {
    version: "7.0.15",
    date: "2026-12-21",
    title: "Pełne Uruchomienie GlikoSense Ultra oraz Szybkie Uzupełnianie Apteczki",
    changes: [
      "Naprawiono ładowanie i lokalne douczanie GlikoSense Ultra w TensorFlow.js dzięki warstwom CausalConv1D i GruResetAfter (pełna zgodność z oryginalnymi wagami modelu oraz zapisem do indexeddb://glikosense-ultra-v2)",
      "Dodano w apteczce szybkie uzupełnianie stanu jednym kliknięciem (+10 Wkłuć, +10 Sensorów, +10 Zbiorniczków) z możliwością wpisania dowolnej liczby sztuk oraz przyciskami +5, +10 i +… na każdej karcie",
      "Połączono ręczne i szybkie dodawanie zapasów z aktualnym stanem w apteczce, eliminując tworzenie duplikatów"
    ]
  },
  {
    version: "7.0.14",
    date: "2026-12-21",
    title: "Strumień Dnia 2.1 ze Sparkline'ami, Ślad Prognoz i Szybkie GlikoSense Ultra",
    changes: [
      "Rozbudowano Strumień Dnia na Pulpicie 2.1 o strefę «Za chwilę», mini-wykresy glikemii (sparkline) przy posiłkach i treningach, podsumowanie nocy oraz szybkie dodawanie notatek i aktywności",
      "Dodano na wykresie ślad historycznych prognoz GlikoSense (trafienia i odchylenia względem rzeczywistych odczytów), podgląd w dymku oraz czynniki wpływu (IOB, COB, Trend)",
      "Przyspieszono i zabezpieczono silnik GlikoSense Ultra na telefonie, eliminując nadpisywanie wyniku pustym fallbackiem (-- mg/dL na kartach kierunku 2h i nocnej ochrony)",
      "Dostrojono sprężyste animacje kart oraz kaskadowe pojawianie pozycji w Strumieniu Dnia z zachowaniem pełnego wsparcia Eco Mode"
    ]
  },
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
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.16",
    date: "2026-12-21",
    title: "Powiadomienie z IOB/COB, Minimalizowany Cure AI, Grupy Leków i Pełne Dane Ultra",
    changes: [
      "Odświeżono wykres w powiadomieniu Androida (wyższa rozdzielczość, gradient strefowy, oś czasu, linie TIR) oraz dodano wskaźniki IOB i COB w nagłówku",
      "Przebudowano Cure Vision AI na arkusz od dołu z możliwością zjazdu w dół podczas analizy i drgającym paskiem gotowych wyników, dodano własny wybór Aparat/Galeria oraz gest rozsuwania historii skanów",
      "Dodano w widżecie leków sortowanie (niezażyte na górze, zażyte na dole), grupowanie po godzinie z akcją «Zażyj grupę» oraz zwijanie listy, a także gest ściągania w dół w oknie czatu",
      "Naprawiono przekazywanie węglowodanów z bolusa (linkedMeal), carbs i aktywności fizycznej do GlikoSense Ultra wraz z jednorazowym odświeżeniem lokalnych wag oraz poprawiono scalanie posiłku i bolusa w Strumieniu Dnia",
      "Dodano dynamiczne skalowanie osi Y w raporcie AGP, weryfikację pliku APK w GitHub Releases przed powiadomieniem o aktualizacji oraz usprawniono obsługę klawiatury na Androidzie"
    ]
  },
  {
    version: "7.0.15",
    date: "2026-12-21",
    title: "Pełne Uruchomienie GlikoSense Ultra oraz Szybkie Uzupełnianie Apteczki",
    changes: [
      "Naprawiono ładowanie i lokalne douczanie GlikoSense Ultra w TensorFlow.js dzięki warstwom CausalConv1D i GruResetAfter (pełna zgodność z oryginalnymi wagami modelu oraz zapisem do indexeddb://glikosense-ultra-v2)",
      "Dodano w apteczce szybkie uzupełnianie stanu jednym kliknięciem (+10 Wkłuć, +10 Sensorów, +10 Zbiorniczków) z możliwością wpisania dowolnej liczby sztuk oraz przyciskami +5, +10 i +… na każdej karcie",
      "Połączono ręczne i szybkie dodawanie zapasów z aktualnym stanem w apteczce, eliminując tworzenie duplikatów"
    ]
  },
  {
    version: "7.0.14",
    date: "2026-12-21",
    title: "Strumień Dnia 2.1 ze Sparkline'ami, Ślad Prognoz i Szybkie GlikoSense Ultra",
    changes: [
      "Rozbudowano Strumień Dnia na Pulpicie 2.1 o strefę «Za chwilę», mini-wykresy glikemii (sparkline) przy posiłkach i treningach, podsumowanie nocy oraz szybkie dodawanie notatek i aktywności",
      "Dodano na wykresie ślad historycznych prognoz GlikoSense (trafienia i odchylenia względem rzeczywistych odczytów), podgląd w dymku oraz czynniki wpływu (IOB, COB, Trend)",
      "Przyspieszono i zabezpieczono silnik GlikoSense Ultra na telefonie, eliminując nadpisywanie wyniku pustym fallbackiem (-- mg/dL na kartach kierunku 2h i nocnej ochrony)",
      "Dostrojono sprężyste animacje kart oraz kaskadowe pojawianie pozycji w Strumieniu Dnia z zachowaniem pełnego wsparcia Eco Mode"
    ]
  },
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
  }
];
