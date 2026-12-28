import {
  getEffectiveUid,
  getEffectiveIOB as getEffectiveIOBUtils,
  getMealAbsorptionTime,
  calculateCOB,
  getCumulativeAbsorption,
} from "./lib/utils";
import { Capacitor, registerPlugin } from "@capacitor/core";
const MaterialYou: any = Capacitor.Plugins?.MaterialYou || registerPlugin("MaterialYou");
import { App as CapacitorApp } from "@capacitor/app";
import { toast } from "react-hot-toast";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useAuthStore } from './stores/useAuthStore';
import { useAppStore } from './stores/useAppStore';
import { useShallow } from 'zustand/react/shallow';
import {
  Zap, Sun, Moon, LogIn, Facebook,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { auth, db } from "./lib/firebase";
import { dbService } from "./services/databaseService";
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, signOut, GoogleAuthProvider, FacebookAuthProvider, OAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, sendPasswordResetEmail, signInWithCredential, browserPopupRedirectResolver,
} from "firebase/auth";
import {
  collection, query, addDoc, serverTimestamp, doc, setDoc,
} from "firebase/firestore";
import {
  UserSettings,
} from "./types";
import { geminiService } from "./services/gemini";
import { APP_VERSION, IS_BETA_CHANNEL } from "./constants";
import { notificationService } from "./services/notificationService";
import { nightscoutService } from "./services/nightscout";
import { healthService } from "./services/healthService";
import { useNightscoutWorker } from "./hooks/useNightscoutWorker";
import { loadLocalLogs, saveLocalLogs, deleteLocalLog } from "./lib/localLogs";
import { logoutWithGuestCleanup } from "./lib/authCleanup";
import { downloadCloudPackage, uploadCloudPackage } from "./components/CloudPackageSync";
import { useGlucoseAlerts } from "./hooks/useGlucoseAlerts";
import { NotificationBridge } from './lib/notificationBridge';
import { useMealPlateStore, addAiItemToPlate } from "./stores/useMealPlateStore";
import { checkAndNotifyPumpBolus, checkAndNotifyNewMeal, checkPreBolusHypoShield, trackAdaptivePreBolusTrend } from "./services/preBolusService";
import { useLogsStore } from "./stores/useLogsStore";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNightscoutSettings, useUserSettings, usePumpStatus } from "./hooks/queries/useProfileData";
import { useGlikoServer } from "./hooks/useGlikoServer";
import { useAppSubscriptions } from "./hooks/useAppSubscriptions";

import Logo from "./components/Logo";
import GlikoControlLogo from "./components/LogoAnimation";
import { CURRENT_VERSION } from "./constants/versions";

import { GlucoseAlarmModal } from "./components/GlucoseAlarmModal";
import { SmartEquipmentModal } from "./components/SmartEquipmentModal";
import { ParentalPinModal } from "./components/ParentalPinModal";
import { AppLayout } from "./components/app/AppLayout";
import { AppContent } from "./components/app/AppContent";
import { LocalNotifications } from "@capacitor/local-notifications";
import { recordMedicationTaken } from "./lib/medicationManager";
import AiScanningOverlay from "./components/common/AiScanningOverlay";

import { Haptics } from "./lib/haptics";
import { useTranslation } from "react-i18next";
import i18n from "./i18n";
import { cn } from "./lib/utils";
import { handleBackPress } from "./lib/modalStack";



const GoogleIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
    />
  </svg>
);

const EMPTY_ARRAY: any[] = [];

