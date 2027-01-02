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

export const CURRENT_VERSION = '7.1.8-beta';

import versionData from '../../version.json';
export const CURRENT_OTA_REVISION = versionData.otaRevision || 0;

const ENTRY_7108B: VersionEntry = {
  version: "7.1.8-beta",
  date: "2027-01-02",
  title: "Czysty Pulpit 2.1, dokładniejszy czas w zakresie i odświeżone parowanie urządzeń",
  changes: [
    "Całkowite przejście na nowy Pulpit 2.1 — pożegnaliśmy stary widok klasyczny, przełącznik układów, dawny dolny pasek z przyciskiem «Więcej» i wybór czwartego przycisku w ustawieniach, dzięki czemu aplikacja jest lżejsza i szybsza",
    "Dokładniejsze wyliczanie dziennego czasu w zakresie na pulpicie i w statystykach (odporne na zmianę dnia i powielone pomiary z tej samej minuty) oraz podgląd liczby uwzględnionych odczytów",
    "Ostrzeżenie przed podwójnym wpisem wymiany wkłucia (< 6 godz.) lub sensora (< 12 godz.) w oknie potwierdzenia",
    "Odświeżone i bezpieczniejsze parowanie urządzeń — spójny styl bez ostrych ramek, pewniejsze odłączanie konta, silniejsze kody dla nowych połączeń i dłuższa ważność parowania",
    "Generalne porządki — usunięcie zbędnych elementów i nieużywanych dodatków dla sprawniejszego działania"
  ]
};

const ENTRY_7102: VersionEntry = {
  version: "7.1.2",
  date: "2027-01-01",
  title: "Pełny Gliko UI 2.1, szybszy Nightscout, wygodne menu na telefonie i odświeżony Trening",
  changes: [
    "Nowy, spójny styl Gliko UI 2.1 w całej aplikacji (Ustawienia, Pulpit, Statystyki, Talerz, Diety i okna wyskakujące) — normalna wielkość liter, brak ucinanych etykiet, zbędnych gwiazdek oraz białych bloków w trybie ciemnym i OLED",
    "Wygodniejsze menu na telefonie jako panel dolny z uchwytem do ściągnięcia w dół i dyskretnym bocznym uchwytem po prawej stronie (bez kolizji z czatem i gestami Androida)",
    "Szybka wyszukiwarka w pasku «W skrócie» (z ostatnimi miejscami, podświetlaniem wyników i większymi ikonami lupy oraz głośnika po prawej) oraz kafelki stanu wkłucia i refundacji w menu",
    "Szybsze pobieranie odczytów z Nightscout dopasowane do czasu ostatniego pomiaru (także w widżetach Androida w nowym APK) oraz automatyczne uzupełnianie luk w danych",
    "Odświeżony Trening: stonowane kolory, czas i start na górze na telefonie, rozwijane pastelowe kafelki dyscyplin z opisem i wskazówkami oraz inteligentne sortowanie najczęściej wybieranych sportów",
    "Szybki przycisk «Sam bolus» w Historii posiłków, ukryte puste posiłki 0 g, ulepszona ocena stanu wkłucia, lista punktowana w oknie aktualizacji, zapamiętywanie pozycji ikony czatu i okno noworoczne 2027"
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
  ENTRY_7108B,
  ENTRY_7102,
  ENTRY_7106,
  ENTRY_7105,
  ENTRY_7104
];

export const APK_VERSIONS: VersionEntry[] = [
  ENTRY_7108B,
  ENTRY_7102,
  ENTRY_7106,
  ENTRY_7105,
  ENTRY_7104
];
