import React, { useState } from 'react';
import { ArrowLeft, BookOpen, Utensils, Heart, Info, Clock, AlertTriangle, Check, X } from 'lucide-react';
import { Haptics } from '../lib/haptics';
import { User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserSettings } from '../types';
import { getEffectiveUid, cn } from '../lib/utils';
import { cureStaggerDelay } from '../lib/cureMotion';
import { toast } from 'react-hot-toast';
import DietManager from './DietManager';
import HydrationWidget from './HydrationWidget';
import DietScoreWidget from './DietScoreWidget';
import { DietSpecificWidgets } from './nutrition/DietSpecificWidgets';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

interface DietsProps {
 user?: any;
 setTab: (tab: string) => void;
 settings?: UserSettings;
 logs?: any[];
}

const DIET_TYPES = [
 {
 id: 'plate',
 name: 'Talerz Diabetologiczny',
 icon: <Utensils size={24} className="text-blue-500" />,
 color: 'bg-blue-500',
 description: i18n.t('auto.najbardziej_uniwersalna_metoda', { defaultValue: i18n.t('auto.najbardziej_uniwersalna_m', { defaultValue: "Najbardziej uniwersalna metoda zbilansowanych posiłków na oko. Dzieli talerz na połowę, ćwierć i ćwierć." }) }),
 principles: [
 '1/2 talerza: Warzywa (najlepiej surowe lub gotowane na parze)',
 i18n.t('auto.1_4_talerza_zrodlo_bialka_chud', { defaultValue: i18n.t('auto.1_4_talerza_zrodlo_bialka', { defaultValue: "1/4 talerza: Źródło białka (chude mięso, ryby, jaja, tofu, naczyniowe)" }) }),
 i18n.t('auto.1_4_talerza_weglowodany_zlozon', { defaultValue: i18n.t('auto.1_4_talerza_weglowodany_z', { defaultValue: "1/4 talerza: Węglowodany złożone (kasze, brązowy ryż, ciemny makaron)" }) }),
 i18n.t('auto.dodatek_zdrowe_tluszcze_oliwa', { defaultValue: i18n.t('auto.dodatek_zdrowe_tluszcze_o', { defaultValue: "Dodatek: Zdrowe tłuszcze (oliwa, awokado, orzechy)" }) })
 ],
 pros: [i18n.t('auto.latwa_do_wdrozenia', { defaultValue: i18n.t('auto.latwa_do_wdrozenia', { defaultValue: "Łatwa do wdrożenia" }) }), 'Nie wymaga liczenia kalorii', i18n.t('auto.przystepna_na_miescie', { defaultValue: i18n.t('auto.przystepna_na_miescie', { defaultValue: "Przystępna na mieście" }) })],
 cons: [i18n.t('auto.mniej_precyzyjna_przy_duzych_w', { defaultValue: i18n.t('auto.mniej_precyzyjna_przy_duz', { defaultValue: "Mniej precyzyjna przy dużych wahaniach cukru" }) })],
 tips: i18n.t('auto.idealna_metoda_dla_dzieci_i_do', { defaultValue: i18n.t('auto.idealna_metoda_dla_dzieci', { defaultValue: "Idealna metoda dla dzieci i dorosłych na początek przygody z pompą i liczeniem." }) })
 },
 {
 id: 'keto',
 name: i18n.t('auto.dieta_niskoweglowodanowa_keto', { defaultValue: i18n.t('auto.dieta_niskoweglowodanowa', { defaultValue: "Dieta Niskowęglowodanowa / Keto" }) }),
 icon: <Heart size={24} className="text-red-500" />,
 color: 'bg-rose-500',
 description: i18n.t('auto.minimalizuje_spozycie_weglowod', { defaultValue: i18n.t('auto.minimalizuje_spozycie_weg', { defaultValue: "Minimalizuje spożycie węglowodanów, zmuszając organizm do czerpania energii z tłuszczu i ułatwiając płaskie wykresy." }) }),
 principles: [
 i18n.t('auto.weglowodany_ponizej_50_100g_lo', { defaultValue: i18n.t('auto.weglowodany_ponizej_50_10', { defaultValue: "Węglowodany poniżej 50-100g (Low-Carb) lub 20-30g (Keto) na dobę" }) }),
 i18n.t('auto.wysokie_spozycie_zdrowych_tlus', { defaultValue: i18n.t('auto.wysokie_spozycie_zdrowych', { defaultValue: "Wysokie spożycie zdrowych tłuszczów (orzechy, oliwa, masło, awokado)" }) }),
 i18n.t('auto.umiarkowane_spozycie_bialka', { defaultValue: i18n.t('auto.umiarkowane_spozycie_bial', { defaultValue: "Umiarkowane spożycie białka" }) })
 ],
 pros: [i18n.t('auto.mniej_skokow_glikemii_po_posil', { defaultValue: i18n.t('auto.mniej_skokow_glikemii_po', { defaultValue: "Mniej skoków glikemii po posiłkach" }) }), i18n.t('auto.mniejsze_dawki_insuliny_mniej', { defaultValue: i18n.t('auto.mniejsze_dawki_insuliny_m', { defaultValue: "Mniejsze dawki insuliny (mniej błędów pomiarowych)" }) })],
 cons: [i18n.t('auto.moze_wymagac_dluzszego_ustawia', { defaultValue: i18n.t('auto.moze_wymagac_dluzszego_us', { defaultValue: "Może wymagać dłuższego ustawiania bazy (tzw. Wymienniki Białkowo-Tłuszczowe)" }) }), i18n.t('auto.ryzyko_ketozy_i_kwasicy_wymaga', { defaultValue: i18n.t('auto.ryzyko_ketozy_i_kwasicy_w', { defaultValue: "Ryzyko ketozy i kwasicy (wymaga kontroli ciał ketonowych)" }) }), 'Trudna dla dzieci w okresie wzrostu'],
 tips: i18n.t('auto.uzywajac_pompy_wbt_wymienniki', { defaultValue: "Białka i tłuszcze (WBT) rozkładają się wielogodzinnie. W literaturze diabetologicznej zaleca się konsultację z lekarzem w kwestii doboru bolusa przedłużonego." })
 },
 {
 id: 'dash',
 name: i18n.t('auto.dash_srodziemnomorska', { defaultValue: i18n.t('auto.dash_srodziemnomorska', { defaultValue: "DASH / Śródziemnomorska" }) }),
 icon: <BookOpen size={24} className="text-green-500" />,
 color: 'bg-emerald-500',
 description: i18n.t('auto.diety_ukierunkowane_na_zdrowie', { defaultValue: i18n.t('auto.diety_ukierunkowane_na_zd', { defaultValue: "Diety ukierunkowane na zdrowie sercowo-naczyniowe, często polecane w cukrzycy jako ogólny złoty standard." }) }),
 principles: [
 i18n.t('auto.duzo_warzyw_owocow_szczegolnie', { defaultValue: i18n.t('auto.duzo_warzyw_owocow_szczeg', { defaultValue: "Dużo warzyw, owoców (szczególnie jagodowych ze względu na niski reżim GI)" }) }),
 i18n.t('auto.oliwa_z_oliwek_jako_glowne_zro', { defaultValue: i18n.t('auto.oliwa_z_oliwek_jako_glown', { defaultValue: "Oliwa z oliwek jako główne źródło tłuszczu" }) }),
 i18n.t('auto.ryby_drob_ograniczone_czerwone', { defaultValue: i18n.t('auto.ryby_drob_ograniczone_cze', { defaultValue: "Ryby, drób, ograniczone czerwone mięso" }) }),
 i18n.t('auto.ograniczona_podaz_soli_dash', { defaultValue: i18n.t('auto.ograniczona_podaz_soli_da', { defaultValue: "Ograniczona podaż soli (DASH)" }) })
 ],
 pros: [i18n.t('auto.najzdrowszy_profil_lipidowy_na', { defaultValue: i18n.t('auto.najzdrowszy_profil_lipido', { defaultValue: "Najzdrowszy profil lipidowy na przyszłość" }) }), i18n.t('auto.zalecana_przez_wiekszosc_towar', { defaultValue: i18n.t('auto.zalecana_przez_wiekszosc', { defaultValue: "Zalecana przez większość towarzystw diabetologicznych" }) })],
 cons: [i18n.t('auto.wiecej_weglowodanow_wymaga_pre', { defaultValue: i18n.t('auto.wiecej_weglowodanow_wymag', { defaultValue: "Więcej węglowodanów wymaga precyzyjnego liczenia (WW i WBT)" }) })],
 tips: i18n.t('auto.aby_nie_podbijac_wagi_i_unikna', { defaultValue: i18n.t('auto.aby_nie_podbijac_wagi_i_u', { defaultValue: "Aby nie podbijać wagi i uniknąć skoków, owoc zjadaj zaraz po posiłku białkowym, a nie osobno (opóźni to skok cukru)." }) })
 },
 {
 id: 'if',
 name: 'Intermittent Fasting (Post Przerywany)',
 icon: <Clock size={24} className="text-purple-500" />,
 color: 'bg-purple-500',
 description: i18n.t('auto.niespozywanie_posilkow_przez_k', { defaultValue: i18n.t('auto.niespozywanie_posilkow_pr', { defaultValue: "Niespożywanie posiłków przez konkretne okno czasowe (np. 16 godzin postu, 8 godzin jedzenia)." }) }),
 principles: [
 'Najpopularniejszy wariant: 16/8. Jesz np. od 10:00 do 18:00.',
 'W czasie postu: woda, czarna kawa polecane.'
 ],
 pros: [i18n.t('auto.pomaga_w_redukcji_insulinoopor', { defaultValue: i18n.t('auto.pomaga_w_redukcji_insulin', { defaultValue: "Pomaga w redukcji insulinooporności" }) }), i18n.t('auto.baza_nocna_czesto_stabilizuje', { defaultValue: i18n.t('auto.baza_nocna_czesto_stabili', { defaultValue: "Baza nocna często stabilizuje się lepiej bez późnego posiłku" }) })],
 cons: [i18n.t('auto.ryzyko_hipoglikemii_u_diabetyk', { defaultValue: i18n.t('auto.ryzyko_hipoglikemii_u_dia', { defaultValue: "Ryzyko hipoglikemii - u diabetyków z pompą należy BARDZO OSTRZEŻNIE dobierać bazę" }) }), i18n.t('auto.mozliwe_zjawisko_brzasku_skok', { defaultValue: i18n.t('auto.mozliwe_zjawisko_brzasku', { defaultValue: "Możliwe zjawisko \"brzasku\" - skok cukru rano mimo braku jedzenia" }) })],
 tips: i18n.t('auto.jezeli_rano_mocno_skacze_cukie', { defaultValue: "Jeżeli rano występuje zjawisko brzasku, skonsultuj z lekarzem profil przepływu bazy nocnej. Metoda nie jest zalecana dla dzieci." })
 },
 {
 id: 'gluten',
 name: 'Bezglutenowa / Przy Celiakii',
 icon: <AlertTriangle size={24} className="text-orange-500" />,
 color: 'bg-orange-500',
 description: i18n.t('auto.celiakia_wystepuje_statystyczn', { defaultValue: i18n.t('auto.celiakia_wystepuje_statys', { defaultValue: "Celiakia występuje statystycznie częściej u osób z CT1. Wymaga całkowitego wykluczenia glutenu." }) }),
 principles: [
 i18n.t('auto.brak_pszenicy_zyta_jeczmienia', { defaultValue: i18n.t('auto.brak_pszenicy_zyta_jeczmi', { defaultValue: "Brak: pszenicy, żyta, jęczmienia, owsa (niecertyfikowanego)" }) }),
 i18n.t('auto.zastepniki_maki_kukurydziane_r', { defaultValue: i18n.t('auto.zastepniki_maki_kukurydzi', { defaultValue: "Zastępniki: mąki kukurydziane, ryżowe, gryczane" }) })
 ],
 pros: [i18n.t('auto.kluczowa_u_zdiagnozowanych_pac', { defaultValue: i18n.t('auto.kluczowa_u_zdiagnozowanyc', { defaultValue: "Kluczowa u zdiagnozowanych pacjentów z celiakią i rygorystycznie poprawia trawienie oraz glikemie, jeśli były wchłonięcia" }) })],
 cons: [i18n.t('auto.zastepniki_chleba_np_ryzowe_ku', { defaultValue: i18n.t('auto.zastepniki_chleba_np_ryzo', { defaultValue: "Zastępniki chleba (np. ryżowe/kukurydziane) często mają o wiele wyższy Indeks Glikemiczny, powodując większe skoki glikemii!" }) })],
 tips: i18n.t('auto.produkty_gluten_free_bywaja_pe', { defaultValue: i18n.t('auto.produkty_gluten_free_bywa', { defaultValue: "Produkty \"Gluten Free\" bywają pełne cukru dodanego i mąki o ułatwionym wchłanianiu. Zawsze czytaj makro, przeliczaj i obserwuj czas działania insuliny!" }) })
 }
];