export default function App() {
  const {
    showSplash, isShortcutMode, activeTab, authError, theme, initialAction,
    isOffline, syncStatus, showTutorial, showChangelog, showPrivacyPopup,
    showStatusPopup, privacyLoading, direction, isSidebarOpen, isKeyboardOpen,
    setShowSplash, setIsShortcutMode, setActiveTab, setAuthError, setTheme,
    setInitialAction, setIsOffline, setSyncStatus, setShowTutorial,
    setShowChangelog, setShowPrivacyPopup, setShowStatusPopup, setPrivacyLoading,
    setDirection, setIsSidebarOpen, setIsKeyboardOpen,
    email, setEmail, password, setPassword, assistantMessages, setAssistantMessages,
    isAssistantTyping, setIsAssistantTyping, wsDevices, setWsDevices, mealProgress, setMealProgress
  } = useAppStore(useShallow((s) => ({
    showSplash: s.showSplash,
    isShortcutMode: s.isShortcutMode,
    activeTab: s.activeTab,
    authError: s.authError,
    theme: s.theme,
    initialAction: s.initialAction,
    isOffline: s.isOffline,
    syncStatus: s.syncStatus,
    showTutorial: s.showTutorial,
    showChangelog: s.showChangelog,
    showPrivacyPopup: s.showPrivacyPopup,
    showStatusPopup: s.showStatusPopup,
    privacyLoading: s.privacyLoading,
    direction: s.direction,
    isSidebarOpen: s.isSidebarOpen,
    isKeyboardOpen: s.isKeyboardOpen,
    setShowSplash: s.setShowSplash,
    setIsShortcutMode: s.setIsShortcutMode,
    setActiveTab: s.setActiveTab,
    setAuthError: s.setAuthError,
    setTheme: s.setTheme,
    setInitialAction: s.setInitialAction,
    setIsOffline: s.setIsOffline,
    setSyncStatus: s.setSyncStatus,
    setShowTutorial: s.setShowTutorial,
    setShowChangelog: s.setShowChangelog,
    setShowPrivacyPopup: s.setShowPrivacyPopup,
    setShowStatusPopup: s.setShowStatusPopup,
    setPrivacyLoading: s.setPrivacyLoading,
    setDirection: s.setDirection,
    setIsSidebarOpen: s.setIsSidebarOpen,
    setIsKeyboardOpen: s.setIsKeyboardOpen,
    email: s.email,
    setEmail: s.setEmail,
    password: s.password,
    setPassword: s.setPassword,
    assistantMessages: s.assistantMessages,
    setAssistantMessages: s.setAssistantMessages,
    isAssistantTyping: s.isAssistantTyping,
    setIsAssistantTyping: s.setIsAssistantTyping,
    wsDevices: s.wsDevices,
    setWsDevices: s.setWsDevices,
    mealProgress: s.mealProgress,
    setMealProgress: s.setMealProgress,
  })));
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { user, loading, initAuthListener } = useAuthStore();
  useAppSubscriptions(user);
  const { data: fbPumpStatus = null } = usePumpStatus(user);
  const { data: userSettings = null } = useUserSettings(user) as any;
  const { data: nsSettings } = useNightscoutSettings(user);
  const lastDeviceSyncKeyRef = useRef<string>('');

  useEffect(() => {
    if (userSettings) {
      notificationService.updateDeviceReminders(userSettings);
      if (userSettings.medications) {
        notificationService.scheduleMedicationReminders(userSettings.medications);
      }
      if (Capacitor.isNativePlatform() && userSettings.apkSystemNotificationsEnabled !== undefined) {
        NotificationBridge.setOngoingNotificationEnabled({ enabled: userSettings.apkSystemNotificationsEnabled }).catch(() => {});
      }
    }
  }, [userSettings]);
  
  const userSettingsRef = useRef(userSettings);
  useEffect(() => { userSettingsRef.current = userSettings; }, [userSettings]);
  const deletedNsIdsRef = useRef<Set<string>>((() => {
    try {
      // Jednorazowe oczyszczenie zanieczyszczonej czarnej listy (spowodowanej błędnym usuwaniem logów po wypadnięciu ze snapshotu Firestore)
      if (!localStorage.getItem('diab_cleaned_false_deleted_ids_v1')) {
        localStorage.removeItem('diab_deleted_ns_ids');
        localStorage.setItem('diab_cleaned_false_deleted_ids_v1', 'true');
        console.log('[App] Wyczyszczono zanieczyszczoną czarną listę usuniętych ID (naprawa brakujących dni w statystykach).');
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('force-nightscout-sync'));
        }, 1500);
        return new Set<string>();
      }
      const stored = localStorage.getItem('diab_deleted_ns_ids');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch (e) {
      console.warn("Failed to load deleted NS ids synchronously", e);
    }
    return new Set<string>();
  })());

  const { nsLogs, nsDeviceStatus } = useNightscoutWorker(
    user, 
    nsSettings?.url || "", 
    nsSettings?.secret || "", 
    userSettingsRef, 
    deletedNsIdsRef
  );
  
    // Pamiętamy ostatni prawidłowy poziom zbiorniczka pompy (> 0) w pamięci podręcznej i localStorage,
    // aby chwilowy brak danych z Nightscout / rozłączenie pompy nie zerowało wartości na 0J.
    const lastValidReservoir = useMemo(() => {
      if (nsDeviceStatus?.reservoir !== undefined && nsDeviceStatus.reservoir > 0) {
        try { localStorage.setItem('last_valid_reservoir', nsDeviceStatus.reservoir.toString()); } catch (e) {}
        return nsDeviceStatus.reservoir;
      }
      if (fbPumpStatus?.reservoir !== undefined && fbPumpStatus.reservoir > 0) {
        try { localStorage.setItem('last_valid_reservoir', fbPumpStatus.reservoir.toString()); } catch (e) {}
        return fbPumpStatus.reservoir;
      }
      try {
        const cached = localStorage.getItem('last_valid_reservoir') || localStorage.getItem('last_known_reservoir');
        if (cached) {
          const val = parseFloat(cached);
          if (!isNaN(val) && val > 0) return val;
        }
      } catch (e) {}
      return undefined;
    }, [nsDeviceStatus?.reservoir, fbPumpStatus?.reservoir]);

    const pumpStatus = {
      ...(fbPumpStatus || {}),
      ...(nsDeviceStatus || {}),
      // Zabezpieczenie przed uciętymi payloadami z Nightscout: zachowujemy ostatni znany stan zbiornika zamiast 0
      reservoir: (nsDeviceStatus?.reservoir !== undefined && nsDeviceStatus.reservoir > 0)
        ? nsDeviceStatus.reservoir
        : ((fbPumpStatus?.reservoir !== undefined && fbPumpStatus.reservoir > 0)
            ? fbPumpStatus.reservoir
            : lastValidReservoir),
      battery: nsDeviceStatus?.battery !== undefined ? nsDeviceStatus.battery : (fbPumpStatus?.battery || 0),
      activeInsulin: nsDeviceStatus?.activeInsulin !== undefined ? nsDeviceStatus.activeInsulin : (fbPumpStatus?.activeInsulin || 0)
    };
  
  const mainRef = useRef<HTMLDivElement>(null);
    const { logs, setLogs } = useLogsStore();
    const [sqliteLogs, setSqliteLogs] = useState<any[]>([]);
    
    const reloadDbLogs = async () => {
      try {
        let loadedLogs = await dbService.getLogs(60000);
        let idbLogs: any[] = [];
        try {
          idbLogs = await loadLocalLogs();
        } catch (idbErr) {
          console.warn('[App] Błąd odczytu IndexedDB:', idbErr);
        }

        // Pancerne łączenie obu baz na telefonie: SQLite + IndexedDB
        if (idbLogs && idbLogs.length > 0) {
          const combinedMap = new Map<string, any>();
          idbLogs.forEach((l: any) => { if (l && l.id) combinedMap.set(l.id, l); });
          loadedLogs.forEach((l: any) => { if (l && l.id) combinedMap.set(l.id, l); });
          const merged = Array.from(combinedMap.values()).sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));

          if (merged.length > loadedLogs.length) {
            console.log(`[App] Odtworzono pełniejszą historię z IndexedDB (${merged.length} vs ${loadedLogs.length}) do SQLite`);
            dbService.saveMultipleLogs(merged).catch(() => {});
          }
          if (merged.length > idbLogs.length) {
            saveLocalLogs(merged).catch(() => {});
          }
          loadedLogs = merged;
        } else if (loadedLogs.length > 0) {
          // Jeśli IndexedDB było puste, natychmiast uzupełniamy je ze SQLite
          saveLocalLogs(loadedLogs).catch(() => {});
        }

        if (deletedNsIdsRef.current && deletedNsIdsRef.current.size > 0) {
          loadedLogs = loadedLogs.filter((l: any) => {
            if (l.id && deletedNsIdsRef.current.has(l.id)) return false;
            if (l.nsId && deletedNsIdsRef.current.has(l.nsId)) return false;
            if (l._id && deletedNsIdsRef.current.has(l._id)) return false;
            return true;
          });
        }

        setSqliteLogs(loadedLogs);
        if (loadedLogs.length > 0) {
          useLogsStore.getState().setLogs(loadedLogs);
        }
      } catch (dbErr) {
        console.error('[App] Błąd odświeżania logów z bazy danych:', dbErr);
      }
    };

    // Inicjalizacja bazy SQLite oraz nasłuch wybudzenia z tła (Foreground Resume)
    useEffect(() => {
      const initDB = async () => {
        try {
          await dbService.init();
          await reloadDbLogs();
        } catch (dbErr) {
          console.error('[App] Błąd inicjalizacji bazy danych:', dbErr);
          try {
            let idbLogs = await loadLocalLogs();
            if (idbLogs && idbLogs.length > 0) {
              if (deletedNsIdsRef.current && deletedNsIdsRef.current.size > 0) {
                idbLogs = idbLogs.filter((l: any) => {
                  if (l.id && deletedNsIdsRef.current.has(l.id)) return false;
                  if (l.nsId && deletedNsIdsRef.current.has(l.nsId)) return false;
                  if (l._id && deletedNsIdsRef.current.has(l._id)) return false;
                  return true;
                });
              }
              setSqliteLogs(idbLogs);
              useLogsStore.getState().setLogs(idbLogs);
            }
          } catch (e) {}
        }
      };
      initDB();

      // Natychmiastowe odświeżenie danych po powrocie do aplikacji (odblokowanie telefonu / przełączenie z innej apki)
      const handleAppResume = () => {
        console.log('[App] Wybudzenie aplikacji – natychmiastowe odświeżenie bazy SQLite i Nightscout');
        reloadDbLogs();
        window.dispatchEvent(new CustomEvent('force-nightscout-sync'));
      };

      let appStateListener: any = null;
      if (Capacitor.isNativePlatform()) {
        CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            handleAppResume();
          }
        }).then(l => { appStateListener = l; });
      }

      const handleVisibility = () => {
        if (!document.hidden) {
          handleAppResume();
        }
      };
      document.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener('focus', handleAppResume);

      return () => {
        if (appStateListener && appStateListener.remove) {
          appStateListener.remove();
        }
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('focus', handleAppResume);
      };
    }, []);

    // Cichy nasłuch na natychmiastowe aktualizacje lokalne (Optimistic UI) - naprawia niewidzialne wkłucia/sensory
    useEffect(() => {
      const handleLocalAdd = (e: any) => {
        if (!e.detail) return;
        setSqliteLogs(prev => [e.detail, ...prev]);
        useLogsStore.getState().addLog(e.detail);
        try {
          dbService.addLog(e.detail).catch(() => {});
        } catch (err) {}
      };
      const handleLocalAddBatch = (e: any) => {
        if (!e.detail || !Array.isArray(e.detail)) return;
        setSqliteLogs(prev => [...e.detail, ...prev]);
        useLogsStore.getState().addLogs(e.detail);
        try {
          dbService.saveMultipleLogs(e.detail).catch(() => {});
        } catch (err) {}
      };
      const handleLocalUpdate = (e: any) => {
        const detail = e.detail || {};
        const id = detail.id;
        const updates = detail.updates || detail;
        if (!id) return;
        useLogsStore.getState().updateLog(id, updates);
        setSqliteLogs(prev => prev.map(l => (l.id === id || l.nsId === id || (l as any)._id === id) ? { ...l, ...updates } : l));
      };
      const handleLocalDelete = (e: any) => {
        const id = e.detail?.id;
        const nsId = e.detail?.nsId;
        if (id) useLogsStore.getState().removeLog(id);
        if (nsId) useLogsStore.getState().removeLog(nsId);
        setSqliteLogs(prev => prev.filter(l => l.id !== id && (!nsId || l.nsId !== nsId) && l.id !== nsId && (!l.nsId || l.nsId !== id)));
        if (deletedNsIdsRef.current) {
          if (id) deletedNsIdsRef.current.add(id);
          if (nsId) deletedNsIdsRef.current.add(nsId);
          // Persist to localStorage to prevent Nightscout from reviving it across app restarts
          try {
            const arr = Array.from(deletedNsIdsRef.current);
            // Keep only the last 1000 deleted IDs to prevent localStorage bloat
            if (arr.length > 1000) arr.splice(0, arr.length - 1000);
            localStorage.setItem('diab_deleted_ns_ids', JSON.stringify(arr));
          } catch (err) {}
        }
        // Trwałe usunięcie ze SQLite i IndexedDB dla 100% gwarancji
        if (id) {
          dbService.deleteLog(id).catch(() => {});
          deleteLocalLog(id).catch(() => {});
        }
        if (nsId && nsId !== id) {
          dbService.deleteLog(nsId).catch(() => {});
          deleteLocalLog(nsId).catch(() => {});
        }
        // Aby odświeżenie działało natychmiast, potrzebujemy usunąć też z nsLogs
        window.dispatchEvent(new CustomEvent('nsLogDelete', { detail: { id, nsId } }));
      };

      window.addEventListener('localLogAdd', handleLocalAdd);
      window.addEventListener('localLogAddBatch', handleLocalAddBatch);
      window.addEventListener('localLogUpdate', handleLocalUpdate);
      window.addEventListener('localLogDelete', handleLocalDelete);

      return () => {
        window.removeEventListener('localLogAdd', handleLocalAdd);
        window.removeEventListener('localLogAddBatch', handleLocalAddBatch);
        window.removeEventListener('localLogUpdate', handleLocalUpdate);
        window.removeEventListener('localLogDelete', handleLocalDelete);
      };
    }, []);

    const { data: fbLogs = EMPTY_ARRAY, isFetched: isFbLogsFetched } = useQuery({ 
      queryKey: ['fbLogs', user ? getEffectiveUid(user) : ''], 
      enabled: !!user, 
      queryFn: () => EMPTY_ARRAY 
    });

    // Cichy zapis nowych danych z chmury i Nightscout do lokalnej bazy SQLite (Local-First)
    const lastSavedMaxTimestampRef = useRef<number>(0);
    const isSavingDbRef = useRef<boolean>(false);
    useEffect(() => {
      if ((!fbLogs || fbLogs.length === 0) && (!nsLogs || nsLogs.length === 0)) return;
      const timeoutId = setTimeout(async () => {
        if (isSavingDbRef.current) return;
        const recentCutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
        const toSave = [...(fbLogs || []), ...(nsLogs || [])].filter(l => {
          const ts = l.timestamp || l.createdAt || 0;
          const isTreatment = l.type === 'bolus' || l.type === 'meal' || l.type === 'site_change' || l.type === 'sensor_change';
          // Odczyty CGM zachowujemy do 90 dni (pełny kwartał na potrzeby statystyk i TIR), a zabiegi (węglowodany, insulina, wkłucia/sensory)
          // zapisujemy do bazy SQLite zawsze, aby były w 100% dostępne w statystykach i kalendarzu na telefonie
          if (!isTreatment && ts < recentCutoff && lastSavedMaxTimestampRef.current > 0) return false;
          if (deletedNsIdsRef.current) {
            if (l.id && deletedNsIdsRef.current.has(l.id)) return false;
            if (l.nsId && deletedNsIdsRef.current.has(l.nsId)) return false;
            if (l._id && deletedNsIdsRef.current.has(l._id)) return false;
          }
          return true;
        });

        if (toSave.length > 0) {
          isSavingDbRef.current = true;
          try {
            lastSavedMaxTimestampRef.current = Math.max(lastSavedMaxTimestampRef.current, ...toSave.map(x => x.timestamp || 0));
            // Pancerne podwójne utrwalenie na telefonie: SQLite + IndexedDB
            await Promise.all([
              dbService.saveMultipleLogs(toSave).catch(() => {}),
              saveLocalLogs(toSave).catch(() => {})
            ]);
            // Zaktualizuj pamięć podręczną sqliteLogs, by pełna historia była natychmiast trwała
            setSqliteLogs(prev => {
              const map = new Map();
              prev.forEach(item => { if (item?.id) map.set(item.id, item); });
              toSave.forEach(item => { if (item?.id) map.set(item.id, item); });
              return Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            });
          } catch (e) {
            console.warn("Background DB save failed", e);
          } finally {
            isSavingDbRef.current = false;
          }
        }
      }, 5000);
      return () => clearTimeout(timeoutId);
    }, [fbLogs, nsLogs]);

    // Automatyczne przywracanie historii z dziennej paczki zapasowej w chmurze (syncPackage/latest)
    // Wykorzystujemy tę samą paczkę, którą aplikacja codziennie wysyła do Firebase, w drugą stronę!
    useEffect(() => {
      if (!user) return;
      const autoRestoreCloudData = async () => {
        const isRestoring = localStorage.getItem('auto_cloud_restore_active');
        if (isRestoring) return;

        const currentLogs = logs || [];
        const localLogsCount = Math.max(sqliteLogs?.length || 0, currentLogs.length);

        // Sprawdzamy ile dni historii mamy faktycznie na telefonie
        let historyDaysSpan = 0;
        if (currentLogs.length > 0) {
          const earliest = currentLogs[currentLogs.length - 1]?.timestamp || currentLogs[currentLogs.length - 1]?.createdAt || 0;
          const latest = currentLogs[0]?.timestamp || currentLogs[0]?.createdAt || Date.now();
          historyDaysSpan = Math.round((latest - earliest) / (1000 * 60 * 60 * 24));
        }

        // Sprawdzamy co maksymalnie 4 godziny, aby niepotrzebnie nie obciążać zapytań
        const lastCheck = Number(localStorage.getItem('last_cloud_package_restore_check') || 0);
        const FOUR_HOURS = 4 * 60 * 60 * 1000;

        // Jeśli na telefonie brakuje historii (mniej niż 14 dni LUB mniej niż 150 wpisów):
        if ((localLogsCount < 150 || historyDaysSpan < 14) && (Date.now() - lastCheck > FOUR_HOURS)) {
          console.log(`[App] Wykryto niepełną historię lokalną (${localLogsCount} wpisów, ${historyDaysSpan} dni). Przywracam z dziennej paczki zapasowej (syncPackage/latest)...`);
          localStorage.setItem('auto_cloud_restore_active', 'true');
          localStorage.setItem('last_cloud_package_restore_check', Date.now().toString());
          try {
            const success = await downloadCloudPackage(user);
            if (success) {
              console.log('[App] Pomyślnie przywrócono pełną historię z dziennej paczki chmurowej!');
              await reloadDbLogs();
            }
          } catch (e) {
            console.warn('[App] Automatyczne przywracanie paczki z chmury nie powiodło się:', e);
          } finally {
            localStorage.removeItem('auto_cloud_restore_active');
          }
        }
      };

      const timer = setTimeout(autoRestoreCloudData, 3000);
      return () => clearTimeout(timer);
    }, [user, sqliteLogs?.length, logs?.length]);

    // Automatyczne codzienne tworzenie paczki zapasowej w chmurze (raz na 24h w tle)
    useEffect(() => {
      if (!user || !userSettings) return;
      const autoUploadDailyPackage = async () => {
        const lastSync = Number(localStorage.getItem('last_cloud_package_sync') || 0);
        const ONE_DAY_MS = 24 * 60 * 60 * 1000;
        if (Date.now() - lastSync > ONE_DAY_MS && (logs?.length || 0) > 50) {
          console.log('[App] Automatyczne codzienne wysyłanie paczki synchronizacyjnej w tle...');
          const ok = await uploadCloudPackage(user, userSettings);
          if (ok) {
            console.log('[App] Paczka dzienna pomyślnie zaktualizowana w chmurze!');
          }
        }
      };

      const timer = setTimeout(autoUploadDailyPackage, 15000);
      return () => clearTimeout(timer);
    }, [user, userSettings, logs?.length]);
  
    useEffect(() => {
      const allMap = new Map();

      // 1. Ładujemy pełną historię ze SQLite (z wykluczeniem trwale usuniętych wpisów)
      sqliteLogs.forEach((l: any) => {
        if (deletedNsIdsRef.current) {
          if (l.id && deletedNsIdsRef.current.has(l.id)) return;
          if (l.nsId && deletedNsIdsRef.current.has(l.nsId)) return;
          if (l._id && deletedNsIdsRef.current.has(l._id)) return;
        }
        allMap.set(l.id, l);
      });

      // 2. Nadpisujemy nowszymi danymi z chmury Firebase (z wykluczeniem trwale usuniętych wpisów)
      fbLogs.forEach((l: any) => {
        if (deletedNsIdsRef.current) {
          if (l.id && deletedNsIdsRef.current.has(l.id)) return;
          if (l.nsId && deletedNsIdsRef.current.has(l.nsId)) return;
          if (l._id && deletedNsIdsRef.current.has(l._id)) return;
        }
        allMap.set(l.id, l);
      });
      
      // Indeksujemy wpisy zabiegowe w kubelkach minutowych dla błyskawicznego sprawdzania O(1)
      const treatmentIndex = new Map<string, any[]>();
      allMap.forEach((item: any) => {
        if (!item || !item.type || !item.timestamp) return;
        if (item.type === 'bolus' || item.type === 'meal' || item.type === 'site_change' || item.type === 'sensor_change') {
          const minuteBucket = Math.floor(item.timestamp / 60000);
          const key = `${item.type}_${minuteBucket}`;
          const list = treatmentIndex.get(key);
          if (list) list.push(item);
          else treatmentIndex.set(key, [item]);
        }
      });

      // 3. Doklejamy wpisy z Nightscout API z błyskawicznym dopasowaniem
      nsLogs.forEach((nsLog: any) => {
        if (deletedNsIdsRef.current) {
          if (nsLog.id && deletedNsIdsRef.current.has(nsLog.id)) return;
          if (nsLog.nsId && deletedNsIdsRef.current.has(nsLog.nsId)) return;
          if (nsLog._id && deletedNsIdsRef.current.has(nsLog._id)) return;
        }
        if (allMap.has(nsLog.id)) return;

        // Sprawdzamy czy ten wpis już istnieje w bazie (sprawdzamy tylko sąsiednie minuty, max kilka pozycji)
        if (nsLog.type === 'bolus' || nsLog.type === 'meal' || nsLog.type === 'site_change' || nsLog.type === 'sensor_change') {
          const minuteBucket = Math.floor((nsLog.timestamp || 0) / 60000);
          let matched = false;
          for (let b = minuteBucket - 1; b <= minuteBucket + 1; b++) {
            const bucketList = treatmentIndex.get(`${nsLog.type}_${b}`);
            if (bucketList) {
              for (const existingLog of bucketList) {
                if (Math.abs((existingLog.timestamp || 0) - (nsLog.timestamp || 0)) <= 90000) {
                  const diffVal = Math.abs((existingLog.value || 0) - (nsLog.value || 0));
                  if (diffVal < 0.2) {
                    if (nsLog.nsId && !existingLog.nsId) existingLog.nsId = nsLog.nsId;
                    if (!existingLog.description && nsLog.description) existingLog.description = nsLog.description;
                    if (!existingLog.notes && nsLog.notes) existingLog.notes = nsLog.notes;
                    matched = true;
                    break;
                  }
                }
              }
              if (matched) break;
            }
          }
          if (matched) return;
        }

        allMap.set(nsLog.id, nsLog);
      });
      
      const combined = Array.from(allMap.values()).sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setLogs(combined);
    }, [sqliteLogs, fbLogs, nsLogs, setLogs]);

  // Automatyczna synchronizacja dat wymian osprzętu z najnowszymi wpisami z historii / Nightscout
  useEffect(() => {
    if (!user || !userSettings) return;
    const latestSiteLog = logs.find((l: any) => l.type === 'site_change' && !l.notes?.toLowerCase().includes('zbiorniczk'));
    const latestSensorLog = logs.find((l: any) => l.type === 'sensor_change');

    const siteLogTs = Number(latestSiteLog?.timestamp) || 0;
    const sensorLogTs = Number(latestSensorLog?.timestamp) || 0;
    const siteName = latestSiteLog?.site || '';

    const currentInfusionTs = Number(userSettings.infusionSetChangeDate) || 0;
    const currentSensorTs = Number(userSettings.sensorChangeDate) || 0;
    const currentSite = userSettings.infusionSetSite || userSettings.infusionSite || '';

    const uid = getEffectiveUid(user);
    const syncKey = `${uid}|${latestSiteLog?.id || ''}|${siteLogTs}|${siteName}|${latestSensorLog?.id || ''}|${sensorLogTs}`;
    if (lastDeviceSyncKeyRef.current === syncKey) return;

    const updates: any = {};
    if (siteLogTs > 0 && siteLogTs > currentInfusionTs) {
      updates.infusionSetChangeDate = siteLogTs;
    }
    if (siteName && siteName !== currentSite) {
      updates.infusionSetSite = siteName;
      updates.infusionSite = siteName;
    }
    if (sensorLogTs > 0 && sensorLogTs > currentSensorTs) {
      updates.sensorChangeDate = sensorLogTs;
    }

    lastDeviceSyncKeyRef.current = syncKey;

    if (Object.keys(updates).length > 0) {
      console.log('[App] Auto-synced device replacement dates from latest logs:', updates);
      try {
        const cached = localStorage.getItem('glikocontrol_user_settings');
        const parsed = cached ? JSON.parse(cached) : {};
        localStorage.setItem('glikocontrol_user_settings', JSON.stringify({ ...parsed, ...updates }));
      } catch (e) {}

      queryClient.setQueryData(['userSettings', uid], (prev: any) => ({ ...(prev || {}), ...updates }));

      setDoc(doc(db, "users", uid, "settings", "profile"), updates, { merge: true }).catch((err) => {
        console.warn('[App] Failed to save device replacement updates to Firestore:', err);
      });

      try {
        notificationService.updateDeviceReminders({ ...userSettings, ...updates });
      } catch (e) {}
    }
  }, [user, userSettings, logs, queryClient]);

  // Cykliczna aktualizacja przypomnień o osprzęcie i refundacji oraz jednorazowy toast na 30 dni przed końcem zlecenia
  useEffect(() => {
    if (!userSettings) return;
    try {
      notificationService.updateDeviceReminders(userSettings);

      // Pomysł 5: Dedykowany toast/dymek informacyjny w dniu, gdy do końca zlecenia zostało dokładnie <= 30 dni
      if (userSettings.reimbursementEndDate) {
        const diffMs = new Date(userSettings.reimbursementEndDate).getTime() - Date.now();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        if (diffDays > 0 && diffDays <= 30) {
          const toastKey = `reimbursement_30d_toast_${userSettings.reimbursementEndDate}`;
          if (!localStorage.getItem(toastKey)) {
            localStorage.setItem(toastKey, 'true');
            toast(
              diffDays === 1
                ? i18n.t('at_a_glance.reimbursement_toast_one', {
                    defaultValue: '📋 Zlecenie refundacji: Pozostał 1 dzień ważności. Zaplanuj wizytę u lekarza!'
                  })
                : i18n.t('at_a_glance.reimbursement_toast_30d', { 
                    defaultValue: '📋 Zlecenie refundacji: Pozostało {{days}} dni ważności. Zaplanuj wizytę u lekarza!',
                    days: diffDays
                  }),
              { icon: '📋', duration: 7000 }
            );
          }
        }
      }
    } catch (e) {}
  }, [userSettings?.reimbursementEndDate, userSettings?.sensorChangeDate, userSettings?.infusionSetChangeDate]);

  // Automatyczny monitor i sygnał dźwiękowy MP3 dla niskiego i wysokiego cukru
  useGlucoseAlerts(logs, userSettings);

  // Automatyczne wykrywanie bolusa z pompy, posiłków oraz ochrona Hypo Safety Shield dla aktywnego stopera
  useEffect(() => {
    if (!logs || logs.length === 0) return;
    const latestGlucose = logs.find((l: any) => l.type === 'glucose' || l.type === 'sgv');
    const glValue = latestGlucose?.value ? Math.round(latestGlucose.value) : null;
    const glTrend = latestGlucose?.direction || null;
    const glDelta = typeof latestGlucose?.delta === 'number' ? latestGlucose.delta : null;

    // 1. Aktywny monitor bezpieczeństwa i adaptacyjny radar trendu
    checkPreBolusHypoShield(glValue, glTrend, glDelta);
    trackAdaptivePreBolusTrend(glValue, glTrend, glDelta);

    // 2. Detekcja nowych bolusów z pompy i nowych posiłków
    checkAndNotifyPumpBolus(logs, glValue, glTrend, userSettings);
    checkAndNotifyNewMeal(logs, userSettings);
  }, [logs, userSettings]);

  const lastGlucoseValue = useMemo(() => {
    const gl = (logs || []).filter((l: any) => l.type === 'glucose' || l.type === 'sgv');
    if (gl.length === 0) return null;
    gl.sort((a: any, b: any) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
    return gl[0].value || null;
  }, [logs]);

  // Automatyczny zapis odczytów cukru do Google Health / Health Connect
  useEffect(() => {
    if (!logs || logs.length === 0) return;
    if (userSettings?.healthConnectSyncGlucose === false) return;

    const gl = logs.filter((l: any) => l.type === 'glucose' || l.type === 'sgv');
    if (gl.length === 0) return;
    gl.sort((a: any, b: any) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));

    const latest = gl[0];
    const val = Number(latest.value || latest.glucose);
    const ts = Number(latest.timestamp || latest.createdAt || Date.now());

    if (!val || val <= 0 || !ts) return;

    const lastSyncedTs = Number(localStorage.getItem('last_health_connect_glucose_ts') || 0);

    // Synchronizujemy odczyt, jeśli jest nowszy i z ostatnich 30 minut
    if (ts > lastSyncedTs && (Date.now() - ts) < 30 * 60 * 1000) {
      localStorage.setItem('last_health_connect_glucose_ts', String(ts));
      healthService.writeBloodGlucose(val, ts).then((ok) => {
        if (ok) {
          console.log(`[HealthConnect] Pomyślnie zsynchronizowano glikemię ${val} mg/dL z Google Health`);
        }
      }).catch((err) => console.warn('[HealthConnect] Błąd synchronizacji cukru:', err));
    }
  }, [logs, userSettings?.healthConnectSyncGlucose]);

  // Synchronizacja danych z widgetami systemowymi
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const gl = (logs || []).filter((l: any) => l.type === 'glucose' || l.type === 'sgv');
    if (gl.length === 0) return;
    gl.sort((a: any, b: any) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
    
    const current = gl[0];
    const previous = gl.length > 1 ? gl[1] : null;
    
    let arrow = "";
    let deltaStr = "---";
    if (previous && current.glucose && previous.glucose) {
        const diff = current.glucose - previous.glucose;
        deltaStr = (diff > 0 ? "+" : "") + diff;
        if (diff >= 2) arrow = "↑";
        else if (diff <= -2) arrow = "↓";
        else arrow = "→";
    } else if (current.direction) {
        if (current.direction === 'Flat') arrow = '→';
        else if (current.direction === 'FortyFiveUp') arrow = '↗';
        else if (current.direction === 'SingleUp') arrow = '↑';
        else if (current.direction === 'DoubleUp') arrow = '⇈';
        else if (current.direction === 'FortyFiveDown') arrow = '↘';
        else if (current.direction === 'SingleDown') arrow = '↓';
        else if (current.direction === 'DoubleDown') arrow = '⇊';
    }
    
    const time = new Date(current.timestamp || current.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const effectiveIob = getEffectiveIOBUtils(logs, pumpStatus, userSettings?.dia || 4);
    const effectiveCob = typeof pumpStatus?.cob === 'number'
      ? pumpStatus.cob
      : calculateCOB(logs, userSettings?.carbAbsorptionMinutes || 180);

    const pushToWidget = async () => {
      try {
        const { registerPlugin } = await import('@capacitor/core');
        const WidgetUpdater = registerPlugin<any>('WidgetUpdater');
        await WidgetUpdater.pushData({
          glucose: current.glucose ? current.glucose.toString() : current.value ? current.value.toString() : "---",
          arrow: arrow,
          delta: deltaStr,
          time: time,
          iob: Number.isFinite(effectiveIob) ? effectiveIob.toFixed(2) : (current.iob ? current.iob.toString() : ""),
          cob: Number.isFinite(effectiveCob) ? Math.max(0, Math.round(effectiveCob)).toString() : "0"
        });
      } catch (e) {
        console.warn("Widget pushData error:", e);
      }
    };
    pushToWidget();
  }, [logs, pumpStatus, userSettings?.dia, userSettings?.carbAbsorptionMinutes]);
  
  // Provide missing methods
  const changeTab = (tab: any) => React.startTransition(() => {
    if (tab === 'history') {
      setInitialAction('history');
      setActiveTab('profile');
    } else {
      setActiveTab(tab);
    }
  });
  const kickDevice = () => {};
  const getEffectiveIOB = () => getEffectiveIOBUtils(logs, pumpStatus, userSettings?.dia || 4);
  const handleAcceptPrivacy = () => {
    localStorage.setItem("glikocontrol_privacy_accepted", "true");
    setShowPrivacyPopup(false);
  };
  const handleCloseChangelog = () => {
    localStorage.setItem('last_seen_changelog_version', CURRENT_VERSION);
    setShowChangelog(false);
  };
  const setUserSettings = () => {};
  
  const sendAssistantMessage = async (msg: string, petDataOverride?: any) => {
      if (!msg.trim()) return;
      const userMsg = { id: Date.now().toString(), role: 'user', text: msg, content: msg, timestamp: Date.now() };
      setAssistantMessages((prev: any[]) => [...prev, userMsg]);
      setIsAssistantTyping(true);

      try {
        const history = (assistantMessages || []).slice(-10).map((m: any) => ({
          role: (m.role === 'model' || m.role === 'assistant' ? 'model' : 'user') as "user" | "model",
          parts: [{ text: m.text || m.content || "" }]
        }));

        const iob = getEffectiveIOB();
        const cob = calculateCOB(logs, userSettings?.carbAbsorptionMinutes || 180);
        const glEntry = (logs || []).find((l: any) => l.type === 'glucose' || l.type === 'sgv');
        const glucose = glEntry?.value ? Math.round(glEntry.value) : (lastGlucoseValue ? Math.round(lastGlucoseValue) : 100);
        const trend = glEntry?.direction || glEntry?.trend || null;
        const pumpModel = pumpStatus?.pump || pumpStatus?.pumpModel || userSettings?.pumpModel || null;

        let memorizedInsights: string[] = [];
        try {
          const saved = localStorage.getItem('glikosense_memorized_insights');
          if (saved) memorizedInsights = JSON.parse(saved);
        } catch (e) {}

        const currentStatus = {
          iob,
          cob,
          glucose,
          trend,
          pumpModel
        };

        const response = await geminiService.getAssistantResponse(
          msg,
          history,
          logs,
          userSettings,
          currentStatus,
          memorizedInsights,
          petDataOverride
        );

        let cleanText = response || "";

        // 1. Obsługa plate_action (dodawanie posiłków do Talerza przez AI)
        const plateActionMatches = Array.from(cleanText.matchAll(/<plate_action>([\s\S]*?)<\/plate_action>/g));
        for (const match of plateActionMatches) {
          try {
            const parsedPlateAction = JSON.parse(match[1]);
            addAiItemToPlate(parsedPlateAction);
          } catch (e) {
            console.error("Error executing plate_action from AI:", e);
          }
        }

        // 2. Obsługa app_action (nawigacja, logi)
        const appActionMatches = Array.from(cleanText.matchAll(/<app_action>([\s\S]*?)<\/app_action>/g));
        let parsedAppAction = null;
        for (const match of appActionMatches) {
          try {
            parsedAppAction = JSON.parse(match[1]);
            if (parsedAppAction) {
              if (parsedAppAction.action === 'navigate' || parsedAppAction.target || parsedAppAction.tab) {
                const target = parsedAppAction.target || parsedAppAction.value || parsedAppAction.tab || parsedAppAction.action;
                const cleanTarget = String(target).toLowerCase();
                if (cleanTarget === 'meal' || cleanTarget === 'plate' || cleanTarget === 'talerz') setActiveTab('meal');
                else if (cleanTarget === 'dashboard' || cleanTarget === 'pulpit') setActiveTab('dashboard');
                else if (cleanTarget === 'chart' || cleanTarget === 'wykres') setActiveTab('chart');
                else if (cleanTarget === 'database' || cleanTarget === 'baza') setActiveTab('database');
                else if (cleanTarget === 'ai' || cleanTarget === 'glikosense') setActiveTab('ai');
                else if (cleanTarget === 'profile' || cleanTarget === 'profil') setActiveTab('profile');
                else if (cleanTarget === 'history' || cleanTarget === 'historia') { setInitialAction('history'); setActiveTab('profile'); }
              } else if (parsedAppAction.action === 'add_log' && parsedAppAction.logData) {
                // BEZWZGLĘDNY ZAKAZ: AI nie ma prawa dodawać wpisów typu 'bolus' (ani dla dorosłych, ani dla dzieci)
                if (parsedAppAction.logData.type === 'bolus' || parsedAppAction.logData.type === 'insulin') {
                  toast.error("Wpisz podaną dawkę osobiście w rejestratorze bolusa.", { icon: '🛡️' });
                  setActiveTab('bolus');
                } else {
                  const newLog = {
                    ...parsedAppAction.logData,
                    id: Date.now().toString(),
                    timestamp: Date.now(),
                    createdAt: Date.now()
                  };
                  dbService.addLog(newLog).catch(() => {});
                  useLogsStore.getState().addLog(newLog);
                  Haptics.success();
                  toast.success(`Zapisano w dzienniczku: ${newLog.notes || newLog.type}`, { icon: '📝' });
                }
              }
            }
          } catch (e) {
            console.error("Error executing app_action from AI:", e);
          }
        }

        cleanText = cleanText.replace(/<plate_action>[\s\S]*?<\/plate_action>/g, '').replace(/<app_action>[\s\S]*?<\/app_action>/g, '').trim();
        if (!cleanText) cleanText = "Gotowe! Wykonałem Twoje polecenie. ✨";

        setAssistantMessages((prev: any[]) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: 'model',
            text: cleanText,
            content: cleanText,
            appAction: parsedAppAction,
            timestamp: Date.now()
          }
        ]);
      } catch (err) {
        console.error("sendAssistantMessage error:", err);
        setAssistantMessages((prev: any[]) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: 'model',
            text: "Ojej, wystąpił błąd połączenia z Asystentem. Spróbuj ponownie!",
            content: "Ojej, wystąpił błąd połączenia z Asystentem. Spróbuj ponownie!",
            timestamp: Date.now()
          }
        ]);
      } finally {
        setIsAssistantTyping(false);
      }
  };

  useEffect(() => {
    const handlePlateAction = (e: any) => {
      if (e.detail) addAiItemToPlate(e.detail);
    };
    const handleAppAction = (e: any) => {
      const detail = e.detail;
      if (!detail) return;
      if (detail.action === 'navigate' || detail.target || detail.tab) {
        const target = detail.target || detail.value || detail.tab || (detail.action !== 'navigate' ? detail.action : 'dashboard');
        if (target) {
          const cleanTarget = String(target).toLowerCase();
          if (cleanTarget === 'meal' || cleanTarget === 'plate' || cleanTarget === 'talerz') setActiveTab('meal');
          else if (cleanTarget === 'dashboard' || cleanTarget === 'pulpit') setActiveTab('dashboard');
          else if (cleanTarget === 'chart' || cleanTarget === 'wykres') setActiveTab('chart');
          else if (cleanTarget === 'database' || cleanTarget === 'baza') setActiveTab('database');
          else if (cleanTarget === 'ai' || cleanTarget === 'glikosense') setActiveTab('ai');
          else if (cleanTarget === 'profile' || cleanTarget === 'profil') setActiveTab('profile');
          else if (cleanTarget === 'history' || cleanTarget === 'historia') setActiveTab('history');
          else setActiveTab(cleanTarget);
        }
      } else if (detail.action === 'add_log' && detail.logData) {
        // BEZWZGLĘDNY ZAKAZ: AI nie ma prawa dodawać wpisów typu 'bolus' (ani dla dorosłych, ani dla dzieci)
        if (detail.logData.type === 'bolus' || detail.logData.type === 'insulin') {
          toast.error("Wpisz podaną dawkę osobiście w rejestratorze bolusa.", { icon: '🛡️' });
          setActiveTab('bolus');
        } else {
          const newLog = {
            ...detail.logData,
            id: Date.now().toString(),
            timestamp: Date.now(),
            createdAt: Date.now()
          };
          dbService.addLog(newLog).catch(() => {});
          useLogsStore.getState().addLog(newLog);
          Haptics.success();
          toast.success(`Zapisano w dzienniczku: ${newLog.notes || newLog.type}`, { icon: '📝' });
        }
      }
    };
    const handleChangeTab = (e: any) => {
      if (e.detail) {
        const cleanTarget = String(e.detail).toLowerCase();
        if (cleanTarget === 'meal' || cleanTarget === 'plate' || cleanTarget === 'talerz') setActiveTab('meal');
        else if (cleanTarget === 'dashboard' || cleanTarget === 'pulpit') setActiveTab('dashboard');
        else if (cleanTarget === 'chart' || cleanTarget === 'wykres') setActiveTab('chart');
        else if (cleanTarget === 'database' || cleanTarget === 'baza') setActiveTab('database');
        else if (cleanTarget === 'ai' || cleanTarget === 'glikosense') setActiveTab('ai');
        else if (cleanTarget === 'profile' || cleanTarget === 'profil') setActiveTab('profile');
        else if (cleanTarget === 'history' || cleanTarget === 'historia') setActiveTab('history');
        else setActiveTab(cleanTarget);
      }
    };
    window.addEventListener('ai_plate_action', handlePlateAction);
    window.addEventListener('ai_app_action', handleAppAction);
    window.addEventListener('changeTab', handleChangeTab);
    return () => {
      window.removeEventListener('ai_plate_action', handlePlateAction);
      window.removeEventListener('ai_app_action', handleAppAction);
      window.removeEventListener('changeTab', handleChangeTab);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2300);
    return () => clearTimeout(timer);
  }, []);

  // Przechwycenie wyniku logowania przez przekierowanie OAuth (Google / Facebook signInWithRedirect)
  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          console.debug('[App] Zalogowano pomyślnie przez przekierowanie:', result.user.email || result.user.uid);
        }
      })
      .catch((e: any) => {
        if (e?.code !== 'auth/null-user') {
          console.debug('[App] getRedirectResult status:', e?.code || e?.message);
        }
      });
  }, []);

  // Automatyczne wyświetlenie okna Nowości (ChangelogPopup) po aktualizacji aplikacji
  useEffect(() => {
    try {
      const lastSeen = localStorage.getItem('last_seen_changelog_version');
      if (lastSeen !== CURRENT_VERSION) {
        // Płynne opóźnienie po zakończeniu animacji splash screena
        const timer = setTimeout(() => {
          setShowChangelog(true);
        }, 2600);
        return () => clearTimeout(timer);
      }
    } catch (e) {
      console.warn('Failed to check changelog version:', e);
    }
  }, []);

  // Handle Android system back button & Web/PWA modal closing
  useEffect(() => {
    // 1. Web / Desktop Escape key & Popstate listener for modals
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (handleBackPress()) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    if (!Capacitor.isNativePlatform()) {
      return () => window.removeEventListener('keydown', handleKeyDown);
    }

    let listener: any;
    let lastBackPress = 0;

    CapacitorApp.addListener('backButton', () => {
      // 1. Sprawdź zarejestrowany stos aktywnych modali i okien popup (LIFO)
      if (handleBackPress()) {
        return;
      }

      const state = useAppStore.getState();

      // 2. Emisja eventu awaryjnego (dla subskrypcji CustomEvent)
      const backEvent = new CustomEvent('android-back-press', { cancelable: true });
      const defaultPrevented = !window.dispatchEvent(backEvent);
      if (defaultPrevented) return;

      // 3. Blokada pomijania obowiązkowych ekranów (samouczek i RODO) przyciskiem Wstecz
      if (state.showTutorial || state.showPrivacyPopup) {
        return;
      }
      if (state.showChangelog) {
        state.setShowChangelog(false);
        return;
      }
      if (state.showStatusPopup) {
        state.setShowStatusPopup(false);
        return;
      }
      if (state.isSidebarOpen) {
        state.setIsSidebarOpen(false);
        return;
      }

      // 4. Wyjście z trybu skrótów
      if (state.isShortcutMode) {
        state.setIsShortcutMode(false);
        return;
      }

      // 5. Jeśli jesteśmy w innej zakładce niż pulpit – powrót do pulpitu
      if (state.activeTab !== 'dashboard') {
        state.setActiveTab('dashboard');
        return;
      }

      // 6. Podwójne kliknięcie Wstecz do wyjścia z aplikacji (w ciągu 2 sekund)
      const now = Date.now();
      if (now - lastBackPress < 2000) {
        CapacitorApp.exitApp();
      } else {
        lastBackPress = now;
        toast(i18n.t('app.press_back_again_to_exit', { defaultValue: 'Naciśnij ponownie Wstecz, aby wyjść' }), {
          duration: 2000,
          id: 'exit-toast'
        });
      }
    }).then(l => { listener = l; });

    // Obsługa kliknięć w widgety Androida i skróty aplikacji (Deep Links & Native Shortcuts)
    let lastHandledAction = '';
    let lastHandledActionTime = 0;

    const handleActionRouting = (action: string) => {
      if (!action) return;
      const cleanAction = action.trim().toLowerCase();
      const now = Date.now();
      if (cleanAction === lastHandledAction && (now - lastHandledActionTime < 2500)) {
        return;
      }
      lastHandledAction = cleanAction;
      lastHandledActionTime = now;
      
      if (cleanAction === 'open_camera_vision' || cleanAction === 'ai_camera') {
        try { sessionStorage.setItem('gliko_nutrition_subtab', 'creator'); } catch {}
        useAppStore.getState().setActiveTab('meal');
        useAppStore.getState().setInitialAction('open_camera_vision');
        window.dispatchEvent(new CustomEvent('open_meal_camera'));
      } else if (cleanAction === 'add_glucose') {
        useAppStore.getState().setActiveTab('dashboard');
        useAppStore.getState().setInitialAction('add_glucose');
      } else if (cleanAction === 'add_bolus' || cleanAction === 'bolus') {
        useAppStore.getState().setActiveTab('bolus');
        useAppStore.getState().setInitialAction('add_bolus');
      } else if (cleanAction === 'open_scanner' || cleanAction === 'scan') {
        useAppStore.getState().setActiveTab('meal');
        useAppStore.getState().setInitialAction('open_scanner');
      } else if (cleanAction === 'training') {
        useAppStore.getState().setActiveTab('dashboard');
        useAppStore.getState().setInitialAction('training');
      } else if (cleanAction === 'add_meal' || cleanAction === 'meal') {
        useAppStore.getState().setActiveTab('meal');
      } else if (['devices', 'meds', 'food', 'stats', 'simulator', 'tutorial', 'api', 'pairing', 'android', 'notifications', 'system'].includes(cleanAction)) {
        useAppStore.getState().setActiveTab('profile');
        useAppStore.getState().setInitialAction(cleanAction);
      } else if (['history', 'chart', 'ai', 'assistant', 'travel', 'diets', 'games', 'achievements', 'chat', 'database'].includes(cleanAction)) {
        useAppStore.getState().setActiveTab(cleanAction);
      }
    };

    // 0. Sprawdź oczekującą akcję przez Plugin (Natywny bufor Androida)
    if (Capacitor.isNativePlatform()) {
      const WidgetUpdater = registerPlugin<any>('WidgetUpdater');
      WidgetUpdater.getPendingAction?.().then((res: any) => {
        if (res?.action) {
          handleActionRouting(res.action);
        }
      }).catch(() => {});

      WidgetUpdater.addListener?.('nativeShortcut', (data: any) => {
        if (data?.action) {
          handleActionRouting(data.action);
        }
      });
    }

    // 1. Sprawdź oczekującą akcję ze startu aplikacji (Cold Start)
    if ((window as any).__pendingNativeAction) {
      handleActionRouting((window as any).__pendingNativeAction);
      delete (window as any).__pendingNativeAction;
    }

    // 2. Nasłuchuj na zdarzenie z WebView Androida
    const handleNativeShortcutEvent = (e: any) => {
      if (e.detail) {
        handleActionRouting(e.detail);
      }
    };
    window.addEventListener('native_shortcut_action', handleNativeShortcutEvent);

    // 3. Nasłuchuj na Capacitor appUrlOpen (Deep links)
    let urlListener: any;
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appUrlOpen', (data) => {
        if (data && data.url) {
          try {
            const urlObj = new URL(data.url);
            const action = urlObj.searchParams.get('action') || (data.url.includes('action=') ? data.url.split('action=')[1]?.split('&')[0] : null);
            if (action) {
              handleActionRouting(action);
            }
          } catch (e) {
            if (data.url.includes('action=')) {
              const action = data.url.split('action=')[1]?.split('&')[0];
              if (action) handleActionRouting(action);
            }
          }
        }
      }).then(l => { urlListener = l; });
    }

    // 4. Nasłuchuj na akcje z powiadomień lokalnych (np. "Zażyłem lek")
    let notificationActionListener: any;
    if (Capacitor.isNativePlatform()) {
      LocalNotifications.addListener('localNotificationActionPerformed', async (notificationAction) => {
        try {
          const actionId = notificationAction.actionId;
          const notification = notificationAction.notification;
          const extra = notification?.extra;

          if (actionId === 'TAKE_MED' && extra?.medicationId) {
            console.log('[App] Otrzymano akcję TAKE_MED dla leku:', extra.medicationId);
            await recordMedicationTaken(extra.medicationId, extra.pillsPerDose);
            // Usunięcie powiadomienia po wykonaniu akcji
            if (notification.id) {
              await LocalNotifications.cancel({ notifications: [{ id: notification.id }] }).catch(() => {});
            }
          } else if (extra?.action === 'open_update' || notification?.id === 888) {
            try {
              localStorage.removeItem('dismissedApkVersion');
            } catch {}
            window.dispatchEvent(new CustomEvent('glikocontrol_open_update_modal', { detail: extra?.version }));
            if (notification?.id) {
              await LocalNotifications.cancel({ notifications: [{ id: notification.id }] }).catch(() => {});
            }
          }
        } catch (err) {
          console.error('[App] Błąd obsługi akcji powiadomienia:', err);
        }
      }).then(l => { notificationActionListener = l; });
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('native_shortcut_action', handleNativeShortcutEvent);
      if (listener && listener.remove) {
        listener.remove();
      }
      if (urlListener && urlListener.remove) {
        urlListener.remove();
      }
      if (notificationActionListener && notificationActionListener.remove) {
        notificationActionListener.remove();
      }
    };
  }, []);

  // Smart Equipment Listener & Modal State with Queue
  const [smartEquipmentQueue, setSmartEquipmentQueue] = useState<Array<'reservoir' | 'sensor'>>([]);
  const smartEquipmentType = smartEquipmentQueue[0] || null;

  useEffect(() => {
    const handleSmartEquipment = (e: any) => {
      const type = e.detail; // 'sensor' or 'reservoir'
      if (type === 'sensor' || type === 'reservoir') {
        setSmartEquipmentQueue(prev => prev.includes(type) ? prev : [...prev, type]);
      }
    };

    window.addEventListener('smart-equipment-trigger', handleSmartEquipment);
    return () => window.removeEventListener('smart-equipment-trigger', handleSmartEquipment);
  }, []);

  const handleDismissSmartEquipment = () => {
    const type = smartEquipmentType;
    if (type) {
      import('./lib/smartEquipment').then(({ markSmartPromptShown }) => markSmartPromptShown(type));
    }
    setSmartEquipmentQueue(prev => prev.slice(1));
  };

  const handleConfirmSmartEquipment = async (replaceInfusionSet: boolean, selectedSite?: string) => {
    const type = smartEquipmentType;
    setSmartEquipmentQueue(prev => prev.slice(1));
    if (!type) return;

    import('./lib/smartEquipment').then(({ markSmartPromptShown }) => markSmartPromptShown(type));
    const now = Date.now();

    const currentSettings = userSettingsRef.current || {};
    const currentInv = currentSettings.inventory || [];
    let updatedInv = [...currentInv];

    const updates: any = {};

    if (type === 'sensor') {
      updates.sensorChangeDate = now;
      localStorage.setItem('sensorChangeDate', String(now));

      const sensorIdx = updatedInv.findIndex(i => i.category === 'sensors' && i.quantity > 0);
      if (sensorIdx !== -1) {
        updatedInv[sensorIdx] = { ...updatedInv[sensorIdx], quantity: Math.max(0, updatedInv[sensorIdx].quantity - 1) };
        updates.inventory = updatedInv;
      }
      
      if (currentSettings.nsUrl && currentSettings.nsSecret) {
         nightscoutService.postTreatment({
           eventType: 'Sensor Change',
           created_at: new Date(now).toISOString(),
           enteredBy: 'GlikoControl',
           notes: 'Wymiana sensora'
         }, currentSettings.nsUrl, currentSettings.nsSecret).catch(console.warn);
      }
    } else if (type === 'reservoir') {
      updates.reservoirChangeDate = now;
      localStorage.setItem('reservoirChangeDate', String(now));

      const resIdx = updatedInv.findIndex(i => i.category === 'reservoirs' && i.quantity > 0);
      if (resIdx !== -1) {
        updatedInv[resIdx] = { ...updatedInv[resIdx], quantity: Math.max(0, updatedInv[resIdx].quantity - 1) };
      }

      if (replaceInfusionSet) {
        updates.infusionSetChangeDate = now;
        localStorage.setItem('infusionSetChangeDate', String(now));

        if (selectedSite) {
          updates.infusionSetSite = selectedSite;
          updates.infusionSite = selectedSite;
          localStorage.setItem('infusionSetSite', selectedSite);
          localStorage.setItem('infusionSite', selectedSite);
        }

        const setIdx = updatedInv.findIndex(i => (i.category === 'infusion_sets' || i.category === 'cannulas') && i.quantity > 0);
        if (setIdx !== -1) {
          updatedInv[setIdx] = { ...updatedInv[setIdx], quantity: Math.max(0, updatedInv[setIdx].quantity - 1) };
        }
        
        if (currentSettings.nsUrl && currentSettings.nsSecret) {
           nightscoutService.postTreatment({
             eventType: 'Site Change',
             created_at: new Date(now).toISOString(),
             enteredBy: 'GlikoControl',
             notes: `Wymiana wkłucia (${selectedSite || ''}) i zbiorniczka`,
             site: selectedSite
           }, currentSettings.nsUrl, currentSettings.nsSecret).catch(console.warn);
        }
      } else {
        if (currentSettings.nsUrl && currentSettings.nsSecret) {
           nightscoutService.postTreatment({
             eventType: 'Insulin Change',
             created_at: new Date(now).toISOString(),
             enteredBy: 'GlikoControl',
             notes: 'Wymiana zbiorniczka'
           }, currentSettings.nsUrl, currentSettings.nsSecret).catch(console.warn);
        }
        // Po potwierdzeniu samego zbiorniczka przenosimy użytkownika do sekcji Osprzęt (wkłucie + mapa rotacji + apteczka)
        useAppStore.getState().setProfileCategory('devices');
        useAppStore.getState().setActiveTab('profile');
      }

      updates.inventory = updatedInv;
    }

    if (user) {
      await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), updates, { merge: true });
      try {
        notificationService.updateDeviceReminders({ ...userSettings, ...updates });
      } catch (e) {}
        
      try {
        const logPayload: any = {
          type: type === 'sensor' ? 'sensor_change' : (replaceInfusionSet ? 'site_change' : 'insulin_change'),
          timestamp: now,
          createdAt: serverTimestamp(),
          source: 'manual',
          site: replaceInfusionSet ? selectedSite : undefined,
          notes: type === 'sensor' 
            ? 'Wymiana sensora (Smart Equipment)' 
            : (replaceInfusionSet 
                ? (selectedSite ? `Wymiana wkłucia: ${selectedSite} (Smart Equipment)` : 'Wymiana wkłucia i zbiorniczka (Smart Equipment)') 
                : 'Wymiana zbiorniczka (Smart Equipment)')
        };
        const docRef = await addDoc(collection(db, "users", getEffectiveUid(user), "logs"), logPayload);

        // Synchronizacja z lokalną bazą i UI w czasie rzeczywistym
        window.dispatchEvent(new CustomEvent('localLogAdd', { 
          detail: { 
            id: docRef.id, 
            ...logPayload, 
            createdAt: new Date().toISOString() 
          } 
        }));
      } catch (e) {
        console.warn("Failed saving equipment change to logs:", e);
      }

      toast.success(
        type === 'sensor' 
          ? "Wymieniono sensor. Odjęto 1 szt. z apteczki!" 
          : (replaceInfusionSet 
              ? (selectedSite ? `Wymieniono zbiorniczek i wkłucie (${selectedSite}). Odjęto z apteczki!` : "Wymieniono zbiorniczek i wkłucie. Odjęto z apteczki!")
              : "Wymieniono zbiorniczek. Odjęto z apteczki!")
      );
    }
  };

  useEffect(() => {
    const updateProgress = () => {
      const state = getCumulativeAbsorption(logs, Date.now());
      if (state.isAbsorbing) {
        setMealProgress(state.overallProgress);
      } else {
        setMealProgress(null);
      }
    };

    updateProgress();
    const interval = setInterval(updateProgress, 30000); // Aktualizacja co 30 sekund
    return () => clearInterval(interval);
  }, [logs, setMealProgress]);

  // Automatyczny popup Polityki Prywatności (RODO) – zintegrowany z oknem powitalnym (OnboardingTutorial)
  useEffect(() => {
    if (user) {
      const hasSeenTutorial = localStorage.getItem("hasSeenTutorial") === "true";
      const privacyAccepted = localStorage.getItem("glikocontrol_privacy_accepted");
      if (hasSeenTutorial && privacyAccepted !== "true") {
        // Jeśli użytkownik ukończył tutorial (zawierający krok RODO), oznaczamy jako zaakceptowane
        localStorage.setItem("glikocontrol_privacy_accepted", "true");
        setShowPrivacyPopup(false);
      }
    }
  }, [user, setShowPrivacyPopup]);

  // Automatyczny popup nowości (Changelog)
  useEffect(() => {
    const lastSeen = localStorage.getItem("lastSeenVersion");
    if (lastSeen !== CURRENT_VERSION) {
      setTimeout(() => {
        setShowChangelog(true);
        localStorage.setItem("lastSeenVersion", CURRENT_VERSION);
      }, 3000); // Opóźniamy, by nie zablokowało logowania / ładowania UI
    }
  }, [setShowChangelog]);

  useEffect(() => {
    const unsubscribe = initAuthListener(setShowTutorial);
    if (!Capacitor.isNativePlatform()) {
      getRedirectResult(auth, browserPopupRedirectResolver)
        .then((res) => {
          if (res?.user) {
            console.log("Logged in via Google redirect:", res.user.email);
          }
        })
        .catch((err) => {
          if (err?.code !== 'auth/popup-closed-by-user') {
            console.warn("getRedirectResult error:", err);
          }
        });
    }
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Synchronizacja ustawień wizualnych z elementem root HTML
  useEffect(() => {
    const root = document.documentElement;
    
    // 1. Tryb ciemny / jasny (priorytet: AppStore, potem UserSettings, potem system)
    const activeTheme = theme || userSettings?.theme || (localStorage.getItem("theme") as "light" | "dark" | "system") || "system";

    const isSystemDark = () => {
      if (typeof window === "undefined") return false;
      const mediaDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (mediaDark) return true;
      const h = new Date().getHours();
      return h >= 20 || h < 7;
    };

    const isDark = activeTheme === 'dark' || (activeTheme === 'system' && isSystemDark());
    
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

      // 2. Akcenty i tła
      let activeAccent = userSettings?.accentColor || localStorage.getItem("accentColor") || "blue";
      
      const applyColors = async () => {
        // Zawsze czyścimy customowe style na starcie
        const accentsKeys = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
        accentsKeys.forEach(k => root.style.removeProperty(`--app-accent-${k}`));

        const lsDynamic = localStorage.getItem("dynamicColorsEnabled");
        const isDynamic = lsDynamic !== null 
          ? (lsDynamic === "true") 
          : (userSettings?.dynamicColorsEnabled ?? false);

        if (isDynamic) {
          try {
            if (Capacitor.isNativePlatform()) {
              const NotificationBridge: any = (Capacitor as any).Plugins?.NotificationBridge;
              const result = await NotificationBridge?.getMaterialYouColors?.() || await MaterialYou?.getColors?.();
              if (result && result.supported) {
                root.style.setProperty('--app-accent-50', result.color50);
                root.style.setProperty('--app-accent-100', result.color100);
                root.style.setProperty('--app-accent-200', result.color200);
                root.style.setProperty('--app-accent-300', result.color300);
                root.style.setProperty('--app-accent-400', result.color400);
                root.style.setProperty('--app-accent-500', result.color500);
                root.style.setProperty('--app-accent-600', result.color600);
                root.style.setProperty('--app-accent-700', result.color700);
                root.style.setProperty('--app-accent-800', result.color800);
                root.style.setProperty('--app-accent-900', result.color900);
                root.style.setProperty('--app-accent-950', result.color950);
                root.setAttribute("data-accent", "native");
                return;
              }
            }
          } catch (e) {
            console.warn("MaterialYou plugin error", e);
          }

          // Fallback dla PWA / iOS / stary Android
          const accents = ['blue', 'rose', 'amber', 'violet', 'emerald'];
          const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24);
          activeAccent = accents[dayOfYear % accents.length];
        }
        
        root.setAttribute("data-accent", activeAccent);
      };
      
      applyColors();
      
      const bgOption = userSettings?.bgOption || localStorage.getItem("bgOption") || "default";
      root.setAttribute("data-bg", bgOption);

      // Edge-to-Edge System Bar Synchronization (Pasek Stanu i Nawigacji Androida + Web meta theme-color)
      const systemBarColor = isDark 
        ? (bgOption === "true-black" ? "#000000" : "#0f172a") 
        : "#f8fafc";

      let metaThemeColor = document.querySelector('meta[name="theme-color"]');
      if (!metaThemeColor) {
        metaThemeColor = document.createElement('meta');
        metaThemeColor.setAttribute('name', 'theme-color');
        document.head.appendChild(metaThemeColor);
      }
      metaThemeColor.setAttribute('content', systemBarColor);

      if (Capacitor.isNativePlatform()) {
        try {
          MaterialYou?.setSystemBarStyle?.({
            isLight: !isDark,
            bgColor: systemBarColor
          });
          const NotificationBridge: any = (Capacitor as any).Plugins?.NotificationBridge;
          NotificationBridge?.setSystemBarColors?.({
            statusBarColor: systemBarColor,
            navigationBarColor: systemBarColor,
            isDark: isDark
          });
        } catch (e) {
          console.warn("Failed to update system bar colors:", e);
        }
      }
    
    // 3. Efekty wizualne (szkło, material 3, eco)
    const lsGlass = localStorage.getItem("glassmorphismEnabled");
    const isGlass = lsGlass !== null 
      ? (lsGlass === "true") 
      : (userSettings?.glassmorphismEnabled ?? false);

    const lsMaterial3 = localStorage.getItem("material3Enabled");
    const isMaterial3 = lsMaterial3 !== null 
      ? (lsMaterial3 === "true") 
      : (userSettings?.material3Enabled ?? false);

    const lsEco = localStorage.getItem("ecoMode");
    const isEco = lsEco !== null 
      ? (lsEco === "true") 
      : (userSettings?.ecoMode ?? false);

    if (isGlass) {
      root.setAttribute("data-glassmorphism", "true");
    } else {
      root.removeAttribute("data-glassmorphism");
    }
    
    if (isMaterial3) {
      root.setAttribute("data-material3", "true");
    } else {
      root.removeAttribute("data-material3");
    }
    
    if (isEco) {
      root.setAttribute("data-eco", "true");
    } else {
      root.removeAttribute("data-eco");
    }
    
  }, [
    theme,
    userSettings?.theme,
    userSettings?.accentColor,
    userSettings?.bgOption,
    userSettings?.glassmorphismEnabled,
    userSettings?.material3Enabled,
    userSettings?.ecoMode,
    userSettings?.dynamicColorsEnabled,
  ]);

  // Synchronizacja początkowa motywu ze Store oraz nasłuch zmian systemowych
  useEffect(() => {
    if (userSettings?.theme && userSettings.theme !== theme) {
      setTheme(userSettings.theme);
    } else if (!theme) {
      const savedTheme = localStorage.getItem("theme") as "light" | "dark" | "system";
      if (savedTheme) setTheme(savedTheme);
    }
  }, [userSettings?.theme]);

  // Dynamiczne przełączanie na żywo w trybie Auto/System (np. zmiana w systemie telefonu / zachód słońca)
  useEffect(() => {
    const activeTheme = theme || userSettings?.theme || "system";
    if (activeTheme === "system") {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const handleSystemThemeChange = (e: MediaQueryListEvent) => {
        const root = document.documentElement;
        if (e.matches) {
          root.classList.add("dark");
        } else {
          root.classList.remove("dark");
        }
        if (Capacitor.isNativePlatform()) {
          try {
            MaterialYou?.setSystemBarStyle?.({ isLight: !e.matches });
          } catch {}
        }
      };
      mediaQuery.addEventListener("change", handleSystemThemeChange);
      return () => mediaQuery.removeEventListener("change", handleSystemThemeChange);
    }
  }, [theme, userSettings?.theme]);

  const toggleTheme = async () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
    
    if (user && userSettings) {
      try {
        await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), {
          theme: newTheme
        }, { merge: true });
      } catch (e) {
        console.error("Error saving theme to Firebase:", e);
      }
    }
  };

  const getFriendlyAuthErrorMessage = (error: any, context?: 'login' | 'register' | 'google' | 'facebook' | 'reset'): string => {
    const code = (error?.code || "").toLowerCase();
    const msg = (error?.message || "").toLowerCase();

    if (code.includes("account-exists-with-different-credential") || msg.includes("account-exists-with-different-credential")) {
      return "Konto z tym adresem e-mail jest już zarejestrowane inną metodą (np. Google lub Hasło). Zaloguj się pierwotną metodą.";
    }
    if (code.includes("invalid-email") || msg.includes("invalid-email")) {
      return "Wprowadź prawidłowy adres e-mail (np. nazwa@domena.pl).";
    }
    if (code.includes("missing-password") || msg.includes("missing-password")) {
      return "Wprowadź hasło.";
    }
    if (code.includes("weak-password") || msg.includes("weak-password")) {
      return "Hasło musi mieć co najmniej 6 znaków.";
    }
    if (code.includes("email-already-in-use") || msg.includes("email-already-in-use")) {
      return "Konto z tym adresem e-mail już istnieje. Kliknij 'Wejdź' lub zresetuj hasło.";
    }
    if (code.includes("user-not-found") || msg.includes("user-not-found")) {
      return "Nie znaleziono konta dla tego adresu e-mail. Sprawdź pisownię lub kliknij 'Rejestracja'.";
    }
    if (code.includes("wrong-password") || code.includes("invalid-credential") || msg.includes("wrong-password") || msg.includes("invalid-credential")) {
      return "Nieprawidłowy e-mail lub hasło. Sprawdź poprawność danych.";
    }
    if (code.includes("too-many-requests") || msg.includes("too-many-requests")) {
      return "Zbyt wiele nieudanych prób logowania. Odczekaj chwilę przed kolejną próbą.";
    }
    if (code.includes("network-request-failed") || msg.includes("network-request-failed")) {
      return "Błąd połączenia z siecią. Sprawdź dostęp do internetu.";
    }
    if (code.includes("popup-closed-by-user") || msg.includes("popup-closed-by-user")) {
      if (context === 'facebook') return "Logowanie przez Facebook zostało anulowane.";
      return "Logowanie przez Google zostało anulowane.";
    }
    if (code.includes("popup-blocked") || msg.includes("popup-blocked")) {
      return "Wyskakujące okno logowania zostało zablokowane przez przeglądarkę. Zezwól na okna popup.";
    }
    if (code.includes("argument-error") || msg.includes("argument-error")) {
      if (context === 'google') {
        return "Błąd sesji logowania Google. Odśwież stronę i spróbuj ponownie.";
      }
      if (context === 'facebook') {
        return "Błąd sesji logowania Facebook. Odśwież stronę i spróbuj ponownie.";
      }
      return "Uzupełnij wymagane pola (prawidłowy e-mail i hasło).";
    }

    return error?.message || "Wystąpił błąd autoryzacji.";
  };

  const handleLogin = async () => {
    setAuthError("");
    const cleanEmail = (email || "").trim();
    const cleanPassword = (password || "").trim();

    if (!cleanEmail) {
      setAuthError("Wprowadź adres e-mail.");
      return;
    }
    if (!cleanPassword) {
      setAuthError("Wprowadź hasło.");
      return;
    }

    try {
      await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
    } catch (e: any) {
      setAuthError(getFriendlyAuthErrorMessage(e, 'login'));
    }
  };

  const handleForgotPassword = async () => {
    setAuthError("");
    const cleanEmail = (email || "").trim();
    if (!cleanEmail) {
      setAuthError("Podaj adres email aby zresetować hasło.");
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setAuthError("Wprowadź prawidłowy format adresu e-mail (np. nazwa@domena.pl).");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthError("");
      toast.success(i18n.t('auth.reset_link_sent', { defaultValue: 'Wysłano link do zresetowania hasła na podany adres e-mail.' }));
    } catch (e: any) {
      setAuthError(getFriendlyAuthErrorMessage(e, 'reset'));
    }
  };

  const handleRegister = async () => {
    setAuthError("");
    const cleanEmail = (email || "").trim();
    const cleanPassword = (password || "").trim();

    if (!cleanEmail) {
      setAuthError("Wprowadź adres e-mail.");
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setAuthError("Wprowadź prawidłowy format adresu e-mail (np. nazwa@domena.pl).");
      return;
    }
    if (!cleanPassword) {
      setAuthError("Wprowadź hasło.");
      return;
    }
    if (cleanPassword.length < 6) {
      setAuthError("Hasło musi mieć co najmniej 6 znaków.");
      return;
    }

    try {
      await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
    } catch (e: any) {
      setAuthError(getFriendlyAuthErrorMessage(e, 'register'));
    }
  };

  const handleAnonymous = async () => {
    setAuthError("");
    try {
      await signInAnonymously(auth);
    } catch (e: any) {
      setAuthError(getFriendlyAuthErrorMessage(e));
    }
  };

  const handleGoogle = async () => {
    setAuthError("");
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        let idToken = result.credential?.idToken;
        if (!idToken) {
          try {
            const tokenRes = await FirebaseAuthentication.getIdToken();
            idToken = tokenRes?.token;
          } catch (tErr) {
            console.warn("Could not retrieve idToken from FirebaseAuthentication:", tErr);
          }
        }
        if (idToken) {
          const credential = GoogleAuthProvider.credential(idToken);
          await signInWithCredential(auth, credential);
        } else {
          throw new Error("Nie udało się uzyskać tokenu autoryzacji Google z urządzenia. Spróbuj ponownie.");
        }
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        try {
          await signInWithPopup(auth, provider, browserPopupRedirectResolver);
        } catch (popupErr: any) {
          const errCode = popupErr?.code || "";
          const errMsg = popupErr?.message || "";
          if (errCode === 'auth/popup-closed-by-user') {
            return;
          }
          if (
            errCode === 'auth/popup-blocked' ||
            errCode === 'auth/cancelled-popup-request' ||
            errMsg.includes('Cross-Origin-Opener-Policy') ||
            errMsg.includes('window.closed')
          ) {
            console.warn("Popup blocked or COOP restricted, falling back to signInWithRedirect:", popupErr);
            await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
            return;
          }
          throw popupErr;
        }
      }
    } catch (e: any) {
      if (e?.code === 'auth/popup-closed-by-user') return;
      setAuthError(getFriendlyAuthErrorMessage(e, 'google'));
    }
  };

  const handleFacebook = async () => {
    setAuthError("");
    try {
      if (Capacitor.isNativePlatform()) {
        try {
          const result = await FirebaseAuthentication.signInWithOpenIdConnect({
            providerId: 'facebook.com',
            scopes: ['public_profile']
          });
          const accessToken = result.credential?.accessToken || (result as any)?.accessToken;
          if (accessToken) {
            const credential = FacebookAuthProvider.credential(accessToken);
            await signInWithCredential(auth, credential);
            return;
          }
          const idToken = result.credential?.idToken || (result as any)?.idToken;
          if (idToken) {
            const provider = new OAuthProvider('facebook.com');
            const credential = provider.credential({ idToken });
            await signInWithCredential(auth, credential);
            return;
          }
        } catch (nativeErr: any) {
          console.warn("Native Facebook sign-in attempt failed, falling back to Web OAuth:", nativeErr);
        }
      }

      const provider = new FacebookAuthProvider();
      provider.setCustomParameters({ display: 'touch' });

      try {
        await signInWithPopup(auth, provider, browserPopupRedirectResolver);
      } catch (popupErr: any) {
        const errCode = popupErr?.code || "";
        const errMsg = popupErr?.message || "";
        if (errCode === 'auth/popup-closed-by-user') {
          return;
        }
        if (
          errCode === 'auth/popup-blocked' ||
          errCode === 'auth/cancelled-popup-request' ||
          errCode === 'auth/operation-not-supported-in-this-environment' ||
          errMsg.includes('Cross-Origin-Opener-Policy') ||
          errMsg.includes('window.closed')
        ) {
          console.warn("Popup blocked or not supported, falling back to signInWithRedirect:", popupErr);
          await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
          return;
        }
        throw popupErr;
      }
    } catch (e: any) {
      if (e?.code === 'auth/popup-closed-by-user') return;
      setAuthError(getFriendlyAuthErrorMessage(e, 'facebook'));
    }
  };

  const handleLogout = () => logoutWithGuestCleanup();

  if (!user && !loading) {
    return (
      <>
        <AnimatePresence>
          {showSplash && <GlikoControlLogo />}
        </AnimatePresence>
        <div className={cn("min-h-[100dvh] flex items-center justify-center p-4 transition-colors duration-500", theme === "dark" ? "bg-slate-950" : "bg-slate-50")}>
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className={cn("w-full max-w-sm p-10 rounded-[3.5rem] shadow-2xl text-center border transition-all duration-500", theme === "dark" ? "bg-slate-900/60 backdrop-blur-3xl border-slate-800/50" : "bg-white border-slate-200")}>
          <div className="flex items-center justify-center gap-4 mb-2">
            <Logo className="w-14 h-14" />
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h2 className={cn("text-3xl font-black tracking-tight", theme === "dark" ? "text-white" : "text-slate-900")}>
                  GlikoControl
                </h2>
                {IS_BETA_CHANNEL && (
                  <span className="px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider rounded bg-amber-500/20 text-amber-500 dark:text-amber-400 border border-amber-500/35">
                    BETA
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-slate-400 font-mono">v{CURRENT_VERSION}</span>
            </div>
          </div>
          <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mb-8">Zintegrowany System Glikemii</p>

          <div className="space-y-4 mb-6">
            <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={cn("w-full p-4 rounded-2xl text-sm font-bold border outline-none focus:border-accent-500 transition-all", theme === "dark" ? "bg-slate-800/50 border-slate-700/50 text-white" : "bg-slate-50 border-slate-200 text-slate-900")} />
            <input type="password" placeholder="Hasło" value={password} onChange={(e) => setPassword(e.target.value)} className={cn("w-full p-4 rounded-2xl text-sm font-bold border outline-none focus:border-accent-500 transition-all", theme === "dark" ? "bg-slate-800/50 border-slate-700/50 text-white" : "bg-slate-50 border-slate-200 text-slate-900")} />
            <div className="flex justify-end px-2">
              <button onClick={() => { Haptics.selection(); handleForgotPassword(); }} className="text-[10px] font-bold text-accent-500 hover:text-accent-400 transition-colors uppercase tracking-widest">Zapomniałeś hasła?</button>
            </div>
          </div>

          {authError && (
            <div className="mb-4 bg-rose-500/10 p-3 rounded-xl flex flex-col gap-2">
              <p className="text-rose-500 text-[10px] font-bold">{authError}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 mb-6">
            <button onClick={() => { Haptics.medium(); handleLogin(); }} className="flex items-center justify-center gap-2 bg-accent-600 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-accent-600/30 active:scale-95 transition-all">
              <LogIn size={14} /> Wejdź
            </button>
            <button onClick={() => { Haptics.medium(); handleRegister(); }} className={cn("py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all", theme === "dark" ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600")}>
              Rejestracja
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            <button onClick={() => { Haptics.impact(); handleGoogle(); }} className={cn("flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl border shadow-sm active:scale-95 transition-all", theme === "dark" ? "bg-slate-950 text-white border-slate-800 hover:bg-slate-900" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50")}>
              <GoogleIcon className="w-4 h-4" />
              <span className="text-[10px] font-black uppercase tracking-wider">{t('auto.kontynuuj_przez_google', { defaultValue: 'Kontynuuj przez Google' })}</span>
            </button>

            <button onClick={() => { Haptics.impact(); handleFacebook(); }} className={cn("flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl border shadow-sm active:scale-95 transition-all", theme === "dark" ? "bg-[#1877F2]/15 text-[#4592ff] border-[#1877F2]/30 hover:bg-[#1877F2]/25" : "bg-[#1877F2] text-white border-[#1877F2] hover:bg-[#166fe5]")}>
              <Facebook className="w-4 h-4 fill-current" />
              <span className="text-[10px] font-black uppercase tracking-wider">{t('auto.kontynuuj_przez_facebook', { defaultValue: 'Kontynuuj przez Facebook' })}</span>
            </button>

            <button onClick={() => { Haptics.impact(); handleAnonymous(); }} className={cn("flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl border shadow-sm active:scale-95 transition-all mt-1", theme === "dark" ? "bg-accent-500/10 text-accent-400 border-accent-500/20 hover:bg-accent-500/15" : "bg-accent-50 text-accent-600 border-accent-100 hover:bg-accent-100/60")}>
              <Zap className="w-4 h-4" />
              <span className="text-[10px] font-black uppercase tracking-wider">{t('auto.logowanie_bez_konta_gosc', { defaultValue: 'Logowanie bez konta (Gość)' })}</span>
            </button>
          </div>
          <button onClick={toggleTheme} className="mt-8 p-3 rounded-full hover:bg-slate-500/10 transition-colors">
            {theme === "light" ? <Moon size={20} className="text-slate-400" /> : <Sun size={20} className="text-amber-400" />}
          </button>
        </motion.div>
      </div>
    </>
  );
  }

  const handleSwipe = (_: any, info: any) => {};
  const tabVariants = {
    enter: (direction: number) => ({ x: direction > 0 ? 20 : -20, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (direction: number) => ({ x: direction < 0 ? 20 : -20, opacity: 0 }),
  };

  const currentTabContent = <AppContent {...{assistantMessages, setAssistantMessages, isAssistantTyping, sendAssistantMessage, handleLogout, wsDevices, kickDevice, mealProgress, getEffectiveIOB, toggleTheme, pumpStatus}} />;

  return (
    <>
      <AnimatePresence>
        {showSplash && <GlikoControlLogo />}
      </AnimatePresence>
      <GlucoseAlarmModal />
      <ParentalPinModal />
      <AiScanningOverlay />
      <SmartEquipmentModal
        type={smartEquipmentType}
        logs={logs}
        userSettings={userSettings}
        onClose={handleDismissSmartEquipment}
        onConfirm={handleConfirmSmartEquipment}
      />
      <AppLayout
        mainRef={mainRef}
        mealProgress={mealProgress}
        userSettings={userSettings}
        user={user}
        lastGlucoseValue={lastGlucoseValue}
        changeTab={changeTab}
        handleLogout={handleLogout}
        toggleTheme={toggleTheme}
        tabVariants={tabVariants}
        handleSwipe={handleSwipe}
        logs={logs}
        pumpStatus={pumpStatus}
        getEffectiveIOB={getEffectiveIOB}
        handleAcceptPrivacy={handleAcceptPrivacy}
        handleCloseChangelog={handleCloseChangelog}
        setUserSettings={setUserSettings}
      >
        {currentTabContent}
      </AppLayout>
    </>
  );
}


