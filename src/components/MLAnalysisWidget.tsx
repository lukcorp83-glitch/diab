import { PredictionAccuracyTracker, AccuracyStats } from '../lib/predictionAccuracyTracker';
﻿import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLogsStore } from "../stores/useLogsStore";
import { motion, AnimatePresence } from 'motion/react';
import { Brain, Activity, AlertTriangle, TrendingUp, TrendingDown, Target, Loader2, RefreshCw, Zap, Sparkles, CalendarDays, Syringe, Cloud, CloudUpload, CloudDownload, Info, ShieldAlert, CheckSquare, Square, Trash2, Bot, ChevronDown, ChevronUp, Dna, Fingerprint } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import { LogEntry, UserSettings } from '../types';
import { MLAnalyzer } from '../services/mlSugarAnalyzer';
import { detectIsfChanges, AutoTunerResult } from '../services/isfAutoTuner';
import { cn, getEffectiveUid, pluralize } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import GlikoSenseIcon from './GlikoSenseIcon';
import { db, auth } from '../lib/firebase';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import { PixelAlertDialog } from './common/PixelAlertDialog';

const EngineBadgeIcon: React.FC<{ mode: string; size?: number; active?: boolean }> = ({
  mode,
  size = 18,
  active = true,
}) => {
  const isUltra = mode === 'v5_ultra';
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full shrink-0 transition-colors',
        size >= 18 ? 'w-9 h-9' : 'w-8 h-8',
        isUltra
          ? active
            ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400 ring-1 ring-accent-500/25'
            : 'bg-slate-200/70 dark:bg-slate-700/60 text-slate-500 dark:text-slate-300'
          : active
            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 ring-1 ring-sky-500/25'
            : 'bg-slate-200/70 dark:bg-slate-700/60 text-slate-500 dark:text-slate-300'
      )}
    >
      {isUltra ? (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2.75 20 7.5v9L12 21.25 4 16.5v-9L12 2.75Z" />
          <path d="M7.5 12h2l1.6-3.2 2.1 6.4 1.5-3.2h1.8" />
          <circle cx="12" cy="2.75" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="20" cy="16.5" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="4" cy="16.5" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      ) : (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.5" strokeDasharray="3.5 3" />
          <path d="M5.5 12c2-4 4-4 6.5 0s4.5 4 6.5 0" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      )}
    </span>
  );
};
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

interface MLAnalysisWidgetProps {
 settings?: UserSettings;
 user?: any;
 setTab?: (tab: string) => void;
}

enum OperationType {
 CREATE = 'create',
 UPDATE = 'update',
 DELETE = 'delete',
 LIST = 'list',
 GET = 'get',
 WRITE = 'write',
}