export function Diets({ user, setTab, settings, logs = [] }: DietsProps) {
 const { t } = useTranslation();
 const [selectedDiet, setSelectedDiet] = useState<typeof DIET_TYPES[0] | null>(null);

 const toggleDiet = async (dietId: string) => {
 Haptics.medium();
 if (!settings) return;
 try {
 const isActivating = settings.activeDiet !== dietId;
 const updates = {
 activeDiet: isActivating ? dietId : null,
 dietStartDate: isActivating ? Date.now() : null
 };
 await setDoc(doc(db, 'users', getEffectiveUid(user), 'settings', 'profile'), updates, { merge: true });
 
 if (isActivating) {
 toast.success(`Aktywowano dietę: ${DIET_TYPES.find(d => d.id === dietId)?.name}`);
 setSelectedDiet(null); // Return to dashboard view
 } else {
 toast.success(i18n.t('auto.zakonczono_diete', { defaultValue: i18n.t('auto.zakonczono_diete', { defaultValue: "Zakończono dietę." }) }));
 }
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_podczas_zmiany_diety', { defaultValue: i18n.t('auto.blad_podczas_zmiany_diety', { defaultValue: "Błąd podczas zmiany diety" }) }));
 }
 };

 if (settings?.activeDiet) {
 const activeDietData = DIET_TYPES.find(d => d.id === settings.activeDiet);
 const startDate = settings.dietStartDate || Date.now();
 const daysActive = Math.floor((Date.now() - startDate) / (1000 * 60 * 60 * 24));
 
 // Obliczanie kalorii spożytych dzisiaj
 const today = new Date();
 today.setHours(0,0,0,0);
 const todayMs = today.getTime();
 const todayLogs = (logs || []).filter(l => {
 const ts = l.timestamp || l.createdAt || 0;
 if (ts < todayMs) return false;
 if (l.type === 'meal') return true;
 if (l.type === 'bolus' && l.linkedMeal) {
 return (l.linkedMeal.carbs || 0) > 0 || (l.linkedMeal.protein || 0) > 0 || (l.linkedMeal.fat || 0) > 0;
 }
 return false;
 });
 let consumedCalories = 0;
 todayLogs.forEach(log => {
 const src = (log.type === 'bolus' && log.linkedMeal) ? log.linkedMeal : log;
 const carbs = src.carbs || (log.type === 'meal' ? (log.value || 0) : 0);
 const protein = src.protein || 0;
 const fat = src.fat || 0;
 const cal = src.calories || (carbs > 0 || protein > 0 || fat > 0
 ? Math.round(carbs * 4 + protein * 4 + fat * 9)
 : 0);
 consumedCalories += cal;
 });
 consumedCalories = Math.round(consumedCalories);

 
 if (activeDietData) {
 const motionEnabled = !settings?.ecoMode;
 return (
 <div className="w-full max-w-6xl mx-auto space-y-4 p-4 pb-32">
        {/* MDR_DISCLAIMER_DIETS */}
        <div
          style={cureStaggerDelay(30, motionEnabled).style}
          className={cn("bg-amber-500/10 border border-amber-500/20 rounded-2xl p-3 text-[10px] text-amber-800 dark:text-amber-200 flex items-start gap-2.5", cureStaggerDelay(30, motionEnabled).className)}
        >
          <Info size={16} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>{t('mdr.educational_info', { defaultValue: 'Informacja edukacyjna' })}:</strong> {t('mdr.diets_disclaimer', { defaultValue: 'Prezentowane modele żywieniowe mają charakter wyłącznie poglądowy i pomocniczy. Aplikacja nie stawia diagnoz ani nie ordynuje diet leczniczych. Wszelkie zmiany jadłospisu i dawkowania insuliny należy bezwzględnie konsultować z lekarzem diabetologiem lub dietetykiem klinicznym.' })}
          </p>
        </div>
 <div
   style={cureStaggerDelay(80, motionEnabled).style}
   className={cn("flex items-center justify-between gap-3 flex-wrap", cureStaggerDelay(80, motionEnabled).className)}
 >
 <div className="flex items-center gap-3">
 <div className={`p-3 rounded-2xl bg-white dark:bg-slate-800 shadow-sm ${activeDietData.color.replace('bg-', 'text-')}`}>
 {activeDietData.icon}
 </div>
 <div className="flex flex-col">
 <h2 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">{t('auto.zarządzanie_dietą', { defaultValue: i18n.t('auto.zarzadzanie_dieta', { defaultValue: "Zarządzanie Dietą" }) })}</h2>
 <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{activeDietData.name}</p>
 </div>
 </div>
 <button
 onClick={() => toggleDiet(activeDietData.id)}
 className="w-full sm:w-auto px-6 py-2.5 rounded-full font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
 >
 <X size={15} />
 {t('auto.zrezygnuj_z_diety', { defaultValue: 'Zrezygnuj z diety' })}
 </button>
 </div>
 
 <div className="bg-white/95 dark:bg-slate-900/75 rounded-[2rem] p-5 sm:p-6 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.13)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] border-0 relative overflow-hidden">
 <div className={`absolute -right-12 -top-12 w-48 h-48 rounded-full opacity-[0.03] ${activeDietData.color}`} />
 
 <div className="space-y-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0 lg:items-start relative z-10">
 <div className="space-y-5 lg:col-span-6 min-w-0">
 
 <div
   style={cureStaggerDelay(140, motionEnabled).style}
   className={cn("grid grid-cols-3 gap-3", cureStaggerDelay(140, motionEnabled).className)}
 >
 <div className="bg-slate-100/80 dark:bg-slate-800/60 rounded-2xl p-4 border-0 flex flex-col items-center justify-center text-center glass-target">
 <span className="text-2xl font-black text-slate-900 dark:text-white mb-1">{daysActive}</span>
 <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">{t('auto.dni_na_diecie', { defaultValue: 'Dni na diecie' })}</span>
 </div>
 <div className="bg-slate-100/80 dark:bg-slate-800/60 rounded-2xl p-4 border-0 flex flex-col items-center justify-center text-center glass-target">
 <span className="text-2xl font-black text-slate-900 dark:text-white mb-1">{consumedCalories}</span>
 <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">{t('auto.kcal_dzis', { defaultValue: 'Kcal dziś' })}</span>
 </div>
 <button 
 onClick={() => {
 Haptics.selection();
 setTab('meal');
 }}
 className="bg-sky-50/90 dark:bg-sky-900/20 hover:bg-sky-100 dark:hover:bg-sky-900/40 active:scale-95 transition-all rounded-2xl p-4 border-0 flex flex-col items-center justify-center text-center group cursor-pointer"
 >
 <Utensils size={20} className="text-sky-500 mb-2 group-hover:scale-110 transition-transform" />
 <span className="text-[9px] font-black uppercase tracking-widest text-sky-600 dark:text-sky-400">{t('auto.talerz_i_baza', { defaultValue: 'Talerz i Baza' })}</span>
 </button>
 </div>

 <div
   style={cureStaggerDelay(200, motionEnabled).style}
   className={cureStaggerDelay(200, motionEnabled).className}
 >
 <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-white mb-2">{t('auto.twój_cel_na_dziś', { defaultValue: i18n.t('auto.twoj_cel_na_dzis', { defaultValue: "Twój cel na dziś" }) })}</h3>
 <p className="text-xs text-slate-600 dark:text-slate-400 font-medium leading-relaxed">
 {activeDietData.description}
 </p>
 </div>
 
 <div
   style={cureStaggerDelay(260, motionEnabled).style}
   className={cn("bg-slate-100/80 dark:bg-slate-800/60 rounded-2xl p-4 border-0 glass-target", cureStaggerDelay(260, motionEnabled).className)}
 >
 <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3 flex items-center gap-2">
 <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
 
 {t('auto.główne_zasady', { defaultValue: i18n.t('auto.glowne_zasady', { defaultValue: "Główne Zasady" }) })}
 </h4>
 <ul className="space-y-2">
 {activeDietData.principles.map((p, i) => (
 <li key={i} className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-start gap-2">
 <span className="text-blue-500 mt-0.5">•</span> <span>{p}</span>
 </li>
 ))}
 </ul>
 </div>
 
 <div 
 onClick={() => {
 Haptics.selection();
 setTab('chat');
 }}
 style={cureStaggerDelay(320, motionEnabled).style}
 className={cn("bg-indigo-50/90 dark:bg-indigo-900/20 rounded-2xl p-4 border-0 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/40 active:scale-[0.98] transition-all", cureStaggerDelay(320, motionEnabled).className)}
 >
 <h4 className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2 flex items-center gap-1.5">
 <Info size={12} /> {t('auto.wsparcie_gliko_ai', { defaultValue: 'Wsparcie Gliko AI' })}
 </h4>
 <p className="text-xs font-medium text-indigo-900 dark:text-indigo-200 leading-relaxed">
 
 {t('auto.asystent_ai_uwzględnia_dietę', { defaultValue: i18n.t('auto.asystent_ai_uwzglednia_di', { defaultValue: "Asystent AI uwzględnia dietę" }) })} {activeDietData.name} {t('auto.podczas_swoich_analiz_i_rekomendacj', { defaultValue: i18n.t('auto.podczas_swoich_analiz_i_r', { defaultValue: "podczas swoich analiz i rekomendacji posiłków. Otwórz czat aby zapytać o poradę!" }) })}
 </p>
 </div>
 <div
   style={cureStaggerDelay(380, motionEnabled).style}
   className={cureStaggerDelay(380, motionEnabled).className}
 >
 <HydrationWidget tdee={settings.tdee} />
 </div>

 <div
   style={cureStaggerDelay(440, motionEnabled).style}
   className={cureStaggerDelay(440, motionEnabled).className}
 >
 <DietScoreWidget activeDiet={settings.activeDiet} settings={settings} logs={logs} />
 </div>
 </div>

 <div className="space-y-5 lg:col-span-6 min-w-0">
 <div
   style={cureStaggerDelay(220, motionEnabled).style}
   className={cureStaggerDelay(220, motionEnabled).className}
 >
 <DietSpecificWidgets activeDietId={activeDietData.id} settings={settings} logs={logs} />
 </div>

 <div
   style={cureStaggerDelay(320, motionEnabled).style}
   className={cureStaggerDelay(320, motionEnabled).className}
 >
 <DietManager user={user} settings={settings} activeDietData={activeDietData} />
 </div>
 </div>
 </div>
 </div>
 </div>
 );
 }
 }

 if (selectedDiet) {
 const motionEnabled = !settings?.ecoMode;
 return (
 <div className="w-full max-w-5xl mx-auto space-y-4 p-4 pb-32">
 <div
   style={cureStaggerDelay(40, motionEnabled).style}
   className={cn("flex items-center gap-3 mb-6", cureStaggerDelay(40, motionEnabled).className)}
 >
 <button 
 onClick={() => {
 Haptics.light();
 setSelectedDiet(null);
 }} 
 className="p-2.5 bg-slate-100/90 dark:bg-slate-800/80 rounded-full shadow-xs hover:scale-105 active:scale-95 transition-all cursor-pointer"
 >
 <ArrowLeft size={20} className="text-slate-600 dark:text-slate-300" />
 </button>
 <div className="flex flex-col">
 <h2 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">{selectedDiet.name}</h2>
 <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{t('auto.katalog_diet', { defaultValue: 'Katalog Diet' })}</p>
 </div>
 </div>

 <div
   style={cureStaggerDelay(100, motionEnabled).style}
   className={cn(
     "bg-white/95 dark:bg-slate-900/75 rounded-[2rem] p-5 sm:p-6 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.13)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] border-0 relative overflow-hidden",
     cureStaggerDelay(100, motionEnabled).className
   )}
 >
 <div className={`absolute -right-12 -top-12 w-48 h-48 rounded-full opacity-[0.03] dark:opacity-[0.08] ${selectedDiet.color}`} />
 
 <div
   style={cureStaggerDelay(150, motionEnabled).style}
   className={cn("flex items-center gap-4 mb-6", cureStaggerDelay(150, motionEnabled).className)}
 >
 <div className={`p-4 rounded-2xl bg-slate-100/90 dark:bg-slate-800 shadow-sm ${selectedDiet.color.replace('bg-', 'text-')}`}>
 {selectedDiet.icon}
 </div>
 <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
 {selectedDiet.description}
 </p>
 </div>

 <div className="space-y-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0 lg:items-start">
 <div
   style={cureStaggerDelay(200, motionEnabled).style}
   className={cn("lg:col-span-6 min-w-0", cureStaggerDelay(200, motionEnabled).className)}
 >
 <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
 <div className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
 
 {t('auto.zasady', { defaultValue: 'Zasady' })}
 </h3>
 <ul className="space-y-2">
 {selectedDiet.principles.map((p, i) => (
 <li key={i} className="text-sm font-medium text-slate-700 dark:text-slate-200 flex items-start gap-2">
 <span className="text-blue-500 mt-0.5">•</span> {p}
 </li>
 ))}
 </ul>
 </div>

 <div
   style={cureStaggerDelay(260, motionEnabled).style}
   className={cn("space-y-4 lg:col-span-6 min-w-0", cureStaggerDelay(260, motionEnabled).className)}
 >
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div
   style={cureStaggerDelay(260, motionEnabled).style}
   className={cn("bg-emerald-50/90 dark:bg-emerald-950/30 rounded-2xl p-4 border-0", cureStaggerDelay(260, motionEnabled).className)}
 >
 <h3 className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 mb-2">{t('auto.zalety_dla_diabetyka', { defaultValue: 'Zalety dla Diabetyka' })}</h3>
 <ul className="space-y-1">
 {selectedDiet.pros.map((p, i) => (
 <li key={i} className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
 <span className="text-emerald-500">✓</span> {p}
 </li>
 ))}
 </ul>
 </div>

 <div
   style={cureStaggerDelay(310, motionEnabled).style}
   className={cn("bg-rose-50/90 dark:bg-rose-950/30 rounded-2xl p-4 border-0", cureStaggerDelay(310, motionEnabled).className)}
 >
 <h3 className="text-[10px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-2">{t('auto.wady_pułapki', { defaultValue: i18n.t('auto.wady_pulapki', { defaultValue: "Wady / Pułapki" }) })}</h3>
 <ul className="space-y-1">
 {selectedDiet.cons.map((p, i) => (
 <li key={i} className="text-xs font-semibold text-rose-800 dark:text-rose-300 flex items-start gap-2">
 <span className="text-rose-500">✗</span> {p}
 </li>
 ))}
 </ul>
 </div>
 </div>

 <div
   style={cureStaggerDelay(360, motionEnabled).style}
   className={cn("bg-indigo-50/90 dark:bg-indigo-950/30 rounded-2xl p-4 border-0", cureStaggerDelay(360, motionEnabled).className)}
 >
 <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2 flex items-center gap-1.5">
 <Info size={12} />
 
 {t('auto.porada_glikocontrol', { defaultValue: 'Porada GlikoControl' })}
 </h3>
 <p className="text-xs font-medium text-indigo-900 dark:text-indigo-200 leading-relaxed">
 {selectedDiet.tips}
 </p>
 </div>
 
 <div
   style={cureStaggerDelay(410, motionEnabled).style}
   className={cn("pt-1 flex justify-end", cureStaggerDelay(410, motionEnabled).className)}
 >
 <button
 onClick={() => toggleDiet(selectedDiet.id)}
 className="w-full sm:w-auto sm:px-8 py-3.5 rounded-full font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md bg-indigo-600 text-white hover:bg-indigo-500 shadow-indigo-600/20 cursor-pointer"
 >
 <>
 <Check size={16} />
 
 {t('auto.przejdź_na_tę_dietę', { defaultValue: i18n.t('auto.przejdz_na_te_diete', { defaultValue: "Przejdź na tę dietę" }) })}
 </>
 </button>
 </div>
 </div>
 </div>
 </div>
 </div>
 );
 }

 return (
 <div className="w-full max-w-6xl mx-auto space-y-5 p-4 pb-32">
 <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
 <div
   style={cureStaggerDelay(40, !settings?.ecoMode).style}
   className={cn("space-y-1 shrink-0", cureStaggerDelay(40, !settings?.ecoMode).className)}
 >
 <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase font-display">{t('auto.diety_nawyki', { defaultValue: 'Diety & Nawyki' })}</h2>
 <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{t('auto.pomysły_na_zbilansowane_żywienie', { defaultValue: i18n.t('auto.pomysly_na_zbilansowane_z', { defaultValue: "Pomysły na zbilansowane żywienie" }) })}</p>
 </div>

 <div
   style={cureStaggerDelay(110, !settings?.ecoMode).style}
   className={cn("bg-indigo-50/90 dark:bg-indigo-900/20 rounded-[2rem] p-4 sm:px-5 border border-indigo-100 dark:border-indigo-800/30 lg:max-w-xl", cureStaggerDelay(110, !settings?.ecoMode).className)}
 >
 <h3 className="text-xs font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-1">{t('auto.pamiętaj', { defaultValue: i18n.t('auto.pamietaj', { defaultValue: "Pamiętaj!" }) })}</h3>
 <p className="text-[11px] font-medium text-indigo-900 dark:text-indigo-200 leading-relaxed">
 
 {t('auto.nie_ma_jednej_idealnej_diety_dla_ka', { defaultValue: i18n.t('auto.nie_ma_jednej_idealnej_di', { defaultValue: "Nie ma jednej idealnej diety dla każdego diabetyka. Reakcja na węglowodany, tłuszcze i białko jest indywidualna. Zawsze modyfikuj dawki insuliny z głową i w porozumieniu z lekarzem prowadzącym." }) })}
 </p>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
 {DIET_TYPES.map((diet, i) => (
 <div
 key={diet.id}
 role="button"
 tabIndex={0}
 onClick={() => {
 Haptics.medium();
 setSelectedDiet(diet);
 }}
 onKeyDown={(e) => {
 if (e.key === 'Enter' || e.key === ' ') {
 e.preventDefault();
 Haptics.medium();
 setSelectedDiet(diet);
 }
 }}
 style={cureStaggerDelay(180 + i * 65, !settings?.ecoMode).style}
 className={cn(
   "w-full p-4 bg-white/95 dark:bg-slate-900/75 rounded-[1.75rem] shadow-[0_8px_20px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_22px_-10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.07)] border border-slate-200/60 dark:border-white/[0.07] flex items-center gap-4 hover:-translate-y-0.5 active:scale-[0.98] transition-all outline-none text-left cursor-pointer",
   cureStaggerDelay(180 + i * 65, !settings?.ecoMode).className
 )}
 >
 <div className={`p-3 rounded-2xl bg-slate-50 dark:bg-slate-800`}>
 {diet.icon}
 </div>
 <div className="flex-1">
 <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">{diet.name}</h3>
 <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-0.5 line-clamp-1">{diet.description}</p>
 </div>
 </div>
 ))}
 </div>
 </div>
 );
}

export default Diets;
