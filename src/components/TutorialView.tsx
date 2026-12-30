import React, { useState, useEffect, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
 BookOpen, 
 Lightbulb, 
 PlayCircle,
 HelpCircle,
 Activity
} from 'lucide-react';
import { cn } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import { cureBentoEnter, cureStaggerDelay } from '../lib/cureMotion';
import SegmentedButton from './common/SegmentedButton';
import { UserSettings } from '../types';
import { useAppStore } from '../stores/useAppStore';
const OnboardingTutorial = React.lazy(() => import('./OnboardingTutorial'));
const PumpSimulator = React.lazy(() => import('./PumpSimulator'));
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

interface TutorialViewProps {
 setTab: (t: string) => void;
 onComplete?: (mode: string) => void;
 settings?: UserSettings;
 initialSubTab?: 'faq' | 'compendium' | 'tutorial' | 'simulator';
}

export default function TutorialView({ setTab, onComplete, settings, initialSubTab }: TutorialViewProps) {
 const { t } = useTranslation();
 const [activeList, setActiveList] = useState<'faq' | 'compendium' | 'tutorial' | 'simulator'>(initialSubTab || 'tutorial');
 const [showTutorial, setShowTutorial] = useState(false);

 useEffect(() => {
   if (initialSubTab) {
     setActiveList(initialSubTab);
   }
 }, [initialSubTab]);

 const faqs = [
 {
 q: t('faq_v2.q1', { defaultValue: "Jak działa nowy Pulpit i Strumień dnia?" }),
 a: t('faq_v2.a1', { defaultValue: "Na Pulpicie widzisz główny wykres odczytów z prognozą, podgląd najważniejszych parametrów oraz Strumień dnia z ostatnimi wpisami. Powrót z pozostałych zakładek na Pulpit działa natychmiast, bez ponownego przeładowywania." })
 },
 {
 q: t('faq_v2.q2', { defaultValue: "Czym różni się GlikoSense Ultra od 3.0?" }),
 a: t('faq_v2.a2', { defaultValue: "Oba modele działają lokalnie na Twoim telefonie i analizują historię odczytów z dziennika. GlikoSense Ultra startuje z gotowej bazy danych i lepiej radzi sobie na dłuższych prognozach (1–3h), a 3.0 to lżejszy model dopasowujący się stopniowo do Twoich własnych wpisów." })
 },
 {
 q: t('faq_v2.q3', { defaultValue: "Jak działa Talerz (Gotowe / Własne) i dodawanie przez AI?" }),
 a: t('faq_v2.a3', { defaultValue: "Talerz dzieli posiłki na zakładki Gotowe (np. produkty ze skanera, zdjęcia z aparatu AI i zapisane zestawy) oraz Własne (gdzie wybierasz sposób przygotowania). Możesz też opisać danie słownie lub zrobić zdjęcie — aplikacja oszacuje makroskładniki i podpowie ostatnio używane produkty." })
 },
 {
 q: t('faq_v2.q4', { defaultValue: "Do czego służą przeliczenia WW i WBT w Talerzu?" }),
 a: t('faq_v2.a4', { defaultValue: "Talerz automatycznie sumuje węglowodany (WW) oraz białko i tłuszcze (WBT) z dodanych składników, ułatwiając podgląd wartości odżywczych i czasu wchłaniania przy posiłkach złożonych (np. pizza lub ser)." })
 },
 {
 q: t('faq_v2.q5', { defaultValue: "Jak działa rejestrator wpisów, IOB i pasek powiadomień?" }),
 a: t('faq_v2.a5', { defaultValue: "Każdy zapisany wpis (posiłek lub dawka) trafia do historii i aktualizuje szacowaną aktywną insulinę (IOB) oraz aktywne węglowodany (COB). Na Androidzie najważniejsze dane — odczyt, zmiana, IOB, COB i godzina — są widoczne również na zwiniętym pasku powiadomień." })
 },
 {
 q: t('faq_v2.q6', { defaultValue: "Jak działają karty wymiany osprzętu, rotacja miejsc i Apteczka?" }),
 a: t('faq_v2.a6', { defaultValue: "W zakładce Osprzęt masz osobne karty z dużym licznikiem czasu dla sensora, zestawu infuzyjnego i zbiorniczka. Przy wymianie wkłucia możesz wskazać nowe miejsce na schemacie rotacji i od razu zaznaczyć, czy zmieniasz też zbiorniczek. W Apteczce zarządzasz zapasami, a przyciski szybkiego dodawania zawsze proszą o potwierdzenie." })
 },
 {
 q: t('faq_v2.q7', { defaultValue: "Gdzie zmienić zakres docelowy i czas insuliny (DIA)?" }),
 a: t('faq_v2.a7', { defaultValue: "Otwórz menu boczne i wybierz „Profil i Zakresy”. Znajdziesz tam ustawienia trybu sprzętu, zakresu docelowego (TIR) oraz długości krzywej IOB (DIA)." })
 },
 {
 q: t('faq_v2.q8', { defaultValue: "Jak podłączyć automatyczne pobieranie odczytów (Nightscout)?" }),
 a: t('faq_v2.a8', { defaultValue: "Otwórz menu boczne i przejdź do sekcji „Połączenia”. Podaj adres swojego serwera Nightscout oraz token odczytu (jeśli serwer wymaga autoryzacji), aby aplikacja automatycznie pobierała nowe odczyty w tle." })
 },
 {
 q: t('faq_v2.q9', { defaultValue: "Jak działają widżet pogody i alerty temperaturowe?" }),
 a: t('faq_v2.a9', { defaultValue: "W menu bocznym w ustawieniach systemowych możesz włączyć kartę pogody. Aplikacja pokazuje lokalne warunki i przypomina o ochronie zapasu insuliny przy skrajnych temperaturach (np. podczas mrozu lub upałów)." })
 },
 {
 q: t('faq_v2.q10', { defaultValue: "Czy moje dane są bezpieczne i czy mogę usunąć konto?" }),
 a: t('faq_v2.a10', { defaultValue: "Dane z dziennika zapisywane są lokalnie (na telefonie dodatkowo szyfrowane). Synchronizacja z chmurą oraz funkcje AI wysyłają dane wyłącznie wtedy, gdy sam się zalogujesz lub z nich korzystasz — zawsze przez szyfrowane połączenie. Konto i wszystkie dane możesz w każdej chwili trwale usunąć w zakładce Profil." })
 }
 ];

 const compendium = [
 {
 title: i18n.t('auto.cele_glikemiczne_ptd', { defaultValue: 'Cele Glikemiczne (rekomendacje PTD)' }),
 content: i18n.t('auto.dla_wiekszosci_pacjentow_z_cuk', { defaultValue: i18n.t('auto.dla_wiekszosci_pacjentow', { defaultValue: "Dla większości pacjentów z cukrzycą:\n- Na czczo i przed posiłkiem: 70–110 mg/dL.\n- 2 godziny po posiłku: < 140 mg/dL.\n- Czas w zakresie docelowym (TIR 70-180 mg/dL): min. 70% czasu.\n- HbA1c (hemoglobina glikowana): ≤ 7% (w wybranych grupach i u kobiet w ciąży normy są bardziej restrykcyjne)." }) }),
 },
 {
 title: i18n.t('auto.hipoglikemia_niedocukrzenie', { defaultValue: 'Hipoglikemia (Niedocukrzenie)' }),
 content: i18n.t('auto.poziom_cukru_70_mg_dl_dla_pacj', { defaultValue: i18n.t('auto.poziom_cukru_70_mg_dl_dla', { defaultValue: "Poziom cukru < 70 mg/dL (dla pacjentów zdrowych normy są głębsze, dla diabetyków to granica alarmowa).\nObjawy: poty, drżenie rąk, przyspieszone bicie serca, zmieszanie, ogromny głód.\nPostępowanie (Reguła 15/15): Zjedz/wypij 15g węglowodanów prostych (np. pół szklanki soku, 3 tabletki glukozy). Odczekaj 15 minut i zmierz cukier. Powtórz jeśli nadal < 70 mg/dL." }) }),
 },
 {
 title: i18n.t('auto.hiperglikemia_kwasica', { defaultValue: 'Hiperglikemia i Kwasica Ketonowa' }),
 content: i18n.t('auto.hiperglikemia_to_przedluzajacy', { defaultValue: i18n.t('auto.hiperglikemia_to_przedluz', { defaultValue: "Hiperglikemia to przedłużający się wysoki poziom cukru (np. >200 mg/dL). Jeśli cukier przekracza 250 mg/dL i towarzyszą temu objawy (bóle brzucha, mdłości, suchość w ustach, ciągłe oddawanie moczu), ZBADAJ KETONY z krwi lub moczu.\nBrak insuliny powoduje spalanie tłuszczu i uwalnianie ciał ketonowych. Kwasica ketonowa to stan zagrażający życiu wymagający szybkiego nawodnienia i podania insuliny." }) }),
 },
 {
 title: i18n.t('auto.hba1c', { defaultValue: 'Hemoglobina Glikowana (HbA1c)' }),
 content: i18n.t('auto.wskaznik_odzwierciedlajacy_sre', { defaultValue: i18n.t('auto.wskaznik_odzwierciedlajac', { defaultValue: "Wskaźnik odzwierciedlający średnie stężenie glukozy we krwi z ostatnich ok. 3 miesięcy. Wynik podawany jest w %. \nDocelowo u większości młodych dorosłych to poniżej 7%, a w cukrzycy typu 1 często dąży się do <6.5%. \nHbA1c koreluje z ryzykiem wystąpienia przewlekłych powikłań cukrzycowych." }) }),
 },
 {
 title: i18n.t('auto.weglowodany_i_wbt', { defaultValue: i18n.t('auto.weglowodany_i_wbt', { defaultValue: "Węglowodany i WBT" }) }),
 content: i18n.t('auto.1_g_weglowodanow_przyswajalnyc', { defaultValue: i18n.t('auto.1_g_weglowodanow_przyswaj', { defaultValue: "1 g węglowodanów przyswajalnych podnosi cukier szybko. W celach obliczeniowych często stosuje się Wymienniki Węglowodanowe (WW): 1 WW = 10g węglowodanów.\n1 Wymiennik Białkowo-Tłuszczowy (WBT) = 100 kcal pochodzących z białek i tłuszczów. Przyswaja się dłużej (do kilku godzin), dlatego w przypadku tłustych i bogatych w białko posiłków (np. pizza) stosuje się bolusy przedłużone/złożone na pompie." }) }),
 },
 {
 title: i18n.t('auto.indeks_ig_i_ladunek_lg_glikemi', { defaultValue: i18n.t('auto.indeks_ig_i_ladunek_lg_gl', { defaultValue: "Indeks (IG) i Ładunek (ŁG) Glikemiczny" }) }),
 content: i18n.t('auto.indeks_glikemiczny_ig_mowi_o_t', { defaultValue: i18n.t('auto.indeks_glikemiczny_ig_mow', { defaultValue: "Indeks Glikemiczny (IG) mówi o tym, jak SZYBKO dany produkt podnosi cukier we krwi (0-100). Niski IG < 55, Wysoki > 70.\nŁadunek Glikemiczny (ŁG) uwzględnia dodatkowo wielkość porcji, dając lepszy obraz wpływu posiłku na glikemię. Unikaj potraw o wysokim IG i ŁG na pusty żołądek." }) }),
 },
 {
 title: i18n.t('auto.czas_wyczekiwania_na_posilek_p', { defaultValue: i18n.t('auto.czas_wyczekiwania_na_posi', { defaultValue: "Czas wyczekiwania na posiłek (Pre-bolus)" }) }),
 content: i18n.t('auto.w_cukrzycy_typu_1_podanie_insu', { defaultValue: i18n.t('auto.w_cukrzycy_typu_1_podanie', { defaultValue: "W cukrzycy typu 1 podanie insuliny szybkodziałającej wymaga odczekania (\"pre-bolus\") zanim zacznie działać, by zgrać szczyt działania insuliny ze wchłanianiem z jelit.\nDla IG wysokiego: 15-20 min. Dla IG średniego: 10-15 min. Dla niskiego IG lu posiłków białkowo-tłuszczowych: od razu przed lub po posiłku (w zależności od startowego poziomu cukru)." }) }),
 },
 {
 title: i18n.t('auto.zasada_dzialania_insuliny_bazo', { defaultValue: i18n.t('auto.zasada_dzialania_insuliny', { defaultValue: "Zasada działania insuliny bazowej i bolusów" }) }),
 content: i18n.t('auto.baza_insulina_ciagla_odpowiada', { defaultValue: i18n.t('auto.baza_insulina_ciagla_odpo', { defaultValue: "Baza: Insulina ciągła, odpowiadająca za pokrycie uwalniania glukozy przez wątrobę między posiłkami i w nocy (w pompie podawana w mikrodawkach ułamkowych co kilka minut, z pena jako zastrzyk długodziałający).\nBolus posiłkowy (na jedzenie): pokrywa węglowodany i ew. WBT z posiłku.\nBolus korekcyjny: dawka insuliny obniżająca \"zły\", zbyt wysoki cukier do poziomu docelowego." }) }),
 },
 {
 title: i18n.t('auto.aktywnosc_fizyczna', { defaultValue: i18n.t('auto.aktywnosc_fizyczna', { defaultValue: "Aktywność fizyczna" }) }),
 content: i18n.t('auto.wysilek_tlenowy_aerobowy_np_bi', { defaultValue: i18n.t('auto.wysilek_tlenowy_aerobowy', { defaultValue: "Wysiłek tlenowy (aerobowy: np. bieg, rower) spala cukier i zazwyczaj silnie obniża glikemię. Wymaga zabezpieczenia węglowodanami przed lub zmniejszenia insuliny bazowej.\nWysiłek beztlenowy (anaerobowy: sprinterski, siłowy) powoduje wyrzut adrenaliny i może powodować nagły wzrost glikemii u niektórych osób, a nagłe spadki długo po wysiłku." }) }),
 },
 {
 title: i18n.t('auto.wplyw_stresu_upalu_i_infekcji', { defaultValue: i18n.t('auto.wplyw_stresu_upalu_i_infe', { defaultValue: "Wpływ stresu, upału i infekcji" }) }),
 content: i18n.t('auto.infekcja_przeziebienie_goraczk', { defaultValue: i18n.t('auto.infekcja_przeziebienie_go', { defaultValue: "Infekcja (przeziębienie, gorączka) niemal zawsze zwiększa zapotrzebowanie na insulinę (insulinooporność chorobowa) o 20-50% ze względu na walkę układu immunologicznego.\nStres: wyrzut kortyzolu powoduje oporność na insulinę, dając tzw. \"cukry stresowe\".\nUpały i gorące kąpiele: poprawiają ukrwienie skóry, co przyspiesza wchłanianie i działanie insuliny (ryzyko hipoglikemii)." }) }),
 },
 {
 title: i18n.t('auto.zasady_rotacji_miejsc_wklucia', { defaultValue: i18n.t('auto.zasady_rotacji_miejsc_wkl', { defaultValue: "Zasady rotacji miejsc wkłucia" }) }),
 content: i18n.t('auto.insuline_podaje_sie_do_tkanki', { defaultValue: i18n.t('auto.insuline_podaje_sie_do_tk', { defaultValue: "Insulinę podaje się do tkanki podskórnej. Regularna rotacja miejsc wkłuć (brzuch, uda, pośladki, ramiona) zapobiega powstawaniu zrostów i lipohipertrofii.\nWstrzykiwanie w zrosty powoduje że insulina gorzej i bardzo powoli się wchłania, co jest częstą przyczyną \"skakania\" i niewyjaśnionych wahań cukru." }) }),
 },
 {
 title: i18n.t('auto.efekt_brzasku_somogyi', { defaultValue: 'Efekt Brzasku i Zjawisko Somogyi' }),
 content: i18n.t('auto.efekt_brzasku_naturalny_uwarun', { defaultValue: i18n.t('auto.efekt_brzasku_naturalny_u', { defaultValue: "Efekt brzasku: Naturalny, uwarunkowany hormonalnie (hormon wzrostu, kortyzol) wzrost glikemii we wczesnych godzinach porannych (zwykle 3:00 - 8:00), bez uprzedniego niedocukrzenia.\nZjawisko Somogyi (zjawisko z odbicia): Poranna hiperglikemia będąca reakcją obronną organizmu na niewykryte, głębokie niedocukrzenie wymuszające wyrzut hormonów stresu w nocy. Wymaga obniżenia bazy nocnej, w przeciwieństwie do efektu brzasku, który wymaga jej zwiększenia." }) }),
 },
 {
 title: i18n.t('auto.glukagon_zastrzyk', { defaultValue: 'Glukagon (Zastrzyk Ratunkowy / Donosowy)' }),
 content: i18n.t('auto.hormon_przeciwstawny_do_insuli', { defaultValue: i18n.t('auto.hormon_przeciwstawny_do_i', { defaultValue: "Hormon przeciwstawny do insuliny. Stosowany w ciężkiej hipoglikemii, gdy pacjent jest nieprzytomny, ma drgawki lub nie może połykać. Uwalnia zmagazynowaną w wątrobie glukozę (glikogen). \nJak użyć: Postępuj zgodnie z instrukcją (zastrzyk domięśniowy lub proszek do nosa typu Baqsimi). Po wybudzeniu i poprawie stanu (gdy może połykać), zjedz węglowodany złożone, aby uzupełnić rezerwy wątroby (ryzyko nawrotu hipoglikemii)." }) }),
 },
 {
 title: i18n.t('auto.alkohol_a_cukrzyca', { defaultValue: 'Alkohol a Cukrzyca' }),
 content: i18n.t('auto.alkohol_szczegolnie_wysokoproc', { defaultValue: i18n.t('auto.alkohol_szczegolnie_wysok', { defaultValue: "Alkohol (szczególnie wysokoprocentowy) blokuje uwalnianie glukozy przez wątrobę, co GWAŁTOWNIE ZWIĘKSZA RYZYKO CIĘŻKIEJ HIPOGLIKEMII. Ten efekt może trwać nawet do kilkunastu godzin po spożyciu.\nNigdy nie pij alkoholu na pusty żołądek. Przed pójściem spać upewnij się, że zjadłeś dodatkową porcję węglowodanów złożonych, by zapobiec spadkowi nocnemu. Ważne: glukagon może nie zadziałać podczas upojenia alkoholowego, gdyż wątroba jest zajęta metabolizowaniem alkoholu." }) }),
 },
 {
 title: i18n.t('auto.wplyw_hormonow_plciowych_a_gli', { defaultValue: i18n.t('auto.wplyw_hormonow_plciowych', { defaultValue: "Wpływ hormonów płciowych a glikemia" }) }),
 content: i18n.t('auto.kobiety_w_2_fazie_cyklu_np_1_2', { defaultValue: i18n.t('auto.kobiety_w_2_fazie_cyklu_n', { defaultValue: "Kobiety w 2. fazie cyklu (np. 1-2 tygodnie przed okresem) zmagają się z wysokim progesteronem, który wywołuje insulinooporność. Zapotrzebowanie na insulinę może wzrosnąć nawet o 20-30%.\nW 1. i 2. dniu cyklu zapotrzebowanie drastycznie i gwałtownie spada – rośnie duże ryzyko hipoglikemii!" }) }),
 },
 {
 title: i18n.t('auto.tluszcze_bialka_i_efekt_pizzy', { defaultValue: i18n.t('auto.tluszcze_bialka_i_efekt_p', { defaultValue: "Tłuszcze, Białka i \"Efekt Pizzy\"" }) }),
 content: i18n.t('auto.tluszcze_i_bialka_opozniaja_op', { defaultValue: i18n.t('auto.tluszcze_i_bialka_opoznia', { defaultValue: "Tłuszcze i białka opóźniają opróżnianie żołądka, co spowalnia wchłanianie węglowodanów. Posilki z ich dużą ilością (pizza, fast-food) powodują, że glukoza uwalnia się do krwi nawet do 8 godzin po zjedzeniu. Wymaga to najczęściej zastosowania bolusa przedłużonego lub złożonego krok czy po kroku." }) }),
 },
 {
 title: i18n.t('auto.blonnik_pokarmowy', { defaultValue: i18n.t('auto.blonnik_pokarmowy', { defaultValue: "Błonnik pokarmowy" }) }),
 content: i18n.t('auto.blonnik_wlokno_pokarmowe_nie_u', { defaultValue: i18n.t('auto.blonnik_wlokno_pokarmowe', { defaultValue: "Błonnik (włókno pokarmowe) nie ulega trawieniu i wchłanianiu w przewodzie pokarmowym. Spożywanie produktów bogatych w błonnik (warzywa, pieczywo pełnoziarniste, płatki owsiane) znacznie obniża całkowity Ładunek Glikemiczny posiłku i zapobiega gwałtownym skokom cukru po jedzeniu." }) }),
 },
 {
 title: i18n.t('auto.przechowywanie_insuliny', { defaultValue: 'Przechowywanie insuliny' }),
 content: i18n.t('auto.zapas_insuliny_zawsze_przechow', { defaultValue: i18n.t('auto.zapas_insuliny_zawsze_prz', { defaultValue: "Zapas insuliny ZAWSZE przechowujemy w lodówce (2-8°C). Nie wolno jej zamrażać! \nRozpoczętego pena (wstrzykiwacz) z insuliną lub fiolkę używaną do pompy nosimy w temperaturze pokojowej (do 25-30°C) i musimy zużyć zazwyczaj w ciągu 28 dni (lub 4 tygodni). Insulina wystawiona na mróz lub upał traci swoje właściwości i staje się woda." }) }),
 },
 {
 title: i18n.t('auto.systemy_cgm_ciagly_monitoring', { defaultValue: i18n.t('auto.systemy_cgm_ciagly_monito', { defaultValue: "Systemy CGM (Ciągły Monitoring Glikemii)" }) }),
 content: i18n.t('auto.sensory_np_dexcom_freestyle_li', { defaultValue: i18n.t('auto.sensory_np_dexcom_freesty', { defaultValue: "Sensory (np. Dexcom, Freestyle Libre) mierzą cukier w płynie śródmiąższowym (nie we krwi). Dlatego występuje opóźnienie rzędu 5-15 minut w stosunku do pomiaru z palca z glukometru. Strzałki trendu mówią nie tylko jaki masz cukier teraz, ale jaki będziesz miał za 15-30 minut." }) }),
 },
 {
 title: i18n.t('auto.profile_dzialania_insulin_anal', { defaultValue: i18n.t('auto.profile_dzialania_insulin', { defaultValue: "Profile działania insulin analogowych" }) }),
 content: i18n.t('auto.analogi_szybkodzialajace_np_no', { defaultValue: i18n.t('auto.analogi_szybkodzialajace', { defaultValue: "Analogi szybkodziałające (np. Novorapid, Humalog, Fiasp, Lyumjev): dają początek działania po ok. 5-15 min, szczyt działania osiągają w 1-2h i działają całkowicie do 3-4 godzin.\nAnalogi długodziałające (np. Lantus, Levemir, Tresiba, Toujeo): działają od kilkunastu godzin aż do 42h na bardzo płaskim (bezszczytowym) poziomie, stanowiąc bazę wstrzykiwaną z penów raz lub dwa razy na dobę." }) }),
 },
 {
 title: i18n.t('auto.zasady_podczas_podrozy_z_cukrz', { defaultValue: i18n.t('auto.zasady_podczas_podrozy_z', { defaultValue: "Zasady podczas podróży z Cukrzycą" }) }),
 content: i18n.t('auto.do_samolotu_insuline_i_osprzet', { defaultValue: i18n.t('auto.do_samolotu_insuline_i_os', { defaultValue: "Do samolotu: insulinę i osprzęt ratujący życie ZAWSZE bierzemy do bagażu podręcznego (w luku bagażowym insulina by zamarzła). Warto mieć przy sobie pisemne zaświadczenie o chorobie (po polsku i angielsku). Gdy przekraczamy kilka stref czasowych, dawkę bazy z penów trzeba odpowiednio skrócić lub nakładać, a pożywienie dopasować do rytmu sen-czuwanie." }) }),
 },
 {
 title: i18n.t('auto.kompendium_awaria_pompy_title', { defaultValue: 'Awaria Pompy i Przejście na Peny' }),
 content: i18n.t('auto.kompendium_awaria_pompy_content', { defaultValue: "W razie awarii pompy natychmiast przejdź na wstrzykiwacze (peny). Dobową bazę z pompy przeliczamy 1:1 na pen długodziałający (np. Lantus, Tresiba, Levemir, Toujeo). Bolusy posiłkowe i korekcyjne podawaj penem szybkodziałającym. Pamiętaj: bez insuliny bazowej kwasica ketonowa (DKA) może rozwinąć się już po 2-4 godzinach od odpięcia pompy!" }),
 },
 {
 title: i18n.t('auto.kompendium_technika_penem_title', { defaultValue: 'Prawidłowa Technika Iniekcji Penem' }),
 content: i18n.t('auto.kompendium_technika_penem_content', { defaultValue: "1. Strzał kontrolny: przed każdym wkłuciem wypuść 1-2j w powietrze, by usunąć pęcherzyki powietrza i sprawdzić drożność igły.\n2. Wkłucie: pod kątem 90° w fałd skórny (lub 45° u bardzo szczupłych osób).\n3. Reguła 10 sekund: po wciśnięciu tłoczka odlicz powoli do 10 przed wyjęciem igły, aby insulina nie wyciekła.\n4. Jednorazowość igieł: zmieniaj igłę po każdym użyciu – tępa igła szarpie tkanki i przyspiesza powstawanie bolesnych zrostów." }),
 },
 {
 title: i18n.t('auto.kompendium_wskazniki_cgm_title', { defaultValue: 'Wskaźniki CGM: TIR, TBR, TAR i Zmienność (CV)' }),
 content: i18n.t('auto.kompendium_wskazniki_cgm_content', { defaultValue: "- TIR (Czas w normie 70-180 mg/dL): cel to minimum 70% czasu.\n- TBR (Czas poniżej normy <70 mg/dL): cel to mniej niż 4% czasu (a <54 mg/dL poniżej 1%).\n- TAR (Czas powyżej normy >180 mg/dL): cel to mniej niż 25% czasu.\n- CV (Współczynnik zmienności): cel to ≤36%. Wartość poniżej 36% oznacza stabilną glikemię bez gwałtownych wahań i skoków." }),
 },
 {
 title: i18n.t('auto.kompendium_sick_days_title', { defaultValue: 'Reguły Dni Chorobowych (Sick Day Rules)' }),
 content: i18n.t('auto.kompendium_sick_days_content', { defaultValue: "Podczas infekcji i gorączki organizm wydziela hormony stresu wywołujące silną insulinooporność. Zapotrzebowanie na insulinę może wzrosnąć o 10-20% na każdy 1°C powyżej 37.5°C.\nNIGDY nie odstawiaj insuliny bazowej, nawet gdy nic nie jesz (wątroba ciągle wyrzuca glukozę). Pij dużo płynów z elektrolitami i mierz ketony co 2-4 godziny." }),
 },
 {
 title: i18n.t('auto.kompendium_iob_stacking_title', { defaultValue: 'Aktywna Insulina (IOB) i Zjawisko Nakładania Dawek' }),
 content: i18n.t('auto.kompendium_iob_stacking_content', { defaultValue: "Nowoczesne analogi szybkodziałające działają w organizmie przez 3 do 5 godzin (IOB - Insulin on Board), a ich szczyt przypada na 60-90 minutę. Zjawisko nakładania dawek (stacking) polega na zbyt częstym dopijaniu/dostrzykiwaniu korekt (np. co 30-60 min) w panice przed wysokim cukrem. Skutkuje to nagłą, ciężką hipoglikemią po skumulowaniu się dawek. Odczekaj minimum 2.5-3h przed kolejną korektą!" }),
 },
 {
 title: i18n.t('auto.kompendium_zrosty_lipohipertrofia_title', { defaultValue: 'Zrosty Podskórne (Lipohipertrofia)' }),
 content: i18n.t('auto.kompendium_zrosty_lipohipertrofia_content', { defaultValue: "Wstrzykiwanie insuliny lub wbijanie kaniuli w to samo miejsce powoduje rozrost tkanki tłuszczowej i powstawanie twardych guzków (lipohipertrofii). Insulina podana w zrost wchłania się wolno i nieprzewidywalnie (np. zalega godzinami i uderza nagle w nocy). Dotknięta strefa wymaga bezwzględnego odpoczynku przez minimum 3-4 tygodnie." }),
 }
 ];

 const motionEnabled = !settings?.ecoMode;

 return (
 <div className="pb-20 space-y-4">
 <div
   style={cureBentoEnter(0, motionEnabled).style}
   className={cn(
     "bg-white/95 dark:bg-slate-900/80 rounded-[2rem] p-5 sm:p-6 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.1)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.55)] border-0 space-y-5",
     cureBentoEnter(0, motionEnabled).className
   )}
 >
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-2xl bg-indigo-500/12 dark:bg-indigo-500/15 flex items-center justify-center shrink-0">
 <BookOpen size={20} className="text-indigo-600 dark:text-indigo-400" />
 </div>
 <div>
 <h1 className="text-xl font-black text-slate-900 dark:text-white font-display tracking-tight">
 {t('auto.baza_wiedzy', { defaultValue: 'Baza Wiedzy' })}
 </h1>
 </div>
 </div>
 <SegmentedButton
   size="sm"
   value={activeList}
   onChange={(val) => {
     Haptics.selection();
     setActiveList(val as 'faq' | 'compendium' | 'tutorial' | 'simulator');
   }}
   options={[
     { value: 'tutorial', label: t('auto.samouczek', { defaultValue: 'Samouczek' }), icon: <PlayCircle size={14} /> },
     { value: 'faq', label: t('auto.faq_aplikacja', { defaultValue: 'FAQ' }), icon: <HelpCircle size={14} /> },
     { value: 'compendium', label: t('auto.kompendium', { defaultValue: 'Kompendium' }), icon: <BookOpen size={14} /> },
     { value: 'simulator', label: t('auto.symulator', { defaultValue: 'Symulator' }), icon: <Activity size={14} /> },
   ]}
 />
 </div>

 <div>
 <AnimatePresence mode="wait">
 {activeList === 'tutorial' ? (
 <motion.div key="tutorial" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="space-y-4">
 <div
   style={cureBentoEnter(2, motionEnabled).style}
   className={cn(
     "mb-4 rounded-[2rem] bg-indigo-500/10 dark:bg-indigo-500/12 p-6 border-0 text-center",
     cureBentoEnter(2, motionEnabled).className
   )}
 >
 <h2 className="text-xl font-black text-indigo-900 dark:text-indigo-300 mb-2 font-display">{t('auto.przewodnik_po_aplikacji', { defaultValue: 'Przewodnik po Aplikacji' })}</h2>
 <p className="text-xs font-medium text-indigo-700/80 dark:text-indigo-200/85 leading-relaxed mb-6 max-w-xl mx-auto">
 
 {t('auto.uruchom_nasz_interaktywny_samouczek', { defaultValue: i18n.t('auto.uruchom_nasz_interaktywny', { defaultValue: "Uruchom nasz interaktywny samouczek krok po kroku, który oprowadzi Cię po podstawach obsługi GlikoControl. Idealny dla nowych użytkowników!" }) })}
 </p>
 <button 
 onClick={() => setShowTutorial(true)}
 className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-full font-black text-[10px] uppercase tracking-widest shadow-lg shadow-indigo-500/25 active:scale-95 transition-all cursor-pointer"
 >
 
 {t('auto.odtwórz_samouczek', { defaultValue: i18n.t('auto.odtworz_samouczek', { defaultValue: "Odtwórz Samouczek" }) })}
 </button>
 </div>
 
 <div
   style={cureBentoEnter(1, motionEnabled).style}
   className={cn(
     "p-6 bg-slate-100/85 dark:bg-slate-900/75 rounded-[2rem] border-0 shadow-[0_8px_22px_-12px_rgba(15,23,42,0.08)]",
     cureBentoEnter(1, motionEnabled).className
   )}
 >
 <h3 className="font-black text-slate-800 dark:text-white mb-4 text-sm font-display">{t('auto.przydatne_porady', { defaultValue: 'Przydatne porady:' })}</h3>
 <ul className="text-xs font-medium text-slate-600 dark:text-slate-300 space-y-4">
 <li className="flex items-start gap-3">
 <span className="bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-black">1</span>
 <div>{t('faq_v2.tip1', { defaultValue: "Zacznij od uzupełnienia zakresu docelowego (TIR) i czasu insuliny (DIA) w menu bocznym → Profil i Zakresy." })}</div>
 </li>
 <li className="flex items-start gap-3">
 <span className="bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-black">2</span>
 <div>{t('faq_v2.tip2', { defaultValue: "Rejestrator wpisów oraz podgląd aktywnej insuliny (IOB) korzystają z ustawień w profilu — im dokładniej je uzupełnisz, tym czytelniejsze będą podsumowania." })}</div>
 </li>
 <li className="flex items-start gap-3">
 <span className="bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-black">3</span>
 <div>{t('faq_v2.tip3', { defaultValue: "Jeśli używasz Nightscout, wpisz adres swojego serwera i token odczytu w menu bocznym → Połączenia, aby automatycznie pobierać nowe odczyty." })}</div>
 </li>
 </ul>
 </div>
 </motion.div>
 ) : activeList === 'faq' ? (
 <motion.div key="faq" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="space-y-4">
 <div
   style={cureBentoEnter(0, motionEnabled).style}
   className={cn(
     "rounded-[2rem] bg-indigo-500/10 dark:bg-indigo-500/12 p-5 sm:p-6 border-0",
     cureBentoEnter(0, motionEnabled).className
   )}
 >
 <h2 className="text-sm font-black text-indigo-900 dark:text-indigo-300 mb-1.5">{t('auto.jak_korzystać_z_aplikacji', { defaultValue: i18n.t('auto.jak_korzystac_z_aplikacji', { defaultValue: "Jak korzystać z aplikacji?" }) })}</h2>
 <p className="text-xs font-medium text-indigo-700/80 dark:text-indigo-200/85 leading-relaxed">
 
 {t('auto.zestawienie_najczęściej_zadawanych_', { defaultValue: i18n.t('auto.zestawienie_najczesciej_z', { defaultValue: "Zestawienie najczęściej zadawanych pytań dotyczących działania funkcji systemu, asystenta dietetycznego AI oraz pobierania danych z CGM." }) })}
 </p>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
 {faqs.map((faq, i) => (
 <div 
 key={i} 
 style={cureStaggerDelay(100 + Math.min(i, 8) * 55, motionEnabled).style}
 className={cn(
   "bg-white/95 dark:bg-slate-900/75 p-5 rounded-[1.75rem] border-0 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.1)] dark:shadow-[0_10px_22px_-10px_rgba(0,0,0,0.45)]",
   cureStaggerDelay(100 + Math.min(i, 8) * 55, motionEnabled).className
 )}
 >
 <div className="flex items-start gap-3.5">
 <div className="mt-0.5 min-w-[26px] h-[26px] rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-[10px] font-black shrink-0">
 Q
 </div>
 <div className="min-w-0">
 <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight mb-1.5">
 {faq.q}
 </h3>
 <p className="text-xs font-medium text-slate-600 dark:text-slate-400 leading-relaxed">
 {faq.a}
 </p>
 </div>
 </div>
 </div>
 ))}
 </div>

 <div
   style={cureStaggerDelay(320, motionEnabled).style}
   className={cn(
     "mt-6 p-6 bg-indigo-500/10 dark:bg-indigo-500/12 rounded-[2rem] border-0 text-center",
     cureStaggerDelay(320, motionEnabled).className
   )}
 >
 <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-xs">
 <Lightbulb className="text-indigo-500" size={22} />
 </div>
 <h4 className="text-sm font-black text-indigo-900 dark:text-indigo-300 mb-1.5">{t('auto.masz_więcej_pytań', { defaultValue: i18n.t('auto.masz_wiecej_pytan', { defaultValue: "Masz więcej pytań?" }) })}</h4>
 <p className="text-[11px] font-medium text-indigo-700/80 dark:text-indigo-200/80">
 
 {t('auto.twój_prywatny_asystent_w_zakładce_g', { defaultValue: i18n.t('auto.twoj_prywatny_asystent_w', { defaultValue: "Twój prywatny Asystent w zakładce GlikoCzatu bardzo chętnie wszystko doprecyzuje i odciąży Cię w sprawach cukrzycowych!" }) })}
 </p>
 </div>
 </motion.div>
 ) : activeList === 'simulator' ? (
 <motion.div key="simulator" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
   <Suspense fallback={null}>
     <PumpSimulator settings={(settings || {}) as UserSettings} />
   </Suspense>
 </motion.div>
 ) : (
 <motion.div key="compendium" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="space-y-4">
 <div
   style={cureBentoEnter(0, motionEnabled).style}
   className={cn(
     "rounded-[2rem] bg-indigo-500/10 dark:bg-indigo-500/12 p-5 sm:p-6 border-0",
     cureBentoEnter(0, motionEnabled).className
   )}
 >
 <h2 className="text-sm font-black text-indigo-900 dark:text-indigo-300 mb-1.5">{t('auto.wiedza_o_cukrzycy_ptd', { defaultValue: 'Wiedza o cukrzycy (PTD)' })}</h2>
 <p className="text-xs font-medium text-indigo-700/80 dark:text-indigo-200/85 leading-relaxed">
 
 {t('auto.krótkie_przypomnienie_najważniejszy', { defaultValue: i18n.t('auto.krotkie_przypomnienie_naj', { defaultValue: "Krótkie przypomnienie najważniejszych zasad i pojęć edukacyjnych z wiarygodnych źródeł medycznych." }) })}
 </p>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
 {compendium.map((item, i) => (
 <div 
 key={`comp-${i}`} 
 style={cureStaggerDelay(100 + Math.min(i, 8) * 55, motionEnabled).style}
 className={cn(
   "bg-white/95 dark:bg-slate-900/75 p-5 rounded-[1.75rem] border-0 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.1)] dark:shadow-[0_10px_22px_-10px_rgba(0,0,0,0.45)]",
   cureStaggerDelay(100 + Math.min(i, 8) * 55, motionEnabled).className
 )}
 >
 <h5 className="font-black text-slate-800 dark:text-slate-100 text-sm mb-2">{item.title}</h5>
 <p className="text-xs text-slate-600 dark:text-slate-400 font-medium leading-relaxed whitespace-pre-wrap">{item.content}</p>
 </div>
 ))}
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>

 <AnimatePresence>
 {showTutorial && (
   <Suspense fallback={null}>
     <OnboardingTutorial
       onComplete={(mode) => {
         setShowTutorial(false);
         if (onComplete) onComplete(mode);
       }}
       onGoToConnections={() => {
         useAppStore.getState().setProfileCategory('api');
         useAppStore.getState().setInitialAction('api');
         window.dispatchEvent(new CustomEvent('openProfileCategory', { detail: 'api' }));
         setTab('profile');
       }}
     />
   </Suspense>
 )}
 </AnimatePresence>
 </div>
 );
}

