import i18n from '../i18n';
import { useLogsStore } from "../stores/useLogsStore";
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Loader2, Sparkles, Thermometer, Clock, Syringe, Search, Activity } from 'lucide-react';
import { geminiService } from '../services/gemini';
import { cn, sanitizeHtml } from '../lib/utils';
import { cureBentoDirectional } from '../lib/cureMotion';
import { LogEntry } from '../types';
import { useTranslation } from "react-i18next";

interface InsulinDetectiveProps {
 onClose?: () => void;
}

export default function InsulinDetective({ onClose }: InsulinDetectiveProps) {
 const logs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const [openDate, setOpenDate] = useState('');
 const [temperature, setTemperature] = useState('');
 const [correctionDoses, setCorrectionDoses] = useState('');
 const [currentBg, setCurrentBg] = useState('');
 
 const [isAnalyzing, setIsAnalyzing] = useState(false);
 const [result, setResult] = useState<string | null>(null);
 const [error, setError] = useState<string | null>(null);

 const isValid = openDate.trim() !== '' && temperature.trim() !== '' && correctionDoses.trim() !== '' && currentBg.trim() !== '';

 const handleAnalyze = async () => {
 if (!isValid) return;
 
 setIsAnalyzing(true);
 setError(null);
 setResult(null);

  const prompt = i18n.t('auto.jestes_systemem_inteligen', { defaultValue: "Jesteś asystentem technicznym w aplikacji GlikoControl (Analiza Sprzętu i Insuliny). Użytkownik to diabetyk, u którego glikemia utrzymuje się na wysokim poziomie mimo wcześniejszych bolusów.\nPodaje fakty:\n- Kiedy otwarto fiolkę / pen / założono wkłucie: {{var0}}\n- Czy insulina była narażona na temperaturę powyżej 30°C: {{var1}}\n- Ile prób korekty już zarejestrowano: {{var2}}\n- Aktualny poziom cukru: {{var3}} mg/dl\n\nDokonaj analizy potencjalnych przyczyn technicznych i sprzętowych (np. ekspozycja na ciepło i utrata aktywności biologicznej insuliny, zagięta kaniula wkłucia, pęcherzyk powietrza w drenie pompy, podanie w zrosty tłuszczowe).\nZasady:\n- Krótki, czytelny komunikat techniczny ujęty w HTML (użyj np. <h2> z klasami tailwind, <p>, <strong>, etc.)\n- Skup się na weryfikacji sprzętu i fiolki, a NIE na diagnozie medycznej.\n- Bezwzględny zakaz sugerowania lub wyliczania jakichkolwiek dawek leku!\n- Przypomnij o procedurze bezpieczeństwa: w razie wątpliwości zmiana wkłucia/fiolki, kontrola ciał ketonowych w moczu/krwi i kontakt z lekarzem prowadzącym.\n- Zwracaj sam kod HTML. Odpowiadaj po polsku.", var0: openDate, var1: temperature, var2: correctionDoses, var3: currentBg });

 try {
 const response = await geminiService.generateContent(prompt);
 const cleaned = response.replace(/^```html/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
 setResult(cleaned);
 } catch (err) {
 console.error(err);
 setError(i18n.t('auto.wystapil_blad_podczas_komunika', { defaultValue: i18n.t('auto.wystapil_blad_podczas_kom', { defaultValue: "Wystąpił błąd podczas komunikacji z modelem AI." }) }));
 } finally {
 setIsAnalyzing(false);
 }
 };

 return (
 <div className="flex flex-col text-slate-900 dark:text-slate-100 space-y-5 pb-24 max-w-3xl mx-auto w-full">
 {/* Header */}
 <div
   style={cureBentoDirectional('scale', 0).style}
   className={cn(
     "bg-white/95 dark:bg-slate-900/75 p-5 sm:p-6 rounded-[2rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)] flex items-center justify-between",
     cureBentoDirectional('scale', 0).className
   )}
 >
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-2xl bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
 <Search size={20} />
 </div>
 <div>
 <h1 className="text-base sm:text-lg font-black tracking-tight">{t('auto.insulina_nie_działa', { defaultValue: i18n.t('auto.insulina_nie_dziala', { defaultValue: "Insulina Nie Działa?" }) })}</h1>
 <p className="text-xs text-slate-500 dark:text-slate-400">{t('auto.detektyw_skuteczności_insuliny', { defaultValue: i18n.t('auto.detektyw_skutecznosci_ins', { defaultValue: "Detektyw skuteczności insuliny" }) })}</p>
 </div>
 </div>
 {onClose && (
 <button 
 onClick={onClose}
 className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-white transition-all cursor-pointer"
 >
 <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
 </button>
 )}
 </div>

 {/* Intro */}
 <div
   style={cureBentoDirectional('left', 90).style}
   className={cn(
     "bg-white/95 dark:bg-slate-900/75 p-5 sm:p-6 rounded-[2rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)]",
     cureBentoDirectional('left', 90).className
   )}
 >
 <div className="flex items-start gap-3.5">
 <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 shrink-0 mt-0.5">
 <AlertTriangle size={18} />
 </div>
 <div>
 <h3 className="font-bold text-sm sm:text-base mb-1.5">{t('auto.podejrzewasz_zepsutą_insulinę_lub_p', { defaultValue: i18n.t('auto.podejrzewasz_zepsuta_insu', { defaultValue: "Podejrzewasz zepsutą insulinę lub problem z wkłuciem?" }) })}</h3>
 <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-relaxed">
 
 {t('auto.insulina_to_białko_w_słońcu_czy_w_u', { defaultValue: i18n.t('auto.insulina_to_bialko_w_slon', { defaultValue: "Insulina to białko - w słońcu czy w upale szybko traci właściwości. Z kolei przy pompie insulinowej problemem może być niedrożne lub zagięte wkłucie. Jeśli podajesz kolejne dawki, a cukier stoi w miejscu - pozwól asystentowi przeanalizować ryzyko leku / wkłucia." }) })}
 </p>
 </div>
 </div>
 </div>

 {/* Input Form */}
 <div
   style={cureBentoDirectional('right', 170).style}
   className={cn(
     "bg-white/95 dark:bg-slate-900/75 p-5 sm:p-6 rounded-[2rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)]",
     cureBentoDirectional('right', 170).className
   )}
 >
 <h2 className="font-semibold text-lg flex items-center gap-2 mb-6">
 <Activity size={18} className="text-rose-500" />
 
 {t('auto.podaj_szczegóły_sytuacji', { defaultValue: i18n.t('auto.podaj_szczegoly_sytuacji', { defaultValue: "Podaj szczegóły sytuacji" }) })}
 </h2>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
 <div className="space-y-2">
 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-1.5">
 <Clock size={12} /> {t('auto.fiolka_pen_wkłucie_od_kiedy', { defaultValue: i18n.t('auto.fiolka_pen_wklucie_od_kie', { defaultValue: "Fiolka / pen / wkłucie od kiedy?" }) })}
 </label>
 <input
 type="text"
 value={openDate}
 onChange={(e) => setOpenDate(e.target.value)}
 placeholder={t('auto.np_3_dni_temu_wkłucie_wczoraj_pen', { defaultValue: i18n.t('auto.np_3_dni_temu_wklucie_wcz', { defaultValue: "np. 3 dni temu wkłucie, wczoraj pen" }) })}
 className="w-full bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/[0.06] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
 />
 </div>
 
 <div className="space-y-2">
 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-1.5">
 <Thermometer size={12} /> {t('auto.przegrzana_insulina_30_c', { defaultValue: 'Przegrzana insulina (≥30°C)?' })}
 </label>
 <input
 type="text"
 value={temperature}
 onChange={(e) => setTemperature(e.target.value)}
 placeholder={t('auto.np_auto_w_słońcu_basen_w_kieszeni', { defaultValue: i18n.t('auto.np_auto_w_sloncu_basen_w', { defaultValue: "np. auto w słońcu, basen, w kieszeni" }) })}
 className="w-full bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/[0.06] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
 />
 </div>

 <div className="space-y-2">
 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-1.5">
 <Syringe size={12} /> {t('auto.ile_dawek_korekcyjnych_podano', { defaultValue: 'Ile dawek korekcyjnych podano?' })}
 </label>
 <input
 type="text"
 value={correctionDoses}
 onChange={(e) => setCorrectionDoses(e.target.value)}
 placeholder={t('auto.np_2_dawki_po_4j_co_2h', { defaultValue: 'np. 2 dawki po 4j co 2h' })}
 className="w-full bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/[0.06] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
 />
 </div>

 <div className="space-y-2">
 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-1.5">
 <Activity size={12} /> {t('auto.aktualny_poziom_cukru_mg_dl', { defaultValue: 'Aktualny poziom cukru (mg/dl)' })}
 </label>
 <input
 type="number"
 value={currentBg}
 onChange={(e) => setCurrentBg(e.target.value)}
 placeholder={t('auto.np_280', { defaultValue: 'np. 280' })}
 className="w-full bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/[0.06] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
 />
 </div>
 </div>
 
 <div className="mt-8 flex justify-end">
 <button
 onClick={handleAnalyze}
 disabled={isAnalyzing || !isValid}
 className={cn(
 "flex items-center gap-2 px-8 py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all",
 isAnalyzing || !isValid
 ? "bg-slate-200 dark:bg-slate-800 text-slate-400"
 : "bg-rose-600 hover:bg-rose-700 text-white shadow-xl shadow-rose-600/20 active:scale-95"
 )}
 >
 {isAnalyzing ? (
 <>
 <Loader2 size={16} className="animate-spin" />
 
 {t('auto.analizuję', { defaultValue: i18n.t('auto.analizuje', { defaultValue: "Analizuję..." }) })}
 </>
 ) : (
 <>
 <Sparkles size={16} />
 
 {t('auto.diagnozuj_problem', { defaultValue: 'Sprawdź przyczynę' })}
 </>
 )}
 </button>
 </div>
 </div>

 {/* Error */}
 <AnimatePresence>
 {error && (
 <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="p-4 bg-rose-50/90 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400 rounded-2xl border-0 text-sm flex gap-2">
 <AlertTriangle size={18} />
 {error}
 </motion.div>
 )}
 </AnimatePresence>

 {/* Result Plan */}
 <AnimatePresence>
 {result && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -20 }}
 className="bg-rose-50/90 dark:bg-rose-950/25 p-8 rounded-3xl border-0 shadow-xl"
 >
 <div
 className="prose prose-slate dark:prose-invert prose-rose max-w-none 
 [&>h2]:text-2xl [&>h2]:font-black [&>h2]:text-rose-600 dark:[&>h2]:text-rose-400 [&>h2]:mb-4
 [&>p]:text-slate-700 dark:[&>p]:text-slate-300 [&>p]:leading-relaxed [&>strong]:text-slate-900 dark:[&>strong]:text-white
 [&>ul]:space-y-2 [&>ul>li]:bg-white/50 dark:[&>ul>li]:bg-[#0f0f0f]/50 [&>ul>li]:p-4 [&>ul>li]:rounded-2xl 
 [&>ul>li]:border [&>ul>li]:border-rose-100 dark:[&>ul>li]:border-rose-900/30"
 dangerouslySetInnerHTML={{ __html: sanitizeHtml(result) }}
 />
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 );
}

