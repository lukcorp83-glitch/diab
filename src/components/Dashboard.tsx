import { Cylinder, FlaskConical, Layers } from 'lucide-react';
import { getEffectiveUid, scrollMainToTop, getLocalDateKey } from '../lib/utils';
import { cureStaggerDelay } from '../lib/cureMotion';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useAppStore } from '../stores/useAppStore';
import { motion, AnimatePresence } from "motion/react";
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { useAuthStore } from '../stores/useAuthStore';
import { useLogsStore } from '../stores/useLogsStore';
import { notificationService } from "../services/notificationService";
import { nightscoutService } from "../services/nightscout";
import { LogEntry, UserSettings, Product } from "../types";
import GlucoseChart from "./GlucoseChart";
import VirtualPet from "./VirtualPet";
import MedicationsWidget from "./MedicationsWidget";
import CarbsBalanceWidget from "./CarbsBalanceWidget";
import HydrationWidget from "./HydrationWidget";
import SiteRotationWidget from "./SiteRotationWidget";
import { PumpStatusCard } from "./PumpStatusCard";
import { PenTrackerWidget } from "./PenTrackerWidget";
import AtAGlance from "./dashboard/AtAGlance";
import {
  Activity,
  Clock,
  Droplets,
  Syringe,
  Utensils,
  Apple,
  Plus,
  Shield,
  Trash2,
  ChevronRight, ChevronsUp, ChevronsDown,
  TrendingUp,
  AlertTriangle,
  Signal,
  Radio,
  Droplet,
  CheckCircle2,
  Sparkles,
  Edit3,
  Cpu,
  Zap,
  MoonStar,
  X,
  Info,
  Calendar,
  Gift,
  Sliders,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  LayoutGrid,
  GripVertical,
  Move
} from "lucide-react";
import { cn, calculateIOB, getEffectiveIOB, safeJsonParse } from "../lib/utils";
import { getActualDailyBasal } from "../lib/nightscoutUtils";
import { toast } from "react-hot-toast";
import { APP_VERSION } from "../constants";
import GlucoseModal from "./GlucoseModal";
import SwipeableItem from "./SwipeableItem";
import MealEditModal from "./MealEditModal";
import DoseEditModal from "./DoseEditModal";
import HealthWidget from './HealthWidget';
import GlikoWidget from "./GlikoWidget";
import QuickBolusWidget from './dashboard/widgets/QuickBolusWidget';
import QuickMeasurementWidget from './dashboard/widgets/QuickMeasurementWidget';
import ShortcutsWidget from './dashboard/widgets/ShortcutsWidget';
import SavedMealsWidget from './dashboard/widgets/SavedMealsWidget';
import TrainingWidget from './dashboard/widgets/TrainingWidget';
import MainStatsWidget from './dashboard/widgets/MainStatsWidget';
import HistoryMeasurementsWidget from './dashboard/widgets/HistoryMeasurementsWidget';
import HistoryTreatmentsWidget from './dashboard/widgets/HistoryTreatmentsWidget';
import PumpWidget from './dashboard/widgets/PumpWidget';
import GlikoSenseTips from "./GlikoSenseTips";
import GlikoSenseNeural from "./GlikoSenseNeural";
import WeatherWidget from "./WeatherWidget";
import DailyTirWidget from "./DailyTirWidget";
import GlikoSenseIcon from "./GlikoSenseIcon";
import DidYouKnowWidget from "./DidYouKnowWidget";
const DashboardV2 = React.lazy(() => import('./dashboard/DashboardV2'));
import { MLAnalyzer } from "../services/mlSugarAnalyzer";
import { db } from "../lib/firebase";
import { dbService } from "../services/databaseService";
import { deleteLocalLog } from "../lib/localLogs";
import GlikoTraining, { SPORTS } from "./GlikoTraining";
import {
  collection,
  query,
  onSnapshot,
  doc,
  deleteDoc,
  addDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";

import { Haptics } from "../lib/haptics";
import { useTranslation } from "react-i18next";
import i18n from '../i18n';

export interface DashboardWidget {
  id: string;
  name: string;
  visible: boolean;
  size: "2x2" | "2x1" | "1x2" | "1x1";
  canResize: boolean;
  canChangeShape?: boolean;
  shape?: "default" | "circle" | "leaf" | "diamond" | "leaf-mirror";
}

export const getAllowedSizesForWidget = (id: string): ("1x1" | "2x1" | "1x2" | "2x2")[] => {
  switch (id) {
    case "main_stats":
      return ["2x2"];
    case "daily_tir":
      return ["1x1", "2x1", "2x2"];
    case "neural_pet":
      return ["2x2", "2x1"];
    case "weather":
    case "sensor_reminder":
    case "infusion_reminder":
    case "pen_tracker":
      return ["1x1", "2x1"];
    case "tips":
      return ["2x1", "2x2"];
    case "glikosense_suggestions":
      return ["2x1", "1x1", "1x2", "2x2"];
    case "shortcuts":
      return ["2x1", "1x1", "1x2", "2x2"];
    case "training_widget":
      return ["2x1", "1x1", "2x2"];
    case "medications":
      return ["1x1", "1x2", "2x1"];
    case "quick_measurement":
    case "quick_bolus":
      return ["1x1", "2x1", "1x2", "2x2"];
    case "history_measurements":
    case "history_treatments":
      return ["2x1", "1x2", "2x2"];
    case "pump":
      return ["2x1"];
    default:
      return ["1x1", "2x1", "1x2", "2x2"];
  }
};

export const DEFAULT_WIDGETS: DashboardWidget[] = [
  { id: "main_stats", name: i18n.t('auto.podsumowanie_glikemii_gliko', { defaultValue: 'Podsumowanie glikemii (Gliko)' }), visible: true, size: "2x2", canResize: false, canChangeShape: false },
  { id: "neural_pet", name: i18n.t('auto.glikosense_ai_zwierzak', { defaultValue: 'GlikoSense AI & Zwierzak' }), visible: true, size: "2x2", canResize: true, canChangeShape: false },
  { id: "weather", name: i18n.t('auto.wpływ_pogody_na_insulinę', { defaultValue: i18n.t('auto.wplyw_pogody_na_insuline', { defaultValue: "Wpływ pogody na insulinę" }) }), visible: true, size: "2x1", canResize: true, canChangeShape: true },
  { id: "sensor_reminder", name: i18n.t('auto.wymiana_sensora_urządzenie', { defaultValue: i18n.t('auto.wymiana_sensora_urzadzeni', { defaultValue: "Wymiana sensora (Urządzenie)" }) }), visible: true, size: "1x1", canResize: true, canChangeShape: true, shape: "leaf-mirror" },
  { id: "infusion_reminder", name: i18n.t('auto.wymiana_wkłucia_urządzenie', { defaultValue: i18n.t('auto.wymiana_wklucia_urzadzeni', { defaultValue: "Wymiana wkłucia (Urządzenie)" }) }), visible: true, size: "1x1", canResize: true, canChangeShape: true, shape: "leaf" },
  { id: "pen_tracker", name: i18n.t('auto.widzet_peny', { defaultValue: "Zasoby Insuliny (Peny)" }), visible: true, size: "1x1", canResize: true, canChangeShape: true, shape: "default" },
  { id: "quick_bolus", name: i18n.t('auto.zapis_bolusa_kalkulator_przycisk', { defaultValue: 'Zapis bolusa / kalkulator (Przycisk)' }), visible: true, size: "1x1", canResize: true, canChangeShape: true },
  { id: "tips", name: i18n.t('auto.porady_i_ciekawostki_didyouknow', { defaultValue: 'Porady i ciekawostki (DidYouKnow)' }), visible: true, size: "2x1", canResize: true, canChangeShape: false },
  { id: "glikosense_suggestions", name: i18n.t('auto.sugestie_i_analizy_glikosense', { defaultValue: 'Sugestie i analizy GlikoSense' }), visible: false, size: "2x1", canResize: true, canChangeShape: false },
  { id: "shortcuts", name: i18n.t('auto.szybkie_skroty', { defaultValue: "Szybkie skróty" }), visible: true, size: "2x1", canResize: true, canChangeShape: false },
  { id: "saved_meals", name: i18n.t('auto.zapisane_posilki_widzet', { defaultValue: "Zapisane posiłki i przepisy" }), visible: false, size: "2x1", canResize: true, canChangeShape: false },
  { id: "quick_measurement", name: i18n.t('auto.szybki_pomiar_glikemii_przycisk', { defaultValue: 'Szybki pomiar glikemii (Przycisk)' }), visible: true, size: "1x1", canResize: true, canChangeShape: true },
  { id: "history_measurements", name: i18n.t('auto.historia_ostatnich_pomiarów', { defaultValue: i18n.t('auto.historia_ostatnich_pomiar', { defaultValue: "Historia ostatnich pomiarów" }) }), visible: true, size: "1x2", canResize: true, canChangeShape: false },
  { id: "history_treatments", name: i18n.t('auto.historia_leczenia_i_posiłków', { defaultValue: i18n.t('auto.historia_leczenia_i_posil', { defaultValue: "Historia leczenia i posiłków" }) }), visible: true, size: "1x2", canResize: true, canChangeShape: false },
  { id: "pump", name: i18n.t('auto.status_pompy_insulinowej_xdrip', { defaultValue: 'Status pompy insulinowej / xDrip' }), visible: true, size: "2x1", canResize: true, canChangeShape: false },
  { id: "daily_tir", name: i18n.t('auto.dzienny_tir_wykres', { defaultValue: 'Dzienny TIR (Wykres)' }), visible: false, size: "1x1", canResize: true, canChangeShape: false },
  { id: "training_widget", name: i18n.t('auto.trening_i_aktywność_fizyczna', { defaultValue: i18n.t('auto.trening_i_aktywnosc_fizyc', { defaultValue: "Trening & Kroki (Aktywność)" }) }), visible: true, size: "2x1", canResize: true, canChangeShape: false },
  { id: "medications", name: i18n.t('auto.leki_przypomnienia', { defaultValue: 'Leki (Przypomnienia)' }), visible: false, size: "2x1", canResize: true, canChangeShape: false },
  { id: "carbs_balance", name: i18n.t('auto.dzienny_bilans_węglowodanów', { defaultValue: i18n.t('auto.dzienny_bilans_weglowodan', { defaultValue: "Dzienny bilans węglowodanów" }) }), visible: false, size: "1x1", canResize: true, canChangeShape: false },
  { id: "hydration", name: i18n.t('auto.nawodnienie_woda', { defaultValue: 'Nawodnienie (Woda)' }), visible: false, size: "1x1", canResize: true, canChangeShape: false },
  { id: "site_rotation", name: i18n.t('auto.rotacja_wkłuć', { defaultValue: i18n.t('auto.rotacja_wkluc', { defaultValue: "Rotacja wkłuć" }) }), visible: false, size: "2x1", canResize: true, canChangeShape: false },
];

interface DashboardProps {
  logs?: LogEntry[];
  user?: any;
  setTab: (t: string) => void;
  theme: "light" | "dark" | "system";
  initialAction?: string | null;
  onClearInitialAction?: () => void;
  onAction?: (action: string) => void;
  pumpStatus?: any;
  nsUrl?: string;
  nsSecret?: string;
  petData?: any;
  syncStatus?: { status: 'idle' | 'syncing' | 'success' | 'error', lastSync?: number };
  settings: UserSettings;
  isShortcutMode?: boolean;
}

function TopPillHydration() {
  const [glasses, setGlasses] = useState(0);
  const todayStr = getLocalDateKey();

  useEffect(() => {
    const syncHydration = () => {
      const saved = localStorage.getItem(`glikosense_hydration_${todayStr}`);
      if (saved) {
        try { setGlasses(parseInt(saved, 10)); } catch(e){}
      }
    };
    syncHydration();
    window.addEventListener('storage', syncHydration);
    window.addEventListener('hydration_updated', syncHydration);
    return () => {
      window.removeEventListener('storage', syncHydration);
      window.removeEventListener('hydration_updated', syncHydration);
    };
  }, [todayStr]);

  const addGlass = (e: React.MouseEvent) => {
    e.stopPropagation();
    Haptics.success();
    const newAmount = glasses + 1;
    setGlasses(newAmount);
    localStorage.setItem(`glikosense_hydration_${todayStr}`, newAmount.toString());
    window.dispatchEvent(new Event('hydration_updated'));
  };

  return (
    <div 
      onClick={addGlass}
      className="relative overflow-hidden shrink-0 flex items-center bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer active:scale-95 transition-all"
    >
      <div className="absolute left-0 top-0 bottom-0 bg-blue-500/20 dark:bg-blue-500/30 transition-all duration-500" style={{ width: `${Math.min(100, (glasses / 8) * 100)}%` }} />
      <div className="relative z-10 flex items-center gap-1.5">
        <Droplet size={12} className={glasses > 0 ? "fill-blue-500/80" : ""} />
        {glasses}/8
      </div>
    </div>
  );
}

export default function Dashboard({
  setTab,
  theme,
  initialAction,
  onClearInitialAction,
  onAction,
  pumpStatus,
  nsUrl,
  nsSecret,
  petData,
  syncStatus,
  settings,
  isShortcutMode
}: DashboardProps) {
  const user = useAuthStore(state => state.user);
  const logs = useLogsStore(state => state.logs);
  const effSensorDate = useMemo(() => {
    const rawSetting = settings?.sensorChangeDate || 0;
    const local = Number(localStorage.getItem('sensorChangeDate') || 0);
    const maxLog = (logs || []).reduce((max: number, l: any) => {
      if (l.type === 'sensor_change' || l.type === 'sensor') {
        return Math.max(max, l.timestamp || 0);
      }
      return max;
    }, 0);
    return Math.max(rawSetting, local, maxLog) || undefined;
  }, [settings?.sensorChangeDate, logs]);

  const effInfusionDate = useMemo(() => {
    const rawSetting = settings?.infusionSetChangeDate || 0;
    const local = Number(localStorage.getItem('infusionSetChangeDate') || 0);
    const maxLog = (logs || []).reduce((max: number, l: any) => {
      if (l.type === 'site_change' || l.type === 'site') {
        return Math.max(max, l.timestamp || 0);
      }
      return max;
    }, 0);
    return Math.max(rawSetting, local, maxLog) || undefined;
  }, [settings?.infusionSetChangeDate, logs]);
  const { t } = useTranslation();
  // Tryb leczenia: domyślnie 'insulin' dla wstecznej kompatybilności
  const treatmentMode = settings.treatmentMode ?? 'insulin';
  const isInsulinMode = treatmentMode === 'insulin' || treatmentMode === 'pump';
  const isPumpMode = treatmentMode === 'pump';
  const isNative = useMemo(() => Capacitor.isNativePlatform(), []);
  const [mlInfo, setMlInfo] = useState<{ accuracy: number, datasetSize: number } | null>(null);
  const [isGlucoseModalOpen, setIsGlucoseModalOpen] = useState(initialAction === "add_glucose");

  const [localActiveTraining, setLocalActiveTraining] = useState<any>(() => {
    try {
      const s = localStorage.getItem('gliko_active_training');
      return s ? JSON.parse(s) : null;
    } catch (e) {
      return null;
    }
  });

  useEffect(() => {
    const handleStorage = () => {
      try {
        const s = localStorage.getItem('gliko_active_training');
        setLocalActiveTraining(s ? JSON.parse(s) : null);
      } catch (e) {
        setLocalActiveTraining(null);
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('trainingEnded', handleStorage);
    window.addEventListener('localLogAdd', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('trainingEnded', handleStorage);
      window.removeEventListener('localLogAdd', handleStorage);
    };
  }, []);

  const activeTraining = settings?.activeTraining || localActiveTraining;

  const handleEndTraining = async () => {
    Haptics.light();
    setLocalActiveTraining(null);
    try {
      localStorage.removeItem('gliko_active_training');
    } catch (e) {}

    window.dispatchEvent(new CustomEvent('trainingEnded', { detail: { timestamp: Date.now() } }));

    if (user) {
      try {
        const uid = getEffectiveUid(user);
        const settingsRef = doc(db, 'users', uid, 'settings', 'profile');
        await setDoc(settingsRef, {
          activeTraining: null
        }, { merge: true });

        if (activeTraining?.trainingId) {
          const trainingRef = doc(db, 'users', uid, 'trainings', activeTraining.trainingId);
          await setDoc(trainingRef, {
            endTime: Date.now(),
            isCompleted: true
          }, { merge: true });
        }
      } catch (err) {
        console.warn("Błąd zakończenia treningu w chmurze:", err);
      }
    }

    toast.success("Trening zakończony i zapisany! 🏆");
  };

  if (isShortcutMode) {
    return (
      <AnimatePresence>
        {isGlucoseModalOpen && (
          <GlucoseModal
            isOpen={isGlucoseModalOpen}
            onClose={() => {
              setIsGlucoseModalOpen(false);
              onClearInitialAction?.();
              CapacitorApp.exitApp();
            }}
            user={user}
          />
        )}
      </AnimatePresence>
    );
  }

  const [range, setRange] = useState(3);
  const [showLoopSimulation, setShowLoopSimulation] = useState(() =>
    safeJsonParse<boolean>(localStorage.getItem('glikosfera_loop_simulation'), true)
  );
  const [showMLPrediction, setShowMLPrediction] = useState(() =>
    safeJsonParse<boolean>(localStorage.getItem('glikosfera_ml_prediction'), true)
  );

  useEffect(() => {
    localStorage.setItem('glikosfera_loop_simulation', JSON.stringify(showLoopSimulation));
  }, [showLoopSimulation]);

  useEffect(() => {
    localStorage.setItem('glikosfera_ml_prediction', JSON.stringify(showMLPrediction));
  }, [showMLPrediction]);

  useEffect(() => {
    const runAnalysis = async () => {
      if (logs && logs.length >= 5) {
        try {
          const res = await MLAnalyzer.analyzeData(logs, false, 'quick');
          setMlInfo({ accuracy: res.accuracy, datasetSize: res.datasetSize || (logs?.length || 0) });
        } catch (e) {
          console.error("Dashboard ML analysis error:", e);
        }
      }
    };
    runAnalysis();
  }, [logs]);


    const [widgets, setWidgets] = useState<DashboardWidget[]>(() => {
    let saved = null;
    let fromFirebase = false;

    if (settings && (settings as any).dashboardLayout && Array.isArray((settings as any).dashboardLayout) && (settings as any).dashboardLayout.length > 0) {
      saved = JSON.stringify((settings as any).dashboardLayout);
      fromFirebase = true;
    } else {
      saved = localStorage.getItem('glikocontrol_dashboard_widgets_v6');
    }

    let loadedWidgets = DEFAULT_WIDGETS;

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge with DEFAULT_WIDGETS in case we added new widgets in future versions
          const merged = DEFAULT_WIDGETS.map(dw => {
            const match = parsed.find(w => w && w.id === dw.id);
            if (!match) {
              return dw;
            }
            let mappedSize = dw.size;
            if (match && match.size) {
              const sz = match.size;
              if (sz === 'full' || sz === '2x1' || sz === '2x2') {
                const ids_2x2 = ['main_stats', 'neural_pet', 'history', 'tips', 'shortcuts', 'saved_meals'];
                mappedSize = ids_2x2.includes(dw.id) ? '2x2' : '2x1';
              } else if (sz === 'half' || sz === '1x1') {
                mappedSize = '1x1';
              } else if (sz === '1x2') {
                mappedSize = '1x2';
              } else {
                mappedSize = sz;
              }
            }
            const allowed = getAllowedSizesForWidget(dw.id);
            if (!allowed.includes(mappedSize as any)) {
              mappedSize = allowed[0];
            }
            const restoredShape = match?.shape ? match.shape : dw.shape;
            return {
              ...dw,
              visible: match.visible !== false,
              size: dw.canResize ? (mappedSize as any) : dw.size,
              shape: restoredShape
            };
          });
          
          const order = parsed.filter(w => w && w.id).map(w => w.id);
          const sorted = [...merged].sort((a, b) => {
            const idxA = order.indexOf(a.id);
            const idxB = order.indexOf(b.id);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
          });
          loadedWidgets = sorted;
        }
      } catch (e) {
        console.error("Failed to parse dashboard widgets from localStorage/Firebase:", e);
      }
    }

    // Bezpiecznik: jeśli z jakiegokolwiek powodu wszystkie widżety zostały wyłączone lub tablica jest pusta, załaduj domyślne
    if (!loadedWidgets || loadedWidgets.filter(w => w && w.visible).length === 0) {
      loadedWidgets = DEFAULT_WIDGETS;
    }

    return loadedWidgets;
  });

  const [layoutMode, setLayoutMode] = useState<"classic" | "grid">(() => {
    const saved = localStorage.getItem('glikosfera_layout_mode_v6');
    return (saved === "grid" || saved === "classic") ? saved : "grid";
  });

  useEffect(() => {
    localStorage.setItem('glikosfera_layout_mode_v6', layoutMode);
  }, [layoutMode]);

  const useV2Layout = true;
  useEffect(() => {
    try {
      localStorage.setItem('gliko_dashboard_v2', 'true');
      window.dispatchEvent(new CustomEvent('gliko_dashboard_v2_change', { detail: true }));
    } catch {}
    scrollMainToTop('auto');
    const rafId = window.requestAnimationFrame(() => scrollMainToTop('auto'));
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const [isEditingLayout, setIsEditingLayout] = useState(false);
  const [movingWidgetId, setMovingWidgetId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const handlePlaceWidget = (targetIndex: number) => {
    if (movingWidgetId === null) return;
    const sourceIndex = widgets.findIndex(w => w.id === movingWidgetId);
    if (sourceIndex === -1) return;
    if (sourceIndex === targetIndex) {
      setMovingWidgetId(null);
      return;
    }
    Haptics.medium();
    const newWidgets = [...widgets];
    const [draggedItem] = newWidgets.splice(sourceIndex, 1);
    const clampIndex = Math.min(targetIndex, newWidgets.length);
    newWidgets.splice(clampIndex, 0, draggedItem);
    setWidgets(newWidgets);
    setMovingWidgetId(null);
    toast.success(t('dashboard.messages.tile_moved'));
  };

  const saveLayoutToFirebase = async () => {
    if (!user) return;
    try {
      if (settings && (settings as any).dashboardLayout) {
         const currentStr = JSON.stringify((settings as any).dashboardLayout);
         const newStr = JSON.stringify(widgets);
         if (currentStr === newStr) return;
      }
      const settingsRef = doc(db, 'users', getEffectiveUid(user), 'settings', 'profile');
      await setDoc(settingsRef, {
        dashboardLayout: widgets
      }, { merge: true });
    } catch (e) {
      console.error("Failed to sync dashboard to Firebase:", e);
    }
  };

  const handleFinishEditing = () => {
    Haptics.medium();
    setIsEditingLayout(false);
    saveLayoutToFirebase();
    toast.success(t('dashboard.messages.layout_saved'));
  };

  useEffect(() => {
    localStorage.setItem('glikocontrol_dashboard_widgets_v6', JSON.stringify(widgets));
  }, [widgets]);


  const [editingLog, setEditingLog] = useState<LogEntry | null>(null);
  const [listFilter, setListFilter] = useState<'all' | 'glucose' | 'treatment'>('treatment');
  const [shortcuts, setShortcuts] = useState<any[]>([]);
  const [wbtCalculated, setWbtCalculated] = useState<number>(0);
  const [showWbtDetails, setShowWbtDetails] = useState<boolean>(false);

  const handleDeleteLog = async (log: LogEntry) => {
    if (settings?.followerMode) return;
    try {
      const targetId = log.id || log.nsId || (log as any)._id;
      const logId = log.id;
      const logNsId = log.nsId || (log as any)._id;
      if (!targetId) return;

      // 1. Dispatch local delete
      window.dispatchEvent(new CustomEvent('localLogDelete', { detail: { id: targetId, nsId: logNsId } }));

      // 2. Usunięcie z SQLite
      if (logId) await dbService.deleteLog(logId).catch(() => {});
      if (logNsId && logNsId !== logId) await dbService.deleteLog(logNsId).catch(() => {});

      // 3. Usunięcie z IndexedDB
      if (logId) await deleteLocalLog(logId).catch(() => {});
      if (logNsId && logNsId !== logId) await deleteLocalLog(logNsId).catch(() => {});

      // 4. Usunięcie z Nightscout
      const nsTargetId = logNsId || (logId && logId.startsWith('ns-') ? logId : null);
      if (nsTargetId) {
        if (log.type === 'glucose') {
          nightscoutService.deleteEntry(nsTargetId, nsUrl, nsSecret).catch(err => console.warn("Failed NS entry delete", err));
        } else {
          nightscoutService.deleteTreatment(nsTargetId, nsUrl, nsSecret).catch(err => console.warn("Failed NS treatment delete", err));
        }
      }

      // 5. Usunięcie z Firestore
      const uid = getEffectiveUid(user);
      if (uid && logId) {
        await deleteDoc(
          doc(
            db,
            "users",
            uid,
            "logs",
            logId
          )
        ).catch(err => console.warn("Failed Firestore delete", err));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const currentTheme = settings?.theme || theme || "light";

  // Inline forms state
  const [inlineBgValue, setInlineBgValue] = useState("");
      
  
  const handleInlineBgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const val = parseFloat(inlineBgValue);
    if (isNaN(val) || val <= 0) {
      toast.error("Wpisz poprawny wynik pomiaru!");
      return;
    }
    Haptics.medium();
    try {
      const payload = {
        id: Math.random().toString(),
        timestamp: Date.now(),
        type: 'glucose', createdAt: serverTimestamp(), source: 'manual', value: val,
        notes: 'Szybki pomiar z kafelka'
      };
      const docRef = await addDoc(
        collection(db, "users", getEffectiveUid(user), "logs"),
        payload
      );
      await dbService.saveLog({ ...payload, id: docRef.id });
      window.dispatchEvent(new CustomEvent('localLogAdd', { detail: { ...payload, id: docRef.id } }));
      
      toast.success(`Zapisano pomiar: ${val} mg/dL`);
      setInlineBgValue("");
    } catch (err) {
      console.error(err);
      toast.error(i18n.t('auto.blad_zapisu', { defaultValue: i18n.t('auto.blad_zapisu', { defaultValue: "Błąd zapisu" }) }));
    }
  };

  
  const [isTrainingModalOpen, setIsTrainingModalOpen] = useState(false);
  
  useEffect(() => {
    if (initialAction === "add_glucose" && !settings.followerMode) {
      setIsGlucoseModalOpen(true);
      onClearInitialAction?.();
      useAppStore.getState().setInitialAction(null);
    } else if (initialAction === "training") {
      setIsTrainingModalOpen(true);
      onClearInitialAction?.();
      useAppStore.getState().setInitialAction(null);
    } else if (initialAction === "bedside_clock" || initialAction === "dash_bedside") {
      useAppStore.getState().setShowBedsideClock(true);
      onClearInitialAction?.();
      useAppStore.getState().setInitialAction(null);
    }
  }, [initialAction, settings.followerMode]);

  const lastG = useMemo(() => {
    return (logs || []).find((l) => l.type === "glucose" || (l.type as any) === "sgv") || null;
  }, [logs]);

  const recentGlucoseLogs = useMemo(() => {
    return (logs || []).filter(log => log.type === 'glucose').slice(0, 3);
  }, [logs]);

  const recentTreatmentLogs = useMemo(() => {
    return (logs || []).filter(log => 
      log.type === 'bolus' || 
      (log.type as any) === 'insulin' || 
      log.type === 'meal' || 
      log.type === 'carbs'
    ).slice(0, 3);
  }, [logs]);

  const moveWidget = (originalIndex: number, direction: 'up' | 'down') => {
    Haptics.light();
    const newWidgets = [...widgets];
    let step = direction === 'up' ? -1 : 1;
    let targetIdx = originalIndex + step;
    while (targetIdx >= 0 && targetIdx < newWidgets.length) {
      if (newWidgets[targetIdx].visible) {
        break;
      }
      targetIdx += step;
    }
    if (targetIdx >= 0 && targetIdx < newWidgets.length) {
      const temp = newWidgets[originalIndex];
      newWidgets[originalIndex] = newWidgets[targetIdx];
      newWidgets[targetIdx] = temp;
      setWidgets(newWidgets);
    }
  };

  const toggleWidgetVisibility = (id: string) => {
    Haptics.light();
    setWidgets(prev => prev.map(w => w.id === id ? { ...w, visible: !w.visible } : w));
  };

  const cycleWidgetSize = (id: string) => {
    Haptics.light();
    setWidgets(prev => prev.map(w => {
      if (w.id === id && w.canResize) {
        const allowed = getAllowedSizesForWidget(w.id);
        const currentIndex = allowed.indexOf(w.size);
        const nextSize = allowed[(currentIndex + 1) % allowed.length];
        return { ...w, size: nextSize };
      }
      return w;
    }));
  };

  const cycleWidgetShape = (id: string) => {
    Haptics.light();
    setWidgets(prev => prev.map(w => {
      if (w.id === id && w.canChangeShape) {
        const allowed: ("default" | "circle" | "leaf" | "diamond" | "leaf-mirror")[] = ["default", "circle", "leaf", "leaf-mirror", "diamond"];
        const currentIndex = allowed.indexOf(w.shape || "default");
        const nextShape = allowed[(currentIndex + 1) % allowed.length];
        return { ...w, shape: nextShape };
      }
      return w;
    }));
  };

  const resetWidgets = async () => {
    Haptics.medium();
    
    const clonedDefault = DEFAULT_WIDGETS.map(w => ({ ...w }));
    // Wyczyść stare wersje zapisów z localStorage, aby uniknąć konfliktów i przywrócić czysty stan
    localStorage.removeItem('glikocontrol_dashboard_widgets');
    localStorage.removeItem('glikocontrol_dashboard_widgets_v4');
    localStorage.removeItem('glikocontrol_dashboard_widgets_v3');
    localStorage.removeItem('glikocontrol_dashboard_widgets_v5');
    localStorage.removeItem('glikosfera_layout_mode_v5');
    localStorage.setItem('glikocontrol_dashboard_widgets_v6', JSON.stringify(clonedDefault));
    localStorage.setItem('glikosfera_layout_mode_v6', 'grid');
    setWidgets(clonedDefault);
    setLayoutMode('grid');
    setMovingWidgetId(null);
    
    
    if (user) {
      try {
        const settingsRef = doc(db, 'users', getEffectiveUid(user), 'settings', 'profile');
        await setDoc(settingsRef, {
          dashboardLayout: clonedDefault
        }, { merge: true });
      } catch (e) {
        console.error(e);
      }
    }

    toast.success(i18n.t('auto.przywrocono_domyslny_uklad_zgo', { defaultValue: i18n.t('auto.przywrocono_domyslny_ukla', { defaultValue: "Przywrócono domyślny układ zgodny z najnowszym wyglądem Diacontrol!" }) }));
  };

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(
        db,
        "users",
        getEffectiveUid(user),
        "shortcuts",
      ),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setShortcuts(
          snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
        );
      },
      (error) => {
        console.error("Dashboard shortcuts error:", error);
      },
    );
    return () => {
      unsubscribe();
    };
  }, [user]);

  const quickAdd = async (s: any) => {
    if (s.carbs > 0) {
      if (!user) return;
      Haptics.medium();
      try {
        const payload = {
          type: "meal", createdAt: serverTimestamp(), source: "manual", value: s.carbs,
          timestamp: Date.now(),
          notes: i18n.t('auto.szybki_wybor_var0', { defaultValue: "Szybki wybór: {{var0}}", var0: s.name }),
          items: [{ name: s.name, carbs: s.carbs }],
        };
        const docRef = await addDoc(
          collection(
            db,
            "users",
            getEffectiveUid(user),
            "logs",
          ),
          payload,
        );
        await dbService.saveLog({ ...payload, id: docRef.id });
        window.dispatchEvent(new CustomEvent('localLogAdd', { detail: { ...payload, id: docRef.id } }));
        
        Haptics.success();
      } catch (e) {
        console.error("Quick log error:", e);
        Haptics.error();
      }
    } else {
      Haptics.light();
      setTab("meal");
    }
  };

  const iob = useMemo(() => {
    return getEffectiveIOB(logs, pumpStatus, settings.dia || 4);
  }, [logs, pumpStatus, settings.dia]);

  const tir = useMemo(() => {
    const glucoseLogs = (logs || []).filter((l) => l.type === "glucose");
    if (glucoseLogs.length === 0) return { inRange: 0, high: 0, low: 0 };

    const inRange = glucoseLogs.filter(
      (l) => l.value >= settings.targetMin && l.value <= settings.targetMax,
    ).length;
    const low = glucoseLogs.filter((l) => l.value < settings.targetMin).length;
    const high = glucoseLogs.filter((l) => l.value > settings.targetMax).length;

    const total = glucoseLogs.length;
    return {
      inRange: Math.round((inRange / total) * 100),
      low: Math.round((low / total) * 100),
      high: Math.round((high / total) * 100),
    };
  }, [logs, settings.targetMin, settings.targetMax]);

  const hba1c = useMemo(() => {
    const glucoseLogs = (logs || []).filter((l) => l.type === "glucose");
    if (glucoseLogs.length === 0) return 0;
    const avg =
      glucoseLogs.reduce((acc, l) => acc + l.value, 0) / glucoseLogs.length;
    return (avg + 46.7) / 28.7;
  }, [logs]);

  const trend = useMemo(() => {
    const glucoseLogs = (logs || []).filter((l) => l.type === "glucose");
    if (glucoseLogs.length < 2) return null;
    const current = glucoseLogs[0];
    const prev = glucoseLogs[1];
    
    const rawDiff = current.value - prev.value;
    const timeDiff = ((current.timestamp || 0) - (prev.timestamp || 0)) / (1000 * 60); // minutes

    if (timeDiff <= 0 || timeDiff > 120) return null; // Too much time passed to determine trend

    // Normalize diff to a 5-minute time frame for standard delta presentation
    const diff = (rawDiff / timeDiff) * 5;
    const deltaText = `${diff > 0 ? '+' : ''}${diff.toFixed(1)} mg/dL`;

    if (diff > 15)
      return {
        icon: <ChevronsUp className="text-rose-500 animate-pulse" />,
        color: "text-rose-500",
        text: i18n.t('auto.szybko_rośnie', { defaultValue: i18n.t('auto.szybko_rosnie', { defaultValue: "Szybko rośnie" }) }),
        direction: "UP_FAST",
        deltaText,
        rawDiff: diff
      };
    if (diff > 5)
      return {
        icon: <ChevronRight className="-rotate-45" />,
        color: "text-rose-400",
        text: i18n.t('auto.rośnie', { defaultValue: i18n.t('auto.rosnie', { defaultValue: "Rośnie" }) }),
        direction: "UP",
        deltaText,
        rawDiff: diff
      };
    if (diff < -15)
      return {
        icon: <ChevronsDown className="text-rose-500 animate-pulse" />,
        color: "text-rose-500",
        text: i18n.t('auto.szybko_spada', { defaultValue: 'Szybko spada' }),
        direction: "DOWN_FAST",
        deltaText,
        rawDiff: diff
      };
    if (diff < -5)
      return {
        icon: <ChevronRight className="rotate-45" />,
        color: "text-rose-400",
        text: i18n.t('auto.spada', { defaultValue: 'Spada' }),
        direction: "DOWN",
        deltaText,
        rawDiff: diff
      };
    return {
      icon: <ChevronRight />,
      color: "text-emerald-500",
      text: i18n.t('auto.stabilnie', { defaultValue: 'Stabilnie' }),
      direction: "STABLE",
      deltaText,
      rawDiff: diff
    };
  }, [logs]);

  const patternInsights = useMemo(() => {
    const now = Date.now();
    const sortedGlucose = (logs || [])
      .filter((l) => l.type === "glucose" || (l as any).bg)
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    if (sortedGlucose.length < 3) return [];

    const latest = sortedGlucose[0];
    const latestBg = latest.value || (latest as any).bg || 0;
    const isCurrentLow = latestBg < 75 || (latestBg < 90 && trend?.direction?.includes('DOWN'));
    const isCurrentHigh = latestBg > 180 || (latestBg > 160 && trend?.direction?.includes('UP'));

    const insights = [];

    // 1. Priorytet: Zagrożenie niskim cukrem (wyklucza wnioski o wysokim cukrze)
    if (isCurrentLow) {
      if (latestBg < 70) {
        insights.push({
          type: "lows",
          text: i18n.t('auto.niski_poziom_cukru_wymaga_glukozy', { defaultValue: "Niski poziom cukru – przyjmij szybkie węglowodany!" })
        });
      } else {
        insights.push({
          type: "lows",
          text: i18n.t('auto.tendencja_spadkowa_ryzyko_hipo', { defaultValue: "Glikemia zbliża się do dolnej granicy normy" })
        });
      }
    } else {
      // 2. Jeśli nie ma bieżącego niskiego cukru, sprawdzamy OSTATNI posiłek z ostatnich 3h
      const recentMeal = (logs || []).find(
        (l) =>
          (l.type === "meal" || l.type === "carbs" || (l.type === "bolus" && (l.linkedMeal || l.notes?.toLowerCase().includes("posiłek")))) &&
          now - (l.timestamp || 0) <= 3 * 60 * 60 * 1000
      );

      if (recentMeal && isCurrentHigh) {
        // Mamy bieżący wzrost poposiłkowy
        insights.push({
          type: "postMeal",
          text: i18n.t('auto.wysoki_cukier_po_ostatnim_posiłku', { defaultValue: "Wysoki cukier po ostatnim posiłku" }),
        });
      } else if (recentMeal && latestBg > 180) {
        const readingsAfterMeal = sortedGlucose.filter(
          (g) => (g.timestamp || 0) >= (recentMeal.timestamp || 0) && (g.timestamp || 0) <= (recentMeal.timestamp || 0) + 2.5 * 60 * 60 * 1000
        );
        if (readingsAfterMeal.some((g) => (g.value || (g as any).bg) > 180)) {
          insights.push({
            type: "postMeal",
            text: i18n.t('auto.wysoki_cukier_po_ostatnim_posiłku', { defaultValue: "Wysoki cukier po ostatnim posiłku" }),
          });
        }
      } else if (!recentMeal) {
        // Brak posiłku w ostatnich 3h - sprawdzamy poranny brzask (tylko rano 5:00-10:00)
        const hour = new Date().getHours();
        if (hour >= 5 && hour <= 10 && latestBg > 150) {
          insights.push({
            type: "dawn",
            text: i18n.t('auto.możliwy_efekt_brzasku_skoki_rano', { defaultValue: "Możliwy efekt brzasku (skoki rano)" }),
          });
        }
      }

      // 3. Sprawdzanie częstych hipoglikemii (tylko jeśli aktualnie cukier NIE jest wysoki)
      if (!isCurrentHigh) {
        const past12hLows = sortedGlucose.filter(
          (l) => (l.timestamp || 0) >= now - 12 * 60 * 60 * 1000 && (l.value || (l as any).bg) < 70
        );
        if (past12hLows.length >= 2) {
          insights.push({
            type: "lows",
            text: i18n.t('auto.zbyt_wiele_niskich_cukrów', { defaultValue: "Powtarzające się niskie cukry w ostatnich godzinach" }),
          });
        }
      }
    }

    // Deduplikacja i spójność: nigdy nie łączymy 'lows' z 'postMeal' ani 'dawn'
    const unique = [];
    const seen = new Set();
    for (const insight of insights) {
      if (!seen.has(insight.text)) {
        if (insight.type === "lows" && unique.some((u) => u.type === "postMeal" || u.type === "dawn")) {
          continue;
        }
        if ((insight.type === "postMeal" || insight.type === "dawn") && unique.some((u) => u.type === "lows")) {
          continue;
        }
        seen.add(insight.text);
        unique.push(insight);
      }
    }

    return unique.slice(0, 2).map((i) => {
      let icon = <TrendingUp className="text-orange-500" size={14} />;
      if (i.type === "lows")
        icon = <AlertTriangle className="text-rose-500" size={14} />;
      if (i.type === "postMeal")
        icon = <Utensils className="text-amber-500" size={14} />;
      return { ...i, icon };
    });
  }, [logs, trend]);

  const basalLogs = useMemo(() => {
    return (logs || []).filter((l) => l.type === "basal");
  }, [logs]);

  const dailyBasalStats = useMemo(() => {
    return getActualDailyBasal(new Date(), settings, pumpStatus, basalLogs);
  }, [settings, pumpStatus, basalLogs]);

  const todayStats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTs = today.getTime();
    const todayLogs = (logs || []).filter((l) => (l.timestamp || 0) >= todayTs);
    const meals = todayLogs.filter((l) => l.type === "meal" || l.type === "carbs" || (l.type === "bolus" && l.linkedMeal));
    const boluses = todayLogs.filter((l) => l.type === "bolus");

    const bolusSum = boluses.reduce((acc, l) => acc + (l.value || 0), 0);
    const deliveredBasal = dailyBasalStats.deliveredBasal;
    const hasBasal = deliveredBasal > 0 || dailyBasalStats.scheduledBasal > 0;
    const totalTdd = hasBasal ? Math.round((bolusSum + deliveredBasal) * 10) / 10 : bolusSum;

    return {
      carbs: meals.reduce((acc, l) => {
        const c = (l.type === "bolus" && l.linkedMeal) ? (l.linkedMeal.carbs || 0) : (l.carbs || l.value || 0);
        return acc + c;
      }, 0),
      insulin: totalTdd,
      bolus: bolusSum,
      basal: deliveredBasal,
      scheduledBasal: dailyBasalStats.scheduledBasal,
      savedBasal: dailyBasalStats.savedBasal,
      isApproximate: true,
      hasBasal,
      basalRatio: totalTdd > 0 ? Math.round((deliveredBasal / totalTdd) * 100) : 0,
      bolusRatio: totalTdd > 0 ? Math.round((bolusSum / totalTdd) * 100) : 100
    };
  }, [logs, dailyBasalStats]);



  const widgetProps = {
    size: "1x1", isEditingLayout, user, settings, logs, lastG, petData, shortcuts, setTab, handleDeleteLog, setEditingLog, setListFilter, pumpStatus,
    iob, todayStats, trend, targetMin: settings.targetMin || 70, targetMax: settings.targetMax || 140, isInsulinMode, tir, hba1c
  };

  const activeDashTab = useAppStore((s) => s.activeTab);
  const [glanceCycle, setGlanceCycle] = useState<number>(0);
  const glanceEnabled = !settings.ecoMode;
  const didMountGlanceRef = useRef(false);
  useLayoutEffect(() => {
    if (activeDashTab !== 'dashboard' || settings.ecoMode) return;
    if (!didMountGlanceRef.current) {
      didMountGlanceRef.current = true;
      return;
    }
    setGlanceCycle((c) => c + 1);
  }, [activeDashTab, settings.ecoMode]);

  return (
    <div className="space-y-3 pb-20 will-change-transform relative">
      {(settings.atAGlanceEnabled ?? true) && (
        <div
          style={glanceEnabled ? { animationDelay: '120ms' } : undefined}
          className={cn(
            "lg:max-w-3xl min-w-0",
            glanceEnabled && (glanceCycle % 2 === 0 ? "cure-glance-unroll-a" : "cure-glance-unroll-b")
          )}
        >
          <AtAGlance
            userSettings={settings}
            logs={logs}
            setTab={setTab}
            isInsulinMode={isInsulinMode}
            pumpStatus={pumpStatus}
            onOpenBedsideClock={() => useAppStore.getState().setShowBedsideClock(true)}
          />
        </div>
      )}

      <React.Suspense fallback={<div className="h-64 rounded-[2.5rem] bg-slate-200/50 dark:bg-slate-800/40 animate-pulse" />}>
        <DashboardV2
          logs={logs}
          settings={settings}
          lastG={lastG}
          iob={iob}
          todayStats={todayStats}
          tir={tir}
          trend={trend}
          isInsulinMode={isInsulinMode}
          pumpStatus={pumpStatus}
          shortcuts={shortcuts}
          user={user}
          setTab={setTab}
          onOpenGlucoseModal={() => setIsGlucoseModalOpen(true)}
          onEditLog={(log) => setEditingLog(log)}
        />
      </React.Suspense>

      <GlucoseModal
        isOpen={isGlucoseModalOpen}
        onClose={() => setIsGlucoseModalOpen(false)}
        user={user}
      />

      {isTrainingModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-t-[2.5rem] sm:rounded-[2.5rem] w-full max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border-0">
            <GlikoTraining
              isOpen={true}
              onClose={() => setIsTrainingModalOpen(false)}
              user={user}
              settings={settings}
              setSettings={undefined}
              isGlassmorphic={settings.glassmorphismEnabled}
              currentSugar={lastG?.value || null}
            />
          </div>
        </div>
      )}
      


      {editingLog && (editingLog.type === "meal" ? <MealEditModal log={editingLog} user={user} onClose={() => setEditingLog(null)} /> : <DoseEditModal log={editingLog} user={user} onClose={() => setEditingLog(null)} />)}
      
    </div>
  );
}






