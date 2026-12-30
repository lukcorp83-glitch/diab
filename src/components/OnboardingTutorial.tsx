import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Activity, Database, Utensils, HeartPulse, Scan, Star, ShieldCheck, CloudSun, Sparkles, Check, Link2 } from 'lucide-react';
import i18n from "../i18n";
import { CURE_SPRING_SOFT } from "../lib/cureMotion";

const OnboardingTutorial = ({ onComplete, onGoToConnections }: { onComplete: (mode: 'pump' | 'insulin' | 'diet_only') => void; onGoToConnections?: () => void }) => {
 const [step, setStep] = useState(0);
 const [direction, setDirection] = useState(1);
 const [agreed, setAgreed] = useState(false);
 const [selectedTreatment, setSelectedTreatment] = useState<'pump' | 'insulin' | 'diet_only' | null>(null);

 const steps = [
 {
 title: i18n.t('auto.witaj_w_ekipie_glikocontro', { defaultValue: 'Witaj w ekipie GlikoControl!' }),
 description: i18n.t('auto.to_projekt_fanowski_tworzony_z', { defaultValue: "To projekt tworzony dla diabetyków — prosty dziennik z nowym Pulpitem, Strumieniem dnia i czytelnym podglądem odczytów w jednym miejscu." }),
 icon: <HeartPulse className="w-16 h-16 text-rose-500" />
 },
 {
 title: i18n.t('auto.talerz_i_kalkulacje', { defaultValue: 'Talerz i Kalkulacje' }),
 description: i18n.t('auto.zarzadzaj_posilkami_latwiej_ni', { defaultValue: "Zarządzaj posiłkami łatwiej niż kiedykolwiek. Użyj Talerza Posiłków, aby automatycznie zsumować węglowodany i zobaczyć szacowaną aktywną insulinę (IOB)." }),
 icon: <Utensils className="w-16 h-16 text-orange-500" />
 },
 {
 title: i18n.t('auto.glikosense_offline', { defaultValue: 'GlikoSense (Offline)' }),
 description: i18n.t('auto.glikosense_offline_desc', { defaultValue: "Sercem aplikacji są lokalne modele GlikoSense Ultra oraz 3.0. Analizują Twoje odczyty i wpisy bezpośrednio na telefonie, chroniąc Twoją prywatność." }),
 icon: <Activity className="w-16 h-16 text-indigo-500" />
 },
 {
 title: i18n.t('auto.sztuczna_inteligencja_ai', { defaultValue: 'Sztuczna Inteligencja (AI)' }),
 description: i18n.t('auto.ai_desc', { defaultValue: "Asystent GlikoChat pomoże Ci w codziennych notatkach. Szacuj węglowodany ze zdjęcia posiłku, etykiety lub menu restauracji, skanuj kody kreskowe, wyszukuj głosowo i generuj przejrzyste Raporty AI." }),
 icon: <Sparkles className="w-16 h-16 text-accent-500" />
 },
 {
 title: i18n.t('auto.pogoda_i_srodowisko', { defaultValue: 'Pogoda i Środowisko' }),
 description: i18n.t('auto.wplyw_pogody_na_glikemie', { defaultValue: "Temperatura, wiatr i ciśnienie potrafią wpływać na codzienne odczyty. Moduł pogodowy pobiera lokalne warunki, przypomina o ochronie zapasu insuliny przed mrozem lub upałem i ułatwia obserwację trendów." }),
 icon: <CloudSun className="w-16 h-16 text-sky-400" />
 },
 {
 title: i18n.t('auto.gliko_przyjaciel_dla_dzieciako', { defaultValue: "Gliko – Wirtualny Pupil" }),
 description: i18n.t('auto.dla_najmlodszych_i_tych_starsz', { defaultValue: "Dbaj o swoje cukry, a Twój wirtualny zwierzak będzie rósł, zdobywał poziomy i odblokowywał nowe, epickie przebrania w zakładce Osiągnięć." }),
 icon: <Star className="w-16 h-16 text-purple-500" />
 },
 {
 id: 'treatment',
 title: i18n.t('auto.wybierz_metode_leczenia', { defaultValue: 'Wybierz sposób korzystania' }),
 description: i18n.t('auto.pozwoli_nam_to_dostosowac', { defaultValue: "Pozwoli nam to dopasować widoki aplikacji oraz ukryć zbędne funkcje. Zawsze możesz to zmienić później w swoim Profilu." }),
 icon: <Activity className="w-16 h-16 text-emerald-500" />
 },
 {
 id: 'rodo',
 title: i18n.t('auto.bezpieczenstwo_i_prywatnos', { defaultValue: "Bezpieczeństwo i RODO" }),
 description: i18n.t('auto.glikocontrol_nie_jest_wyrobem', { defaultValue: "Twoje dane z dziennika są zapisywane lokalnie (na telefonie dodatkowo szyfrowane), a przesyłanie do chmury i funkcji AI działa tylko wtedy, gdy sam się zalogujesz lub z nich korzystasz — zawsze przez szyfrowane połączenie. W każdej chwili możesz trwale usunąć konto i wszystkie dane w Profilu. Pamiętaj: GlikoControl NIE JEST certyfikowanym wyrobem medycznym i ma charakter wyłącznie informacyjny." }),
 icon: <ShieldCheck className="w-16 h-16 text-emerald-500" />
 },
 {
 id: 'connections',
 title: i18n.t('onboarding.connections_title', { defaultValue: 'Połącz źródło odczytów' }),
 description: i18n.t('onboarding.connections_desc', { defaultValue: 'Możesz już teraz połączyć aplikację ze swoim źródłem danych albo zrobić to później w menu bocznym.' }),
 icon: <Link2 className="w-16 h-16 text-sky-500" />
 }
 ];

 const treatmentStepIndex = steps.findIndex((s) => s.id === 'treatment');
 const isTreatmentStep = steps[step].id === 'treatment';
 const isRodoStep = steps[step].id === 'rodo';
 const isConnectionsStep = steps[step].id === 'connections';
 const isNextDisabled = (isTreatmentStep && !selectedTreatment) || (isRodoStep && !agreed);

 const handleSkipIntro = () => {
 if (treatmentStepIndex > step) {
 setDirection(1);
 setStep(treatmentStepIndex);
 }
 };

 const handleFinish = (openConnections: boolean) => {
 if (!selectedTreatment || !agreed) return;
 onComplete(selectedTreatment);
 if (openConnections && onGoToConnections) {
 onGoToConnections();
 }
 };

 const handleNext = () => {
 if (isTreatmentStep && !selectedTreatment) return;
 if (isRodoStep && !agreed) return;
 if (isConnectionsStep) {
 handleFinish(true);
 return;
 }
 if (step < steps.length - 1) {
 setDirection(1);
 setStep(step + 1);
 }
 };

 const handlePrev = () => {
 if (step > 0) {
 setDirection(-1);
 setStep(step - 1);
 }
 };

 const variants = {
 enter: (dir: number) => ({
 x: dir > 0 ? 300 : -300,
 opacity: 0,
 scale: 0.95
 }),
 center: {
 x: 0,
 opacity: 1,
 scale: 1
 },
 exit: (dir: number) => ({
 x: dir < 0 ? 300 : -300,
 opacity: 0,
 scale: 0.95
 })
 };

 return (
 <motion.div 
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 transition={{ duration: 0.25 }}
 className="fixed inset-0 pt-safe pb-safe z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4"
 >
 <div className="w-full max-w-md relative overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-[2.2rem] shadow-2xl border-0 flex flex-col h-[620px] max-h-[90vh]">
 
 {/* Progress Bar Header */}
 <div className="relative z-10 px-6 pt-5 pb-1 flex items-center justify-between gap-3 shrink-0">
 <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 tabular-nums">
 {step + 1} / {steps.length}
 </span>
 <div className="flex-1 h-1.5 bg-slate-200/70 dark:bg-slate-800 rounded-full overflow-hidden">
 <motion.div 
 className="h-full bg-accent-500 rounded-full"
 initial={{ width: '0%' }}
 animate={{ width: `${((step + 1) / steps.length) * 100}%` }}
 transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
 />
 </div>
 {step < treatmentStepIndex ? (
 <button
 type="button"
 onClick={handleSkipIntro}
 className="text-[10px] font-black uppercase tracking-wider text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
 >
 {i18n.t('auto.pomin_wstep', { defaultValue: 'Pomiń' })}
 </button>
 ) : (
 <span className="w-10 shrink-0" />
 )}
 </div>

 <div className="flex-1 relative overflow-hidden flex flex-col justify-center">
 <AnimatePresence initial={false} custom={direction} mode="wait">
 <motion.div 
 key={step}
 custom={direction}
 variants={variants}
 initial="enter"
 animate="center"
 exit="exit"
 transition={CURE_SPRING_SOFT}
 className="absolute inset-0 overflow-y-auto custom-scrollbar flex flex-col items-center justify-start sm:justify-center p-6 sm:p-8 text-center"
 >
 <div className="mb-6 relative">
 <div className="absolute inset-0 bg-current opacity-10 blur-2xl rounded-full scale-150" />
 <div className="bg-slate-100/85 dark:bg-slate-800/75 p-5 rounded-[1.75rem] shadow-sm border-0 relative z-10">
 {steps[step].icon}
 </div>
 </div>

 <h2 className={`text-2xl font-black mb-3 tracking-tight leading-tight ${isRodoStep ? 'text-emerald-600 dark:text-emerald-400' : isConnectionsStep ? 'text-sky-600 dark:text-sky-400' : 'text-slate-800 dark:text-white'}`}>
 {steps[step].title}
 </h2>
 
 {isRodoStep ? (
 <div className="w-full bg-slate-100/85 dark:bg-slate-800/60 rounded-[1.5rem] p-4 text-left space-y-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
 <div className="flex items-start gap-2.5">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
 <span>{i18n.t('auto.rodo_bullet_1', { defaultValue: 'Dane z dziennika zapisywane są lokalnie (na telefonie dodatkowo szyfrowane). Chmura i funkcje AI działają tylko wtedy, gdy sam się zalogujesz lub z nich korzystasz.' })}</span>
 </div>
 <div className="flex items-start gap-2.5">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
 <span>{i18n.t('auto.rodo_bullet_2', { defaultValue: 'Konto i wszystkie swoje dane możesz trwale usunąć w każdej chwili w zakładce Profil.' })}</span>
 </div>
 <div className="flex items-start gap-2.5">
 <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
 <span>{i18n.t('auto.rodo_bullet_3', { defaultValue: 'GlikoControl NIE JEST wyrobem medycznym — ma charakter wyłącznie informacyjny i organizacyjny.' })}</span>
 </div>
 </div>
 ) : isConnectionsStep ? (
 <div className="w-full space-y-3">
 <p className="text-slate-500 dark:text-slate-400 text-[13.5px] font-medium leading-relaxed max-w-sm mx-auto">
 {steps[step].description}
 </p>
 <div className="w-full bg-slate-100/85 dark:bg-slate-800/60 rounded-[1.5rem] p-4 text-left space-y-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
 <div className="flex items-start gap-2.5">
 <span className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
 <span>{i18n.t('onboarding.conn_bullet_1', { defaultValue: 'Nightscout / chmura — podaj adres serwera i token odczytu, aby automatycznie pobierać nowe odczyty.' })}</span>
 </div>
 <div className="flex items-start gap-2.5">
 <span className="w-1.5 h-1.5 rounded-full bg-sky-500 mt-1.5 shrink-0" />
 <span>{i18n.t('onboarding.conn_bullet_2', { defaultValue: 'Połączenie lokalne / Parowanie — zsynchronizuj dane między telefonem a komputerem.' })}</span>
 </div>
 <div className="flex items-start gap-2.5">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
 <span>{i18n.t('onboarding.conn_bullet_3', { defaultValue: 'Ręczne wpisy — możesz też korzystać z dziennika bez podłączania żadnego serwera.' })}</span>
 </div>
 </div>
 </div>
 ) : (
 <p className="text-slate-500 dark:text-slate-400 text-[14px] font-medium leading-relaxed max-w-sm">
 {steps[step].description}
 </p>
 )}

 {steps[step].id === 'treatment' && (
 <motion.div 
 initial={{ opacity: 0, y: 10 }}
 animate={{ opacity: 1, y: 0 }}
 className="mt-6 flex flex-col gap-3 w-full max-w-[280px]"
 >
 {[
 { id: 'pump', icon: <Database size={20} />, label: i18n.t('auto.pompa_insulinowa', { defaultValue: 'Pompa Insulinowa' }) },
 { id: 'insulin', icon: <Scan size={20} />, label: i18n.t('auto.peny_wstrzykiwacze', { defaultValue: 'Peny (Wstrzykiwacze)' }) },
 { id: 'diet_only', icon: <Utensils size={20} />, label: i18n.t('auto.sama_dieta_leki', { defaultValue: 'Sama Dieta / Tabletki' }) }
 ].map(option => {
 const isSelected = selectedTreatment === option.id;
 return (
 <div
 key={option.id}
 role="button"
 tabIndex={0}
 onClick={() => setSelectedTreatment(option.id as 'pump' | 'insulin' | 'diet_only')}
 onKeyDown={(e) => {
 if (e.key === 'Enter' || e.key === ' ') {
 e.preventDefault();
 setSelectedTreatment(option.id as 'pump' | 'insulin' | 'diet_only');
 }
 }}
 aria-pressed={isSelected}
 className={cn(
 "flex items-center gap-3.5 p-4 rounded-[1.5rem] transition-all w-full text-left active:scale-[0.98] cursor-pointer select-none",
 isSelected
 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/60 shadow-sm"
 : "bg-slate-100/85 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
 )}
 >
 <div className={cn("p-2.5 rounded-2xl transition-colors shrink-0", isSelected ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-white dark:bg-slate-700/70 text-slate-500 dark:text-slate-400")}>
 {option.icon}
 </div>
 <span className="font-bold text-sm leading-tight flex-1">{option.label}</span>
 {isSelected && (
 <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
 <Check size={14} strokeWidth={3} />
 </span>
 )}
 </div>
 );
 })}
 {!selectedTreatment && (
 <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mt-1">
 {i18n.t('auto.wybierz_opcje_aby_przejsc', { defaultValue: 'Wybierz jedną opcję, aby przejść dalej.' })}
 </p>
 )}
 </motion.div>
 )}

 {isRodoStep && (
 <motion.div 
 initial={{ opacity: 0, y: 12 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ delay: 0.15 }}
 className="mt-5 p-4 bg-emerald-500/10 border-0 rounded-[1.5rem] flex items-start gap-3 text-left w-full"
 >
 <input 
 type="checkbox" 
 id="confirm-disclaimer"
 checked={agreed}
 onChange={(e) => setAgreed(e.target.checked)}
 className="mt-1 w-5 h-5 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500 bg-white dark:bg-slate-800"
 />
 <label htmlFor="confirm-disclaimer" className="text-xs font-bold text-slate-700 dark:text-slate-300 leading-relaxed cursor-pointer select-none">
 {i18n.t('auto.akceptuje_polityke_prywatn', { defaultValue: "Akceptuję politykę prywatności RODO oraz oświadczam, że zapoznałem się z zastrzeżeniem informacyjnym wykluczającym odpowiedzialność twórców aplikacji." })}
 </label>
 </motion.div>
 )}
 </motion.div>
 </AnimatePresence>
 </div>

 {/* Footer Navigation */}
 <div className="p-6 pt-0 flex gap-3 relative z-10 bg-gradient-to-t from-white via-white dark:from-slate-900 dark:via-slate-900 to-transparent">
 {isConnectionsStep ? (
 <>
 <button
 type="button"
 onClick={() => handleFinish(false)}
 className="px-5 h-14 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-sm active:scale-95 transition-all hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0 whitespace-nowrap cursor-pointer"
 >
 {i18n.t('onboarding.skip_connections', { defaultValue: 'Pomiń' })}
 </button>
 <button
 type="button"
 onClick={() => handleFinish(true)}
 className="flex-1 h-14 font-black uppercase tracking-wider text-xs rounded-full shadow-lg bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
 >
 {i18n.t('onboarding.go_to_connections', { defaultValue: 'Przejdź do Połączeń' })}
 </button>
 </>
 ) : (
 <>
 {step > 0 && (
 <button 
 onClick={handlePrev}
 className="px-5 h-14 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-sm active:scale-95 transition-all hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0 whitespace-nowrap cursor-pointer"
 >
 {i18n.t('auto.wstecz', { defaultValue: "Wstecz" })}
 </button>
 )}
 <button 
 onClick={handleNext}
 disabled={isNextDisabled}
 className={cn(
 "flex-1 h-14 font-black uppercase tracking-widest rounded-full shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2",
 isNextDisabled
 ? "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 shadow-none cursor-not-allowed active:scale-100"
 : isRodoStep
 ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20 cursor-pointer"
 : "bg-accent-600 hover:bg-accent-500 text-white shadow-accent-600/20 cursor-pointer"
 )}
 >
 {isRodoStep ? i18n.t('auto.zgadzam_sie', { defaultValue: "Zgadzam się" }) : i18n.t('auto.dalej', { defaultValue: "Dalej" })}
 </button>
 </>
 )}
 </div>

 </div>
 </motion.div>
 );
}

export default OnboardingTutorial;

function cn(...classes: (string | undefined | null | false)[]) {
 return classes.filter(Boolean).join(' ');
}
