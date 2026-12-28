import { useAuthStore } from '../stores/useAuthStore';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLogsStore } from "../stores/useLogsStore";
import { Download, Upload, Loader2, FileJson } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { loadLocalLogs, saveLocalLogs } from '../lib/localLogs';
import { dbService } from '../services/databaseService';

import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getEffectiveUid } from '../lib/utils';
import { UserSettings } from '../types';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { Capacitor } from '@capacitor/core';

async function saveJsonFile(filename: string, jsonStr: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = new Blob([jsonStr], { type: 'application/json' });

  // 1. Natywny arkusz udostępniania / zapisu (najlepszy na Androidzie APK i iOS)
  if (Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }

  // 2. Fallback: przeglądarkowe pobieranie pliku z opóźnionym revokeObjectURL (bezpieczniejsze dla WebView/Safari)
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'saved';
}

export default function LocalSync({ 
 settings,
 user: propUser
}: { 
 settings: UserSettings;
 user?: any;
}) {
  const authUser = useAuthStore(state => state.user);
  const user = propUser || authUser;

 const storeLogs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const [loading, setLoading] = useState(false);

 const getMergedLogs = async () => {
 const allMap = new Map<string, any>();
 const addAll = (arr: any[]) => {
   if (!Array.isArray(arr)) return;
   arr.forEach((l: any) => {
     if (l && l.id) allMap.set(l.id, l);
   });
 };
 const local = await loadLocalLogs().catch(() => []);
 const sqlite = await dbService.getLogs(100000).catch(() => []);
 addAll(sqlite);
 addAll(local);
 addAll(storeLogs || []);
 if (allMap.size > 0) {
   return Array.from(allMap.values()).sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
 }
 return local && local.length > 0 ? local : (storeLogs || []);
 };

 const handleExport = async () => {
 setLoading(true);
 try {
 const lsData: Record<string, string> = {};
 for (let i = 0; i < localStorage.length; i++) {
 const key = localStorage.key(i);
 if (key) {
 lsData[key] = localStorage.getItem(key) || '';
 }
 }
 
 const logs = await getMergedLogs();

 const exportData = {
 timestamp: Date.now(),
 logs,
 localStorage: lsData,
 settings: settings
 };

 const dataStr = JSON.stringify(exportData);
 const filename = `GlikoControl_Kopia_${new Date().toISOString().split('T')[0]}.json`;
 const outcome = await saveJsonFile(filename, dataStr);
 if (outcome !== 'cancelled') {
   toast.success(i18n.t('auto.zapisano_kopie_zapasowa', { defaultValue: "Zapisano kopię zapasową" }));
 }
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_podczas_eksportu', { defaultValue: i18n.t('auto.blad_podczas_eksportu', { defaultValue: "Błąd podczas eksportu." }) }));
 } finally {
 setLoading(false);
 }
 };

 const handleExportTrainingData = async () => {
 setLoading(true);
 try {
 const rawLogs = await getMergedLogs();
 const sanitizedLogs = rawLogs
 .map((l: any) => {
 const ts = typeof l.timestamp === 'number' ? l.timestamp : new Date(l.createdAt || 0).getTime();
 if (!ts || isNaN(ts)) return null;
 return {
 timestamp: ts,
 type: l.type || (l.bg ? 'glucose' : 'unknown'),
 value: typeof l.value === 'number' ? l.value : typeof l.bg === 'number' ? l.bg : Number(l.value || 0),
 ...(l.carbs !== undefined ? { carbs: l.carbs } : {}),
 ...(l.protein !== undefined ? { protein: l.protein } : {}),
 ...(l.fat !== undefined ? { fat: l.fat } : {}),
 ...(l.gi !== undefined ? { gi: l.gi } : {}),
 ...(l.intensity ? { intensity: l.intensity } : {}),
 ...(l.duration ? { duration: l.duration } : {}),
 ...(l.notes ? { notes: String(l.notes).slice(0, 120) } : {}),
 };
 })
 .filter(Boolean)
 .sort((a: any, b: any) => a.timestamp - b.timestamp);

 const payload = {
 exportedAt: Date.now(),
 format: 'glikocontrol-ml-v1',
 count: sanitizedLogs.length,
 logs: sanitizedLogs,
 };
 const filename = `GlikoControl_Trening_${new Date().toISOString().split('T')[0]}.json`;
 const outcome = await saveJsonFile(filename, JSON.stringify(payload));
 if (outcome !== 'cancelled') {
   toast.success(t('local_sync.training_export_ok', { defaultValue: `Wyeksportowano ${sanitizedLogs.length} wpisów do treningu AI` }));
 }
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_podczas_eksportu', { defaultValue: "Błąd podczas eksportu." }));
 } finally {
 setLoading(false);
 }
 };

 const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;

 setLoading(true);
 try {
 const text = await file.text();
 const parsed = JSON.parse(text);

 if (parsed.localStorage) {
 Object.keys(parsed.localStorage).forEach(key => {
 localStorage.setItem(key, parsed.localStorage[key]);
 });
 }

 if (parsed.logs && Array.isArray(parsed.logs)) {
  await saveLocalLogs(parsed.logs);
  try {
    await dbService.init();
    await dbService.saveMultipleLogs(parsed.logs);
  } catch (dbErr) {
    console.error("Failed to save imported logs to SQLite dbService:", dbErr);
  }
  useLogsStore.getState().setLogs(parsed.logs);
  window.dispatchEvent(new CustomEvent('localLogAddBatch', { detail: parsed.logs }));
  localStorage.setItem("lastSafeTimestamp", Date.now().toString());
  }

  if (parsed.settings && user) {
    try {
      await setDoc(
        doc(db, "users", getEffectiveUid(user), "settings", "profile"),
        parsed.settings,
        { merge: true }
      );
    } catch (e) {
      console.error("Zapis ustawień z kopii do nowej ścieżki nie powiódł się", e);
    }
  }

 toast.success(i18n.t('auto.pomyslnie_zaimportowano_odswie', { defaultValue: i18n.t('auto.pomyslnie_zaimportowano_o', { defaultValue: "Pomyślnie zaimportowano. Odświeżam..." }) }));
 setTimeout(() => {
 window.location.reload();
 }, 1500);
 } catch (err) {
 console.error(err);
 toast.error(i18n.t('auto.blad_formatu_pliku_lub_blad_im', { defaultValue: i18n.t('auto.blad_formatu_pliku_lub_bl', { defaultValue: "Błąd formatu pliku lub błąd importu" }) }));
 } finally {
 setLoading(false);
 e.target.value = ''; // reset
 }
 };

 return (
 <div className="flex flex-col gap-2 p-4 bg-slate-100/85 dark:bg-slate-800/80 rounded-2xl border-0 shadow-xs glass-target">
 <div className="flex items-center gap-3 mb-2">
 <FileJson className="text-emerald-500" size={20} />
 <span className="text-xs font-bold dark:text-white">{t('auto.kopia_zapasowa_offline_plik', { defaultValue: 'Kopia Zapasowa Offline (Plik)' })}</span>
 </div>
 <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mb-2">
 
 {t('auto.bezpieczny_sposób_na_przeniesienie_', { defaultValue: i18n.t('auto.bezpieczny_sposob_na_prze', { defaultValue: "Bezpieczny sposób na przeniesienie danych (ustawień, dziennika, układu kafelków) między przeglądarką (PWA) a aplikacją (APK) bez użycia chmury. Dodatkowo działa to jako lokalny backup w razie awarii." }) })}
 </p>

 <div className="grid grid-cols-2 gap-2 mt-2">
 <button 
 onClick={handleExport}
 disabled={loading}
 className="bg-emerald-500 text-white rounded-xl p-3 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all"
 >
 {loading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} 
 
 {t('auto.zapisz_plik', { defaultValue: 'Zapisz Plik' })}
 </button>
 
 <label className="bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl p-3 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all cursor-pointer">
 {loading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} 
 
 {t('auto.wgraj_plik', { defaultValue: 'Wgraj Plik' })}
 <input 
 type="file" 
 accept=".json"
 onChange={handleImport}
 className="hidden"
 />
 </label>
 </div>

 <button
 type="button"
 onClick={handleExportTrainingData}
 disabled={loading}
 className="mt-1 w-full bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 rounded-xl p-2.5 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
 >
 {loading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
 {t('local_sync.export_training_btn', { defaultValue: 'Eksportuj dane treningowe AI (JSON)' })}
 </button>
 </div>
 );
}


