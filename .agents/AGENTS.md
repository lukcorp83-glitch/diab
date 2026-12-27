# Projekt GlikoControl - Reguły i Wnioski z Błędów

Te reguły definiują specyficzne procedury i standardy pracy w tym projekcie. Zawsze ich przestrzegaj!

- **Synchronizacja Wersji Aplikacji (Krytyczne dla OTA)**:
  - Zmiana wersji aplikacji MUSI odbywać się symultanicznie w pięciu miejscach, aby uniknąć błędu nieskończonej pętli przeładowywania (CapacitorUpdater.reset() loop), co skutkuje "białym ekranem".
  - Zawsze upewnij się, że zaktualizowałeś dokładnie te miejsca do tego samego numeru:
    1. `package.json` (klucz "version")
    2. `package-lock.json` (uruchom komendę `npm install --package-lock-only`)
    3. `version.json` (klucz "version", aktualizacja okien nowości `whatsNew`, opcjonalnie `apkUrl`)
    4. `src/constants.ts` (zmienne `APP_VERSION` oraz `CURRENT_VERSION`)
    5. `src/constants/versions.ts` (zmienna `CURRENT_VERSION` oraz dodanie wpisu do tablic `PWA_VERSIONS` i `APK_VERSIONS`)

- **Aktualizacja tekstów w oknie nowości (Pop-up)**:
  - Przy każdej zmianie wersji aplikacji, ZAWSZE zaktualizuj pola `whatsNew` i `whatsNewEn` w głównym pliku `version.json` w głównym katalogu projektu. To właśnie ten plik odpowiada za to, co zobaczy użytkownik po pobraniu aktualizacji OTA. LISTA ZMIAN ZAWSZE MUSI BYĆ W DWÓCH JĘZYKACH (PL i EN)!
  - **Prosty język bez nazw technicznych**: Opisy nowości w `version.json` (`whatsNew`, `whatsNewEn`) oraz w `src/constants/versions.ts` (`title`, `changes`) ZAWSZE pisz naturalnym, zrozumiałym dla użytkownika językiem — BEZ nazw plików, funkcji, komponentów, klas CSS, kluczy czy terminów programistycznych (np. żadnych `MainActivity.java`, `values-night/styles.xml`, `localStorage`, `SharedPreferences`, `React.lazy`, `handleMergeMeal`, `getRecentProducts()`, `#020617`, `data-bg`). Skup się wyłącznie na tym, co realnie zmienia się i działa lepiej dla użytkownika.

- **Mechanizm aktualizacji OTA (Capgo / dist.zip)**:
  - Nigdy nie ładuj plików instalacyjnych (np. .apk) do wnętrza paczki OTA (dist.zip lub update.zip). Powoduje to, że paczka zajmuje zbyt dużo miejsca i Capgo zwraca błąd.
  - Podczas wypakowywania plików JSON z gotowego `dist.zip`, nigdy nie nadpisuj w ciemno całego folderu `dist/` (komendą `unzip -o dist.zip -d dist/`). Używaj `unzip -o dist.zip "*.json" -d dist/`.
  - Skrypty aktualizacji OTA nie mogą używać na sztywno zakodowanych ścieżek URL dla paczek, zawsze polegaj na dynamicznym `versionData.url`.
  - **Tagi APK dla kanałów**: W `version.json` pole `apkUrl` na gałęzi `beta` MUSI wskazywać na tag `aktualizacja-beta` (`.../releases/download/aktualizacja-beta/GlikoControl_<version>-beta_OTA.apk`), a na gałęzi `main` na tag `aktualizacja` (`.../releases/download/aktualizacja/GlikoControl_<version>_OTA.apk`), aby fallback przy limicie GitHub API nie pobierał wydania z niewłaściwego kanału.

- **Wielojęzyczność (i18n)**:
  - Zawsze dodawaj nowe klucze do obu słowników jednocześnie: `src/locales/pl/translation.json` oraz `src/locales/en/translation.json`.

- **Kanał Beta i Bezpieczne Aktualizacje (OTA)**:
  - Prace nad nowymi funkcjami muszą być prowadzone na gałęzi `beta`. Dopiero po pozytywnych testach kod z `beta` może zostać zmergowany do głównej gałęzi `main`.
  - Przed wykonaniem buildu po przełączeniu gałęzi ZAWSZE sprawdź, czy w kodzie nie zostały śmieci z konfliktów (użyj wyszukiwania `<<<<<<<`).

- **System WebSpeech API**:
  - Implementując rozpoznawanie głosu, zawsze upewnij się że masz try/catch przy operacjach związanych z mikrofonem. Android WebView lubi zablokować API po cichu, gdy brakuje uprawnień.

- **Zasada ogólna**: Zawsze komunikuj się z użytkownikiem w języku polskim.

