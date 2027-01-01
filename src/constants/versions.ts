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

export const CURRENT_VERSION = '7.1.7';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

const ENTRY_7107: VersionEntry = {
  version: "7.1.7",
  date: "2027-01-01",
  title: "Szybka wyszukiwarka, szybsza Historia i Dziennik, mądrzejsza ocena wkłucia oraz 2027",
  changes: [
    "Dodaliśmy wyszukiwarkę w pasku «W skrócie» (z ostatnimi miejscami, podświetlaniem wyników, obsługą klawiatury i przełącznikiem w Ustawieniach) oraz kafelki stanu wkłucia i refundacji w menu bocznym",
    "W Historii posiłków pojawił się szybki przycisk «Sam bolus», ukryliśmy puste posiłki 0 g na wykresie, w Historii i Dzienniku oraz przyspieszyliśmy ładowanie obu list",
    "Ocena stanu wkłucia uwzględnia teraz Twój ustawiony czas wymiany, serie częstych korekt, mikrokorekty z pompy, realny spadek odczytów oraz porównanie z wcześniejszym okresem",
    "Naprawiliśmy płynne zamykanie okien potwierdzeń, czatu i powiadomień, wyłączyliśmy ciągłe mruganie ikony talerza przy wchłanianiu, dopasowaliśmy kolory kart osprzętu do Apteczki i uzupełniliśmy komunikaty po zakończeniu odliczania",
    "Dodaliśmy lekkie okno powitalne na Nowy Rok 2027 w stylu Gliko UI 2.1"
  ]
};

const ENTRY_7106: VersionEntry = {
  version: "7.1.6",
  date: "2026-12-31",
  title: "Szybsze pobieranie odczytów z Nightscout, płynne zamykanie okien i domknięcie Gliko UI 2.1",
  changes: [
    "Aplikacja i widżety na ekranie głównym Androida (w nowym APK) dopasowują moment sprawdzania Nightscout do czasu ostatniego pomiaru, dzięki czemu nowe wyniki pojawiają się znacznie szybciej i lżej dla baterii",
    "Poprawiliśmy płynne animacje zamykania Centrum powiadomień, Notatnika, Szybkiego statusu, okna prywatności i aktualizacji, a w oknie nowości każda zmiana pojawia się własnym tempem",
    "Poprawiliśmy układ mobilny statystyki bieżącego wkłucia (koniec z przenoszeniem jednostek i napisów) oraz przycisków wzorców i obserwacji",
    "Ujednoliciliśmy neutralne opisy w języku polskim i angielskim oraz zdjęliśmy ostatnie twarde ramki i nasycone kolory, domykając pastelową stylistykę Gliko UI 2.1"
  ]
};

const ENTRY_7105: VersionEntry = {
  version: "7.1.5",
  date: "2026-12-30",
  title: "Płynniejsza ikona talerza, odświeżony Samouczek i spójne opisy w całej aplikacji",
  changes: [
    "Inteligentna ikona talerza zyskała płynny pierścień postępu wchłaniania, spokojną poświatę, brak zacięć oraz kolory dopasowane do wybranego motywu",
    "Czat, Centrum powiadomień u góry, Notatnik oraz pozostałe ekrany (Pełny Wykres, GlikoSense, Asystent podróży, Detektyw insuliny i GlikoSklep) są już w pełni spójne z Gliko UI 2.1",
    "W Samouczku wybór sposobu korzystania jest wymagany przed przejściem dalej, dodaliśmy licznik kroków, przycisk pominięcia wstępu, czytelniejszy krok prywatności oraz końcowy ekran z przejściem do Połączeń",
    "Ujednoliciliśmy nazwy i komunikaty stopera w obu językach, jasno zaznaczając, że czas odliczania jest orientacyjny i warto sprawdzić aktualny odczyt przed posiłkiem"
  ]
};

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

export const PWA_VERSIONS: VersionEntry[] = [
  ENTRY_7107,
  ENTRY_7106,
  ENTRY_7105,
  ENTRY_7104,
  ENTRY_7103
];

export const APK_VERSIONS: VersionEntry[] = [
  ENTRY_7107,
  ENTRY_7106,
  ENTRY_7105,
  ENTRY_7104,
  ENTRY_7103
];
