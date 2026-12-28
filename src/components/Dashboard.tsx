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
      className="relative overflow-hidden shrink-0 flex items-center bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-[1rem] text-[11px] font-black uppercase tracking-widest cursor-pointer active:scale-95 transition-all shadow-sm"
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

  const [useV2Layout, setUseV2Layout] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gliko_dashboard_v2') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('gliko_dashboard_v2', String(useV2Layout));
      window.dispatchEvent(new CustomEvent('gliko_dashboard_v2_change', { detail: useV2Layout }));
    } catch {}
    scrollMainToTop('auto');
    const rafId = window.requestAnimationFrame(() => scrollMainToTop('auto'));
    return () => window.cancelAnimationFrame(rafId);
  }, [useV2Layout]);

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

  const renderWidget = (id: string, size: "2x2" | "2x1" | "1x2" | "1x1") => {
    const hasReminders = effSensorDate || effInfusionDate;

    switch (id) {
      case "main_stats":
          return <MainStatsWidget {...widgetProps} size={size} />;




      case "neural_pet":
        return (
          <div className="glass-card overflow-hidden !p-0 w-full h-full">
            <GlikoSenseNeural 
              glucose={lastG ? Math.round(lastG.value) : null}
              trend={trend?.direction || null}
              isChildMode={settings.childMode || false}
              petName={petData?.name}
              accuracy={mlInfo?.accuracy}
              datasetSize={mlInfo?.datasetSize || (logs?.length || 0)}
              compact={size.startsWith("1")}
            >
              {settings.childMode && (
                 <VirtualPet user={user} glucose={lastG ? lastG.value : null} setTab={setTab} embedded={true} pumpStatus={pumpStatus} />
              )}
            </GlikoSenseNeural>
          </div>
        );

      case "daily_tir":
        return (
          <div className="glass-card !p-0 w-full h-full overflow-hidden">
            <DailyTirWidget settings={settings} />
          </div>
        );

      case "weather":
        return <WeatherWidget compact={size.startsWith("1")} />;

      case "sensor_reminder":
        if (!effSensorDate) {
          if (isEditingLayout) {
            return (
              <div className="mx-2 p-4 bg-slate-500/10 dark:bg-slate-950/20 border-2 border-dashed border-slate-300 dark:border-slate-800 rounded-[2.5rem] text-center text-[10px] text-slate-400 dark:text-slate-500 font-bold font-display flex flex-col justify-center items-center min-h-[140px] w-full">
                
                                    {t('auto.sensor_glikemii_brak_daty', { defaultValue: '📡 Sensor glikemii [Brak daty]' })}
                                    <p className="text-[9px] text-slate-400 dark:text-slate-600 font-normal mt-1">
                  
                                          {t('auto.ustaw_datę_sensora_w_profilu', { defaultValue: i18n.t('auto.ustaw_date_sensora_w_prof', { defaultValue: "Ustaw datę sensora w Profilu." }) })}
                                        </p>
              </div>
            );
          }
          return null;
        }
        const isSensCompact = size.startsWith("1");
        return (
            <motion.div 
              key={`sensor-anim-${effSensorDate}`}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1, backgroundColor: ["rgba(139,92,246,0.3)", "rgba(139,92,246,0)"] }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              onClick={() => { 
                if (!isEditingLayout) {
                  Haptics.light();
                  try { sessionStorage.setItem('gliko_devices_subtab', 'inventory'); } catch {}
                    useAppStore.getState().setInitialAction('devices'); setTab('profile');
                }
              }}
              className={cn("glass-card flex flex-col justify-between relative overflow-hidden cursor-pointer transition-all w-full h-full", isSensCompact ? "!p-3.5 min-h-[120px]" : "!p-5 min-h-[140px]")}
            >
            <div className="absolute top-0 right-0 w-24 h-24 bg-violet-500/5 blur-[40px] -mr-12 -mt-12 pointer-events-none"></div>
            <div className="flex justify-between items-start w-full">
              <div className="p-1.5 bg-violet-500/10 rounded-xl border border-violet-500/20 text-violet-500"><Signal size={14} /></div>
              <span className="text-[8px] font-black text-violet-500 uppercase tracking-widest bg-violet-500/5 py-1 px-2 rounded-full border border-violet-500/10">{t('auto.sensor', { defaultValue: 'Sensor' })}</span>
            </div>
            <div className={isSensCompact ? "mt-2 w-full" : "mt-4 w-full"}>
              {(() => {
                const totalDurationMs = (settings.sensorDurationDays || 10) * 24 * 60 * 60 * 1000;
                const expiryTimestamp = effSensorDate + totalDurationMs;
                const msLeft = expiryTimestamp - Date.now();
                const daysLeft = Math.floor(msLeft / (1000 * 60 * 60 * 24));
                const hoursLeft = Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const isExpired = msLeft <= 0;

                const expiryDateObj = new Date(expiryTimestamp);
                const expiryDayStr = expiryDateObj.toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'numeric'
                });
                const expiryTimeStr = expiryDateObj.toLocaleTimeString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                  hour: '2-digit',
                  minute: '2-digit'
                });

                return (
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className={cn("font-black tracking-tight leading-none", isSensCompact ? "text-xl" : "text-3xl", isExpired ? "text-rose-500" : "text-slate-800 dark:text-white")}>{isExpired ? "0" : daysLeft}</span>
                      <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase">{t('auto.dni', { defaultValue: 'Dni' })}</span>
                      {!isExpired && hoursLeft > 0 && (
                        <>
                          <span className={cn("font-black text-slate-800 dark:text-white ml-1 leading-none", isSensCompact ? "text-base" : "text-xl")}>{hoursLeft}</span>
                          <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase text-[0.6rem]">g</span>
                        </>
                      )}
                    </div>
                    <div className="text-[9px] font-bold text-violet-600/80 dark:text-violet-400/90 truncate mt-0.5 tracking-tight flex items-center gap-1" title={`${expiryDayStr} ${expiryTimeStr}`}>
                      <Calendar size={10} className="shrink-0 opacity-70" />
                      <span>{expiryDayStr} {expiryTimeStr}</span>
                    </div>
                    <div className="mt-1.5 h-1 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden w-full">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(0, Math.min(100, (msLeft / totalDurationMs) * 100))}%` }}
                        transition={{ duration: 1.5, ease: "easeOut" }}
                        className={cn("h-full", isExpired ? "bg-rose-500" : "bg-violet-600")} 
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </motion.div>
        );

      case "infusion_reminder":
        if (!effInfusionDate) {
          if (isEditingLayout) {
            return (
              <div className="mx-2 p-4 bg-slate-500/10 dark:bg-slate-950/20 border-2 border-dashed border-slate-300 dark:border-slate-800 rounded-[2.5rem] text-center text-[10px] text-slate-400 dark:text-slate-500 font-bold font-display flex flex-col justify-center items-center min-h-[140px] w-full">
                
                                    {t('auto.wkłucie_brak_daty', { defaultValue: i18n.t('auto.wklucie_brak_daty', { defaultValue: "💧 Wkłucie [Brak daty]" }) })}
                                    <p className="text-[9px] text-slate-400 dark:text-slate-600 font-normal mt-1">
                  
                                          {t('auto.ustaw_datę_wkłucia_w_profilu', { defaultValue: i18n.t('auto.ustaw_date_wklucia_w_prof', { defaultValue: "Ustaw datę wkłucia w Profilu." }) })}
                                        </p>
              </div>
            );
          }
          return null;
        }
        const isInfCompact = size.startsWith("1");
        return (
            <motion.div 
              key={`infusion-anim-${effInfusionDate}`}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1, backgroundColor: ["rgba(6,182,212,0.3)", "rgba(6,182,212,0)"] }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              onClick={() => { 
                if (!isEditingLayout) {
                  Haptics.light();
                  try { sessionStorage.setItem('gliko_devices_subtab', 'inventory'); } catch {}
                    useAppStore.getState().setInitialAction('devices'); setTab('profile');
                }
              }}
              className={cn("glass-card flex flex-col justify-between relative overflow-hidden cursor-pointer transition-all w-full h-full", isInfCompact ? "!p-3.5 min-h-[120px]" : "!p-5 min-h-[140px]")}
            >
            <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 blur-[40px] -mr-12 -mt-12 pointer-events-none"></div>
            <div className="flex justify-between items-start w-full">
              <div className="p-1.5 bg-cyan-500/10 rounded-xl border border-cyan-500/20 text-cyan-500"><Droplets size={14} /></div>
              <span className="text-[8px] font-black text-cyan-600 uppercase tracking-widest bg-cyan-500/5 py-1 px-2 rounded-full border border-cyan-500/10">{t('auto.wkłucie', { defaultValue: i18n.t('auto.wklucie', { defaultValue: "Wkłucie" }) })}</span>
            </div>
            <div className={isInfCompact ? "mt-2 w-full" : "mt-4 w-full"}>
              {(() => {
                const totalDurationMs = (settings.infusionSetDurationDays || 3) * 24 * 60 * 60 * 1000;
                const expiryTimestamp = effInfusionDate + totalDurationMs;
                const msLeft = expiryTimestamp - Date.now();
                const daysLeft = Math.floor(msLeft / (1000 * 60 * 60 * 24));
                const hoursLeft = Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const isExpired = msLeft <= 0;

                const expiryDateObj = new Date(expiryTimestamp);
                const expiryDayStr = expiryDateObj.toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'numeric'
                });
                const expiryTimeStr = expiryDateObj.toLocaleTimeString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                  hour: '2-digit',
                  minute: '2-digit'
                });

                return (
                  <div>
                    <div className="flex items-baseline gap-1">
                      <span className={cn("font-black tracking-tight leading-none", isInfCompact ? "text-xl" : "text-3xl", isExpired ? "text-rose-500" : "text-slate-800 dark:text-white")}>{isExpired ? "0" : daysLeft}</span>
                      <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase">{t('auto.dni', { defaultValue: 'Dni' })}</span>
                      {!isExpired && hoursLeft > 0 && (
                        <>
                          <span className={cn("font-black text-slate-800 dark:text-white ml-1 leading-none", isInfCompact ? "text-base" : "text-xl")}>{hoursLeft}</span>
                          <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase text-[0.6rem]">g</span>
                        </>
                      )}
                    </div>
                    <div className="text-[9px] font-bold text-cyan-600/80 dark:text-cyan-400/90 truncate mt-0.5 tracking-tight flex items-center gap-1" title={`${expiryDayStr} ${expiryTimeStr}`}>
                      <Calendar size={10} className="shrink-0 opacity-70" />
                      <span>{expiryDayStr} {expiryTimeStr}</span>
                    </div>
                    <div className="mt-1.5 h-1 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden w-full">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(0, Math.min(100, (msLeft / totalDurationMs) * 100))}%` }}
                        transition={{ duration: 1.5, ease: "easeOut" }}
                        className={cn("h-full", isExpired ? "bg-rose-500" : "bg-cyan-500")} 
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </motion.div>
        );

      case "assistant":
        const isAss1x1 = size === "1x1";
        const isAssCompact = size.startsWith("1");
        
        if (isAss1x1) {
          return (
            <div 
               onClick={() => {
                 if (!isEditingLayout) {
                   Haptics.light();
                   setTab('assistant');
                 }
               }}
               className="relative group cursor-pointer active:scale-[0.98] transition-all w-full h-full"
            >
              <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 rounded-[2.6rem] opacity-30 group-hover:opacity-60 blur-md transition duration-500"></div>
              <div className="relative glass p-4 flex flex-col justify-center items-center gap-1.5 overflow-hidden rounded-[2.5rem] border border-white/50 dark:border-white/5 h-full w-full">
                <div className="rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 text-white flex items-center justify-center shadow-lg shrink-0 w-11 h-11 animate-pulse shadow-indigo-500/30">
                  <Sparkles size={20} />
                </div>
                <span className="text-[9px] font-black text-slate-800 dark:text-white uppercase tracking-wider font-display shrink-0">{t('auto.asystent_ai', { defaultValue: 'Asystent AI' })}</span>
              </div>
            </div>
          );
        }

        return (
          <div 
             onClick={() => {
               if (!isEditingLayout) {
                 Haptics.light();
                 setTab('assistant');
               }
             }}
             className="relative group cursor-pointer active:scale-[0.98] transition-all w-full h-full"
          >
            <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 rounded-[2.6rem] opacity-30 group-hover:opacity-60 blur-md transition duration-500"></div>
            <div className="relative glass p-5 flex items-center gap-4 overflow-hidden rounded-[2.5rem] border border-white/50 dark:border-white/5 h-full">
              <div className={cn("rounded-2xl bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center shadow-lg shrink-0", isAssCompact ? "w-10 h-10 animate-pulse" : "w-12 h-12")}>
                <Sparkles size={isAssCompact ? 20 : 24} className="animate-pulse" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight font-display">
                  
                                              {t('auto.asystent_ai', { defaultValue: 'Asystent AI' })}
                                            </h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold leading-tight truncate font-display">
                  {isAssCompact
                    ? "Inteligentna analityka predykcyjna."
                    : i18n.t('auto.zadaj_pytanie_swoim_opiekunom', { defaultValue: i18n.t('auto.zadaj_pytanie_swoim_opiek', { defaultValue: "Zadaj pytanie swoim opiekunom AI o wyniki, dietę lub trendy glikemii." }) })}
                </p>
              </div>
              {!isAssCompact && (
                <div className="p-2 rounded-full bg-slate-100/50 dark:bg-white/5 text-slate-400 group-hover:text-indigo-500 transition-colors">
                  <ChevronRight size={20} />
                </div>
              )}
            </div>
          </div>
        );

      case "tips":
        return (
          <div className="w-full h-full">
            <DidYouKnowWidget onClick={() => {
              if (!isEditingLayout) {
                useAppStore.getState().setInitialAction('tutorial');
                setTab('profile');
              }
            }} />
          </div>
        );

      case "glikosense_suggestions": {
        const hasPatterns = patternInsights.length > 0;
        const isSg1x1 = size === "1x1";
        const isSg1x2 = size === "1x2";

        if (!hasPatterns) {
          if (isEditingLayout) {
            return (
              <div className="glass-card !p-4 flex items-center justify-center gap-3 border border-dashed border-emerald-500/30 text-slate-400 w-full h-full min-h-[100px]">
                <GlikoSenseIcon size={16} isAnalyzing={false} />
                <span className="text-[10px] font-bold">Wnioski GlikoSense (aktywne przy wykryciu wzorców)</span>
              </div>
            );
          }
          return null;
        }

        if (isSg1x1) {
          return (
            <div 
              onClick={() => { if (!isEditingLayout) { Haptics.light(); setTab("ai"); } }}
              className="glass-card !p-3.5 flex flex-col justify-between h-full w-full border border-emerald-500/10 dark:border-emerald-500/5 relative overflow-hidden text-left cursor-pointer min-h-[120px]"
            >
              <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 blur-[25px] -mr-8 -mt-8 pointer-events-none"></div>
              <div className="flex justify-between items-center w-full">
                <div className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-500">
                  <GlikoSenseIcon size={14} isAnalyzing={true} />
                </div>
                <span className="text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider">{t('auto.sugestie', { defaultValue: 'Sugestie' })}</span>
              </div>
              <div className="my-1">
                <p className="font-black text-xl dark:text-white font-display text-left tracking-tight leading-none text-emerald-600 dark:text-emerald-400">
                  {patternInsights.length}
                </p>
                <span className="text-[7px] opacity-60 uppercase font-black text-slate-400 block text-left mt-0.5 leading-none">{t('auto.wskazówki_ai', { defaultValue: i18n.t('auto.wskazowki_ai', { defaultValue: "Wskazówki AI" }) })}</span>
              </div>
              <p className="text-[7px] font-black text-emerald-500 uppercase tracking-tighter truncate font-display text-left">
                {t('auto.analiza_ai', { defaultValue: 'Analiza AI ➡️' })}
              </p>
            </div>
          );
        }

        if (isSg1x2) {
          return (
            <div className="glass-card !p-3.5 flex flex-col justify-between h-full w-full border border-emerald-500/10 dark:border-emerald-500/5 relative overflow-hidden text-left min-h-[220px]">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 blur-[40px] -mr-12 -mt-12 pointer-events-none"></div>
              
              <div className="flex justify-between items-center w-full">
                <div className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-500">
                  <GlikoSenseIcon size={14} isAnalyzing={true} />
                </div>
                <span className="text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider">{t('auto.analizy_ai', { defaultValue: 'Analizy AI' })}</span>
              </div>
              
              <div className="mt-2 border-b border-slate-100 dark:border-white/5 pb-2">
                <span className="text-[7px] uppercase font-black text-slate-400 block mb-1 opacity-60">{t('auto.wzorce_glikosense', { defaultValue: 'Wzorce GlikoSense' })}</span>
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 dark:text-slate-200 leading-tight">
                  <span className="shrink-0">{patternInsights[0].icon}</span>
                  <span className="truncate">{patternInsights[0].text}</span>
                </div>
              </div>

              <div className="my-2 flex-1 overflow-hidden flex flex-col justify-center">
                <GlikoSenseTips pumpStatus={pumpStatus} compact={true} />
              </div>

              <button
                onClick={() => { if (!isEditingLayout) { Haptics.light(); setTab("ai"); } }}
                className="w-full py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 rounded-xl text-[8px] font-black uppercase tracking-wider transition-all text-center"
              >
                {t('auto.wszystkie_analizy', { defaultValue: 'Wszystkie analizy ➡️' })}
              </button>
            </div>
          );
        }

        return (
          <div className="glass-card !p-5 flex flex-col justify-between h-full w-full border border-emerald-500/10 dark:border-emerald-500/5 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 blur-[40px] -mr-12 -mt-12 pointer-events-none"></div>
            
            <div className="flex-1 flex flex-col justify-between gap-3 overflow-y-auto scrollbar-none text-left">
              <div className="flex items-start gap-3 w-full">
                <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl shrink-0">
                  <GlikoSenseIcon size={14} isAnalyzing={true} />
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest leading-none mb-1 font-display">
                    {t('auto.zalecenia_glikosense', { defaultValue: 'Zalecenia GlikoSense' })}
                  </p>
                  <div className="space-y-1">
                    {patternInsights.slice(0, 2).map((insight: any, idx: number) => (
                      <div key={`insight-${idx}`} className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 dark:text-slate-200 leading-tight">
                        <span className="shrink-0">{insight.icon}</span>
                        <span className="truncate">{insight.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <button onClick={() => { if (!isEditingLayout) { Haptics.light(); setTab("ai"); } }} className="p-1 px-2 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg text-[9px] font-black uppercase text-emerald-600 transition-all active:scale-90 shrink-0">
                  {t('auto.analiza_ai', { defaultValue: 'Analiza AI' })}
                </button>
              </div>

              <div className="w-full text-left border-t border-slate-100 dark:border-white/5 pt-2">
                <GlikoSenseTips pumpStatus={pumpStatus} />
              </div>
            </div>
          </div>
        );
      }

      case "shortcuts":
        return (
          <ShortcutsWidget
            shortcuts={shortcuts}
            isEditingLayout={isEditingLayout}
            user={user}
            setTab={setTab}
            onAction={onAction}
            size={size}
          />
        );

      case "saved_meals":
        return (
          <SavedMealsWidget
            user={user}
            isEditingLayout={isEditingLayout}
            setTab={setTab}
            onAction={onAction}
            size={size}
          />
        );

      case "medications":
        return (
          <div className="w-full h-full p-0">
            <MedicationsWidget medications={settings?.medications || []} size={size} />
          </div>
        );

      case "carbs_balance":
        return <CarbsBalanceWidget settings={settings} size={size} setTab={setTab} onAction={onAction} />;

      case "hydration":
        return <HydrationWidget size={size} />;

      case "site_rotation":
        if (!isInsulinMode) return null;
        return <SiteRotationWidget settings={settings} size={size} setTab={setTab} onAction={onAction} />;

      case "pen_tracker":
        if (settings.treatmentMode !== 'insulin') return null;
        return <PenTrackerWidget settings={settings} />;

      case "training_widget":
        return (
          <TrainingWidget
            activeTraining={activeTraining}
            isEditingLayout={isEditingLayout}
            setTab={setTab}
            size={size}
            onAction={onAction}
            settings={settings}
            user={user}
            onOpenTraining={() => setIsTrainingModalOpen(true)}
          />
        );

      case "quick_measurement": {
        return (
          <QuickMeasurementWidget
            isEditingLayout={isEditingLayout}
            inlineBgValue={inlineBgValue}
            setInlineBgValue={setInlineBgValue}
            handleInlineBgSubmit={handleInlineBgSubmit}
            setIsGlucoseModalOpen={setIsGlucoseModalOpen}
            size={size}
          />
        );
      }

      case "quick_bolus": {
        // Ukryj widget bolusa dla pacjentów tylko na diecie/tabletkach
        if (!isInsulinMode) {
          return (
            <div className="glass-card w-full h-full flex flex-col items-center justify-center gap-2 min-h-[120px] opacity-60 cursor-default select-none">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 text-center">{t('auto.tryb_diety', { defaultValue: 'Tryb diety' })}</span>
            </div>
          );
        }

        const lastGlucoseVal = lastG ? lastG.value : null;

        return (
          <QuickBolusWidget
            isEditingLayout={isEditingLayout}
            setTab={setTab}
            lastGlucose={lastGlucoseVal}
            userSettings={settings}
            iob={iob}
          />
        );
      }

      case "history_measurements":
          return <HistoryMeasurementsWidget {...widgetProps} size={size} />;


      case "history_treatments":
          return <HistoryTreatmentsWidget {...widgetProps} size={size} />;


      case "pump":
          return <PumpWidget {...widgetProps} size={size} />;

      default:
        return null;
    }
  };

  const activeDashTab = useAppStore((s) => s.activeTab);
  const [glanceAnimate, setGlanceAnimate] = useState<boolean>(() => !settings.ecoMode);
  const glanceEnabled = glanceAnimate && !settings.ecoMode;
  const didMountGlanceRef = useRef(false);
  useLayoutEffect(() => {
    if (activeDashTab !== 'dashboard' || settings.ecoMode) return;
    if (!didMountGlanceRef.current) {
      didMountGlanceRef.current = true;
      setGlanceAnimate(true);
      return;
    }
    setGlanceAnimate(false);
    const raf = requestAnimationFrame(() => setGlanceAnimate(true));
    return () => cancelAnimationFrame(raf);
  }, [activeDashTab, settings.ecoMode]);

  return (
    <div
      className={cn(useV2Layout ? "space-y-3" : "space-y-6", "pb-20 will-change-transform relative")}
    >
      {/* Pixel At a Glance (W skrócie) + przełącznik Klasyczny / 2.1 (obok siebie na PC) */}
      <div className="space-y-2 lg:space-y-0 lg:flex lg:items-start lg:justify-between lg:gap-4">
      {(settings.atAGlanceEnabled ?? true) && (
        <div
          style={glanceEnabled ? { animationDelay: '120ms' } : undefined}
          className={cn("lg:flex-1 lg:max-w-3xl min-w-0", glanceEnabled && "cure-glance-unroll")}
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

      {/* Przełącznik Klasyczny / Dashboard 2.0 (dyskretny) */}
      <div
        style={cureStaggerDelay(120, glanceEnabled).style}
        className={cn("px-2 flex justify-end shrink-0 lg:pt-2", cureStaggerDelay(120, glanceEnabled).className)}
      >
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setUseV2Layout(false);
            }}
            className={cn(
              "relative px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer",
              !useV2Layout ? "text-white" : "text-slate-500 dark:text-slate-400"
            )}
          >
            {!useV2Layout && (
              <motion.span
                layoutId="dashboard-version-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-slate-800 dark:bg-accent-600"
              />
            )}
            <span className="relative z-10">Klasyczny</span>
          </button>
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setUseV2Layout(true);
            }}
            className={cn(
              "relative px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1",
              useV2Layout ? "text-white" : "text-slate-500 dark:text-slate-400"
            )}
          >
            {useV2Layout && (
              <motion.span
                layoutId="dashboard-version-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-accent-500"
              />
            )}
            <span className="relative z-10">Nowy 2.1</span>
          </button>
        </div>
      </div>
      </div>

      {/* Pasek Pigułek (wyłącznie dla klasycznego Pulpitu; w 2.1 przeniesione do zwijanej karuzeli na dole) */}
      {!useV2Layout && (
      <>
      <div className="px-2 flex gap-2 overflow-x-auto scrollbar-none pb-1 mt-2">
         {!(settings.atAGlanceEnabled ?? true) && (
            <button
              onClick={() => {
                Haptics.light();
                useAppStore.getState().setShowBedsideClock(true);
              }}
              className="px-3 py-1.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 transition-all active:scale-95 cursor-pointer shadow-xs"
              title={t('nightstand.open_title', { defaultValue: 'Włącz zegar nocny' })}
            >
              <MoonStar size={12} className="fill-indigo-500/20" />
              <span>{t('nightstand.btn_label', { defaultValue: 'Zegar nocny' })}</span>
            </button>
         )}
         {widgets.find(w => w.id === 'hydration')?.visible && (
            <TopPillHydration />
         )}
         {widgets.find(w => w.id === 'weather')?.visible && (
            <WeatherWidget pill={true} />
         )}
         {pumpStatus && (
            <>
               {pumpStatus.battery !== undefined && (() => {
                 const bat = pumpStatus.battery;
                 let colorClass = "text-emerald-600 dark:text-emerald-400";
                 let fillClass = "bg-emerald-500/20 dark:bg-emerald-500/30";
                 let bgClass = "bg-emerald-500/10 border-emerald-500/20";
                 if (bat < 25) {
                   colorClass = "text-red-600 dark:text-red-400";
                   fillClass = "bg-red-500/20 dark:bg-red-500/30";
                   bgClass = "bg-red-500/10 border-red-500/20";
                 } else if (bat <= 50) {
                   colorClass = "text-amber-600 dark:text-amber-400";
                   fillClass = "bg-amber-500/20 dark:bg-amber-500/30";
                   bgClass = "bg-amber-500/10 border-amber-500/20";
                 }
                 return (
                   <div
                      onClick={() => {
                        Haptics.light();
                        try { sessionStorage.setItem('gliko_devices_subtab', 'changes'); } catch {}
                        useAppStore.getState().setInitialAction('devices');
                        setTab('profile');
                      }}
                      className={`relative overflow-hidden shrink-0 flex items-center px-3 py-1.5 rounded-[1rem] border text-[11px] font-black uppercase tracking-wider shadow-sm transition-colors cursor-pointer active:scale-95 ${bgClass} ${colorClass}`}
                    >
                     <div className={`absolute left-0 top-0 bottom-0 transition-all duration-500 ${fillClass}`} style={{ width: `${bat}%` }} />
                     <div className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
                       <Zap size={12} className={bat < 25 ? "animate-pulse" : ""} />
                       <span>{bat}%</span>
                     </div>
                   </div>
                 );
               })()}
               {pumpStatus.reservoir !== undefined && (() => {
                 const res = pumpStatus.reservoir;
                 let colorClass = "text-indigo-600 dark:text-indigo-400";
                 let fillClass = "bg-indigo-500/20 dark:bg-indigo-500/30";
                 let bgClass = "bg-indigo-500/10 border-indigo-500/20";
                 
                 if (res <= 20) {
                   colorClass = "text-red-600 dark:text-red-400";
                   fillClass = "bg-red-500/20 dark:bg-red-500/30";
                   bgClass = "bg-red-500/10 border-red-500/20";
                 } else if (res <= 50) {
                   colorClass = "text-amber-600 dark:text-amber-400";
                   fillClass = "bg-amber-500/20 dark:bg-amber-500/30";
                   bgClass = "bg-amber-500/10 border-amber-500/20";
                 }

                 const resItem = (settings?.inventory || []).find((i: any) => i.category === 'reservoirs');
                 const maxCapacity = resItem?.reservoirCapacity || resItem?.capacity || settings?.reservoirCapacityUnits || 300;
                 const percent = Math.min(100, (res / maxCapacity) * 100);
                 return (
                   <div
                      onClick={() => {
                        Haptics.light();
                        try { sessionStorage.setItem('gliko_devices_subtab', 'changes'); } catch {}
                        useAppStore.getState().setInitialAction('devices');
                        setTab('profile');
                      }}
                      className={`relative overflow-hidden shrink-0 flex items-center px-3 py-1.5 rounded-[1rem] border text-[11px] font-black uppercase tracking-wider shadow-sm transition-colors cursor-pointer active:scale-95 ${bgClass} ${colorClass}`}
                    >
                     <div className={`absolute left-0 top-0 bottom-0 transition-all duration-500 ${fillClass}`} style={{ width: `${percent}%` }} />
                     <div className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
                       <Cylinder size={12} className={res <= 20 ? "animate-pulse" : ""} />
                       <span>{res} U</span>
                     </div>
                   </div>
                 );
               })()}
            </>
         )}
      </div>

      {/* Pasek Pigułek - Linia 2 (Magazyn) */}
      <div className="px-2 flex gap-2 overflow-x-auto scrollbar-none pb-1 mt-1">
         {settings?.inventory && settings.inventory.filter((item: any) => ['cannulas', 'infusion_sets', 'sensors', 'reservoirs', 'insulin', 'pens', 'strips'].includes(item.category)).map((item: any) => {
             let colorClass = "text-slate-600 dark:text-slate-300";
             let fillClass = "bg-slate-100/80 dark:bg-slate-800/80";
             let bgClass = "bg-slate-100/50 dark:bg-white/5 border-slate-200/50 dark:border-white/10";
             
             const threshold = typeof item.lowStockThreshold === 'number' ? item.lowStockThreshold : 1;
             if (item.quantity <= threshold) {
                 colorClass = "text-rose-600 dark:text-rose-400";
                 fillClass = "bg-rose-500/20 dark:bg-rose-500/30";
                 bgClass = "bg-rose-500/10 border-rose-500/20 animate-pulse";
             }
             
             return (
               <div 
                 key={item.id} 
                 onClick={() => {
                   Haptics.light();
                   try { sessionStorage.setItem('gliko_devices_subtab', 'inventory'); } catch {}
                    useAppStore.getState().setInitialAction('devices'); setTab('profile');
                 }}
                 className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-[1rem] border text-[11px] font-black uppercase tracking-widest shadow-sm transition-colors cursor-pointer active:scale-95 ${bgClass} ${colorClass}`}
               >
                 {(item.category === 'cannulas' || item.category === 'infusion_sets') && <Droplets size={12} className={item.quantity <= threshold ? "text-rose-500" : "text-teal-500"} />}
                 {item.category === 'sensors' && <Signal size={12} className={item.quantity <= threshold ? "text-rose-500" : "text-violet-500"} />}
                 {item.category === 'reservoirs' && <Cylinder size={12} className={item.quantity <= threshold ? "text-rose-500" : "text-purple-500"} />}
                 {item.category === 'insulin' && <FlaskConical size={12} className={item.quantity <= threshold ? "text-rose-500" : "text-sky-500"} />}
                 {item.category === 'pens' && <Syringe size={12} className={item.quantity <= threshold ? "text-rose-500" : "text-indigo-500"} />}
                 {item.category === 'strips' && <Layers size={12} className={item.quantity <= threshold ? "text-rose-500" : "text-amber-500"} />}
                 {item.quantity} {item.unit || 'szt.'}
               </div>
             );
           })}
      </div>
      </>
      )}

      {useV2Layout ? (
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
      ) : (
      <>

      <div className="relative flex items-center justify-center px-2 min-h-[40px]">
        <div className="absolute left-2 flex items-baseline gap-2 z-10 pointer-events-none">
          {isEditingLayout && (
            <span className="animate-pulse px-2 py-0.5 bg-indigo-500/20 text-indigo-500 rounded-full text-[8px] font-black uppercase tracking-wider border border-indigo-500/25">{t('auto.tryb_edycji', { defaultValue: 'Tryb Edycji' })}</span>
          )}
        </div>
        <div className="flex items-center gap-2 relative z-20">
          <button 
            onClick={() => { 
                Haptics.light(); 
                if (isEditingLayout) {
                    handleFinishEditing();
                } else {
                    setIsEditingLayout(true);
                }
            }}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-2xl text-[9px] font-black uppercase tracking-widest border transition-all active:scale-95 glass-target select-none",
              isEditingLayout
                ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/10"
                : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10"
            )}
            title={t('dashboard.customize_tiles', { defaultValue: 'Dostosuj kafelki pulpitu' })}
          >
            <Sliders size={11} />
            {t('auto.dostosuj', { defaultValue: 'Dostosuj' })}
          </button>
          {nsUrl && (
            <a 
              href={nsUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 text-[9px] font-black uppercase tracking-widest border border-slate-200 dark:border-white/10 active:scale-95 transition-all glass-target relative"
            >
              {syncStatus && (
                <span className="relative flex h-2 w-2">
                  {syncStatus.status === 'syncing' && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                  )}
                  <span className={cn(
                    "relative inline-flex rounded-full h-2 w-2",
                    syncStatus.status === 'syncing' ? 'bg-indigo-500' : 
                    syncStatus.status === 'success' ? 'bg-emerald-500' : 
                    syncStatus.status === 'error' ? 'bg-rose-500' : 'bg-slate-400'
                  )} />
                </span>
              )}
              {t('auto.nightscout', { defaultValue: 'Nightscout' })}
            </a>
          )}
          <button 
            onClick={() => { Haptics.light(); setTab('chart'); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-accent-500/10 text-accent-600 text-[10px] font-black uppercase tracking-widest border border-accent-500/20 active:scale-95 transition-all shadow-xl shadow-accent-500/10"
          >
            <Activity size={12} />
            
                                  {t('auto.wykres', { defaultValue: 'Wykres' })}
                                </button>
        </div>
      </div>

      {isEditingLayout && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-2 p-5 bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-slate-200/50 dark:border-white/5 rounded-[2.5rem] space-y-4"
        >
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <LayoutGrid size={15} className="text-indigo-500" />
              <h3 className="text-xs font-black uppercase tracking-wider dark:text-white">{t('auto.dostosowywanie_pulpitu', { defaultValue: 'Dostosowywanie pulpitu' })}</h3>
            </div>
            <div className="flex gap-2">
              <button
                onClick={resetWidgets}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-500/10 text-slate-500 hover:bg-slate-500/20 text-[9px] font-black uppercase tracking-tight transition-colors"
                title={t('auto.przywróć_domyślny_układ', { defaultValue: i18n.t('auto.przywroc_domyslny_uklad', { defaultValue: "Przywróć domyślny układ" }) })}
              >
                <RotateCcw size={10} />
                
                                              {t('auto.domyślne', { defaultValue: i18n.t('auto.domyslne', { defaultValue: "Domyślne" }) })}
                                            </button>
              <button
                onClick={handleFinishEditing}
                className="flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-[9px] font-black uppercase tracking-tight transition-all active:scale-95 shadow-md shadow-indigo-600/10"
              >
                
                                              {t('auto.gotowe', { defaultValue: 'Gotowe' })}
                                            </button>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200/50 dark:border-white/5">
            <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">{t('auto.dostępne_informacje', { defaultValue: 'Dostępne informacje (kliknij, aby pokazać lub ukryć):' })}</span>
            <div className="flex flex-wrap gap-1.5">
              {widgets.filter(w => isInsulinMode || !["pump", "site_rotation", "infusion_reminder", "quick_bolus", "sensor_reminder"].includes(w.id)).map(w => (
                <button
                  key={`toggle-${w.id}`}
                  onClick={() => toggleWidgetVisibility(w.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer active:scale-95 shrink-0",
                    w.visible 
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                      : "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10"
                  )}
                >
                  {w.visible ? <Eye size={10} /> : <EyeOff size={10} />}
                  {t(`dashboard.widgets.${w.id}`, { defaultValue: w.name })}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      {activeTraining && (
        <motion.div
           initial={{ opacity: 0, scale: 0.9 }}
           animate={{ opacity: 1, scale: 1 }}
           className="mx-2 p-5 glass border border-emerald-500/20 rounded-[2.5rem] relative overflow-hidden group"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-emerald-500/10 blur-[40px] -mr-10 -mt-10 pointer-events-none group-hover:bg-emerald-500/20 transition-all"></div>
          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-4">
               <div className="p-3 bg-emerald-500/20 text-emerald-500 rounded-2xl animate-pulse">
                 <Activity size={24} />
               </div>
               <div>
                  <h4 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight font-display mb-0.5">{t('auto.trwa_trening', { defaultValue: 'Trwa Trening' })}</h4>
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {SPORTS.find(s => s.id === activeTraining?.sportId)?.name || i18n.t('auto.aktywnosc', { defaultValue: "Aktywność" })} • {activeTraining.duration}m
                  </p>
               </div>
            </div>
            <button
               onClick={() => { Haptics.light(); handleEndTraining(); }}
               className="px-4 py-2 bg-rose-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-rose-500/20 active:scale-95 transition-all hover:bg-rose-600"
            >
               {t('auto.zakończ', { defaultValue: i18n.t('auto.zakoncz', { defaultValue: "Zakończ" }) })}
            </button>
          </div>
        </motion.div>
      )}

      {/* 1. Main Stats Widget */}
        <motion.div 
          initial="hidden"
          animate="show"
          variants={{
            hidden: { opacity: 0 },
            show: {
              opacity: 1,
              transition: {
                staggerChildren: 0.04,
                delayChildren: 0.02
              }
            }
          }}
          onPointerDownCapture={(e) => {
            if (isEditingLayout) {
              e.stopPropagation();
            }
          }}
          className={cn(
          "grid grid-cols-2 grid-flow-row-dense gap-4 md:gap-6 min-h-[100px] px-1 pb-6 transition-transform duration-300 transform-gpu origin-top",
          ""
        )}
        >

        {widgets.filter(w => w.visible).length === 0 ? (
          <div className="col-span-2 py-12 px-6 text-center bg-slate-500/5 rounded-[2.5rem] border border-dashed border-slate-200 dark:border-white/5 flex flex-col items-center justify-center min-h-[220px]">
            <span className="text-3xl block mb-2">📭</span>
            <h4 className="text-xs font-black uppercase tracking-wider dark:text-white">{t('auto.pulpit_jest_pusty', { defaultValue: 'Pulpit jest pusty' })}</h4>
            <p className="text-[10px] text-slate-500 max-w-[280px] mx-auto mt-1 leading-normal font-bold">
              
                                        {t('auto.ukryłeś_wszystkie_kafelki_ze_sceny_', { defaultValue: i18n.t('auto.ukryles_wszystkie_kafelki', { defaultValue: "Ukryłeś wszystkie kafelki ze sceny. Kliknij poniżej, aby natychmiast przywrócić domyślny układ całej aplikacji!" }) })}
                                      </p>
            <button
              onClick={resetWidgets}
              className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[9px] font-black uppercase tracking-wider rounded-xl cursor-pointer active:scale-95 transition-all shadow-md flex items-center gap-1.5"
            >
              <RotateCcw size={10} />
              
                                        {t('auto.przywróć_domyślny_układ', { defaultValue: i18n.t('auto.przywroc_domyslny_uklad', { defaultValue: "Przywróć domyślny układ" }) })}
                                      </button>
          </div>
        ) : (
          widgets.map((w, index) => {
             if (!w.visible) return null;
             if (["hydration", "weather"].includes(w.id)) return null;
             if (!isInsulinMode && ["pump", "site_rotation", "infusion_reminder", "quick_bolus", "sensor_reminder"].includes(w.id)) return null;
             if (settings.treatmentMode === 'insulin' && ["pump", "infusion_reminder"].includes(w.id)) return null;
             if (settings.treatmentMode === 'pump' && w.id === "pen_tracker") return null;
             if (settings.followerMode && !["main_stats", "history_measurements", "history_treatments"].includes(w.id)) return null;
             
             const widgetSize = (
                   w.id === "weather" || 
                   w.id === "sensor_reminder" || 
                   w.id === "infusion_reminder" || 
                   w.id === "quick_measurement" ||
                   w.id === "quick_bolus"
                     ? "1x1" 
                     : (
                         w.id === "assistant" || 
                         w.id === "glikosense_suggestions" || 
                         w.id === "tips" || 
                         w.id === "shortcuts" || 
                         w.id === "training_widget"
                           ? "2x1" 
                           : w.id === "history_measurements" || 
                             w.id === "history_treatments"
                           ? "1x2"
                           : (w.id === "neural_pet" && w.size ? w.size : "2x2")
                       )
                 );

             const isCurrentlyMovingTarget = movingWidgetId !== null && movingWidgetId !== w.id;
             const renderedContent = renderWidget(w.id, widgetSize);
             if (!renderedContent) return null;

             return (
                 <motion.div
                   layout
                   variants={{
                     hidden: { opacity: 0, y: 16, scale: 0.96 },
                     show: { 
                       opacity: 1, 
                       y: 0, 
                       scale: 1,
                       transition: {
                         type: "spring",
                         stiffness: 380,
                         damping: 26,
                         mass: 0.7
                       }
                     }
                   }}
                   whileTap={!isEditingLayout ? { scale: isNative ? 0.965 : 0.985 } : undefined}
                   whileHover={!isNative && !isEditingLayout ? { y: -3, transition: { duration: 0.2, ease: "easeOut" } } : undefined}
                   transition={{
                     layout: {
                       type: "spring",
                       stiffness: 400,
                       damping: 30
                     },
                     scale: {
                       type: "spring",
                       stiffness: 420,
                       damping: 28,
                       mass: 0.8
                     }
                   }}
                   key={w.id}
                   id={w.id}
                   className={cn(
                   "relative overflow-hidden flex flex-col gpu-layer will-change-transform",
                   w.id === "quick_bolus" || w.id === "quick_measurement" ? "p-0" : "p-2.5",
                   widgetSize.endsWith('2') ? "row-span-2 md:min-h-[350px]" : "row-span-1 md:min-h-[140px]",
                   widgetSize.startsWith('2') ? "col-span-2" : "col-span-1",
                   "rounded-[2.6rem]",
                   isCurrentlyMovingTarget ? "cursor-pointer scale-[0.98] border-2 border-dashed border-amber-500/50 bg-amber-500/5 animate-pulse" : "",
                   movingWidgetId === w.id ? "ring-4 ring-amber-500/60 border-amber-500 shadow-2xl scale-[1.01]" : ""
                 )}
               >
                 
                 <div className="flex-1 w-full flex flex-col justify-center transition-all duration-500 h-full">
                   {renderedContent}
                 </div>
               </motion.div>
             );
          })
        )}
      </motion.div>

      {/* Dynamic Grid replaced all static elements below. We keep the overlay modals. */}
      {false && (
        <>

      {/* 4. Equipment & Reminders */}
      {(effSensorDate || effInfusionDate) && (
        <motion.div className="grid grid-cols-2 gap-4">
          {effSensorDate && (
             <div 
               onClick={() => { 
               }}
               className="glass-card !p-5 flex flex-col justify-between relative overflow-hidden cursor-pointer"
             >
               <div className="absolute top-0 right-0 w-24 h-24 bg-violet-500/5 blur-[40px] -mr-12 -mt-12 pointer-events-none"></div>
               <div className="flex justify-between items-start">
                 <div className="p-2 bg-violet-500/10 rounded-xl border border-violet-500/20 text-violet-500"><Signal size={16} /></div>
                 <span className="text-[8px] font-black text-violet-500 uppercase tracking-widest bg-violet-500/5 py-1 px-2.5 rounded-full border border-violet-500/10">{t('auto.sensor', { defaultValue: 'Sensor' })}</span>
               </div>
               <div className="mt-4">
                 {(() => {
                   const totalDurationMs = (settings.sensorDurationDays || 10) * 24 * 60 * 60 * 1000;
                   const expiryTimestamp = effSensorDate + totalDurationMs;
                   const msLeft = expiryTimestamp - Date.now();
                   const daysLeft = Math.floor(msLeft / (1000 * 60 * 60 * 24));
                   const hoursLeft = Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                   const isExpired = msLeft <= 0;

                   const expiryDateObj = new Date(expiryTimestamp);
                   const expiryDayStr = expiryDateObj.toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                     weekday: 'short',
                     day: 'numeric',
                     month: 'numeric'
                   });
                   const expiryTimeStr = expiryDateObj.toLocaleTimeString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                     hour: '2-digit',
                     minute: '2-digit'
                   });

                   return (
                     <div>
                       <div className="flex items-baseline gap-1">
                         <span className={cn("text-3xl font-black tracking-tight leading-none", isExpired ? "text-rose-500" : "text-slate-800 dark:text-white")}>{isExpired ? "0" : daysLeft}</span>
                         <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase">{t('auto.dni', { defaultValue: 'Dni' })}</span>
                         {!isExpired && hoursLeft > 0 && (
                           <>
                             <span className="text-xl font-black text-slate-800 dark:text-white ml-1 leading-none">{hoursLeft}</span>
                             <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase text-[0.6rem]">{t('auto.godz', { defaultValue: 'Godz' })}</span>
                           </>
                         )}
                       </div>
                       <div className="text-[9px] font-bold text-violet-600/80 dark:text-violet-400/90 truncate mt-0.5 tracking-tight flex items-center gap-1">
                         <Calendar size={10} className="shrink-0 opacity-70" />
                         <span>{expiryDayStr} {expiryTimeStr}</span>
                       </div>
                       <div className="mt-1.5 h-1 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                         <div className={cn("h-full", isExpired ? "bg-rose-500" : "bg-violet-600")} style={{ width: `${Math.max(0, Math.min(100, (msLeft / totalDurationMs)) * 100)}%` }} />
                       </div>
                     </div>
                   );
                 })()}
               </div>
             </div>
          )}
          {effInfusionDate && (
             <div 
               onClick={() => { 
                 Haptics.light();
                 setTab('profile'); 
                 useAppStore.getState().setInitialAction('devices'); 
               }}
               className="glass-card !p-5 flex flex-col justify-between relative overflow-hidden cursor-pointer"
             >
               <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 blur-[40px] -mr-12 -mt-12 pointer-events-none"></div>
               <div className="flex justify-between items-start">
                 <div className="p-2 bg-cyan-500/10 rounded-xl border border-cyan-500/20 text-cyan-500"><Droplets size={16} /></div>
                 <span className="text-[8px] font-black text-cyan-600 uppercase tracking-widest bg-cyan-500/5 py-1 px-2.5 rounded-full border border-cyan-500/10">{t('auto.wkłucie', { defaultValue: i18n.t('auto.wklucie', { defaultValue: "Wkłucie" }) })}</span>
               </div>
               <div className="mt-4">
                 {(() => {
                   const totalDurationMs = (settings.infusionSetDurationDays || 3) * 24 * 60 * 60 * 1000;
                   const expiryTimestamp = effInfusionDate + totalDurationMs;
                   const msLeft = expiryTimestamp - Date.now();
                   const daysLeft = Math.floor(msLeft / (1000 * 60 * 60 * 24));
                   const hoursLeft = Math.floor((msLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                   const isExpired = msLeft <= 0;

                   const expiryDateObj = new Date(expiryTimestamp);
                   const expiryDayStr = expiryDateObj.toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                     weekday: 'short',
                     day: 'numeric',
                     month: 'numeric'
                   });
                   const expiryTimeStr = expiryDateObj.toLocaleTimeString(i18n.language === 'en' ? 'en-US' : 'pl-PL', {
                     hour: '2-digit',
                     minute: '2-digit'
                   });

                   return (
                     <div>
                       <div className="flex items-baseline gap-1">
                         <span className={cn("text-3xl font-black tracking-tight leading-none", isExpired ? "text-rose-500" : "text-slate-800 dark:text-white")}>{isExpired ? "0" : daysLeft}</span>
                         <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase">{t('auto.dni', { defaultValue: 'Dni' })}</span>
                         {!isExpired && hoursLeft > 0 && (
                           <>
                             <span className="text-xl font-black text-slate-800 dark:text-white ml-1 leading-none">{hoursLeft}</span>
                             <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase text-[0.6rem]">{t('auto.godz', { defaultValue: 'Godz' })}</span>
                           </>
                         )}
                       </div>
                       <div className="text-[9px] font-bold text-cyan-600/80 dark:text-cyan-400/90 truncate mt-0.5 tracking-tight flex items-center gap-1">
                         <Calendar size={10} className="shrink-0 opacity-70" />
                         <span>{expiryDayStr} {expiryTimeStr}</span>
                       </div>
                       <div className="mt-1.5 h-1 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                         <div className={cn("h-full", isExpired ? "bg-rose-500" : "bg-cyan-500")} style={{ width: `${Math.max(0, Math.min(100, (msLeft / totalDurationMs)) * 100)}%` }} />
                       </div>
                     </div>
                   );
                 })()}
               </div>
             </div>
          )}
        </motion.div>
      )}

      {/* 5. Assistant CTA */}
      <motion.div 
        onClick={() => {
          Haptics.light();
          setTab('assistant');
        }}
        className="relative group cursor-pointer active:scale-[0.98] transition-all"
      >
        <div className="absolute -inset-0.5 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-500 rounded-[2.6rem] opacity-30 group-hover:opacity-60 blur-md transition duration-500"></div>
        <div className="relative glass p-6 flex items-center gap-4 overflow-hidden rounded-[2.5rem] border border-white/50 dark:border-white/5">
          <div className={cn(
            "w-14 h-14 rounded-2xl text-white flex items-center justify-center shadow-lg transition-all duration-500 group-hover:scale-110 group-hover:rotate-3",
            settings.childMode ? "bg-indigo-600 shadow-indigo-500/30" : "bg-slate-900 dark:bg-indigo-600"
          )}>
            {settings.childMode ? <Sparkles size={28} className="animate-pulse" /> : <Cpu size={28} />}
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tight font-display">
              
                                                {t('auto.asystent_ai', { defaultValue: 'Asystent AI' })}
                                              </h4>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold leading-tight">
              {settings.childMode 
                ? i18n.t('auto.zadaj_pytanie_swoim_opiekunom', { defaultValue: i18n.t('auto.zadaj_pytanie_swoim_opiek', { defaultValue: "Zadaj pytanie swoim opiekunom AI o wyniki, dietę lub trendy." }) })
                : i18n.t('auto.zaawansowana_analityka_predykc', { defaultValue: i18n.t('auto.zaawansowana_analityka_pr', { defaultValue: "Zaawansowana analityka predykcyjna i optymalizacja parametrów." }) })}
            </p>
          </div>
          <div className="p-2 rounded-full bg-slate-100/50 dark:bg-white/5 text-slate-400 group-hover:text-indigo-500 transition-colors">
            <ChevronRight size={20} />
          </div>
        </div>
      </motion.div>

      {/* 6. AI Tips & Insights */}
      <motion.div className="space-y-4">
        <DidYouKnowWidget onClick={() => {
          useAppStore.getState().setInitialAction('tutorial');
          setTab('profile');
        }} />
        
        {/* Tips Section */}
        <GlikoSenseTips pumpStatus={pumpStatus} />
        
        {/* Alert/Insight Section */}
        {patternInsights.length > 0 && (
          <div className="bg-accent-50/50 dark:bg-accent-950/20 backdrop-blur-md border border-accent-200/50 dark:border-accent-800/30 p-5 rounded-[2.5rem] flex items-center gap-4 group">
            <div className="p-3 bg-accent-500 text-white rounded-2xl shadow-lg shadow-accent-500/30">
              <GlikoSenseIcon size={18} isAnalyzing={true} />
            </div>
            <div className="flex-1">
              <p className="text-[9px] font-black text-accent-700 dark:text-accent-400 uppercase tracking-widest mb-1 font-display">
                
                                                      {t('auto.analiza_glikosense', { defaultValue: 'Analiza GlikoSense' })}
                                                    </p>
              <div className="space-y-1">
                {patternInsights.map((insight: any, idx: number) => (
                  <div key={`insight-${idx}`} className="flex items-center gap-2 text-[10px] font-bold text-accent-900 dark:text-accent-100">
                    {insight.icon}
                    <span>{insight.text}</span>
                  </div>
                ))}
              </div>
            </div>
            <button onClick={() => { Haptics.light(); setTab("ai"); }} className="p-2 bg-white dark:bg-slate-800 rounded-full text-accent-600 shadow-sm transition-all active:scale-90">
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </motion.div>

      {/* 7. Quick Actions Section */}
      <motion.div className="space-y-4">
        {/* Shortcuts row - Now full width and above buttons */}
        {(shortcuts?.length || 0) > 0 && (
          <div className="glass-card !p-6 flex flex-col gap-4 border border-white/50 dark:border-white/5 shadow-lg">
            <div className="flex justify-between items-center px-1">
              <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] font-display">{t('auto.szybkie_skroty_naglowek', { defaultValue: 'SZYBKIE SKRÓTY' })}</h4>
              <button 
                onClick={() => {
                  Haptics.light();
                  useAppStore.getState().setInitialAction("account");
                  setTab("profile");
                }}
                className="text-[9px] font-black text-accent-500 uppercase tracking-tight"
              >
                
                                                      {t('auto.edytuj', { defaultValue: 'Edytuj' })}
                                                    </button>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-1 scrollbar-none mask-fade-right">
              {/* System Shortcut: Training */}
              <button
                onClick={() => {
                  Haptics.light();
                  setIsTrainingModalOpen(true);
                }}
                className="shrink-0 glass-card !p-5 flex items-center gap-4 font-black text-xs uppercase tracking-tighter shadow-md active:scale-95 transition-all border border-emerald-500/10 dark:border-emerald-500/5 dark:text-white group min-w-[140px]"
              >
                <span className="text-2xl group-hover:scale-110 transition-transform block">🏃‍♂️</span>
                <div className="flex flex-col items-start">
                  <span className="leading-tight text-slate-800 dark:text-slate-200">{t('auto.trening', { defaultValue: 'Trening' })}</span>
                  <span className="text-[9px] text-emerald-500 lowercase font-bold">{t('auto.zarządzaj', { defaultValue: i18n.t('auto.zarzadzaj', { defaultValue: "Zarządzaj" }) })}</span>
                </div>
              </button>

              {shortcuts.map((s) => (
                <button
                  key={s.id}
                  onClick={() => quickAdd(s)}
                  className="shrink-0 glass-card !p-5 flex items-center gap-4 font-black text-xs uppercase tracking-tighter shadow-md active:scale-95 transition-all border border-black/5 dark:border-white/5 dark:text-white group min-w-[140px]"
                >
                  <span className="text-2xl group-hover:scale-110 transition-transform block">{s.icon || "📌"}</span>
                  <div className="flex flex-col items-start">
                    <span className="leading-tight text-slate-800 dark:text-slate-200">{s.name}</span>
                    <span className="text-[9px] opacity-50 lowercase font-bold">{Number(s.carbs).toFixed(1)}{t('auto.g_węgli', { defaultValue: i18n.t('auto.g_wegli', { defaultValue: "g węgli" }) })}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Big Action Buttons */}
        <div className={`grid gap-4 ${isInsulinMode ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <button
            onClick={() => {
              Haptics.light();
              setIsGlucoseModalOpen(true);
            }}
            className="bg-rose-500 h-32 rounded-[2.5rem] flex flex-col items-center justify-center gap-3 shadow-2xl shadow-rose-500/40 active:scale-95 group transition-all text-white overflow-hidden relative"
          >
            <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 blur-[40px] -mr-12 -mt-12 group-hover:bg-white/20 transition-all"></div>
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center group-hover:scale-110 transition-transform shadow-inner">
              <Droplet size={32} strokeWidth={2.5} />
            </div>
            <span className="font-black text-[11px] uppercase tracking-widest font-display">{t('auto.pomiar', { defaultValue: 'Pomiar' })}</span>
          </button>

          {isInsulinMode && (
            <QuickBolusWidget
              setTab={setTab}
              lastGlucose={recentGlucoseLogs[0]?.value ?? null}
              userSettings={settings}
              iob={iob}
            />
          )}
        </div>
      </motion.div>

      {/* 8. Recent History View */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {(recentGlucoseLogs?.length || 0) > 0 && (
          <motion.div className="space-y-3">
            <div className="flex justify-between items-center px-4">
              <h3 className="text-[10px] font-black text-slate-500/60 uppercase tracking-widest flex items-center gap-2">
                <div className="w-1 h-1 rounded-full bg-rose-500" />
                
                                                      {t('auto.pomiary', { defaultValue: 'Pomiary' })}
                                                    </h3>
              <button onClick={() => { Haptics.light(); setListFilter('glucose'); setTab("history"); }} className="text-[9px] font-black text-accent-500 uppercase">{t('auto.wszystkie', { defaultValue: 'Wszystkie' })}</button>
            </div>
            <div className="space-y-2">
               {recentGlucoseLogs.map((log, idx) => (
                  <motion.div key={`${log.id}-${idx}`} layout>
                    <SwipeableItem id={log.id} onDelete={() => handleDeleteLog(log)}>
                      <div className="glass-card !p-4 flex items-center gap-4">
                        <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                          <Droplet size={18} strokeWidth={2.5} />
                        </div>
                        <div className="flex-1">
                          <p className="font-black text-base dark:text-white font-display">
                            {Math.round(log.value)} <span className="text-[10px] opacity-40 uppercase">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span>
                          </p>
                          <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-tighter">
                            {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} • {log.notes || 'Glukoza'}
                          </p>
                        </div>
                      </div>
                    </SwipeableItem>
                  </motion.div>
               ))}
            </div>
          </motion.div>
        )}

        {(recentTreatmentLogs?.length || 0) > 0 && (
          <motion.div className="space-y-3">
            <div className="flex justify-between items-center px-4">
              <h3 className="text-[10px] font-black text-slate-500/60 uppercase tracking-widest flex items-center gap-2">
                <div className="w-1 h-1 rounded-full bg-amber-500" />
                
                                                      {t('auto.leczenie_i_posilki', { defaultValue: 'Dawki i posiłki' })}
                                                    </h3>
              <button onClick={() => { Haptics.light(); setListFilter('treatment'); setTab("history"); }} className="text-[9px] font-black text-accent-500 uppercase">{t('auto.wszystkie', { defaultValue: 'Wszystkie' })}</button>
            </div>
            <div className="space-y-2">
               {recentTreatmentLogs.map((log, idx) => (
                  <motion.div key={`${log.id}-${idx}`} layout>
                    <SwipeableItem id={log.id} onDelete={() => handleDeleteLog(log)}>
                      <div onClick={() => setEditingLog(log)} className="glass-card !p-4 flex items-center gap-4 cursor-pointer">
                        <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center", log.type === "meal" ? "bg-amber-500/10 text-amber-500" : "bg-accent-500/10 text-accent-500")}>
                          {log.type === "meal" ? <Utensils size={18} /> : <Syringe size={18} />}
                        </div>
                        <div className="flex-1">
                          <p className="font-black text-base dark:text-white font-display">
                            {typeof log.value === 'number' ? Number(log.value.toFixed(2)) : Number(Number(log.value).toFixed(2))} <span className="text-[10px] opacity-40 uppercase">{log.type === "meal" ? "g" : " j."}</span>
                          </p>
                          <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-tighter">
                            {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} • {log.type === 'meal' ? i18n.t('auto.posilek', { defaultValue: i18n.t('auto.posilek', { defaultValue: "Posiłek" }) }) : 'Bolus'}
                          </p>
                        </div>
                      </div>
                    </SwipeableItem>
                  </motion.div>
               ))}
            </div>
          </motion.div>
        )}
      </div>


      </>
      )}
      </>
      )}

      <GlucoseModal
        isOpen={isGlucoseModalOpen}
        onClose={() => setIsGlucoseModalOpen(false)}
        user={user}
      />

      {isTrainingModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-t-[2.5rem] sm:rounded-[2.5rem] w-full max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-white/20 dark:border-white/5">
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
      
      {!useV2Layout && (
        <div className="pt-8 pb-6 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800/80 text-[11px] font-black uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">
            {t('auto.wersja', { defaultValue: 'Wersja' })} {APP_VERSION}
          </span>
        </div>
      )}
    </div>
  );
}






