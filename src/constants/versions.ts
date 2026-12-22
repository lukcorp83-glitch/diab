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

export const CURRENT_VERSION = '7.0.18';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.18",
    date: "2026-12-22",
    title: "Stabilniejsze GlikoSense Ultra, Korekta avgBias i Świeże Wzorce w Cure",
    changes: [
      "Rozszerzono okno douczania GlikoSense Ultra z ostatnich 2,5h (32 okna) do 192 równomiernie próbkowanych okien z całego dostępnego zakresu (~4–5 dni), bez resetowania dotychczasowych wag w telefonie",
      "Rozdzielono trening (starsze 80%) i walidację (ostatnie 20%) oraz zaostrzono warunek zapisu wag (bez tolerancji pogorszenia błędu o +5%)",
      "Dodano delikatną, wygasającą korektę avgBias na żywo bezpośrednio na krzywej prognozy oraz poprawiono symetryczne wygładzanie linii, licznik epok i parametry pkParams/pizzaEffectMultiplier",
      "Dodano 14-dniowe śledzenie świeżości i automatyczne wygasanie wzorców GlikoSense wraz z ich kontekstowym pokazywaniem na żywo w Cure",
      "Wymuszono min. 20-minutowy odstęp między punktami prognozy na wykresie (również dla trybu hindsight i historii już zapisanej w pamięci)"
    ]
  },
  {
    version: "7.0.17",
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
    version: "7.0.16",
    date: "2026-12-21",
    title: "Czyste GlikoSense Ultra + 3.0, Notatki w Historii i Dymek Wykresu",
    changes: [
      "Całkowicie usunięto kod przestarzałego silnika GlikoSense 4.1 (v4_tcn), zostawiając wyłącznie GlikoSense Ultra oraz lekki GlikoSense 3.0",
      "Naprawiono zapis czasu ostatniego treningu per silnik (storage_update), dzięki czemu sesje Ultra działają niezależnie",
      "Dodano obsługę notatek (note) i typu insulin_change w Historii, rozróżniono wymiany wkłucia i zbiorniczka w Strumieniu Dnia oraz dodano usuwanie notatek i treningów z poziomu Strumienia Dnia",
      "Dodano przycisk zamykania (X) w dymku crosshair na wykresie glikemii"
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
  }
];

export const APK_VERSIONS: VersionEntry[] = [
  {
    version: "7.0.18",
    date: "2026-12-22",
    title: "Stabilniejsze GlikoSense Ultra, Korekta avgBias i Świeże Wzorce w Cure",
    changes: [
      "Rozszerzono okno douczania GlikoSense Ultra z ostatnich 2,5h (32 okna) do 192 równomiernie próbkowanych okien z całego dostępnego zakresu (~4–5 dni), bez resetowania dotychczasowych wag w telefonie",
      "Rozdzielono trening (starsze 80%) i walidację (ostatnie 20%) oraz zaostrzono warunek zapisu wag (bez tolerancji pogorszenia błędu o +5%)",
      "Dodano delikatną, wygasającą korektę avgBias na żywo bezpośrednio na krzywej prognozy oraz poprawiono symetryczne wygładzanie linii, licznik epok i parametry pkParams/pizzaEffectMultiplier",
      "Dodano 14-dniowe śledzenie świeżości i automatyczne wygasanie wzorców GlikoSense wraz z ich kontekstowym pokazywaniem na żywo w Cure",
      "Wymuszono min. 20-minutowy odstęp między punktami prognozy na wykresie (również dla trybu hindsight i historii już zapisanej w pamięci)"
    ]
  },
  {
    version: "7.0.17",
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
    version: "7.0.16",
    date: "2026-12-21",
    title: "Czyste GlikoSense Ultra + 3.0, Notatki w Historii i Dymek Wykresu",
    changes: [
      "Całkowicie usunięto kod przestarzałego silnika GlikoSense 4.1 (v4_tcn), zostawiając wyłącznie GlikoSense Ultra oraz lekki GlikoSense 3.0",
      "Naprawiono zapis czasu ostatniego treningu per silnik (storage_update), dzięki czemu sesje Ultra działają niezależnie",
      "Dodano obsługę notatek (note) i typu insulin_change w Historii, rozróżniono wymiany wkłucia i zbiorniczka w Strumieniu Dnia oraz dodano usuwanie notatek i treningów z poziomu Strumienia Dnia",
      "Dodano przycisk zamykania (X) w dymku crosshair na wykresie glikemii"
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
  }
];