export default function MLAnalysisWidget({ settings, user, setTab }: MLAnalysisWidgetProps) {
 const logs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const glassmorphismEnabled = settings?.glassmorphismEnabled || false;
  const [engineMode, setEngineMode] = useState(() => {
    if (typeof window === 'undefined') return 'v5_ultra';
    const saved = localStorage.getItem('glikosense_engine_mode');
    if (!saved || saved === 'v4_tcn') {
      try { localStorage.setItem('glikosense_engine_mode', 'v5_ultra'); } catch {}
      return 'v5_ultra';
    }
    return saved;
  });
  const [autoTuningEnabled, setAutoTuningEnabled] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('glikosense_autotuning') === 'true' : false);
  const [autoTunerResult, setAutoTunerResult] = useState<AutoTunerResult | null>(null);
  const glikoName = engineMode === 'v5_ultra' ? 'GlikoSense Ultra' : 'GlikoSense 3.0';
  const [showEngineMenu, setShowEngineMenu] = useState(false);
 const [isAnalyzing, setIsAnalyzing] = useState(false);
 const [error, setError] = useState<string | null>(null);
 const [mlResult, setMlResult] = useState<{
 predictedNextHour: number,
 predictedNext2Hours: number,
 riskOfHypo: boolean,
 insights: string[],
 accuracy: number,
 datasetSize?: number,
 predictionCurve?: { timestamp: number, offsetMs: number, value: number, confidenceMin?: number, confidenceMax?: number }[],
  predictedPeak?: { value: number, timestamp: number },
  predictedTrough?: { value: number, timestamp: number },
  stackingAlert?: { isStacking: boolean, timeAgoMin?: number } | null,
 metrics?: { iob: number, cob: number, carbSensitivity: number, insulinSensitivity: number, gmiPercentage: number, avgBias: number },
 analyzedPeriod?: string
 } | null>(() => {
 // Inicjalizacja z cache, aby uniknąć migania loaderem
 const cached = localStorage.getItem('glikosense_last_result_v2');
 if (cached) {
 try {
 return JSON.parse(cached);
 } catch (e) {
 return null;
 }
 }
 return null;
 });

 // Backup-related state variables
 const realAccuracyStats: AccuracyStats = useMemo(() => {
    return PredictionAccuracyTracker.evaluateHistoryWithLogs(logs);
 }, [logs, mlResult]);

 const [backupInfo, setBackupInfo] = useState<{ timestamp: number; datasetSize?: number } | null>(null);
 const [loadingBackup, setLoadingBackup] = useState(false);
 const [hasBackupConsent, setHasBackupConsent] = useState(() => {
 return localStorage.getItem('glikosense_backup_consent') === 'true';
 });
  const [showBackupPanel, setShowBackupPanel] = useState(false);
  const [isBackupActionRunning, setIsBackupActionRunning] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; description: string; variant?: 'primary' | 'danger' | 'warning'; onConfirm: () => void | Promise<void> } | null>(null);
  const [isInsightsExpanded, setIsInsightsExpanded] = useState(false);
  const [isPatternsExpanded, setIsPatternsExpanded] = useState(false);

  const latestBgValue = useMemo(() => {
    const glucoseLogs = logs.filter(l => l.type === 'glucose' || l.bg);
    if (glucoseLogs.length === 0) return 0;
    const first = glucoseLogs[0];
    return Number(first.value || first.bg || 0);
  }, [logs]);

  const sanitizedInsights = useMemo(() => {
    const raw = mlResult?.insights || [];
    if (raw.length === 0) return [];
    const unique = Array.from(new Set(raw));
    const isHigh = latestBgValue > 160;
    const isLow = latestBgValue > 0 && latestBgValue < 75;

    return unique.filter(ins => {
      const lower = ins.toLowerCase();
      if (isHigh) {
        if (
          lower.includes('hipo') || 
          lower.includes('soku') || 
          lower.includes('łyk') || 
          lower.includes('zlecieć') || 
          lower.includes('zapikował') || 
          lower.includes('wylatujesz na dół') || 
          lower.includes('niski poziom') ||
          lower.includes('trzyma się niżej') ||
          lower.includes('trzyma sie nizej') ||
          lower.includes('ukryty wysiłek') ||
          lower.includes('ukryty wysilek')
        ) {
          return false;
        }
      }
      if (isLow) {
        if (lower.includes('teren wysokich') || lower.includes('hiperglikemi') || lower.includes('utknął wysoko') || lower.includes('homeostaz') || lower.includes('drzwiami') || lower.includes('równowagi')) {
          return false;
        }
      }
      return true;
    });
  }, [mlResult?.insights, latestBgValue]);

  const activePatterns = useMemo(() => {
    let localRules: any = {};
    try {
      localRules = JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}');
    } catch {}
    const rules = { ...localRules, ...((mlResult as any)?.discoveredRules || {}) };
    const patternMeta: Record<string, { lastSeenAt?: number; count?: number }> = rules.patternMeta || {};
    const PATTERN_TTL_MS = 14 * 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const isPatternFresh = (key: string) => {
      const lastSeenAt = patternMeta[key]?.lastSeenAt;
      if (!lastSeenAt) return true;
      return nowMs - lastSeenAt <= PATTERN_TTL_MS;
    };
    const patterns: { id: string; title: string; desc: string; icon: string; tag: string; lastSeenAt?: number; count?: number }[] = [];

    if (rules.dawnPhenomenonEnabled && isPatternFresh('dawn')) {
      patterns.push({
        id: 'dawn',
        title: t('auto.wzorzec_brzask_tytul', { defaultValue: 'Wzrost Poranny' }),
        desc: t('auto.wzorzec_brzask_opis', { defaultValue: 'Wykryto regularny wzrost odczytów we wczesnych godzinach porannych przed posiłkiem.' }),
        icon: '🌅',
        tag: t('auto.tag_poranny', { defaultValue: 'Poranny' }),
        ...patternMeta.dawn
      });
    }

    if (rules.somogyiEnabled && isPatternFresh('somogyi')) {
      patterns.push({
        id: 'somogyi',
        title: t('auto.wzorzec_somogyi_tytul', { defaultValue: 'Wzrost Reakcyjny' }),
        desc: t('auto.wzorzec_somogyi_opis', { defaultValue: 'Wykryto podwyższone odczyty występujące po wcześniejszym spadku glikemii.' }),
        icon: '🔄',
        tag: t('auto.tag_reakcyjny', { defaultValue: 'Reakcyjny' }),
        ...patternMeta.somogyi
      });
    }

    if (rules.pizzaEffectMultiplier && rules.pizzaEffectMultiplier > 1.0 && isPatternFresh('pizza')) {
      patterns.push({
        id: 'pizza',
        title: t('auto.wzorzec_pizza_tytul', { defaultValue: 'Opóźnione Wchłanianie (FPU)' }),
        desc: t('auto.wzorzec_pizza_opis', { defaultValue: 'Wykryto opóźniony szczyt odczytów po 3-5 godzinach od posiłków bogatych w tłuszcze i białka.' }),
        icon: '🍕',
        tag: t('auto.tag_trawienny', { defaultValue: 'Trawienny' }),
        ...patternMeta.pizza
      });
    }

    if (rules.weekendInertiaEnabled && isPatternFresh('weekend')) {
      patterns.push({
        id: 'weekend',
        title: t('auto.wzorzec_weekend_tytul', { defaultValue: 'Rytm Weekendowy' }),
        desc: t('auto.wzorzec_weekend_opis', { defaultValue: 'Wykryto zmianę profilu odczytów i zapotrzebowania w dni wolne od pracy.' }),
        icon: '🏖️',
        tag: t('auto.tag_rytm_dobowy', { defaultValue: 'Rytm dobowy' }),
        ...patternMeta.weekend
      });
    }

    if (rules.delayedExerciseEnabled && isPatternFresh('exercise')) {
      patterns.push({
        id: 'exercise',
        title: t('auto.wzorzec_sport_tytul', { defaultValue: 'Wpływ Aktywności Fizycznej' }),
        desc: t('auto.wzorzec_sport_opis', { defaultValue: 'Zauważono tendencję do niższych odczytów w godzinach nocnych po zarejestrowanym treningu.' }),
        icon: '🏃',
        tag: t('auto.tag_aktywnosc', { defaultValue: 'Aktywność' }),
        ...patternMeta.exercise
      });
    }

    if (rules.stressSensitivityEnabled && isPatternFresh('stress')) {
      patterns.push({
        id: 'stress',
        title: t('auto.wzorzec_stres_tytul', { defaultValue: 'Wahania w Dni Robocze' }),
        desc: t('auto.wzorzec_stres_opis', { defaultValue: 'Wykryto regularne wahania porannej glikemii w dni robocze związane z harmonogramem dnia.' }),
        icon: '⚡',
        tag: t('auto.tag_dni_robocze', { defaultValue: 'Dni robocze' }),
        ...patternMeta.stress
      });
    }

    if (rules.insulinResistanceMultiplier && (rules.insulinResistanceMultiplier > 1.05 || rules.insulinResistanceMultiplier < 0.95)) {
      const isResistant = rules.insulinResistanceMultiplier > 1.05;
      patterns.push({
        id: 'resistance',
        title: isResistant ? t('auto.wzorzec_opornosc_tytul', { defaultValue: 'Wyższe Zapotrzebowanie' }) : t('auto.wzorzec_wrazliwosc_tytul', { defaultValue: 'Niższe Zapotrzebowanie' }),
        desc: t('auto.wzorzec_mnoznik_opis', { mult: Math.round(rules.insulinResistanceMultiplier * 100), defaultValue: `Obliczony mnożnik zapotrzebowania: ${Math.round(rules.insulinResistanceMultiplier * 100)}% normy.` }),
        icon: isResistant ? '💪' : '📉',
        tag: t('auto.tag_statystyczny', { defaultValue: 'Statystyczny' })
      });
    }

    return patterns;
  }, [mlResult, t]);

 function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
 const errInfo = {
 error: error instanceof Error ? error.message : String(error),
 authInfo: {
 userId: auth.currentUser?.uid,
 email: auth.currentUser?.email,
 emailVerified: auth.currentUser?.emailVerified,
 },
 operationType,
 path
 };
 console.error('Firestore Error: ', JSON.stringify(errInfo));
 throw new Error(JSON.stringify(errInfo));
 }

 // Fetch backup info from Cloud Firestore
 useEffect(() => {
 if (!user || user.isAnonymous) {
 setBackupInfo(null);
 return;
 }

 const fetchBackupStatus = async () => {
 setLoadingBackup(true);
 try {
 const docRef = doc(db, 'users', getEffectiveUid(user), 'neural_model', 'backup');
 const docSnap = await getDoc(docRef);
 if (docSnap.exists()) {
 const data = docSnap.data();
 setBackupInfo({
 timestamp: data.timestamp,
 datasetSize: data.datasetSize
 });
 } else {
 setBackupInfo(null);
 }
 } catch (err) {
 console.warn("Failed to fetch backup status", err);
 } finally {
 setLoadingBackup(false);
 }
 };

 fetchBackupStatus();
 }, [user]);

 const handleBackupConsentChange = (checked: boolean) => {
 setHasBackupConsent(checked);
 localStorage.setItem('glikosense_backup_consent', checked ? 'true' : 'false');
 if (checked) {
 toast.success(i18n.t('', { glikoName, defaultValue: i18n.t('auto.zgoda_udzielona_mozesz_te', { glikoName, defaultValue: "Zgoda udzielona. Możesz teraz zarządzać kopią zapasową." }) }));
 }
 };

 const handleBackupToCloud = async () => {
 if (!user || user.isAnonymous) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.unknown_key', { glikoName, defaultValue: "Zaloguj się na pełne konto (E-mail lub Google), aby korzystać z kopii zapasowej." }) }));
 return;
 }
 if (!hasBackupConsent) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.musisz_najpierw_zaakcepto', { glikoName, defaultValue: "Musisz najpierw zaakceptować informację o zgodzie." }) }));
 return;
 }

 setIsBackupActionRunning(true);
 const toastId = toast.loading(`Archiwizowanie modelu ${glikoName} w chmurze...`);
 const docPath = `/users/${getEffectiveUid(user)}/neural_model/backup`;
 try {
 const modelData = await MLAnalyzer.exportCurrentModel();
 if (!modelData) {
 toast.dismiss(toastId);
 toast.error("Nie znaleziono wyuczonego lokalnego modelu. Przeanalizuj panel najpierw!");
 setIsBackupActionRunning(false);
 return;
 }

 const docRef = doc(db, 'users', getEffectiveUid(user), 'neural_model', 'backup');
 await setDoc(docRef, {
 ...modelData,
 datasetSize: mlResult?.datasetSize || 0
 });

 setBackupInfo({
 timestamp: modelData.timestamp,
 datasetSize: mlResult?.datasetSize || 0
 });

 toast.success(i18n.t('auto.kopia_zapasowa_modelu_glikosen', { glikoName, defaultValue: i18n.t('auto.kopia_zapasowa_modelu_gli', { glikoName, defaultValue: `Kopia zapasowa modelu ${glikoName} została zapisana pomyślnie!` }) }), { id: toastId });
 } catch (err) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_podczas_eksportowani', { glikoName, defaultValue: "Błąd podczas eksportowania lub zapisu kopii zapasowej." }) }), { id: toastId });
 handleFirestoreError(err, OperationType.WRITE, docPath);
 } finally {
 setIsBackupActionRunning(false);
 }
 };

 const handleRestoreFromCloud = async () => {
 if (!user || user.isAnonymous) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.zaloguj_sie_na_pelne_konto_e_m', { glikoName, defaultValue: "Zaloguj się na pełne konto (E-mail lub Google), aby pobrać kopię zapasową." }) }));
 return;
 }
 if (!hasBackupConsent) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.udziel_najpierw_zgody_na', { glikoName, defaultValue: "Udziel najpierw zgody na zarządzanie kopią zapasową." }) }));
 return;
 }

 setConfirmDialog({
   title: t('ml.restore_backup_title', { defaultValue: 'Przywracanie modelu' }),
   description: i18n.t('auto.uwaga_przywrocenie_modelu_z_ch', { glikoName, defaultValue: i18n.t('auto.uwaga_przywrocenie_modelu', { glikoName, defaultValue: `UWAGA: Przywrócenie modelu z chmury CAŁKOWICIE nadpisze obecne lokalne parametry sieci neuronowej ${glikoName} zainstalowane w przeglądarce. Czy chcesz kontynuować?` }) }),
   variant: 'warning',
   onConfirm: async () => {
     setIsBackupActionRunning(true);
     const toastId = toast.loading(`Przywracanie modelu ${glikoName} z chmury...`);
     const docPath = `/users/${getEffectiveUid(user)}/neural_model/backup`;
     try {
       const docRef = doc(db, 'users', getEffectiveUid(user), 'neural_model', 'backup');
       const docSnap = await getDoc(docRef);

       if (!docSnap.exists()) {
         toast.dismiss(toastId);
         toast.error("Brak kopii zapasowej w chmurze.");
         setIsBackupActionRunning(false);
         return;
       }

       const backupData = docSnap.data();
       const success = await MLAnalyzer.importModelFromBackup({
         modelTopology: backupData.modelTopology,
         weightSpecs: backupData.weightSpecs,
         weightDataB64: backupData.weightDataB64,
         ...(typeof backupData.datasetSize === 'number' ? { datasetSize: backupData.datasetSize } : {}),
         ...(typeof backupData.engineMode === 'string' ? { engineMode: backupData.engineMode } : {}),
         ...(typeof backupData.ultraSessions === 'number' ? { ultraSessions: backupData.ultraSessions } : {}),
       });

       if (success) {
         toast.success(i18n.t('auto.model_glikosense_3_0_zostal_po', { glikoName, defaultValue: i18n.t('auto.model_glikosense_3_0_zost', { glikoName, defaultValue: `Model ${glikoName} został pomyślnie przywrócony z chmury!` }) }), { id: toastId });
         runML(true);
       } else {
         toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.wystapil_nieznany_problem', { glikoName, defaultValue: "Wystąpił nieznany problem z plikiem modelu." }) }), { id: toastId });
       }
     } catch (err) {
       toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_podczas_przywracania', { glikoName, defaultValue: "Błąd podczas przywracania kopii zapasowej." }) }), { id: toastId });
       handleFirestoreError(err, OperationType.GET, docPath);
     } finally {
       setIsBackupActionRunning(false);
     }
   }
 });
 };

 const handleDeleteBackup = async () => {
 if (!user || user.isAnonymous) return;
 setConfirmDialog({
   title: t('ml.delete_backup_title', { defaultValue: 'Usuń kopię zapasową' }),
   description: i18n.t('', { glikoName, defaultValue: i18n.t('auto.czy_na_pewno_chcesz_usunac_kop', { glikoName, defaultValue: "Czy na pewno chcesz usunąć kopię zapasową modelu z chmury? Ta operacja jest nieodwracalna." }) }),
   variant: 'danger',
   onConfirm: async () => {
     setIsBackupActionRunning(true);
     const toastId = toast.loading(`Usuwanie kopii modelu ${glikoName} z chmury...`);
     const docPath = `/users/${getEffectiveUid(user)}/neural_model/backup`;
     try {
       const docRef = doc(db, 'users', getEffectiveUid(user), 'neural_model', 'backup');
       await deleteDoc(docRef);
       setBackupInfo(null);
       toast.success(i18n.t('', { glikoName, defaultValue: i18n.t('auto.kopia_zapasowa_w_chmurze', { glikoName, defaultValue: "Kopia zapasowa w chmurze została usunięta." }) }), { id: toastId });
     } catch (err) {
       toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_podczas_usuwania_kop', { glikoName, defaultValue: "Błąd podczas usuwania kopii zapasowej." }) }), { id: toastId });
       handleFirestoreError(err, OperationType.DELETE, docPath);
     } finally {
       setIsBackupActionRunning(false);
     }
   }
 });
 };

 const handleExportToFile = async () => {
 try {
 const modelData = await MLAnalyzer.exportCurrentModel();
 if (!modelData) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.brak_wytrenowanego_modelu', { glikoName, defaultValue: "Brak wytrenowanego modelu do pobrania. Wykonaj najpierw analizę!" }) }));
 return;
 }
 
 const blob = new Blob([JSON.stringify(modelData)], { type: 'application/json;charset=utf-8' });
 const url = URL.createObjectURL(blob);
 const downloadAnchor = document.createElement('a');
 downloadAnchor.setAttribute("href", url);
 downloadAnchor.setAttribute("download", `glikosense_model_backup_${modelData.engineMode || 'model'}_${Date.now()}.json`);
 document.body.appendChild(downloadAnchor);
 downloadAnchor.click();
 downloadAnchor.remove();
 setTimeout(() => URL.revokeObjectURL(url), 1000);
 toast.success(i18n.t('', { glikoName, defaultValue: i18n.t('auto.pomyslnie_pobrano_model_d', { glikoName, defaultValue: "Pomyślnie pobrano model do pliku JSON!" }) }));
 } catch (err) {
 toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_eksportu_do_pliku', { glikoName, defaultValue: "Błąd eksportu do pliku." }) }));
 console.error(err);
 }
 };

  const handleDismissAutoTune = () => {
    localStorage.setItem('lastIsfAutoTuneTime', Date.now().toString());
    setAutoTunerResult(null);
  };

 const handleImportFromFile = (e: React.ChangeEvent<HTMLInputElement>) => {
 const fileReader = new FileReader();
 const files = e.target.files;
 if (!files || files.length === 0) return;
 
 fileReader.readAsText(files[0], "UTF-8");
 fileReader.onload = async (event) => {
 try {
 const textStr = event.target?.result as string;
 if (!textStr) throw new Error("Plik jest pusty.");
 
 const parsed = JSON.parse(textStr);
 if (!parsed.modelTopology || !parsed.weightSpecs || !parsed.weightDataB64) {
 throw new Error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.nieprawidlowy_format_plik', { glikoName, defaultValue: "Nieprawidłowy format pliku modelu GlikoSense." }) }));
 }
 
 setConfirmDialog({
   title: t('ml.import_backup_title', { defaultValue: 'Wgranie modelu z pliku' }),
   description: i18n.t('', { glikoName, defaultValue: i18n.t('auto.uwaga_wgranie_modelu_z_pl', { glikoName, defaultValue: "Uwaga: Wgranie modelu z pliku nadpisze aktualny model w przeglądarce. Czy chcesz kontynuować?" }) }),
   variant: 'warning',
   onConfirm: async () => {
     const success = await MLAnalyzer.importModelFromBackup(parsed);
     if (success) {
       toast.success(i18n.t('', { glikoName, defaultValue: i18n.t('auto.pomyslnie_wgrano_model_z', { glikoName, defaultValue: "Pomyślnie wgrano model z pliku JSON!" }) }));
       runML(true);
     } else {
       toast.error(i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_podczas_importu_mode', { glikoName, defaultValue: "Błąd podczas importu modelu." }) }));
     }
   }
 });
 } catch (err) {
 toast.error(err instanceof Error ? err.message : i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_odczytu_pliku_upewni', { glikoName, defaultValue: "Błąd odczytu pliku. Upewnij się, że plik jest poprawnym JSONem modelu." }) }));
 console.error(err);
 } finally {
 e.target.value = '';
 }
 };
 };

 const lastProcessedLogsRef = React.useRef<string>("");

 useEffect(() => {
 const logsKey = logs.length > 0 
 ? `${logs.length}-${logs[0].timestamp || logs[0].createdAt}`
 : "empty";

 let timer: NodeJS.Timeout;

 if (logs && logs.length >= 5 && logsKey !== lastProcessedLogsRef.current) {
 timer = setTimeout(() => {
 lastProcessedLogsRef.current = logsKey;
 runML();
 }, 1000); // 1 second debounce
 }

 // Dodatkowy interwał do odświeżania cyklicznego co 5 minut
 const interval = setInterval(() => {
 runML();
 }, 5 * 60 * 1000);

 return () => {
 if (timer) clearTimeout(timer);
 clearInterval(interval);
 };
 }, [logs]);

 const runML = async (force: boolean = false) => {
 if (isAnalyzing && !force) return;
 
 setIsAnalyzing(true);
 setError(null);
 
 // Safety timeout in case ML analysis hangs completely (e.g. indexedDB or tfjs issues)
 const safetyTimeout = setTimeout(() => {
 setIsAnalyzing(false);
 setError("Przekroczono czas oczekiwania na model.");
 }, 40000); // 40 seconds max
 
 try {
 // Uruchamiamy weryfikację wsteczną w tle (szybki test skuteczności na danych sprzed godziny)
 MLAnalyzer.runHindsightVerification(logs);

 if (autoTuningEnabled && settings?.isf) {
    const isfRes = detectIsfChanges(logs, settings.isf, settings.hourlyProfiles);
    setAutoTunerResult(isfRes);
  } else {
    setAutoTunerResult(null);
  }

 // Start quick analysis immediately
 const quickPromise = MLAnalyzer.analyzeData(logs, force, 'quick');
 
 // Wait for quick result to show something to the user
 const qResult = await quickPromise;
 setMlResult(qResult);
 setIsAnalyzing(false); // Stop the main "Calculations" indicator
 
 // Now start full analysis in the background without blocking the result display
 MLAnalyzer.analyzeData(logs, force, 'full')
 .then(fullResult => {
 if (fullResult && (fullResult.predictedNextHour > 0 || fullResult.predictedNext2Hours > 0)) {
   setMlResult(fullResult);
   setError(null);
 }
 })
 .catch(e => {
 console.error("GlikoSense Full Analysis Error:", e);
 // Nie ustawiamy błędu globalnego jeśli mamy już wynik quick
 if (!qResult) setError(i18n.t('', { glikoName, defaultValue: i18n.t('auto.blad_pelnej_analizy', { glikoName, defaultValue: "Błąd pełnej analizy." }) }));
 })
 .finally(() => {
 clearTimeout(safetyTimeout);
 });
 
 } catch (e) {
 console.error("GlikoSense Quick Analysis Error:", e);
 setError(i18n.t('', { glikoName, defaultValue: i18n.t('auto.nie_udalo_sie_przeanalizo', { glikoName, defaultValue: "Nie udało się przeanalizować danych. Spróbuj później." }) }));
 clearTimeout(safetyTimeout);
 setIsAnalyzing(false);
 }
 };

 const chartData = useMemo(() => {
 if (!mlResult) return [];
 
 // Use last 5 glucose readings
 const glucoseLogs = logs
 .filter(l => l.type === 'glucose' || l.bg)
 .sort((a, b) => {
 const ta = a.timestamp || new Date(a.createdAt).getTime();
 const tb = b.timestamp || new Date(b.createdAt).getTime();
 return tb - ta;
 })
 .slice(0, 5)
 .reverse();
 
 const data = glucoseLogs.map((log, i) => ({
 name: `T-${5 - i}`,
 value: log.value || log.bg,
 isPrediction: false
 }));
 
 // If no data, provide some realistic dummy pattern
 if (data.length === 0) {
 data.push({ name: 'T-2', value: 100, isPrediction: false }, { name: 'T-1', value: 110, isPrediction: false });
 }
 
 // Add the prediction
 data.push({
 name: 'T-0',
 value: data[data.length - 1].value, // Connector
 isPrediction: false
 });
 
 if (mlResult.predictedNext2Hours > 0) {
 data.push({
 name: 'Pred',
 value: mlResult.predictedNext2Hours,
 isPrediction: true
 });
 }
 
 return data;
 }, [logs, mlResult, i18n.language, t]);

 const dailyStats = useMemo(() => {
 const now = new Date();
 const days = [0, 1, 2].map(offset => {
 const d = new Date(now);
 d.setDate(d.getDate() - offset);
 d.setHours(0, 0, 0, 0);
 return {
 date: d.getTime(),
 label: offset === 0 ? t('auto.dzis_ml', { defaultValue: 'Dziś' }) : offset === 1 ? t('auto.wczoraj_ml', { defaultValue: 'Wczoraj' }) : d.toLocaleDateString(i18n.language || 'pl-PL', { weekday: 'short' }),
 glucoseLogs: [] as LogEntry[],
 bolusTotal: 0
 };
 });

 logs.forEach(log => {
 const logTime = log.timestamp || (log.createdAt && new Date(log.createdAt).getTime()) || 0;
 if (!logTime) return;
 
 for (const day of days) {
 if (logTime >= day.date && logTime < day.date + 86400000) {
 if (log.type === 'glucose' || log.bg) {
 day.glucoseLogs.push(log);
 } else if (log.type === 'bolus') {
 day.bolusTotal += log.value || 0;
 }
 }
 }
 });

 return days.map(day => {
 let tir = 0;
 let avg = 0;
 if (day.glucoseLogs.length > 0) {
 const inRange = day.glucoseLogs.filter(l => {
 const v = l.value || l.bg || 0;
 const min = settings?.targetMin ?? 70;
 const max = settings?.targetMax ?? 180;
 return v >= min && v <= max;
 }).length;
 tir = Math.round((inRange / day.glucoseLogs.length) * 100);
 avg = Math.round(day.glucoseLogs.reduce((sum, l) => sum + (l.value || l.bg || 0), 0) / day.glucoseLogs.length);
 }
 return {
 label: day.label,
 tir: day.glucoseLogs.length > 0 ? tir : null,
 avg: day.glucoseLogs.length > 0 ? avg : null,
 bolus: day.bolusTotal
 };
 });
 }, [logs, settings]);

 // --- Analiza GlikoSense (Nowa sekcja) ---
 const glikosenseAnalysis = useMemo(() => {
 let cv = 0;
 let sd = 0;
 let mean = 0;
 
 const cutoff14 = Date.now() - 14 * 24 * 60 * 60 * 1000;
 const recentGlucose = logs.filter(l => (l.type === 'glucose' || l.bg) && l.timestamp >= cutoff14);
 
 if (recentGlucose.length > 0) {
 const sum = recentGlucose.reduce((acc, l) => acc + (l.value || l.bg || 0), 0);
 mean = sum / recentGlucose.length;
 
 const sumSqDiff = recentGlucose.reduce((acc, l) => {
 const diff = (l.value || l.bg || 0) - mean;
 return acc + (diff * diff);
 }, 0);
 
 sd = Math.sqrt(sumSqDiff / recentGlucose.length);
 cv = mean > 0 ? (sd / mean) * 100 : 0;
 }

 const mealBlocks = {
 breakfast: { name: i18n.t('auto.sniadanie', { glikoName, defaultValue: 'Śniadanie' }), icon: '🌅', hours: [6, 11], carbs: 0, bolus: 0, count: 0, totalDelta: 0 },
 lunch: { name: i18n.t('auto.obiad', { glikoName, defaultValue: 'Obiad' }), icon: '☀️', hours: [11, 16], carbs: 0, bolus: 0, count: 0, totalDelta: 0 },
 dinner: { name: i18n.t('auto.kolacja', { glikoName, defaultValue: 'Kolacja' }), icon: '🌙', hours: [16, 22], carbs: 0, bolus: 0, count: 0, totalDelta: 0 },
 night: { name: i18n.t('auto.noc', { glikoName, defaultValue: 'Noc' }), icon: '🌌', hours: [22, 6], carbs: 0, bolus: 0, count: 0, totalDelta: 0 }
 };

 const recentMeals = logs.filter(l => l.type === 'meal' && l.timestamp >= cutoff14);
 
 recentMeals.forEach(meal => {
 const date = new Date(meal.timestamp);
 const hour = date.getHours();
 
 let blockKey: keyof typeof mealBlocks = 'night';
 if (hour >= 6 && hour < 11) blockKey = 'breakfast';
 else if (hour >= 11 && hour < 16) blockKey = 'lunch';
 else if (hour >= 16 && hour < 22) blockKey = 'dinner';
 
 const block = mealBlocks[blockKey];
 
 block.count += 1;
 block.carbs += meal.value || 0;
 
 const relatedBoluses = logs.filter(l => 
 l.type === 'bolus' && 
 l.timestamp >= meal.timestamp - 15 * 60000 && 
 l.timestamp <= meal.timestamp + 60 * 60000
 );
 block.bolus += relatedBoluses.reduce((acc, b) => acc + (b.value || 0), 0);
 
 const glucoseAroundMeal = logs.filter(l => 
 (l.type === 'glucose' || l.bg) && 
 Math.abs(l.timestamp - meal.timestamp) <= 15 * 60000
 );
 const startGlucose = glucoseAroundMeal.length > 0 ? (glucoseAroundMeal[0].value || glucoseAroundMeal[0].bg || 0) : mean || 100;
 
 const glucoseAfterMeal = logs.filter(l => 
 (l.type === 'glucose' || l.bg) && 
 l.timestamp > meal.timestamp && 
 l.timestamp <= meal.timestamp + 2 * 60 * 60 * 1000
 );
 
 let maxGlucose = startGlucose;
 glucoseAfterMeal.forEach(g => {
 const val = g.value || g.bg || 0;
 if (val > maxGlucose) maxGlucose = val;
 });
 
 block.totalDelta += (maxGlucose - startGlucose);
 });

 const mealStats = Object.values(mealBlocks).map(b => ({
 name: b.name,
 icon: b.icon,
 avgCarbs: b.count > 0 ? (b.carbs / b.count).toFixed(1) : '0',
 avgBolus: b.count > 0 ? (b.bolus / b.count).toFixed(1) : '0',
 avgDelta: b.count > 0 ? Math.round(b.totalDelta / b.count) : 0,
 count: b.count
 }));

 const hasBasalData = settings?.hourlyProfiles && settings.hourlyProfiles.length > 0 && settings?.treatmentMode === 'pump';
 let totalBasal = 0;
 let totalBolus = 0;
 
 // Użytkownik: "jesli nie mamy danych o bazie nie mozemy pokazywac sekcji bolus i baza"
 // Obecnie w logs nie mamy "basal" rate, więc ustawiam totalBasal = 0 by ukryć tę sekcję.
 
 totalBolus = logs.filter(l => l.type === 'bolus' && l.timestamp >= cutoff14).reduce((acc, l) => acc + (l.value || 0), 0);

 return { cv, sd, mean, mealStats, totalBasal, totalBolus };
 }, [logs, settings]);

 return (
 <div className="flex flex-col gap-4">
    
    <AnimatePresence>
      {autoTuningEnabled && autoTunerResult?.observationAvailable && autoTunerResult.timeBlock && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="relative bg-white/95 dark:bg-slate-900/85 border-0 p-5 rounded-3xl shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62)]"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 dark:bg-sky-500/15 flex items-center justify-center shrink-0">
              <Bot size={22} className="text-sky-600 dark:text-sky-400" />
            </div>
            <div className="flex flex-col gap-1.5 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-100">
                  {t('auto.ml_bolus_observation_title', {
                    start: autoTunerResult.timeBlock.start,
                    end: autoTunerResult.timeBlock.end,
                    defaultValue: `Trend odczytów (${autoTunerResult.timeBlock.start} – ${autoTunerResult.timeBlock.end})`
                  })}
                </h4>
                <span className="text-[9px] font-black uppercase text-sky-600 dark:text-sky-400 tracking-wider bg-sky-500/10 px-2 py-0.5 rounded-full shrink-0">
                  {t('auto.ml_stat_badge', { defaultValue: 'Statystyka' })}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                {autoTunerResult.reasonType === 'decreased_sensitivity'
                  ? t('auto.ml_isf_weaker_note', {
                      start: autoTunerResult.timeBlock.start,
                      end: autoTunerResult.timeBlock.end,
                      pct: 100 - autoTunerResult.efficiencyPercent,
                      defaultValue: `W ostatnich 3 dniach między ${autoTunerResult.timeBlock.start} a ${autoTunerResult.timeBlock.end} wykres opadał wolniej niż zwykle (o ok. ${100 - autoTunerResult.efficiencyPercent}%). Warto zajrzeć do dziennika z tych godzin.`
                    })
                  : t('auto.ml_isf_stronger_note', {
                      start: autoTunerResult.timeBlock.start,
                      end: autoTunerResult.timeBlock.end,
                      pct: autoTunerResult.efficiencyPercent - 100,
                      defaultValue: `W ostatnich 3 dniach między ${autoTunerResult.timeBlock.start} a ${autoTunerResult.timeBlock.end} wykres opadał szybciej niż zwykle (o ok. ${autoTunerResult.efficiencyPercent - 100}%). Warto zajrzeć do dziennika z tych godzin.`
                    })}
              </p>
              
              <div className="flex items-center gap-2 mt-2">
                <button
                  onClick={handleDismissAutoTune}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-full text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                  {t('auto.ml_dismiss_48h', { defaultValue: 'Rozumiem (Ukryj na 48h)' })}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>

 <div className="bg-white/95 dark:bg-slate-900/75 p-5 sm:p-6 rounded-[2rem] shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.07)] border-0 relative overflow-hidden transition-colors">
 <div className="flex items-center justify-between mb-6 relative z-10">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 bg-accent-500/10 text-accent-600 dark:text-accent-400 rounded-2xl border border-accent-500/20 flex items-center justify-center shrink-0">
 <GlikoSenseIcon size={20} isAnalyzing={isAnalyzing} />
 </div>
 <div className="flex flex-col">
 <div className="flex items-center gap-2">
 <h3 className="text-base font-black tracking-tight text-slate-800 dark:text-white">{t('auto.glikosense', { defaultValue: 'GlikoSense' })}<span className="text-accent-500 text-lg leading-none">.</span></h3>
 </div>
 <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5 mt-0.5">
 {isAnalyzing ? (
 <>
 <Loader2 size={10} className="animate-spin text-accent-500" /> {t('auto.obliczanie', { defaultValue: 'OBLICZANIE...' })}
 </>
 ) : (
 <>
 {mlResult?.analyzedPeriod ? mlResult.analyzedPeriod : 'GlikoSense ENGINE'}
 </>
 )}
 </span>
 </div>
 </div>
 
 <button 
 onClick={() => runML(true)} 
 disabled={isAnalyzing}
 className="p-3 bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-accent-500 dark:text-slate-400 rounded-full transition-all hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 disabled:opacity-50"
 title={t('', { glikoName, defaultValue: i18n.t('auto.odswiez_analize', { glikoName, defaultValue: "Odśwież analizę" }) })}
 >
 <RefreshCw size={18} className={isAnalyzing ? 'animate-spin' : ''} />
 </button>
 </div>

 {/* Wybór wersji silnika GlikoSense na wierzchu (rozwijane menu z opisami i wymaganiami) */}
 <div className="relative z-20 mb-4">
   <button
     type="button"
     onClick={() => { Haptics.light(); setShowEngineMenu(!showEngineMenu); }}
     className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-100/90 dark:bg-slate-800/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-all text-left border border-slate-200/60 dark:border-slate-700/50"
   >
     <div className="flex items-center gap-2.5 min-w-0">
       <EngineBadgeIcon mode={engineMode} size={18} active />
       <div className="flex flex-col min-w-0">
         <div className="flex items-center gap-2 flex-wrap">
           <span className="text-xs font-black text-slate-800 dark:text-white truncate">
             {glikoName}
           </span>
           {(mlResult as any)?.engineStatus === 'ultra_calibrating' && (
             <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
               {t('ml.calibrating_badge', { defaultValue: 'Kalibracja (<300 odcz.)' })}
             </span>
           )}
         </div>
         <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
           {engineMode === 'v5_ultra'
             ? t('ml.ultra_short', { defaultValue: 'Okno 6h • Wytrenowany na dużej ilości danych i stale dopasowywany do Ciebie' })
             : t('ml.lstm_short', { defaultValue: 'Okno 30m • Najlżejszy i najszybszy na starsze telefony' })}
         </span>
       </div>
     </div>
     <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
       <span className="text-[9px] font-black uppercase tracking-wider hidden sm:inline">
         {t('ml.change_model', { defaultValue: 'Model' })}
       </span>
       {showEngineMenu ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
     </div>
   </button>

   <AnimatePresence>
     {showEngineMenu && (
       <motion.div
         initial={{ opacity: 0, height: 0 }}
         animate={{ opacity: 1, height: 'auto' }}
         exit={{ opacity: 0, height: 0 }}
         className="overflow-hidden"
       >
         <div className="mt-2 p-2.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
           {[
             {
               id: 'v5_ultra',
               icon: '⚡',
               name: 'GlikoSense Ultra',
               badge: t('ml.ultra_badge', { defaultValue: 'ULTRA • 6H' }),
               desc: t('ml.ultra_desc', { defaultValue: 'Najbardziej zaawansowany model, który patrzy na pełne 6 godzin Twoich odczytów, posiłków, insuliny i aktywności. Startuje z wiedzą zdobytą na dużej ilości danych, a następnie na bieżąco uczy się Twojego organizmu na telefonie.' }),
               reqs: t('ml.ultra_reqs', { defaultValue: 'Wymagania na telefonie: Średnie/Wyższe • Nowszy telefon (min. 3 GB RAM) • Odblokowanie po zebraniu 300 odczytów CGM.' }),
             },
             {
               id: 'v3_lstm',
               icon: '🧠',
               name: 'GlikoSense 3.0 Klasyczny',
               badge: t('ml.lstm_badge', { defaultValue: 'LEKKI • 30M' }),
               desc: t('ml.lstm_desc', { defaultValue: 'Sprawdzony, lekki model do szybkiej oceny najbliższego kierunku zmian na podstawie ostatnich 30 minut. Zużywa najmniej baterii i pamięci.' }),
               reqs: t('ml.lstm_reqs', { defaultValue: 'Wymagania na telefonie: Niskie • ~1–2 GB RAM • Działa od razu nawet na starszych telefonach (od ok. 20 odczytów).' }),
             },
           ].map((opt) => {
             const isSelected = engineMode === opt.id;
             const isLowSpecDevice = typeof window !== 'undefined' && (
               typeof window.WebGLRenderingContext === 'undefined' ||
               ((navigator as any).deviceMemory && (navigator as any).deviceMemory < 3)
             );
             const showLowSpecWarn = opt.id !== 'v3_lstm' && isLowSpecDevice;

             return (
               <button
                 key={opt.id}
                 type="button"
                 onClick={() => {
                   Haptics.medium();
                   localStorage.setItem('glikosense_engine_mode', opt.id);
                   setEngineMode(opt.id);
                   setShowEngineMenu(false);
                   toast.success(
                     opt.id === 'v5_ultra'
                       ? t('ml.switched_ultra', { defaultValue: 'Przełączono na GlikoSense Ultra' })
                       : t('auto.przelaczono_na_silnik_lstm', { defaultValue: 'Przełączono na GlikoSense 3.0 Klasyczny' })
                   );
                   if (typeof window !== 'undefined') window.dispatchEvent(new Event('storage'));
                   setTimeout(() => runML(true), 50);
                 }}
                 className={cn(
                   "w-full text-left p-3 rounded-2xl transition-all border",
                   isSelected
                     ? "bg-white dark:bg-slate-900 border-accent-500/60 shadow-sm"
                     : "bg-white/50 dark:bg-slate-900/40 border-transparent hover:border-slate-300 dark:hover:border-slate-700"
                 )}
               >
                 <div className="flex items-center justify-between gap-2 mb-1.5">
                   <div className="flex items-center gap-2.5">
                     <EngineBadgeIcon mode={opt.id} size={16} active={isSelected} />
                     <span className={cn("text-xs font-black", isSelected ? "text-accent-600 dark:text-accent-400" : "text-slate-800 dark:text-slate-100")}>
                       {opt.name}
                     </span>
                   </div>
                   <span className={cn(
                     "text-[9px] font-black uppercase px-2 py-0.5 rounded-full",
                     isSelected ? "bg-accent-500/15 text-accent-600 dark:text-accent-400" : "bg-slate-200/70 dark:bg-slate-700/70 text-slate-500 dark:text-slate-300"
                   )}>
                     {opt.badge}
                   </span>
                 </div>
                 <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed mb-1.5">
                   {opt.desc}
                 </p>
                 <p className={cn(
                   "text-[9px] font-bold leading-snug",
                   showLowSpecWarn ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"
                 )}>
                   📱 {opt.reqs}
                   {showLowSpecWarn && ` (${t('ml.device_may_be_slow', { defaultValue: 'Na tym telefonie może działać wolniej' })})`}
                 </p>
               </button>
             );
           })}

           {/* Statystyka ISF */}
           <div className="pt-2 mt-1 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between px-1.5">
             <div className="flex flex-col">
               <span className="text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                 {t('auto.analiza_isf_tytul', { defaultValue: 'Obserwacja siły działania insuliny (ISF)' })}
               </span>
               <span className="text-[9px] text-slate-500 dark:text-slate-400">
                 {t('auto.analiza_isf_opis', { defaultValue: 'Sprawdza w historii, czy po wpisanych dawkach cukier spada słabiej lub mocniej niż zwykle' })}
               </span>
             </div>
             <button
               type="button"
               onClick={() => {
                 Haptics.selection();
                 const newState = !autoTuningEnabled;
                 setAutoTuningEnabled(newState);
                 localStorage.setItem('glikosense_autotuning', newState.toString());
                 toast.success(newState ? t('auto.analiza_isf_wlaczona', { defaultValue: 'Statystyka ISF włączona' }) : t('auto.analiza_isf_wylaczona', { defaultValue: 'Statystyka ISF wyłączona' }));
               }}
               className={cn(
                 "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                 autoTuningEnabled ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-700'
               )}
             >
               <span
                 className={cn(
                   "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                   autoTuningEnabled ? 'translate-x-5' : 'translate-x-0'
                 )}
               />
             </button>
           </div>
         </div>
       </motion.div>
     )}
   </AnimatePresence>

   {engineMode === 'v5_ultra' && (() => {
     const localCgmCount = logs.filter(l => l.type === 'glucose' || l.bg).length;
     const workerCgmCount = typeof (mlResult as any)?.glucoseCount === 'number' ? (mlResult as any).glucoseCount : 0;
     const cgmCount = Math.max(localCgmCount, workerCgmCount);
     const isCalibrating = (mlResult as any)?.engineStatus === 'ultra_calibrating' || cgmCount < 300;
     const calPct = Math.min(100, Math.round((cgmCount / 300) * 100));
     const sessions = typeof window !== 'undefined'
       ? (parseInt(localStorage.getItem('glikosense_ultra_sessions') || '0', 10) || 0)
       : 0;
     const learnPct = isCalibrating ? calPct : Math.min(100, 60 + sessions * 5);
     const isFullyAdapted = !isCalibrating && learnPct >= 100;
     const isEn = Boolean(i18n.language?.startsWith('en'));
     const lastTrainLabel = (() => {
       try {
         const ts = parseInt(
           localStorage.getItem('glikosense_last_train_time_v5_ultra') ||
           localStorage.getItem('glikosense_last_train_time') ||
           '0',
           10
         );
         if (!ts || !Number.isFinite(ts)) return isEn ? 'Active' : 'Aktywna';
         const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
         if (mins < 60) return isEn ? `${mins} min ago` : `${mins} min temu`;
         const hours = Math.floor(mins / 60);
         if (hours < 24) return isEn ? `${hours}h ago` : `${hours}h temu`;
         const days = Math.floor(hours / 24);
         return isEn ? `${days}d ago` : `${days}d temu`;
       } catch {
         return isEn ? 'Active' : 'Aktywna';
       }
     })();

     return (
       <div className="mt-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/40">
         <div className="flex items-center justify-between gap-2 mb-1.5">
           <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
             {isCalibrating
               ? t('ml.ultra_calibrating_label', { defaultValue: 'Poziom kalibracji Ultra' })
               : isFullyAdapted
                 ? t('ml.ultra_active_adaptation', { defaultValue: 'Aktywna adaptacja Ultra' })
                 : t('ml.ultra_learned_label', { defaultValue: 'Poziom wyuczenia Ultra' })}
           </span>
           <span className={cn(
             "text-[10px] font-black tabular-nums",
             isCalibrating ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"
           )}>
             {isCalibrating
               ? `${Math.min(cgmCount, 300)} / 300 (${calPct}%)`
               : isFullyAdapted
                 ? `${t('ml.ultra_last_train', { defaultValue: 'Trening' })}: ${lastTrainLabel}`
                 : `${learnPct}% • ${sessions} ${
                     isEn
                       ? (sessions === 1 ? 'session' : 'sessions')
                       : pluralize(sessions, 'sesja', 'sesje', 'sesji')
                   }`}
           </span>
         </div>
         <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">
           <div
             className={cn(
               "h-full rounded-full transition-all duration-500",
               isCalibrating ? "bg-amber-500" : "bg-emerald-500"
             )}
             style={{ width: `${learnPct}%` }}
           />
         </div>
         {isFullyAdapted && (
           <p className="mt-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
             {t('ml.ultra_active_meta', {
               count: cgmCount,
               defaultValue: `Baza CGM: ${cgmCount} odczytów • bufor pamięci aktywny`
             })}
           </p>
         )}
       </div>
     );
   })()}
 </div>

 {/* GlikoSense Neural Backup Control Trigger & Panel */}
 <div className="relative z-20 mb-6 bg-slate-100/80 dark:bg-slate-800/40 p-4 border-0 shadow-xs rounded-[2rem] transition-all">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2.5">
 <Cloud size={18} className="text-indigo-500" />
 <div className="flex flex-col">
 <span className="text-sm font-black text-slate-700 dark:text-slate-100 leading-none">{t('auto.sieć_neuronowa_glikosense_3_0', { glikoName, defaultValue: i18n.t('auto.siec_neuronowa_glikosense', { glikoName, defaultValue: `Sieć neuronowa ${glikoName}` }) })}</span>
 <span className="text-[10px] font-bold text-slate-400 opacity-80 mt-1">{t('auto.kopia_zapasowa_modelu_w_zabezpieczo', { defaultValue: 'Kopia zapasowa modelu w zabezpieczonej chmurze' })}</span>
 </div>
 </div>
 <button
 onClick={() => setShowBackupPanel(!showBackupPanel)}
 className="px-3.5 py-1.5 text-xs font-bold text-indigo-500 hover:text-indigo-600 bg-indigo-500/5 hover:bg-indigo-500/10 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/15 rounded-full transition-all"
 >
 {showBackupPanel ? i18n.t('', { glikoName, defaultValue: i18n.t('auto.zwin', { glikoName, defaultValue: "Zwiń" }) }) : i18n.t('', { glikoName, defaultValue: i18n.t('auto.zarzadzaj', { glikoName, defaultValue: "Zarządzaj" }) })}
 </button>
 </div>

 {showBackupPanel && (
 <motion.div 
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: "auto" }}
 className="mt-4 pt-4 border-t border-slate-200/40 dark:border-slate-800/40 space-y-4 overflow-hidden"
 >
 {/* Warning / Risk Info Panel */}
 <div className="bg-amber-500/10 hover:bg-amber-500/15 border-0 p-4 rounded-2xl flex gap-3 text-amber-700 dark:text-amber-400">
 <ShieldAlert size={20} className="shrink-0 mt-0.5" />
 <div className="space-y-1">
 <span className="text-xs font-black uppercase tracking-wider block">{t('', { glikoName, defaultValue: i18n.t('auto.wazna_informacja_o_modelu', { glikoName, defaultValue: "Ważna Informacja o Modelu" }) })}</span>
 <p className="text-xs font-medium leading-relaxed">
 
 {t('', { glikoName, defaultValue: i18n.t('auto.twoja_siec_neuronowa_uczy', { glikoName, defaultValue: "Twoja sieć neuronowa uczy się lokalnie na Twoim urządzeniu. Czyszczenie pamięci podręcznej przeglądarki lub zmiana urządzenia spowoduje" }) })}{" "}
 <strong className="font-extrabold text-amber-600 dark:text-amber-300">{t('auto.bezzwrotną_utratę_wyuczonego_modelu', { glikoName, defaultValue: i18n.t('auto.bezzwrotna_utrate_wyuczon', { glikoName, defaultValue: `bezzwrotną utratę wyuczonego modelu ${glikoName}` }) })}</strong>{" "}
 
 {t('', { glikoName, defaultValue: i18n.t('auto.i_przywrocenie_wartosci_p', { glikoName, defaultValue: "i przywrócenie wartości podstawowych. Kopia w chmurze chroni przed utratą Twojej spersonalizowanej inteligencji." }) })}
 </p>
 </div>
 </div>

 {/* Checkbox for explicit consent */}
 <div 
 onClick={() => handleBackupConsentChange(!hasBackupConsent)}
 className="flex items-start gap-3 p-3 rounded-2xl border-0 bg-white/80 dark:bg-slate-900/50 shadow-xs hover:bg-slate-100/80 dark:hover:bg-slate-800/60 cursor-pointer transition-all"
 >
 <div className="text-indigo-500 shrink-0 mt-0.5">
 {hasBackupConsent ? (
 <CheckSquare size={18} className="fill-indigo-500/10" />
 ) : (
 <Square size={18} />
 )}
 </div>
 <div className="space-y-0.5">
 <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
 
 {t('', { glikoName, defaultValue: i18n.t('auto.rozumiem_ryzyko_i_wyrazam', { glikoName, defaultValue: "Rozumiem ryzyko i wyrażam świadomą zgodę" }) })}
 </span>
 <p className="text-[10px] text-slate-400">
 
 {t('', { glikoName, defaultValue: i18n.t('auto.wyrazam_zgode_na_bezpiecz', { glikoName, defaultValue: "Wyrażam zgodę na bezpieczny, szyfrowany zapis wag i topologii mojej lokalnej sieci neuronowej w moim profilu bazy danych Firebase." }) })}
 </p>
 </div>
 </div>

 {/* If user is not logged in or is guest */}
 {!user ? (
 <div className="bg-indigo-500/10 border-0 p-3 rounded-2xl text-center text-xs text-indigo-500 font-bold">
 
 {t('', { glikoName, defaultValue: i18n.t('auto.zaloguj_sie_na_pelne_kont', { glikoName, defaultValue: "⚠️ Zaloguj się na pełne konto (e-mailem lub Google), aby uzyskać dostęp do kopii zapasowej w bezpiecznej chmurze." }) })}
 </div>
 ) : user.isAnonymous ? (
 <div className="bg-amber-500/10 border-0 p-3 rounded-2xl text-center text-xs text-amber-600 dark:text-amber-400 font-bold">
 
 {t('', { glikoName, defaultValue: i18n.t('auto.kopia_zapasowa_modelu_jes', { glikoName, defaultValue: "⚠️ Kopia zapasowa modelu jest niedostępna w trybie gościa. Zapobiegaj utracie modelu logując się na pełne konto (E-mail lub Google)." }) })}
 </div>
 ) : (
 <div className="space-y-3">
 {/* Last backup info */}
 <div className="flex items-center justify-between text-xs p-3 bg-slate-100/85 dark:bg-slate-800/65 rounded-2xl border-0">
 <span className="font-black uppercase text-slate-400 tracking-wider text-[9px]">{t('auto.stan_kopii_chmury', { defaultValue: 'Stan kopii chmury' })}</span>
 {loadingBackup ? (
 <div className="flex items-center gap-1.5 text-slate-400">
 <Loader2 size={12} className="animate-spin" /> {t('auto.sprawdzanie', { defaultValue: 'Sprawdzanie...' })}
 </div>
 ) : backupInfo ? (
 <div className="flex flex-col items-end gap-0.5">
 <span className="font-bold text-emerald-500">{t('auto.kopia_jest_aktywna', { defaultValue: 'Kopia jest aktywna' })}</span>
 <span className="text-[10px] text-slate-400 font-medium">
 
 {t('auto.zapisano', { defaultValue: 'Zapisano:' })} {new Date(backupInfo.timestamp).toLocaleString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL')}
 </span>
 </div>
 ) : (
 <span className="text-amber-500 font-bold">{t('auto.brak_zapisu_w_chmurze', { defaultValue: 'Brak zapisu w chmurze' })}</span>
 )}
 </div>

 {/* Cloud Actions Row */}
 <div className="flex flex-wrap items-center gap-2">
 <button
 onClick={handleBackupToCloud}
 disabled={isBackupActionRunning || !hasBackupConsent}
 className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-black text-white bg-indigo-500 hover:bg-indigo-600 disabled:bg-indigo-500/30 disabled:text-indigo-500/50 rounded-full transition-all shadow-md shadow-indigo-500/10 hover:shadow-indigo-500/20 active:scale-95 cursor-pointer disabled:cursor-not-allowed"
 >
 <CloudUpload size={14} /> {t('auto.eksportuj_do_chmury', { defaultValue: 'EKSPORTUJ DO CHMURY' })}
 </button>

 <button
 onClick={handleRestoreFromCloud}
 disabled={isBackupActionRunning || !hasBackupConsent || !backupInfo}
 className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-black text-white bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-500/30 disabled:text-emerald-500/50 rounded-full transition-all shadow-md shadow-emerald-500/10 hover:shadow-emerald-500/20 active:scale-95 cursor-pointer disabled:cursor-not-allowed"
 >
 <CloudDownload size={14} /> {t('', { glikoName, defaultValue: i18n.t('auto.przywroc_z_chmury', { glikoName, defaultValue: "PRZYWRÓĆ Z CHMURY" }) })}
 </button>

 {backupInfo && (
 <button
 onClick={handleDeleteBackup}
 disabled={isBackupActionRunning}
 className="p-2.5 text-red-500 hover:text-red-600 bg-red-500/5 hover:bg-red-500/10 rounded-full transition-all shrink-0 cursor-pointer disabled:opacity-50"
 title={t('', { glikoName, defaultValue: i18n.t('auto.usun_kopie_zapasowa_z_chm', { glikoName, defaultValue: "Usuń kopię zapasową z chmury" }) })}
 >
 <Trash2 size={14} />
 </button>
 )}
 </div>
 </div>
 )}

 {/* Opcja offline dla gości, urządzeń lokalnych oraz eksportu dla APK */}
 <div className="pt-3.5 border-t border-slate-200/40 dark:border-slate-800/40 space-y-3">
 <div className="flex flex-col">
 <span className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider">{t('', { glikoName, defaultValue: i18n.t('auto.kopia_lokalna_plik_idealn', { glikoName, defaultValue: "Kopia Lokalna / Plik (Idealne dla pliku APK & Gości)" }) })}</span>
 <p className="text-[10px] text-slate-400 leading-tight mt-0.5">
 
 {t('', { glikoName, defaultValue: i18n.t('auto.calkowicie_bezplatne_pobi', { glikoName, defaultValue: "Całkowicie bezpłatne pobieranie spersonalizowanych wag sieci neuronowej bezpośrednio na pamięć urządzenia lub ich wczytywanie z pliku JSON." }) })}
 </p>
 </div>
 <div className="flex flex-wrap gap-2">
 <button
 onClick={handleExportToFile}
 className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 rounded-full transition-all cursor-pointer"
 >
 
 {t('auto.pobierz_plik_modelu_json', { defaultValue: '📥 Pobierz plik modelu (.json)' })}
 </button>
 <label className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 rounded-full transition-all cursor-pointer text-center">
 
 {t('auto.wgraj_plik_modelu_json', { defaultValue: '📤 Wgraj plik modelu (.json)' })}
 <input
 type="file"
 accept=".json"
 onChange={handleImportFromFile}
 className="hidden"
 />
 </label>
 </div>
 </div>
 </motion.div>
 )}
 </div>

 <AnimatePresence mode="wait">
 {logs.filter(l => l.type === 'glucose' || l.bg).length < 5 ? (
 <motion.div 
 key="nodata"
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 className="h-48 flex items-center justify-center relative z-10 bg-slate-50 dark:bg-slate-800/50 rounded-3xl glass-target"
 >
 <span className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('', { glikoName, defaultValue: i18n.t('auto.zbyt_malo_danych_do_anali', { glikoName, defaultValue: "Zbyt mało danych do analizy (min. 5 wpisów)" }) })}</span>
 </motion.div>
 ) : error && !mlResult ? (
 <motion.div 
 key="error"
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 className="h-48 flex flex-col items-center justify-center relative z-10 bg-amber-50 dark:bg-amber-900/10 rounded-3xl border border-amber-100 dark:border-amber-900/30"
 >
 <AlertTriangle size={32} className="text-amber-500 mb-4" />
 <span className="text-xs font-bold uppercase tracking-widest text-amber-500 text-center px-6">{error}</span>
 <button 
 onClick={() => runML(true)}
 className="mt-4 text-[10px] font-bold text-accent-500 uppercase tracking-widest hover:underline"
 >
 
 {t('', { glikoName, defaultValue: i18n.t('auto.sprobuj_ponownie', { glikoName, defaultValue: "Spróbuj ponownie" }) })}
 </button>
 </motion.div>
 ) : isAnalyzing && !mlResult ? (
 <motion.div 
 key="analyzing_fresh"
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 exit={{ opacity: 0 }}
 className="h-48 flex flex-col p-6 space-y-4 relative z-10 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-dashed border-slate-200 dark:border-slate-700 glass-target animate-pulse"
 >
 <div className="w-1/3 h-6 bg-slate-200 dark:bg-slate-700 rounded-lg" />
 <div className="flex gap-4">
 <div className="w-20 h-20 bg-slate-200 dark:bg-slate-700 rounded-[1.5rem]" />
 <div className="flex-1 space-y-2 py-2">
 <div className="w-full h-4 bg-slate-200 dark:bg-slate-700 rounded-md" />
 <div className="w-5/6 h-4 bg-slate-200 dark:bg-slate-700 rounded-md" />
 <div className="w-4/6 h-4 bg-slate-200 dark:bg-slate-700 rounded-md" />
  </div>
  </div>
  </motion.div>
  ) : mlResult ? (
  <motion.div 
  key="result"
  initial={{ opacity: 0, y: 15 }} 
  animate={{ opacity: 1, y: 0 }}
  exit={{ opacity: 0, scale: 0.95 }}
  transition={{ duration: 0.4, ease: "easeOut" }}
  className="space-y-4 relative z-10 w-full overflow-hidden"
  >
 {/* Top Cards Grid: 1 column if day, 2 columns if night */}
 <div className={`grid ${((engineMode === 'v4_tcn' || engineMode === 'v5_ultra') && (new Date().getHours() >= 21 || new Date().getHours() < 6)) ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-3 md:gap-4 w-full`}>
 {/* 2h Direction Prediction Box (2.1 Style) */}
 <div className="bg-white/95 dark:bg-slate-900/85 p-5 md:p-6 rounded-3xl text-slate-900 dark:text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62)] relative overflow-hidden group border-0 flex flex-col w-full">
 <div className="flex justify-between items-start relative z-10">
 <div className="flex flex-col">
 <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">{t('auto.kierunek_za_2h', { defaultValue: 'Kierunek za 2h' })}</span>
 <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mt-0.5">{glikoName}</span>
 </div>
 <div className="p-2 bg-sky-500/10 dark:bg-sky-500/15 rounded-full shrink-0">
 <TrendingUp size={16} className="text-sky-600 dark:text-sky-400" />
 </div>
 </div>
 
 <div className="flex items-baseline gap-2 relative z-10 my-auto pt-4">
 <span className="text-5xl sm:text-6xl font-black tracking-tight leading-none tabular-nums text-slate-900 dark:text-white">{mlResult.predictedNext2Hours > 0 ? mlResult.predictedNext2Hours : '--'}</span>
 <span className="text-xs font-bold text-slate-400 dark:text-slate-500 tracking-widest">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span>
 </div>
 
 {/* Mini sparkline visualization */}
 <div className="h-12 w-full mt-3 pr-2 opacity-100 shrink-0">
 <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 48 }}>
 <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
 <defs>
 <linearGradient id="colorSparkline" x1="0" y1="0" x2="0" y2="1">
 <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35}/>
 <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/>
 </linearGradient>
 </defs>
 <Area 
 type="monotone" 
 dataKey="value" 
 stroke="#0ea5e9" 
 strokeWidth={2.5} 
 fill="url(#colorSparkline)" 
 isAnimationActive={true}
 animationDuration={1200}
 />
 </AreaChart>
 </ResponsiveContainer>
 </div>
 </div>

 {/* 6h Prediction Box for Ultra (Night Protect - 2.1 Style) */}
 {( (engineMode === 'v4_tcn' || engineMode === 'v5_ultra') && (new Date().getHours() >= 21 || new Date().getHours() < 6)) ? (
 <div className="bg-white/95 dark:bg-slate-900/85 p-5 md:p-6 rounded-3xl text-slate-900 dark:text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62)] relative overflow-hidden group border-0 flex flex-col w-full">
 <div className="absolute inset-0 z-0 opacity-20 dark:opacity-25 pointer-events-none">
 {mlResult.predictionCurve && (
 <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 120 }}>
 <AreaChart data={mlResult.predictionCurve} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
 <defs>
 <linearGradient id="nightProtect" x1="0" y1="0" x2="0" y2="1">
 <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.55}/>
 <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
 </linearGradient>
 </defs>
 <Area type="monotone" dataKey="value" stroke="#06b6d4" strokeWidth={2.5} fill="url(#nightProtect)" />
 </AreaChart>
 </ResponsiveContainer>
 )}
 </div>
 
 <div className="flex items-center justify-between mb-3 relative z-10">
 <div className="flex items-center gap-2.5">
 <div className="bg-cyan-500/10 dark:bg-cyan-500/15 p-2 rounded-full shrink-0">
 <ShieldAlert size={16} className="text-cyan-600 dark:text-cyan-400" />
 </div>
 <div className="flex flex-col">
 <span className="text-xs font-black text-slate-900 dark:text-slate-100 uppercase tracking-wider">
 {t('auto.nocna_ochrona', { defaultValue: 'Nocna Ochrona' })}
 </span>
 <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold tracking-tight">
 {t('auto.prognozowane_minimum', { defaultValue: 'Prognozowane minimum' })}
 </span>
 </div>
 </div>
 </div>
 
 <div className="flex items-baseline gap-2 relative z-10 my-auto">
 <span className="text-5xl sm:text-6xl font-black tracking-tight leading-none tabular-nums text-slate-900 dark:text-white">
   {(() => {
     const validVals = (mlResult.predictionCurve || []).map((p: any) => Number(p?.value)).filter((v: number) => Number.isFinite(v) && v > 0);
     return validVals.length > 0 ? Math.round(Math.min(...validVals)) : '--';
   })()}
 </span>
 <span className="text-xs font-bold text-slate-400 dark:text-slate-500 tracking-widest">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span>
 </div>
 <div className="mt-3 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider relative z-10">
 {glikoName} • Horyzont Nocny
 </div>
 </div>
 ) : null}
 </div>

 {/* Real-World Prediction Verification Box - FULL WIDTH (2.1 Style) */}
 {mlResult && (
 <div className="bg-white/95 dark:bg-slate-900/85 p-4 sm:p-5 rounded-3xl border-0 text-slate-900 dark:text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62)] w-full relative overflow-hidden">
 <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-200/70 dark:border-slate-800/80">
 <div className="flex items-center gap-2.5">
 <div className="bg-emerald-500/10 dark:bg-emerald-500/15 p-2 rounded-full shrink-0">
 <Target size={16} className="text-emerald-600 dark:text-emerald-400" />
 </div>
 <div>
 <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">
 {t('auto.glikosense_real_accuracy', { defaultValue: 'Trafność Prognoz GlikoSense' })}
 </h4>
 <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
 {t('auto.glikosense_evaluated_forecasts', { defaultValue: 'Zweryfikowano prognoz' })}: {realAccuracyStats.totalEvaluated}
 </p>
 </div>
 </div>

 {realAccuracyStats.totalEvaluated > 0 && (
 <div className="text-right shrink-0">
 <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight tabular-nums">{realAccuracyStats.realAccuracyPercentage}%</span>
 </div>
 )}
 </div>

 {realAccuracyStats.totalEvaluated > 0 ? (
 <div className="grid grid-cols-2 gap-2.5 mt-2">
 <div className="bg-slate-50/90 dark:bg-slate-950/50 rounded-2xl p-2.5 border-0 flex items-center justify-between">
 <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">{t('auto.glikosense_avg_error', { defaultValue: 'Śr. błąd' })}</span>
 <span className="text-sm font-black text-amber-600 dark:text-amber-300 tabular-nums">±{realAccuracyStats.avgErrorMgDl} mg/dL</span>
 </div>
 <div className="bg-slate-50/90 dark:bg-slate-950/50 rounded-2xl p-2.5 border-0 flex items-center justify-between">
 <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">{t('auto.glikosense_hit_rate', { defaultValue: 'Trafienia' })}</span>
 <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{realAccuracyStats.exactHitRatePercentage}%</span>
 </div>
 </div>
 ) : (
 <p className="text-[10px] text-slate-500 dark:text-slate-400 italic mt-1">
 {t('auto.glikosense_no_evaluated_yet', { defaultValue: 'Zbieram dane do weryfikacji (weryfikacja po 1-2 godzinach od pierwszej analizy)...' })}
 </p>
 )}
 {(() => {
   const storedUnseen = (() => {
     try {
       const v = parseInt(localStorage.getItem('glikosense_unseen_mae') || '', 10);
       return Number.isFinite(v) && v >= 0 ? v : null;
     } catch {
       return null;
     }
   })();
   const unseenMae = typeof (mlResult as any)?.unseenMae === 'number' ? (mlResult as any).unseenMae : storedUnseen;
   if (unseenMae === null) return null;
   return (
     <div className="bg-slate-50/90 dark:bg-slate-950/50 rounded-2xl p-2.5 mt-2.5 border-0 flex items-center justify-between gap-2">
       <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase">
         {t('auto.glikosense_unseen_mae', { defaultValue: 'Błąd na nowych danych (+1h)' })}
       </span>
       <span className="text-sm font-black text-sky-600 dark:text-sky-400 shrink-0 tabular-nums">
         ±{unseenMae} mg/dL
       </span>
     </div>
   );
 })()}
 </div>
 )}

 {/* Unified Extrema Range Card (Peak & Trough) - FULL WIDTH */}
 {mlResult.predictedPeak && mlResult.predictedTrough && (
 <div className="bg-white/95 dark:bg-slate-900/85 border-0 rounded-3xl p-4 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62)] space-y-3 w-full">
 <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-800">
 <div className="flex items-center gap-2">
 <div className="w-2 h-2 rounded-full bg-emerald-500" />
 <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
 {t('auto.glikosense_extrema_range', { defaultValue: 'Ekstrema Prognozy (2h)' })}
 </span>
 </div>
 <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
 {glikoName}
 </span>
 </div>

 <div className="space-y-2.5">
 {/* Peak Row */}
 <div className="bg-rose-500/10 dark:bg-rose-950/40 border-0 rounded-2xl p-3 flex items-center justify-between">
 <div className="flex items-center gap-2.5">
 <div className="p-2 bg-rose-500/20 rounded-full text-rose-500 shrink-0">
 <TrendingUp size={18} />
 </div>
 <div>
 <div className="text-xs font-black uppercase text-rose-500 tracking-tight">
 {t('auto.glikosense_predicted_peak', { defaultValue: 'Przewidywany Szczyt' })}
 </div>
 <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
 {t('auto.glikosense_at', { defaultValue: 'Godz.' })} <span className="text-rose-600 dark:text-rose-300 font-extrabold">{new Date(mlResult.predictedPeak.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
 </div>
 </div>
 </div>
 <div className="text-right shrink-0">
 <span className="text-2xl font-black text-slate-900 dark:text-white leading-none">{mlResult.predictedPeak.value}</span>
 <span className="text-[10px] font-bold text-slate-400 block">mg/dL</span>
 </div>
 </div>

 {/* Trough Row */}
 <div className="bg-emerald-500/10 dark:bg-emerald-950/40 border-0 rounded-2xl p-3 flex items-center justify-between">
 <div className="flex items-center gap-2.5">
 <div className="p-2 bg-emerald-500/20 rounded-full text-emerald-500 shrink-0">
 <TrendingDown size={18} />
 </div>
 <div>
 <div className="text-xs font-black uppercase text-emerald-500 tracking-tight">
 {t('auto.glikosense_predicted_trough', { defaultValue: 'Przewidywany Dołek' })}
 </div>
 <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
 {t('auto.glikosense_at', { defaultValue: 'Godz.' })} <span className="text-emerald-600 dark:text-emerald-300 font-extrabold">{new Date(mlResult.predictedTrough.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
 </div>
 </div>
 </div>
 <div className="text-right shrink-0">
 <span className="text-2xl font-black text-slate-900 dark:text-white leading-none">{mlResult.predictedTrough.value}</span>
 <span className="text-[10px] font-bold text-slate-400 block">mg/dL</span>
 </div>
 </div>
 </div>
 </div>
 )}

 {/* Ostatnie 3 Dni */}
 <div className="bg-slate-100/85 dark:bg-slate-900/90 border-0 rounded-3xl p-4 shadow-md space-y-3 w-full mb-4">
 <div className="flex items-center gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800">
 <CalendarDays size={16} className="text-indigo-500" />
 <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
 {t('auto.ostatnie_3_dni', { defaultValue: 'Ostatnie 3 dni' })}
 </span>
 </div>
 <div className="grid grid-cols-3 gap-2">
 {dailyStats.map((stat, idx) => (
 <div key={idx} className="bg-white/95 dark:bg-slate-950/50 p-2.5 rounded-2xl border-0 shadow-xs flex flex-col items-center text-center">
 <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1.5">{stat.label}</span>
 <div className="flex flex-col items-center gap-0.5">
 {stat.tir !== null ? (
 <>
 <span className="text-xl font-black text-slate-700 dark:text-slate-200">{stat.tir}%</span>
 <span className="text-[8px] font-bold text-emerald-500 uppercase">TIR</span>
 </>
 ) : (
 <span className="text-xs font-bold text-slate-300">-</span>
 )}
 </div>
 <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 w-full grid grid-cols-2 gap-1">
 <div className="flex flex-col items-center justify-center">
 {stat.avg !== null ? (
 <span className="text-xs font-black text-amber-500">{stat.avg}</span>
 ) : (
 <span className="text-xs font-bold text-slate-300">-</span>
 )}
 <span className="text-[7px] font-bold text-slate-400 uppercase">{t('auto.ml_avg_short', { defaultValue: 'Śr.' })}</span>
 </div>
 <div className="flex flex-col items-center justify-center border-l border-slate-100 dark:border-slate-800">
 <span className="text-xs font-black text-indigo-500">{stat.bolus > 0 ? stat.bolus.toFixed(1) : '0'}</span>
 <span className="text-[7px] font-bold text-slate-400 uppercase">Jedn.</span>
 </div>
 </div>
 </div>
 ))}
 </div>
 </div>

 {/* Insulin Stacking Warning */}
 {mlResult.stackingAlert && mlResult.stackingAlert.isStacking && (
 <motion.div 
 initial={{ opacity: 0, y: 5 }}
 animate={{ opacity: 1, y: 0 }}
 className="bg-amber-500/15 border-0 rounded-2xl p-3 flex items-center gap-2.5 text-amber-600 dark:text-amber-300 w-full"
 >
 <AlertTriangle size={16} className="shrink-0 animate-bounce text-amber-500" />
 <span className="text-[10px] font-bold leading-snug">
 {t('auto.glikosense_stacking_warning', { min: mlResult.stackingAlert.timeAgoMin || 60, defaultValue: `Uwaga GlikoSense: Nakładanie wpisów insuliny (poprzedni sprzed ${mlResult.stackingAlert.timeAgoMin || 60} min).` })}
 </span>
 </motion.div>
 )}

 {/* Zaawansowana Analiza GlikoSense */}
 <div className="bg-white/95 dark:bg-slate-900/85 border-0 rounded-3xl p-4 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62)] w-full mt-4">
 <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-200/60 dark:border-slate-800">
 <Activity size={16} className="text-indigo-500" />
 <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
 {t('auto.zaawansowana_analiza_glikosense', { defaultValue: 'Zaawansowana Analiza GlikoSense' })}
 </span>
 </div>
 
 <div className={`grid grid-cols-1 ${glikosenseAnalysis.totalBasal > 0 ? 'md:grid-cols-2' : ''} gap-4`}>
 {/* Zmienność glikemii (CV i SD) */}
 <div className="bg-slate-100/80 dark:bg-slate-950/50 p-3 rounded-2xl border-0 flex flex-col items-center justify-center text-center">
 <h4 className={`text-[10px] font-black uppercase tracking-widest mb-1 ${glikosenseAnalysis.cv > 36 ? 'text-rose-500/80' : 'text-emerald-500/80'}`}>
 {t('auto.ml_cv_title', { defaultValue: 'Zmienność Glikemii (CV)' })}
 </h4>
 <span className={`text-4xl font-black tracking-tighter ${glikosenseAnalysis.cv > 36 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
 {glikosenseAnalysis.cv.toFixed(1)}
 <span className={`text-sm font-bold ${glikosenseAnalysis.cv > 36 ? 'text-rose-500/60' : 'text-emerald-500/60'}`}>%</span>
 </span>
 <p className={`mt-2 text-[10px] font-bold ${glikosenseAnalysis.cv > 36 ? 'text-rose-800/70 dark:text-rose-200/60' : 'text-emerald-800/70 dark:text-emerald-200/60'}`}>
 {t('auto.odchylenie_standardowe_sd', { defaultValue: 'Odchylenie standardowe (SD):' })} <strong className="font-black">{glikosenseAnalysis.sd.toFixed(1)} mg/dL</strong>
 </p>
 <p className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[9px] text-slate-500 dark:text-slate-400 leading-tight w-full">
 <strong className="text-slate-600 dark:text-slate-300">{t('auto.ml_cv_goal', { defaultValue: 'Cel: < 36%.' })}</strong> {t('auto.ml_cv_desc', { defaultValue: 'Zmienność glikemii (CV) określa stabilność odczytów w dzienniku. Zależy m.in. od czasu wpisów, składu posiłków (WBT) i rytmu dnia.' })}
 </p>
 </div>
 
 {/* Sekcja Bolus i Baza (tylko jeśli baza > 0, wg wymagań) */}
 {glikosenseAnalysis.totalBasal > 0 && (
 <div className="bg-slate-100/80 dark:bg-slate-950/50 p-3 rounded-2xl border-0 flex flex-col items-center justify-center text-center">
 <h4 className="text-[10px] font-black uppercase tracking-widest mb-1 text-indigo-500/80">
 Stosunek Bolus / Baza
 </h4>
 <div className="flex items-center gap-2 mt-1">
 <div className="text-center">
 <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">{glikosenseAnalysis.totalBolus.toFixed(1)}</span>
 <span className="text-[9px] font-bold text-slate-400 block uppercase">Bolus</span>
 </div>
 <div className="text-slate-300 font-black">:</div>
 <div className="text-center">
 <span className="text-lg font-black text-cyan-600 dark:text-cyan-400">{glikosenseAnalysis.totalBasal.toFixed(1)}</span>
 <span className="text-[9px] font-bold text-slate-400 block uppercase">Baza</span>
 </div>
 </div>
 </div>
 )}
 
 {/* Podsumowanie posiłków */}
 <div className={`col-span-1 ${glikosenseAnalysis.totalBasal > 0 ? 'md:col-span-2' : ''} grid grid-cols-2 gap-2 mt-2`}>
 {glikosenseAnalysis.mealStats.map((meal, idx) => {
 const delta = meal.avgDelta;
 const colorClass = delta <= 40 ? 'text-emerald-500' : delta <= 70 ? 'text-amber-500' : 'text-rose-500';
 const bgClass = delta <= 40 ? 'bg-emerald-500/10' : delta <= 70 ? 'bg-amber-500/10' : 'bg-rose-500/10';
 
 return (
 <div key={idx} className="bg-white/95 dark:bg-slate-950/60 p-2 rounded-2xl border-0 shadow-xs flex items-center justify-between">
 <div className="flex items-center gap-1.5">
 <div className={`p-1.5 rounded-full ${bgClass}`}>
 <span className="text-sm">{meal.icon}</span>
 </div>
 <span className="text-[9px] font-black text-slate-600 dark:text-slate-400 uppercase">{meal.name}</span>
 </div>
 <div className="text-right flex flex-col">
 <span className="text-[10px] font-black text-slate-700 dark:text-slate-300">{meal.avgCarbs}g W</span>
 <span className={`text-[9px] font-bold ${colorClass}`}>Δ {meal.avgDelta} mg/dL</span>
 </div>
 </div>
 );
 })}
 </div>
 </div>
 </div>

            {/* Sekcja Odkryte Wzorce i Reguły Metaboliczne */}
            <div className="bg-slate-50 dark:bg-slate-900/90 rounded-3xl p-4 shadow-md w-full transition-all">
              <button
                type="button"
                onClick={() => setIsPatternsExpanded(prev => !prev)}
                className="w-full flex items-center justify-between gap-2 text-left group focus:outline-none"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="p-1.5 bg-amber-500/10 dark:bg-amber-500/20 text-amber-500 rounded-full shrink-0">
                    <Dna size={16} />
                  </div>
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors leading-tight">
                      {t('auto.odkryte_wzorce_glikosense', { defaultValue: 'Odkryte Wzorce i Reguły' })}
                    </span>
                    <span className={cn(
                      "px-2 py-0.5 text-[9px] font-black uppercase rounded-full border shrink-0",
                      activePatterns.length > 0
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700"
                    )}>
                      {activePatterns.length > 0 ? activePatterns.length : t('auto.monitorowanie', { defaultValue: 'Aktywne uczenie' })}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-full group-hover:bg-amber-100 dark:group-hover:bg-amber-900/50 transition-colors shrink-0 whitespace-nowrap">
                  <span>{isPatternsExpanded ? (t('auto.zwin', { defaultValue: 'Zwiń' })) : (t('auto.pokaz_wzorce', { defaultValue: 'Pokaż wzorce' }))}</span>
                  {isPatternsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </div>
              </button>

              <AnimatePresence>
                {isPatternsExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: 'easeInOut' }}
                    className="overflow-hidden"
                  >
                    <div className="pt-3 mt-3 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
                      {activePatterns.length > 0 ? (
                        activePatterns.map((pat) => (
                          <div key={pat.id} className="flex items-start gap-3 bg-white dark:bg-slate-950/50 p-3 rounded-2xl shadow-sm">
                            <span className="text-xl shrink-0 mt-0.5">{pat.icon}</span>
                            <div className="flex-1">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <h4 className="text-xs font-black dark:text-white leading-tight">{pat.title}</h4>
                                <span className="text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                  {pat.tag}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug font-medium">{pat.desc}</p>
                              {(pat.lastSeenAt || pat.count) && (
                                <div className="flex items-center gap-1.5 mt-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500">
                                  {pat.lastSeenAt && (
                                    <span>
                                      {(() => {
                                        const days = Math.max(0, Math.floor((Date.now() - pat.lastSeenAt) / (24 * 60 * 60 * 1000)));
                                        if (days === 0) return t('auto.wzorzec_ostatnio_dzis', { defaultValue: 'Ostatnio: dziś' });
                                        if (days === 1) return t('auto.wzorzec_ostatnio_1_dzien', { defaultValue: 'Ostatnio: 1 dzień temu' });
                                        return t('auto.wzorzec_ostatnio_dni', { days, defaultValue: `Ostatnio: ${days} dni temu` });
                                      })()}
                                    </span>
                                  )}
                                  {pat.lastSeenAt && pat.count ? <span>•</span> : null}
                                  {pat.count ? <span>{pat.count}×</span> : null}
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-3.5 bg-white dark:bg-slate-950/50 rounded-2xl text-center">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                            {t('auto.brak_odkrytych_wzorcow_info', { defaultValue: 'Silnik GlikoSense stale analizuje Twoje reakcje na posiłki, aktywność i pory dnia. Nowo wykryte reguły (np. Zjawisko Brzasku, Efekt Pizzy, Bezwładność Weekendowa) pojawią się tutaj automatycznie.' })}
                          </p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

 {sanitizedInsights && sanitizedInsights.length > 0 && (
 <div className="bg-slate-50 dark:bg-slate-900/90 rounded-3xl p-4 shadow-md w-full transition-all">
 <button
 type="button"
 onClick={() => setIsInsightsExpanded(prev => !prev)}
 className="w-full flex items-center justify-between gap-2 text-left group focus:outline-none"
 >
 <div className="flex items-center gap-2.5 min-w-0 flex-1">
 <div className="p-1.5 bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-500 rounded-full shrink-0">
 <Sparkles size={16} />
 </div>
 <div className="flex items-center gap-2 min-w-0 flex-wrap">
 <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-tight">
 {t('auto.wnioski_glikosense', { defaultValue: 'Obserwacje GlikoSense' })}
 </span>
 <span className="px-2 py-0.5 text-[9px] font-black uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-full border border-indigo-500/20 shrink-0">
 {sanitizedInsights.length}
 </span>
 </div>
 </div>
 <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-full group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/50 transition-colors shrink-0 whitespace-nowrap">
 <span>{isInsightsExpanded ? (t('auto.zwin', { defaultValue: 'Zwiń' })) : (t('auto.pokaz_wnioski', { defaultValue: 'Pokaż obserwacje' }))}</span>
 {isInsightsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
 </div>
 </button>

 <AnimatePresence>
 {isInsightsExpanded && (
 <motion.div
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: 'auto' }}
 exit={{ opacity: 0, height: 0 }}
 transition={{ duration: 0.25, ease: 'easeInOut' }}
 className="overflow-hidden"
 >
 <div className="pt-3 mt-3 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
 {sanitizedInsights.map((insight, idx) => (
 <div key={idx} className="flex items-start gap-2.5 bg-white dark:bg-slate-950/50 p-2.5 rounded-2xl shadow-sm">
 <div className="mt-1 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
 <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400 leading-snug">{insight}</p>
 </div>
 ))}
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 )}
  </motion.div>
  ) : null}
  </AnimatePresence>
  <PixelAlertDialog
    isOpen={Boolean(confirmDialog)}
    onClose={() => setConfirmDialog(null)}
    onConfirm={() => {
      const action = confirmDialog?.onConfirm;
      setConfirmDialog(null);
      if (action) void action();
    }}
    title={confirmDialog?.title || ''}
    description={confirmDialog?.description}
    variant={confirmDialog?.variant || 'warning'}
    confirmLabel={t('common.confirm', { defaultValue: 'Potwierdź' })}
    cancelLabel={t('common.cancel', { defaultValue: 'Anuluj' })}
  />
  </div>
  </div>
 );
};
