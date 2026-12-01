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

export const CURRENT_VERSION = '6.1.3';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

export const PWA_VERSIONS: VersionEntry[] = [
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
  },
  {
    version: "6.1.2",
    date: "2026-12-01",
    title: "Widżet Cukier + IOB i Poprawki Trybu Ciemnego",
    changes: [
      "Dodano nowy widżet ekranu głównego Androida «Cukier + Aktywna Insulina (IOB)» wyświetlający odczyt glikemii, trend, deltę oraz ilość aktywnej insuliny (IOB)",
      "Wdrożono pobieranie aktywnej insuliny w tle z Nightscout (devicestatus.json) oraz natychmiastową synchronizację z aplikacji i xDrip+",
      "Wyeliminowano problem czarnej czcionki na ciemnym tle w Centrum Powiadomień (również przy motywie systemowym)",
      "Naprawiono kontrast ptaszka w przełącznikach PixelSwitch w trybie ciemnym Material 3"
    ]
  },
  {
    version: "6.1.1",
    date: "2026-10-23",
    title: "Trójklik Słuchawek, Zarządzanie Zleceniami NFZ i Pełna Sytość w Talerzu",
    changes: [
      "Wdrożono wyzwalacz Trójklik (3x) na słuchawkach do odczytu glikemii i trendu – nienaruszona standardowa zmiana piosenek przy dwukliku w odtwarzaczach muzyki (np. Spotify)",
      "Wprowadzono opcję usuwania i odpinania zleceń na refundację NFZ w Profilu oraz bezpośrednio na kartach osprzętu w Apteczce",
      "Poprawiono deklinację dni ważności zlecenia w języku polskim («1 dzień» zamiast «1 dni»)",
      "Zniesiono limit ucinania tekstu wielokropkiem w widżecie szacowanej sytości i pasażu żołądkowego na Talerzu posiłku",
      "Zaktualizowano moduł «Czy wiesz, że...» oraz sekcję wyzwalaczy powiadomień w Profilu"
    ]
  },
  {
    version: "6.1.0",
    date: "2026-10-15",
    title: "Ulepszone UI, Asystent Słuchawkowy, Nowy Talerz i Widżet «W skrócie»",
    changes: [
      "Ulepszono interfejs użytkownika (UI) i płynność animacji w standardzie Google Pixel Material 3",
      "Wdrożono asystenta słuchawkowego – głosowe czytanie poziomu cukru i trendu do słuchawek na żądanie (dwuklik włącznika telefonu lub trójklik przycisku słuchawek)",
      "Wprowadzono nowe zaawansowane opcje w Talerzu (fizykochemia posiłków, bufor żołądkowy i sekwencjonowanie potraw)",
      "Dodano inteligentny widżet «W skrócie» (Pixel At a Glance) ze statusem dnia i monitora odczytów",
      "Wprowadzono poprawki błędów, automatyczną synchronizację bazy z profilu Nightscout i optymalizację stabilności"
    ]
  },
  {
    version: "6.0.64",
    date: "2026-10-15",
    title: "Baza Produktów DiabScale w SQLite i Selektywna Haptyka",
    changes: [
      "Wdrożono modularną bazę produktów żywnościowych DiabScale-grade podzieloną tematycznie (pieczywo, nabiał, mięsa, ryby, owoce, warzywa, polskie obiady, zupy, słodycze, napoje)",
      "Zaimplementowano trwałą tabelę SQLite food_products w pamięci telefonu z automatycznym zasiewem przy starcie i 100% odpornością na czyszczenie pamięci podręcznej",
      "Wdrożono trwały zapis własnych potraw i skomponowanych zestawów w bazie SQLite telefonu (pełna dostępność offline)",
      "Wyeliminowano narzut czasowy tłumaczeń i18n przy starcie bazy produktów oraz zoptymalizowano wyszukiwanie z wirtualizacją listy",
      "Dodano kalibrację wagową widzenia AI (Reality Anchors) z kuchennymi gramaturami odniesienia, eliminującą zawyżanie węglowodanów przy zdjęciach z bliska",
      "Wprowadzono selektywny dotykowy scrubbing na wykresie cukru – wibracje haptyczne pojawiają się tylko przy glikemii poza celem (w normie telefon nie wibruje)"
    ]
  }
];

