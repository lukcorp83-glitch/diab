import { useEffect, useState } from 'react';
import { LogEntry } from '../types';
import { useAppStore } from '../stores/useAppStore';
import { notificationService } from '../services/notificationService';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

export function useNightscoutWorker(user: any, nsUrl: string, nsSecret: string, userSettingsRef: any, deletedNsIdsRef: any) {
  const [nsLogs, setNsLogs] = useState<LogEntry[]>([]);
  const [nsDeviceStatus, setNsDeviceStatus] = useState<any>(null);

  useEffect(() => {
    const handleNsLogDelete = (e: any) => {
      const id = e.detail?.id;
      const nsId = e.detail?.nsId;
      setNsLogs(prev => prev.filter(l => l.id !== id && (!nsId || l.nsId !== nsId) && l.id !== nsId && (!l.nsId || l.nsId !== id)));
    };
    window.addEventListener('nsLogDelete', handleNsLogDelete);

    const effectiveUrl = nsUrl || (typeof window !== 'undefined' ? localStorage.getItem('nightscout_url') || '' : '');
    console.log("==== HOOK: useEffect uruchomiony ====", { user: !!user, nsUrl: effectiveUrl });
    if (!effectiveUrl) {
      console.log("==== HOOK: Brak Nightscout URL, przerywam ====");
      return;
    }

    console.log("==== HOOK: Tworzę workera ====");
    const worker = new Worker(new URL('../workers/nightscout.worker.ts', import.meta.url), { type: 'module' });
    console.log("==== HOOK: Worker utworzony ====", worker);

    worker.onmessage = (e) => {
      const { type, payload } = e.data;

                      if (type === 'SYNC_SUCCESS') {
          // --- SMART EQUIPMENT DETECTION ---
          if (userSettingsRef.current?.smartEquipmentDetection) {
            import('../lib/smartEquipment').then(({ detectSmartEquipmentChanges }) => {
              // Odczytujemy ostatni ZNANY PRAWIDŁOWY poziom zbiorniczka (> 0)
              const prevRaw = localStorage.getItem('last_known_reservoir');
              const prevReservoir = prevRaw ? parseFloat(prevRaw) : undefined;
              
              const rawRes = payload.deviceStatus?.reservoir;
              const hasValidNewRes = typeof rawRes === 'number' && !isNaN(rawRes) && rawRes > 0;
              const newReservoir = hasValidNewRes ? rawRes : undefined;

              // Analizujemy zmianę: porównujemy nowy poziom z ostatnim zapamiętanym prawidłowym poziomem
              const { triggerReservoir, triggerSensor } = detectSmartEquipmentChanges(
                newReservoir, 
                prevReservoir, 
                payload.entries || [], 
                userSettingsRef.current,
                payload.treatments || []
              );

              // Zapisujemy poziom TYLKO gdy jest to prawidłowy, fizyczny stan pompy (> 0)
              // Jeśli przez jakiś czas nie ma danych lub odczyt jest pusty/0, NIE nadpisujemy pamięci zerem!
              if (hasValidNewRes && newReservoir !== undefined) {
                localStorage.setItem('last_known_reservoir', newReservoir.toString());
                localStorage.setItem('last_known_reservoir_time', Date.now().toString());
              }

              if (triggerReservoir) {
                window.dispatchEvent(new CustomEvent('smart-equipment-trigger', { detail: 'reservoir' }));
              }
              if (triggerSensor) {
                window.dispatchEvent(new CustomEvent('smart-equipment-trigger', { detail: 'sensor' }));
              }
            });
          }
          // ---------------------------------
          if (payload.deviceStatus) {
           setNsDeviceStatus(prev => {
               if (!prev || JSON.stringify(prev) !== JSON.stringify(payload.deviceStatus)) {
                 return payload.deviceStatus;
               }
               return prev;
             });
        }

        const uniqueNSLogs: LogEntry[] = [];
        const seen = new Set<string>();

        const allLogs = [...(payload.entries || []), ...(payload.treatments || [])];
        allLogs.forEach((n: LogEntry) => {
          const key = n.id || (n.timestamp + n.type + (n.value || ''));
          if (!seen.has(key)) {
            seen.add(key);
            uniqueNSLogs.push(n);
          }
        });

        const newLogsToSync = uniqueNSLogs.filter((newLog) => {
          if (!deletedNsIdsRef.current) return true;
          if (newLog.id && deletedNsIdsRef.current.has(newLog.id)) return false;
          if (newLog.nsId && deletedNsIdsRef.current.has(newLog.nsId)) return false;
          if ((newLog as any)._id && deletedNsIdsRef.current.has((newLog as any)._id)) return false;
          return true;
        });

        if (newLogsToSync.length > 0) {
          console.log(`Worker synced ${newLogsToSync.length} new records to memory`);
          setNsLogs((prev) => {
            const all = [...prev, ...newLogsToSync];
            const uniqueMap = new Map();
            all.forEach(log => {
                const key = log.id || (log.timestamp + log.type + (log.value || ''));
                uniqueMap.set(key, log);
            });
            return Array.from(uniqueMap.values()).sort((a, b) => b.timestamp - a.timestamp).slice(0, 45000);
          });
        }
        
        useAppStore.getState().setSyncStatus({ status: "success", lastSync: Date.now() });
        window.dispatchEvent(new CustomEvent("nightscout-sync-result", { detail: { success: true } }));
      }

      if (type === 'SYNC_ERROR') {
        console.error("Worker sync error:", payload);
        useAppStore.getState().setSyncStatus({ status: "error", lastSync: Date.now() });
        window.dispatchEvent(new CustomEvent("nightscout-sync-result", { detail: { success: false, payload } }));
      }
    };

    if (nsUrl) {
      worker.postMessage({ type: 'START_SYNC', payload: { url: nsUrl, secret: nsSecret, intervalMs: 5 * 60 * 1000, count: 3500 } });
      useAppStore.getState().setSyncStatus({ status: "syncing", lastSync: useAppStore.getState().syncStatus.lastSync });
    }

    const handleForceSync = (e?: any) => {
      console.log("==== HOOK: Zdarzenie force-nightscout-sync otrzymane! ====", e);
      const urlToUse = e?.detail?.url || nsUrl;
      const secretToUse = e?.detail?.secret !== undefined ? e.detail.secret : nsSecret;
      
      if (!urlToUse) {
         console.warn("==== HOOK: Brak URL do synchronizacji ====");
         return;
      }

      console.log("Force sync manually triggered (Worker)", { urlToUse });
      useAppStore.getState().setSyncStatus({ status: "syncing", lastSync: useAppStore.getState().syncStatus.lastSync });
      worker.postMessage({ type: 'STOP_SYNC' });
      worker.postMessage({ type: 'START_SYNC', payload: { url: urlToUse, secret: secretToUse, intervalMs: 5 * 60 * 1000, count: 3500 } });
    };

    console.log("==== HOOK: Rejestruję event listener na force-nightscout-sync ====");
    window.addEventListener("force-nightscout-sync", handleForceSync);
    
    const handleHypoAlert = (e: any) => {
      if (userSettingsRef.current?.notificationsEnabled === false) return;
      if (localStorage.getItem('notificationsEnabled') === 'false') return;

      const prefs = userSettingsRef.current?.notificationPrefs;
      // Jeśli użytkownik wyłączył alerty hipo (albo w NotificationCenter jako 'hypo', albo w profilu jako 'hypoProtection') - anuluj
      if (prefs?.hypo === false || prefs?.hypoProtection === false) return;

      try {
        const rawPrefs = localStorage.getItem('notificationPrefs');
        if (rawPrefs) {
          const p = JSON.parse(rawPrefs);
          if (p.hypo === false || p.hypoProtection === false) return;
        }
      } catch (err) {}

      const payload = e?.detail;
      const latestBg = payload?.predictionCurve?.[0]?.value;
      const pred1h = payload?.predictedNextHour;
      const trough = payload?.predictedTrough?.value;

      // Jeśli aktualny cukier już jest niski (<= 70), standardowy alarm glikemii już go obsługuje - unikamy zdublowania
      if (latestBg && latestBg <= 70) {
        console.log(`[HypoProtection] Zignorowano alert: aktualny cukier (${latestBg} mg/dL) jest już w hipo (obsługiwany przez główny alarm)`);
        return;
      }

      // Jeśli aktualny cukier jest wysoki (>130) i prognoza nie wykazuje drastycznego spadku <80, zignoruj alert
      if (latestBg && latestBg > 130 && (pred1h === undefined || pred1h >= 80)) {
        console.log(`[HypoProtection] Zignorowano fałszywy alert: aktualny cukier jest wysoki (${latestBg} mg/dL)`);
        return;
      }

      if (trough !== undefined && trough >= 80 && (pred1h === undefined || pred1h >= 80)) {
        console.log(`[HypoProtection] Zignorowano alert: prognoza jest bezpieczna (trough: ${trough} mg/dL)`);
        return;
      }

      const lastSent = parseInt(localStorage.getItem('last_hypo_protect_alert') || '0', 10);
      if (Date.now() - lastSent > 60 * 60 * 1000) {
        localStorage.setItem('last_hypo_protect_alert', Date.now().toString());
        notificationService.sendHypoProtectionAlert();
      }
    };
    window.addEventListener("glikosense_hypo_alert", handleHypoAlert);

    let lastForegroundPollAt = 0;
    const handleForegroundPoll = () => {
      const now = Date.now();
      if (now - lastForegroundPollAt < 20 * 1000) return;
      lastForegroundPollAt = now;
      if (!nsUrl) return;
      worker.postMessage({ type: 'POLL_NOW' });
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        console.log("App returned to foreground, triggering quick Nightscout poll...");
        handleForegroundPoll();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleVisibilityChange);

    let appStateListener: any = null;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          console.log("[Native] App returned to active state, triggering quick Nightscout poll...");
          handleForegroundPoll();
        }
      }).then(l => { appStateListener = l; });
    }

    return () => {
      worker.postMessage({ type: 'STOP_SYNC' });
      worker.terminate();
      window.removeEventListener("force-nightscout-sync", handleForceSync);
      window.removeEventListener("glikosense_hypo_alert", handleHypoAlert);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleVisibilityChange);
      if (appStateListener && appStateListener.remove) {
        appStateListener.remove();
      }
      window.removeEventListener('nsLogDelete', handleNsLogDelete);
    };
  }, [user, nsUrl, nsSecret, userSettingsRef, deletedNsIdsRef]);

  return { nsLogs, setNsLogs, nsDeviceStatus };
}



