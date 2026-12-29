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

export const CURRENT_VERSION = '7.1.4';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

const ENTRY_7104: VersionEntry = {
  version: "7.1.4",
  date: "2026-12-29",
  title: "Pełna choreografia Gliko UI 2.1 w całej aplikacji i kierunkowe wejścia kolumn",
  changes: [
    "Centrum Żywienia (Baza produktów, Diety, Historia i Odżywianie) oraz wszystkie zakładki Bazy Wiedzy otrzymały miękką, niekolejną falę wejścia i spójne przełączniki bez ramek",
    "W widokach wielokolumnowych (Profil i Zakresy, Osprzęt i Apteczka, Leki, Statystyki i Dziennik, Połączenia i Parowanie, Aplikacja, Centrum Powiadomień, Android / APK oraz GlikoTrening) karty schodzą się teraz miękko z lewej i prawej strony",
    "Na telefonach i tabletach animacje są jeszcze sprawniejsze i automatycznie wyłączają się w trybie oszczędzania energii",
    "Dodaliśmy bieżące usprawnienia bazy produktów, nawodnienia, modułu diet i kontekstowych podpowiedzi"
  ]
};

const ENTRY_7103: VersionEntry = {
  version: "7.1.3",
  date: "2026-12-28",
  title: "Fala wejścia Gliko UI na Pulpicie i Talerzu, pełny Strumień dnia i nowe okna aktualizacji",
  changes: [
    "Na Pulpicie i w widoku Talerza dodaliśmy miękką, płynną falę wejścia bez mignięcia oraz poziome rozwijanie górnego paska podsumowania",
    "Na telefonach i tabletach animacje wejścia są lekko przyspieszone, a karty leków i zwierzaka płynnie dołączają do reszty widoku",
    "Strumień dnia pokazuje teraz wszystkie wpisy od północy niezależnie od powiększenia wykresu, a gruby biały pasek przewijania zastąpiła cienka półprzezroczysta pigułka",
    "Przełączniki podzakładek otrzymały miękki wygląd bez ramek z płynną zmianą zaznaczenia",
    "Oba okna aktualizacji i listy nowości zostały odświeżone do spójnego, pastelowego stylu Gliko UI 2.1"
  ]
};

const ENTRY_7102: VersionEntry = {
  version: "7.1.2",
  date: "2026-12-28",
  title: "Pastelowe motywy, poświata na Pulpicie, płynniejsze szkło i synchronizacja diet",
  changes: [
    "Na Pulpicie 2.1 pojawiła się delikatna pastelowa poświata zmieniająca ton zależnie od odczytu (wyłączana w trybie czerni OLED)",
    "Złagodziliśmy automatyczne kolory motywów na komputerach i w przeglądarce do spokojniejszej pastelowej palety",
    "Odchudziliśmy efekty rozmycia szkła, zamieniliśmy ostatnie kółka ładowania na animację fali oraz ujednoliciliśmy okna potwierdzeń i powiadomienia",
    "Plany posiłków, pomiary ketonów i okno postu przerywanego synchronizują się teraz przez chmurę między urządzeniami",
    "Nazwy sportów zmieniają się na żywo po przełączeniu języka, a angielskie słownictwo diabetologiczne i opisy edukacyjne zostały doprecyzowane"
  ]
};

const ENTRY_7101: VersionEntry = {
  version: "7.1.1",
  date: "2026-12-28",
  title: "Własne animacje cureOS, dokładniejsze obliczenia i lokalne daty po północy",
  changes: [
    "Dodaliśmy spójny, sprężysty rytm ruchu w całej aplikacji oraz własną pastelową animację fali podczas ładowania zakładek",
    "Zabezpieczyliśmy wyliczanie aktywnej insuliny przed wpisami z przyszłości oraz oddzieliliśmy wpisy insuliny bazowej od bolusa",
    "Stoper przedposiłkowy uruchamia się teraz tylko dla wpisów posiłkowych, a pobieranie pogody nie zawiesza już zapisu przy słabym zasięgu",
    "Leki, woda, kroki, przypomnienia i statystyki używają już zawsze lokalnej daty po północy",
    "Poprawiliśmy dokładność oceny skuteczności korekt oraz zapisywanie wszystkich zmian w podsumowaniach dziennych"
  ]
};

const ENTRY_7100: VersionEntry = {
  version: "7.1.0",
  date: "2026-12-28",
  title: "Nowy układ na komputerach i tabletach, prostsze menu oraz ulepszone diety i treningi",
  changes: [
    "Odświeżony układ na dużych ekranach dla Pulpitu 2.1, GlikoSense, Profilu, Statystyk z kalendarzem, Ustawień, Symulatora, Bazy Produktów, Diet, Historii posiłków, Asystenta podróży i procedury awaryjnej",
    "Pastelowa paleta kolorów, miękkie zaokrąglenia, prawdziwa czerń OLED oraz połączone zakładki: Profil i Zakresy (ze Skrótami), Baza Wiedzy (z Symulatorem) oraz Połączenia i Parowanie",
    "Ulepszony Talerz, Odżywianie (siatka 2×2 wzorców posiłków), Statystyki (wyróżnienie dziś i szybki raport AGP) oraz sekcja refundacji na dole Apteczki",
    "Ujednolicone diety: dokładniejsze rozpoznawanie glutenu (z naturalnie bezglutenowymi zamiennikami), realna ocena posiłków w Cure, alerty na Talerzu, podsumowanie z wczoraj offline i przypomnienia o etykietach",
    "Poprawione treningi: właściwa klasyfikacja sportów ruchowych, odliczanie czasu na żywo, faktyczny czas w historii, ręczne wpisywanie kroków i lokalna data po północy",
    "Mocniejsza ochrona modelu GlikoSense Ultra, podsumowania tygodniowe, niezawodniejsze podsumowania dzienne w chmurze, kopia offline oraz poprawiony zapis kopii modelu na Androidzie"
  ]
};

export const PWA_VERSIONS: VersionEntry[] = [
  ENTRY_7104,
  ENTRY_7103,
  ENTRY_7102,
  ENTRY_7101,
  ENTRY_7100
];

export const APK_VERSIONS: VersionEntry[] = [
  ENTRY_7104,
  ENTRY_7103,
  ENTRY_7102,
  ENTRY_7101,
  ENTRY_7100
];