export const APK_VERSIONS: VersionEntry[] = [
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
  },
  {
    version: "6.1.2",
    date: "2026-12-01",
    title: "Widżet Cukier + IOB i Poprawki Trybu Ciemnego",
    changes: [
      "Dodano nowy widżet ekranu głównego Androida «Cukier + Aktywna Insulina (IOB)» wyświetlający odczyt glikemii, trend, deltę oraz ilość aktywnej insuliny (IOB)",
      "Wdrożono pobieranie aktywnej insuliny w tle z Nightscout (devicestatus.json) oraz natychmiastową synchronizację z aplikacji i xDrip+",
      "Wyeliminowano problem czarnej czcionki na ciemnym tle w Centrum Powiadomień (również przy motywie systemowym)",
      "Naprawiono kontrast ptaszka w przełącznikach PixelSwitch w trybie ciemnym Material 3"
    ]
  },
  {
    version: "6.1.1",
    date: "2026-10-23",
    title: "Trójklik Słuchawek, Zarządzanie Zleceniami NFZ i Pełna Sytość w Talerzu",
    changes: [
      "Wdrożono wyzwalacz Trójklik (3x) na słuchawkach do odczytu glikemii i trendu – nienaruszona standardowa zmiana piosenek przy dwukliku w odtwarzaczach muzyki (np. Spotify)",
      "Wprowadzono opcję usuwania i odpinania zleceń na refundację NFZ w Profilu oraz bezpośrednio na kartach osprzętu w Apteczce",
      "Poprawiono deklinację dni ważności zlecenia w języku polskim («1 dzień» zamiast «1 dni»)",
      "Zniesiono limit ucinania tekstu wielokropkiem w widżecie szacowanej sytości i pasażu żołądkowego na Talerzu posiłku",
      "Zaktualizowano moduł «Czy wiesz, że...» oraz sekcję wyzwalaczy powiadomień w Profilu"
    ]
  },
  {
    version: "6.1.0",
    date: "2026-10-15",
    title: "Ulepszone UI, Asystent Słuchawkowy, Nowy Talerz i Widżet «W skrócie»",
    changes: [
      "Ulepszono interfejs użytkownika (UI) i płynność animacji w standardzie Google Pixel Material 3",
      "Wdrożono asystenta słuchawkowego – głosowe czytanie poziomu cukru i trendu do słuchawek na żądanie (dwuklik włącznika telefonu lub trójklik przycisku słuchawek)",
      "Wprowadzono nowe zaawansowane opcje w Talerzu (fizykochemia posiłków, bufor żołądkowy i sekwencjonowanie potraw)",
      "Dodano inteligentny widżet «W skrócie» (Pixel At a Glance) ze statusem dnia i monitora odczytów",
      "Wprowadzono poprawki błędów, automatyczną synchronizację bazy z profilu Nightscout i optymalizację stabilności"
    ]
  },
  {
    version: "6.0.64",
    date: "2026-10-15",
    title: "Baza Produktów DiabScale w SQLite i Selektywna Haptyka",
    changes: [
      "Wdrożono modularną bazę produktów żywnościowych DiabScale-grade podzieloną tematycznie (pieczywo, nabiał, mięsa, ryby, owoce, warzywa, polskie obiady, zupy, słodycze, napoje)",
      "Zaimplementowano trwałą tabelę SQLite food_products w pamięci telefonu z automatycznym zasiewem przy starcie i 100% odpornością na czyszczenie pamięci podręcznej",
      "Wdrożono trwały zapis własnych potraw i skomponowanych zestawów w bazie SQLite telefonu (pełna dostępność offline)",
      "Wyeliminowano narzut czasowy tłumaczeń i18n przy starcie bazy produktów oraz zoptymalizowano wyszukiwanie z wirtualizacją listy",
      "Dodano kalibrację wagową widzenia AI (Reality Anchors) z kuchennymi gramaturami odniesienia, eliminującą zawyżanie węglowodanów przy zdjęciach z bliska",
      "Wprowadzono selektywny dotykowy scrubbing na wykresie cukru – wibracje haptyczne pojawiają się tylko przy glikemii poza celem (w normie telefon nie wibruje)"
    ]
  }
];