- **Optymalizacja Kontekstu (Oszczędzanie Tokenów)**:
  - Zawsze opieraj się na pliku `.agents/docs/architecture.md`, w którym znajduje się mapa starego i nowego kodu. Zamiast w ciemno skanować cały projekt czy wielkie pliki (jak `App.tsx`), najpierw zajrzyj do mapy architektury. Gdy tylko odkryjesz lub zmodyfikujesz coś ważnego (niezależnie czy to nowy, czy stary kod), **od razu aktualizuj plik `architecture.md`**, aby nie zapomnieć jak działa aplikacja między rozmowami.

- **Bezpieczne Edytowanie Plików (Kodowanie i Składnia)**:
  - Aktualizując `version.json` lub inne pliki konfiguracyjne, NIGDY nie używaj komendy PowerShell `echo "..." > plik` ani `Out-File` w terminalu, ponieważ na Windowsie domyślnie generuje to pliki z kodowaniem UTF-16 LE (z BOM). To krytycznie psuje parser kompilatora Vite. Zamiast tego używaj dedykowanego narzędzia agenta `write_to_file`.
  - Podczas dodawania nowych wpisów do `src/constants/versions.ts` za pomocą `multi_replace_file_content` (szczególnie do wielkich tablic `PWA_VERSIONS` i `APK_VERSIONS`), dokładnie sprawdzaj granice klamr i nawiasów przed nadpisaniem zawartości, aby przypadkiem nie wkleić zduplikowanego bloku starych wersji czy nie zepsuć domknięcia JSONa.
  - **KRYTYCZNE**: Dodając nowy wpis do `PWA_VERSIONS` i `APK_VERSIONS`, ZAWSZE dodawaj tablicę `changes: string[]` z listą wprowadzonych poprawek. Brak tej tablicy wywoła błąd `.map is undefined` i zawiesi ekran powitalny (ChangelogPopup) tuż po instalacji nowej aktualizacji!

- **Czystość Kodu i Sprzątanie po Sobie (Higiena Kodu)**:
  - Zawsze sprzątaj po sobie na bieżąco: usuwaj martwe importy, nieużywane zmienne, osierocone komponenty oraz pliki tymczasowe (scratch).
  - Tablice `PWA_VERSIONS` i `APK_VERSIONS` w `src/constants/versions.ts` powinny trzymać wyłącznie ostatnie 5 wersji (interfejs aplikacji w Profilu wyświetla maksymalnie 3 ostatnie wydania, a okno nowości tylko 1 najnowsze). Przy dodawaniu nowego wydania ZAWSZE usuwaj najstarsze wpisy przekraczające limit 5, aby nie pompować rozmiaru bundle'a niepotrzebną historią.
  - Jeśli usuwasz lub zastępujesz bibliotekę npm, natychmiast usuwaj ją z `package.json` oraz aktualizuj `package-lock.json` (`npm install --package-lock-only`).

- **Zgodność z MDR / SaMD (Bezwzględny Zakaz Terminologii Medycznej i Diagnostycznej)**:
  - GlikoControl NIE JEST wyrobem medycznym. Aplikacja służy wyłącznie jako prywatny dziennik, rejestrator danych telemetrycznych oraz kalendarz użytkownika.
  - NIGDY nie używaj w interfejsie, powiadomieniach ani podpowiedziach AI sformułowań sugerujących diagnozę, nadzór medyczny, terapię lub dawkowanie leków (np. „czuwa medycznie”, „diagnoza”, „leczenie”, „rekomendowana dawka”, „bezpiecznie rozpocznij jedzenie”, „podaj bolus”, „podaj korektę”).
  - Zawsze stosuj neutralne, techniczne i organizacyjne określenia:
    - Zamiast „czuwa nad glikemią” -> „rejestrator aktywny” / „monitorowanie odczytów”,
    - Zamiast „Leczenie (Treatments)” -> „Wpisy / Dawki i posiłki”,
    - Zamiast „diagnozuj problem / terapia” -> „sprawdź stan sprzętu / przegląd danych”,
    - Zamiast „czas na posiłek, możesz bezpiecznie jeść” -> „odliczanie zakończone / upłynął zaplanowany czas”,
    - Zamiast „zalecana dawka” -> „zarejestrowana dawka” / „wartość wprowadzona przez użytkownika”.

- **Licencje Open Source i `.gitignore`**:
  - Przy dodawaniu, aktualizacji lub usuwaniu paczki npm w `package.json` ZAWSZE od razu zaktualizuj jej wpis (wersję i licencję) w `public/THIRD_PARTY_LICENSES.txt` (oraz sprawdź, czy nie wprowadza licencji typu GPL/AGPL).
  - W głównym `.gitignore` obowiązuje reguła `*.txt` — tworząc nowy plik `.txt`, który ma trafić do repozytorium (np. do `public/`), ZAWSZE od razu dopisuj wyjątek `!<ścieżka>` w `.gitignore`, aby był widoczny w GitHub Desktop i git.

