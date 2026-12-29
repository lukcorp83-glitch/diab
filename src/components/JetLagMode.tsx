import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  Plane, ArrowRight, Clock, ShieldCheck, MapPin, 
  Loader2, Sparkles, AlertCircle, ChevronLeft, Compass, 
  Luggage, CheckCircle2 
} from 'lucide-react';
import { geminiService } from '../services/gemini';
import { cn, sanitizeHtml } from '../lib/utils';
import { cureBentoDirectional } from '../lib/cureMotion';
import { useTranslation } from "react-i18next";
import i18n from '../i18n';

interface JetLagModeProps {
  onClose?: () => void;
}

export default function JetLagMode({ onClose }: JetLagModeProps) {
  const { t } = useTranslation();
  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isValid = fromLocation.trim() !== '' && toLocation.trim() !== '' && departureTime.trim() !== '';

  const presets = [
    { from: 'Warszawa (WAW)', to: 'Nowy Jork (JFK)', time: '12:00', label: '🇵🇱 Warszawa ➔ 🇺🇸 Nowy Jork (-6h)' },
    { from: 'Warszawa (WAW)', to: 'Tokio (NRT)', time: '14:30', label: '🇵🇱 Warszawa ➔ 🇯🇵 Tokio (+7h)' },
    { from: 'Warszawa (WAW)', to: 'Londyn (LHR)', time: '09:00', label: '🇵🇱 Warszawa ➔ 🇬🇧 Londyn (-1h)' },
  ];

  const handleGenerate = async () => {
    if (!isValid) return;
    
    setIsGenerating(true);
    setError(null);
    setPlan(null);

    const prompt = `Jesteś asystentem podróży w aplikacji GlikoControl (Protokół Podróżny & Strefy Czasowe dla Diabetyków).
Użytkownik planuje podróż:
- Wylot z: "${fromLocation}"
- Cel podróży: "${toLocation}"
- Godzina wylotu (czas lokalny): "${departureTime}"

Przygotuj profesjonalny, konkretny i bezpieczny plan adaptacji diabetologicznej (edukacyjna oś czasu):
1. Określ kierunek lotu (Zachód = wydłużenie doby / Wschód = skrócenie doby) oraz szacowaną różnicę stref czasowych.
2. Przygotuj poglądową liniową oś czasu (timeline):
   - Co przygotować przed wejściem na pokład.
   - Postępowanie w trakcie lotu (posiłki samolotowe, nawadnianie, częstsza kontrola glikemii).
   - Ogólne zasady adaptacji czasu podania insuliny bazowej (zalecenia międzynarodowe ISPAD/ADA dotyczące stopniowego przesuwania pory podania lub konsultacji z lekarzem przed wylotem). BEZWZGLĘDNY ZAKAZ narzucania lub wyliczania konkretnych dawek insuliny w jednostkach!
   - Pierwsze 24 godziny po przylocie na miejsce.
3. Praktyczne złote zasady podróżnika (insulina zawsze w bagażu podręcznym, ochrona przed zamarznięciem w luku bagażowym, zapas glukozy i zaświadczenie lekarskie na lotnisku).

Zasady formatowania:
- Brak zbędnych wstępów.
- Użyj estetycznego formatowania HTML (nagłówki <h3>, listy <ul><li>, pogrubienia <b>, pigułki statusu).
- Odpowiedź w języku polskim.`;

    try {
      const response = await geminiService.generateContent(prompt);
      const cleaned = response.replace(/^```html/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
      setPlan(cleaned);
    } catch (err) {
      console.error(err);
      setError(t('auto.wystapil_blad_podczas_generowa', { defaultValue: 'Wystąpił błąd podczas generowania planu podróży. Sprawdź połączenie z internetem lub klucz API.' }));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col text-slate-900 dark:text-slate-100 pb-24 max-w-3xl mx-auto w-full space-y-5">
      {/* Header */}
      <div
        style={cureBentoDirectional('scale', 0).style}
        className={cn(
          "p-5 sm:p-6 bg-white/95 dark:bg-slate-900/75 rounded-[2rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)]",
          cureBentoDirectional('scale', 0).className
        )}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                title={t('auto.jetlag_back', { defaultValue: 'Wróć' })}
              >
                <ChevronLeft size={18} />
              </button>
            )}
            <div className="w-10 h-10 rounded-2xl bg-accent-500/10 flex items-center justify-center text-accent-600 dark:text-accent-400 shrink-0">
              <Plane size={20} />
            </div>
            <div className="text-left">
              <h1 className="text-base sm:text-lg font-black tracking-tight">{t('auto.jet_lag_mode', { defaultValue: 'Asystent Podróży (Jet-Lag)' })}</h1>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                {t('auto.asystent_podróży_i_zmiany_stref_cza', { defaultValue: 'Planowanie dawek insuliny i zmiany stref czasowych' })}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full space-y-5">
        {/* Intro Card */}
        <div
          style={cureBentoDirectional('left', 90).style}
          className={cn(
            "bg-white/95 dark:bg-slate-900/75 p-5 sm:p-6 rounded-[2rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)] text-left",
            cureBentoDirectional('left', 90).className
          )}
        >
          <div className="flex items-start gap-4">
            <div className="mt-1 p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h3 className="font-black text-base mb-1">{t('auto.bezpieczna_zmiana_strefy_czasowej', { defaultValue: 'Bezpieczna zmiana strefy czasowej' })}</h3>
              <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed mb-3 font-medium">
                {t('auto.dla_diabetyka_lot_na_inny_kontynent', { defaultValue: 'Lot na inny kontynent wiąże się ze skróceniem lub wydłużeniem doby. Asystent AI wygeneruje spersonalizowany harmonogram przesunięcia dawek insuliny bazowej i posiłkowej.' })}
              </p>
              <div className="bg-amber-50/90 dark:bg-amber-500/15 border-0 rounded-xl p-3 flex items-center gap-2.5 text-amber-800 dark:text-amber-300 text-[11px] font-medium">
                <AlertCircle className="shrink-0 text-amber-600" size={15} />
                <p>{t('auto.narzędzie_służy_wyłącznie_do_celów_', { defaultValue: 'Narzędzie planistyczne wspomagające organizację podróży. W podróży zawsze mierz cukier częściej!' })}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Presets */}
        <div
          style={cureBentoDirectional('right', 160).style}
          className={cn("space-y-2 text-left", cureBentoDirectional('right', 160).className)}
        >
          <label className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 ml-1">
            <Compass size={14} className="text-accent-500" />
            {t('auto.jetlag_presets', { defaultValue: 'Szybkie szablony tras:' })}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {presets.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setFromLocation(p.from);
                  setToLocation(p.to);
                  setDepartureTime(p.time);
                }}
                className="p-3 bg-white/95 dark:bg-slate-900/75 border-0 shadow-xs hover:shadow-md rounded-2xl text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-all text-left flex items-center justify-between active:scale-[0.98] cursor-pointer"
              >
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Input Form */}
        <div
          style={cureBentoDirectional('scale', 230).style}
          className={cn(
            "bg-white/95 dark:bg-slate-900/75 p-5 sm:p-7 rounded-[2rem] border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)] text-left space-y-4",
            cureBentoDirectional('scale', 230).className
          )}
        >
          <h2 className="font-black text-sm uppercase tracking-wide flex items-center gap-2 text-accent-600 dark:text-accent-400">
            <MapPin size={16} />
            {t('auto.szczegóły_lotu', { defaultValue: 'Szczegóły Twojej podróży' })}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 ml-1">
                {t('auto.wylot_z_skąd', { defaultValue: 'Miejsce wylotu (Skąd)' })}
              </label>
              <input
                type="text"
                value={fromLocation}
                onChange={(e) => setFromLocation(e.target.value)}
                placeholder={t('auto.jetlag_from_ph', { defaultValue: 'np. Warszawa (WAW)' })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 ml-1">
                {t('auto.przylot_do_dokąd', { defaultValue: 'Miejsce docelowe (Dokąd)' })}
              </label>
              <input
                type="text"
                value={toLocation}
                onChange={(e) => setToLocation(e.target.value)}
                placeholder={t('auto.jetlag_to_ph', { defaultValue: 'np. Nowy Jork (JFK)' })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pt-1">
              <div className="space-y-1.5 sm:w-56">
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 ml-1">
                {t('auto.godzina_wylotu_czasu_lokalnego', { defaultValue: 'Godzina wylotu (czasu lokalnego)' })}
              </label>
              <input
                type="time"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-full px-4 py-2.5 text-xs font-black focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              />
              </div>

              <button
                onClick={handleGenerate}
                disabled={isGenerating || !isValid}
                className={cn(
                  "w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-full font-black text-xs uppercase tracking-wider transition-all shrink-0",
                  isGenerating || !isValid
                    ? "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                    : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 active:scale-95 cursor-pointer"
                )}
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>{t('auto.jetlag_generating', { defaultValue: 'Opracowywanie planu...' })}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>{t('auto.opracuj_plan_rozpiski', { defaultValue: 'Opracuj Plan Podróży AI' })}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="p-4 bg-rose-50/90 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400 rounded-2xl border-0 text-xs flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Result Plan */}
        {plan && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white/95 dark:bg-slate-900/85 p-4 sm:p-6 rounded-[1.75rem] sm:rounded-[2.25rem] border-0 shadow-xl text-left space-y-4 animate-in fade-in"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black flex items-center gap-2.5 text-indigo-600 dark:text-indigo-400 uppercase tracking-tight">
                <Clock size={18} />
                <span>{t('auto.oś_czasu_adaptacji', { defaultValue: 'Harmonogram Adaptacji Dawek' })}</span>
              </h3>
              <span className="text-[9px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle2 size={11} />
                {t('auto.jetlag_ready', { defaultValue: 'Plan Gotowy' })}
              </span>
            </div>

            <div
              className="prose prose-slate dark:prose-invert prose-indigo max-w-none text-xs font-medium leading-relaxed
              [&>h3]:text-sm [&>h3]:font-black [&>h3]:text-slate-800 dark:[&>h3]:text-slate-100 [&>h3]:mt-4 [&>h3]:mb-2
              [&>ul]:space-y-2 [&>ul>li]:bg-slate-50 dark:[&>ul>li]:bg-slate-950/80 [&>ul>li]:p-3 [&>ul>li]:rounded-xl 
              [&>ul>li]:border [&>ul>li]:border-slate-200 dark:[&>ul>li]:border-slate-800 [&>ul>li]:text-slate-700 dark:[&>ul>li]:text-slate-300"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(plan) }}
            />

            {/* Medical Disclaimer Banner */}
            <div className="p-3.5 rounded-2xl bg-amber-500/15 border-0 text-amber-800 dark:text-amber-300 text-[10px] leading-relaxed flex items-start gap-2.5">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-500" />
              <div>
                <strong>{t('auto.jetlag_disclaimer_title', { defaultValue: 'Klauzula Informacyjno-Edukacyjna:' })}</strong> {t('auto.jetlag_disclaimer_body', { defaultValue: 'Wygenerowany harmonogram ma charakter wyłącznie orientacyjny i edukacyjny. Zmiany stref czasowych wpływają na metabolizm każdego użytkownika w odmienny sposób. Wszelkie zmiany planu należy skonsultować z lekarzem przed wylotem.' })}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
