import { useLogsStore } from "../stores/useLogsStore";
import { useAuthStore } from "../stores/useAuthStore";
import { useAppStore } from "../stores/useAppStore";
import { geminiService } from "../services/gemini";
import { Capacitor } from '@capacitor/core';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { Haptics } from "../lib/haptics";
import { healthService } from "../services/healthService";
import { toast } from "react-hot-toast";
import { getEffectiveUid, cn, isNativeApp, extractInfusionSite, scrollMainToTop } from "../lib/utils";
import ApkDownloadProgressBar from "./common/ApkDownloadProgressBar";
import { PixelAlertDialog } from "./common/PixelAlertDialog";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { usePetStatus, useNightscoutSettings } from '../hooks/queries/useProfileData';
import { useShortcuts } from "../hooks/queries/useShortcuts";
import { useQueryClient } from "@tanstack/react-query";
import { motion, Reorder, AnimatePresence } from "motion/react";
import { useBackButton } from "../hooks/useBackButton";
import {
 Settings,
 MapPin,
 LogOut,
 Moon,
 Sun,
 Smartphone,
 Bell,
 Shield,
 Info,
 Globe,
 Loader2,
 Zap,
 Medal,
 Trophy,
 Activity,
 History,
 Utensils,
 Beaker,
 Baby,
 CheckCircle2,
 Pill,
 Plus,
 Trash,
 Trash2,
 X,
 User,
 ChevronLeft,
 ChevronRight,
 ChevronDown,
 Cloud,
 ShoppingBag,
 Coins,
 Star,
 Sparkles,
 Check,
 Calendar,
 Brain,
 Signal,
 Droplets,
 Palette,
 RefreshCw,
 ShieldCheck,
 Play,
 Lock as LucideLock,
 BookOpen,
 Edit2,
 GripVertical,
 HelpCircle,
 CloudRain,
 Calculator,
 BarChart2,
 AlertTriangle,
 Apple,
 Dumbbell,
 Box,
 Cylinder,
 Minus,
 Edit3,
 Download,
 Save,
 ArrowLeft,
 ArrowRight,
 ArrowUp,
 ArrowDown,
 ListOrdered,
 LayoutGrid,
 RotateCcw,
 Share2,
 Network,
 Bot,
 MessageCircle,
 Camera,
 Pizza,
 FileJson,
 ExternalLink,
} from "lucide-react";
import { resolveApkDownloadUrl, triggerApkDownload } from "../utils/apkDownloader";
import { db, auth, onConnectionChange, testConnection } from "../lib/firebase";
import { deleteUser } from "firebase/auth";
import {
 doc,
 getDoc,
 getDocs,
 setDoc,
 collection,
 addDoc,
 deleteDoc,
 updateDoc,
 serverTimestamp,
} from "firebase/firestore";
import { notificationService } from "../services/notificationService";
import { nightscoutService } from "../services/nightscout";
import { UserSettings, LogEntry, InventoryItem } from "../types";
import {
 APP_VERSION,
 DEFAULT_SETTINGS,
 MEDICAL_DICTIONARY,
 extractGTIN,
 lookupMedicalDictionary,
} from "../constants";
import { SKINS, PetSkin, ACCESSORIES, BACKGROUNDS, PetAccessory, PetBackground, ITEMS, PetItem } from '../data/petDatabase';
import { PWA_VERSIONS, APK_VERSIONS, CURRENT_VERSION } from "../constants/versions";
import CgmImport from "./CgmImport";
import DevicePairing from "./DevicePairing";
import RemoteAlertSender from "./RemoteAlertSender";
import BarcodeScannerModal from "./BarcodeScannerModal";
import SettingsTransfer from "./SettingsTransfer";
import LocalSync from "./LocalSync";

import ApiIntegration from "./ApiIntegration";
const PumpSimulator = React.lazy(() => import("./PumpSimulator"));
import { dbService } from "../services/databaseService";
import { purgeUserCloudAndLocalData } from "../lib/authCleanup";
import ProfileMedications from "./Profile/ProfileMedications";
import ProfileInventory from "./Profile/ProfileInventory";
import ProfileNotifications from "./Profile/ProfileNotifications";
import ProfileSystem from "./Profile/ProfileSystem";
import TreatmentModeSelector from "./Profile/TreatmentModeSelector";
import SiteRotationWidget from './SiteRotationWidget';
import SiteRotationModal from './SiteRotationModal';
import StatisticsView from "./StatisticsView";
import HistoryView from "./HistoryView";
import Diets from "./Diets";
import TutorialView from "./TutorialView";
import GlikoTraining from "./GlikoTraining";
import SegmentedButton from "./common/SegmentedButton";
import { ConnectedDevice } from "../hooks/useGlikoServer";
import { useTranslation } from "react-i18next";
import i18n from '../i18n';

const MATERIAL3_CATEGORY_THEMES: Record<string, {
  bg: string;
  iconBg: string;
  iconColor: string;
  border: string;
}> = {
  tutorial: {
    bg: "bg-indigo-50/70 dark:bg-indigo-950/25",
    iconBg: "bg-indigo-500/15 dark:bg-indigo-400/20",
    iconColor: "text-indigo-600 dark:text-indigo-300",
    border: "border-indigo-400/40 dark:border-indigo-500/40",
  },
  simulator: {
    bg: "bg-orange-50/70 dark:bg-orange-950/25",
    iconBg: "bg-orange-500/15 dark:bg-orange-400/20",
    iconColor: "text-orange-600 dark:text-orange-300",
    border: "border-orange-400/40 dark:border-orange-500/40",
  },
  account: {
    bg: "bg-blue-50/70 dark:bg-blue-950/25",
    iconBg: "bg-blue-500/15 dark:bg-blue-400/20",
    iconColor: "text-blue-600 dark:text-blue-300",
    border: "border-blue-400/40 dark:border-blue-500/40",
  },
  therapy: {
    bg: "bg-emerald-50/70 dark:bg-emerald-950/25",
    iconBg: "bg-emerald-500/15 dark:bg-emerald-400/20",
    iconColor: "text-emerald-600 dark:text-emerald-300",
    border: "border-emerald-400/40 dark:border-emerald-500/40",
  },
  training: {
    bg: "bg-teal-50/70 dark:bg-teal-950/25",
    iconBg: "bg-teal-500/15 dark:bg-teal-400/20",
    iconColor: "text-teal-600 dark:text-teal-300",
    border: "border-teal-400/40 dark:border-teal-500/40",
  },
  history: {
    bg: "bg-sky-50/70 dark:bg-sky-950/25",
    iconBg: "bg-sky-500/15 dark:bg-sky-400/20",
    iconColor: "text-sky-600 dark:text-sky-300",
    border: "border-sky-400/40 dark:border-sky-500/40",
  },
  shop: {
    bg: "bg-amber-50/70 dark:bg-amber-950/25",
    iconBg: "bg-amber-500/15 dark:bg-amber-400/20",
    iconColor: "text-amber-600 dark:text-amber-300",
    border: "border-amber-400/40 dark:border-amber-500/40",
  },
  notifications: {
    bg: "bg-amber-50/70 dark:bg-amber-950/25",
    iconBg: "bg-amber-500/15 dark:bg-amber-400/20",
    iconColor: "text-amber-600 dark:text-amber-300",
    border: "border-amber-400/40 dark:border-amber-500/40",
  },
  devices: {
    bg: "bg-violet-50/70 dark:bg-violet-950/25",
    iconBg: "bg-violet-500/15 dark:bg-violet-400/20",
    iconColor: "text-violet-600 dark:text-violet-300",
    border: "border-violet-400/40 dark:border-violet-500/40",
  },
  stats: {
    bg: "bg-purple-50/70 dark:bg-purple-950/25",
    iconBg: "bg-purple-500/15 dark:bg-purple-400/20",
    iconColor: "text-purple-600 dark:text-purple-300",
    border: "border-purple-400/40 dark:border-purple-500/40",
  },
  food: {
    bg: "bg-orange-50/70 dark:bg-orange-950/25",
    iconBg: "bg-orange-500/15 dark:bg-orange-400/20",
    iconColor: "text-orange-600 dark:text-orange-300",
    border: "border-orange-400/40 dark:border-orange-500/40",
  },
  meds: {
    bg: "bg-cyan-50/70 dark:bg-cyan-950/25",
    iconBg: "bg-cyan-500/15 dark:bg-cyan-400/20",
    iconColor: "text-cyan-600 dark:text-cyan-300",
    border: "border-cyan-400/40 dark:border-cyan-500/40",
  },
  api: {
    bg: "bg-sky-50/70 dark:bg-sky-950/25",
    iconBg: "bg-sky-500/15 dark:bg-sky-400/20",
    iconColor: "text-sky-600 dark:text-sky-300",
    border: "border-sky-400/40 dark:border-sky-500/40",
  },
  pairing: {
    bg: "bg-blue-50/70 dark:bg-blue-950/25",
    iconBg: "bg-blue-500/15 dark:bg-blue-400/20",
    iconColor: "text-blue-600 dark:text-blue-300",
    border: "border-blue-400/40 dark:border-blue-500/40",
  },
  android: {
    bg: "bg-emerald-50/70 dark:bg-emerald-950/25",
    iconBg: "bg-emerald-500/15 dark:bg-emerald-400/20",
    iconColor: "text-emerald-600 dark:text-emerald-300",
    border: "border-emerald-400/40 dark:border-emerald-500/40",
  },
  system: {
    bg: "bg-slate-100/80 dark:bg-slate-800/60",
    iconBg: "bg-slate-500/15 dark:bg-slate-400/20",
    iconColor: "text-slate-700 dark:text-slate-300",
    border: "border-slate-300 dark:border-slate-600",
  },
  diets: {
    bg: "bg-emerald-50/70 dark:bg-emerald-950/25",
    iconBg: "bg-emerald-500/15 dark:bg-emerald-400/20",
    iconColor: "text-emerald-600 dark:text-emerald-300",
    border: "border-emerald-400/40 dark:border-emerald-500/40",
  },
};

interface ProfileProps {
 
 handleLogout: () => void;
 theme: "light" | "dark" | "system";
 toggleTheme: () => void;
 setTab: (t: string) => void;
 initialAction?: string | null;
 onClearInitialAction?: () => void;
 settings: UserSettings;
 wsDevices?: ConnectedDevice[];
 kickDevice?: (id: string) => void;
}
export default function Profile({
  handleLogout,
  theme,
  toggleTheme,
  setTab,
  initialAction,
  onClearInitialAction,
  settings: initialSettings,
  wsDevices = [],
  kickDevice = () => {},
}: ProfileProps) {
 const user = useAuthStore(state => state.user);
 const { t } = useTranslation();
 const { logs } = useLogsStore();
 const { data: shortcuts = [] } = useShortcuts(user);
 const queryClient = useQueryClient();
  const [newShortcut, setNewShortcut] = useState<any>(null);
  const [shortcutToDelete, setShortcutToDelete] = useState<any>(null);
  const [showSensorReplaceConfirm, setShowSensorReplaceConfirm] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");
  const updatePetName = async () => { if (!user || !newName.trim()) return; setEditingName(false); try { await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "pet"), { name: newName.trim() }, { merge: true }); toast.success(t('auto.prof_saved', { defaultValue: "Zapisano" })); } catch (e) { toast.error(t('auto.prof_error', { defaultValue: "Błąd" })); } };
 const [settings, setSettings] = useState<UserSettings>(() => ({ ...DEFAULT_SETTINGS, ...initialSettings }));
 useEffect(() => {
   if (initialSettings && Object.keys(initialSettings).length > 0) {
     setSettings(prev => ({ ...prev, ...initialSettings }));
   }
 }, [initialSettings]);
 const [learnedRules, setLearnedRules] = useState<any>(() => {
 try {
 return JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}');
 } catch {
 return {};
 }
 });
 const [confirmReservoirModalOpen, setConfirmReservoirModalOpen] = useState(false);
 const [isSiteRotationModalOpen, setIsSiteRotationModalOpen] = useState(false);
 const [isProcessingReplacement, setIsProcessingReplacement] = useState(false);
 const handleInfusionReplacement = async (alsoReplaceReservoir: boolean) => {
 setIsProcessingReplacement(true);
 setConfirmReservoirModalOpen(false);
 try {
 const now = Date.now();
 const currentInv = settings.inventory || [];
 const setIndex = currentInv.findIndex(i => (i.category === "infusion_sets" || (i.category as string) === "cannulas") && i.quantity > 0);
 let updatedInv = [...currentInv];
 if (setIndex !== -1) {
 updatedInv[setIndex] = { ...updatedInv[setIndex], quantity: Math.max(0, updatedInv[setIndex].quantity - 1) };
 }
 const updates = { infusionSetChangeDate: now, infusionSetSite: insertionSite } as any;
 
 if (alsoReplaceReservoir) {
 // @ts-ignore
 const resIndex = currentInv.findIndex(i => i.category === "reservoirs" && i.quantity > 0);
 if (resIndex !== -1) {
 updatedInv[resIndex] = { ...updatedInv[resIndex], quantity: Math.max(0, updatedInv[resIndex].quantity - 1) };
 }
 updates.reservoirChangeDate = now;
 }
 
 updates.inventory = updatedInv;
 setSettings((prev) => ({ ...prev, ...updates }));
 localStorage.setItem('infusionSetSite', insertionSite);
 localStorage.setItem('infusionSite', insertionSite);
 window.dispatchEvent(new CustomEvent('siteChangeRecorded', { detail: { infusionSetSite: insertionSite } }));
 if (user) {
 await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), updates, { merge: true });
 const siteLog = { type: "site_change", value: 1, timestamp: now, createdAt: new Date().toISOString(), notes: i18n.t('auto.wymiana_wklucia_var0', { defaultValue: "Wymiana wkłucia - {{var0}}", var0: insertionSite }), site: insertionSite, source: "system" };
 const docRef = await addDoc(collection(db, "users", getEffectiveUid(user), "logs"), siteLog);
 const addedSiteLog = { ...siteLog, id: docRef.id };
 await dbService.saveLog(addedSiteLog);
 window.dispatchEvent(new CustomEvent("localLogAdd", { detail: addedSiteLog }));
 
 if (alsoReplaceReservoir) {
 const resLog = { type: "site_change", value: 1, timestamp: now, createdAt: new Date().toISOString(), notes: i18n.t('auto.wymiana_zbiorniczka', { defaultValue: "Wymiana zbiorniczka" }), source: "system" };
 const resDocRef = await addDoc(collection(db, "users", getEffectiveUid(user), "logs"), resLog);
 const addedResLog = { ...resLog, id: resDocRef.id };
 await dbService.saveLog(addedResLog);
 window.dispatchEvent(new CustomEvent("localLogAdd", { detail: addedResLog }));
 }
 }
 toast.success(
 t('auto.prof_site_saved', {
   site: insertionSite,
   reservoir: alsoReplaceReservoir ? t('auto.prof_and_reservoir', { defaultValue: ' i zbiorniczka' }) : '',
   defaultValue: `Zapisano wymianę wkłucia (${insertionSite})${alsoReplaceReservoir ? ' i zbiorniczka' : ''}!`,
 })
 );
 } finally {
 setIsProcessingReplacement(false);
 }
 };
 const [widgetDebug, setWidgetDebug] = useState<any>(null);
 const fetchWidgetDebug = async () => {
 if (!Capacitor.isNativePlatform()) return;
 try {
 const { registerPlugin } = await import('@capacitor/core');
 const WidgetUpdater = registerPlugin<any>('WidgetUpdater');
 const info = await WidgetUpdater.getDebugInfo();
 setWidgetDebug(info);
 } catch (e) {
 console.warn("Failed to get widget debug info:", e);
 }
 };
 useEffect(() => {
 fetchWidgetDebug();
 }, []);
  const { data: petDataQuery } = usePetStatus(user);
  const petData = {
    coins: 0,
    skin: "default",
    level: 1,
    xp: 0,
    name: "Gliko",
    lastLoginDate: "",
    currentAccessory: "none",
    currentBackground: "room",
    ...(petDataQuery || {}),
    unlockedSkins: (petDataQuery as any)?.unlockedSkins || ["default"],
    unlockedAccessories: (petDataQuery as any)?.unlockedAccessories || ["none"],
    unlockedBackgrounds: (petDataQuery as any)?.unlockedBackgrounds || ["room"],
  };
 const [settingsLoading, setSettingsLoading] = useState(false);
 const [nsSyncLoading, setNsSyncLoading] = useState(false);
 const [updateLoading, setUpdateLoading] = useState(false);
 const [cleaningLoading, setCleaningLoading] = useState(false);
 const [nsUrl, setNsUrl] = useState(() => localStorage.getItem("ns_url_backup") || "");
 const { data: nsSettings } = useNightscoutSettings(user);
 useEffect(() => {
 if (nsSettings && nsSettings.url) {
 setNsUrl(nsSettings.url);
 localStorage.setItem("ns_url_backup", nsSettings.url);
 }
 }, [nsSettings]);
 const [nsSecret, setNsSecret] = useState("");
 const [shopTab, setShopTab] = useState<
 "skins" | "accessories" | "backgrounds"
 >("skins");
 const [saveStatus, setSaveStatus] = useState<string>("");
 const [geminiApiKey, setGeminiApiKey] = useState("");
 const [aiStatus, setAiStatus] = useState({ label: '', color: '', type: '' });
 useEffect(() => {
 const loadAiData = async () => {
 try {
 const result = await SecureStoragePlugin.get({ key: "gemini_api_key" });
 if (result && result.value) {
 setGeminiApiKey(result.value);
 }
 } catch(e) {}
 };
 loadAiData();
 }, []);
 useEffect(() => {
 geminiService.getAiStatus().then(setAiStatus);
 }, [geminiApiKey]);
 const [geminiSaveStatus, setGeminiSaveStatus] = useState("");
 const [isTestingKey, setIsTestingKey] = useState(false);
 const testKey = async () => {
   setIsTestingKey(true);
   try {
     const val = geminiApiKey.trim();
     if (val) {
       try {
         await SecureStoragePlugin.set({ key: "gemini_api_key", value: val });
       } catch(e) {}
     }
     geminiService.resetClient();

     const result = await geminiService.testConnection(val || undefined) as {
       success: boolean;
       model?: string;
       message?: string;
       error?: string;
       fallbackReason?: string;
     };
     if (result.success) {
       const modelLabel = result.model ? ` (${result.model})` : '';
       setGeminiTestDiag(
         result.fallbackReason
           ? t('auto.prof_active_model_fb', { model: result.model || 'OK', reason: result.fallbackReason, defaultValue: `Aktywny model: ${result.model || 'OK'}. Wcześniejsze modele odrzucone: ${result.fallbackReason}` })
           : t('auto.prof_active_model', { model: result.model || result.message || 'OK', defaultValue: `Aktywny model: ${result.model || result.message || 'OK'}` })
       );
       toast.success(
         `${i18n.t('auto.polaczenie_udane', { defaultValue: "Połączenie z API Gemini udane!" })}${modelLabel}`,
         { icon: "✅", duration: 4500 }
       );
     } else {
       setGeminiTestDiag(result.fallbackReason || result.error || t('auto.prof_no_api_resp', { defaultValue: 'Brak odpowiedzi z API Gemini' }));
       toast.error(result.error || i18n.t('auto.blad_klucza', { defaultValue: "Błąd klucza lub połączenia" }), { icon: "❌" });
     }
     const updatedStatus = await geminiService.getAiStatus();
     setAiStatus(updatedStatus);
   } catch (e: any) {
     setGeminiTestDiag(String(e?.message || e || t('auto.prof_conn_err', { defaultValue: 'Błąd połączenia' })));
     toast.error(i18n.t('auto.blad_klucza', { defaultValue: "Błąd klucza lub połączenia" }), { icon: "❌" });
   } finally {
     setIsTestingKey(false);
   }
 };
 const [isFirebaseConnected, setIsFirebaseConnected] = useState(false);
 const [geminiTestDiag, setGeminiTestDiag] = useState<string | null>(null);
 const [isInIframe, setIsInIframe] = useState(false);
 useEffect(() => {
 try {
 setIsInIframe(window.self !== window.top);
 } catch (e) {
 setIsInIframe(true);
 }
 return onConnectionChange(setIsFirebaseConnected);
 }, []);
 const [newMedication, setNewMedication] = useState<{
 id: string;
 name: string;
 dosage: string;
 reminders: string[];
 active: boolean;
 expiryDate?: string;
 } | null>(null);
 const [newInventoryItem, setNewInventoryItem] =
 useState<InventoryItem | null>(null);
 const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  // @ts-ignore
  const sensorSite = settings.sensorSite || "Tył lewego ramienia";
  const lastInfusionLog = useMemo(() => {
    return (logs || [])
      .filter(l => l.type === 'site_change' && !l.notes?.toLowerCase().includes('zbiorniczk'))
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];
  }, [logs]);
  const latestSiteFromLogs = lastInfusionLog ? extractInfusionSite(lastInfusionLog) : null;
  const insertionSite = settings.infusionSetSite || latestSiteFromLogs || "Prawy brzuch";
 const icons = [
 "🍎",
 "🍌",
 "🍇",
 "🍓",
 "🥪",
 "🍕",
 "🍔",
 "🥤",
 "🍬",
 "🥣",
 "🍫",
 "🥨",
 "🍪",
 "🥛",
 ];
 const isFollower = !!localStorage.getItem("diacontrol_linked_uid");
 const therapyLocked = isFollower && settings.groupTherapyLock;
 const [medLoading, setMedLoading] = useState(false);
 const [isAnalyzingDrug, setIsAnalyzingDrug] = useState(false);
 const [cleaning, setCleaning] = useState(false);
 const [cleaningResult, setCleaningResult] = useState<string | null>(null);
  const [tdiInputValue, setTdiInputValue] = useState<string>("");
  const [apiSubTab, setApiSubTab] = useState<"cloud" | "local" | "server">("cloud");
  const [devicesSubTab, setDevicesSubTab] = useState<"changes" | "inventory">(() => {
    try {
      return sessionStorage.getItem("gliko_devices_subtab") === "inventory" ? "inventory" : "changes";
    } catch {
      return "changes";
    }
  });

 const storeCategory = useAppStore((state) => state.profileCategory);
 const setStoreCategory = useAppStore((state) => state.setProfileCategory);
 const activeCategory = storeCategory ?? initialAction ?? null;
 const setActiveCategory = (cat: string | null) => {
   setStoreCategory(cat);
 };

  useEffect(() => {
    if (activeCategory === "devices") {
      try {
        const requested = sessionStorage.getItem("gliko_devices_subtab");
        if (requested === "inventory" || requested === "changes") {
          setDevicesSubTab(requested);
          sessionStorage.removeItem("gliko_devices_subtab");
        }
      } catch {}
    }
  }, [activeCategory]);

 useBackButton(activeCategory !== null, () => setActiveCategory(null), 10);
 const isMaterial = Boolean(settings.material3Enabled) || (typeof window !== 'undefined' && localStorage.getItem("material3Enabled") === "true");

 const topMenuRef = useRef<HTMLDivElement>(null);
 const hasMovedTopMenuRef = useRef(false);
 useEffect(() => {
 const slider = topMenuRef.current;
 if (!slider) return;
 let isDown = false;
 let startX: number;
 let scrollLeft: number;
 const mouseDown = (e: MouseEvent) => {
 isDown = true;
 hasMovedTopMenuRef.current = false;
 slider.classList.add('cursor-grabbing');
 startX = e.pageX - slider.offsetLeft;
 scrollLeft = slider.scrollLeft;
 };
 const mouseLeave = () => {
 isDown = false;
 slider.classList.remove('cursor-grabbing');
 };
 const mouseUp = () => {
 isDown = false;
 slider.classList.remove('cursor-grabbing');
 setTimeout(() => { hasMovedTopMenuRef.current = false; }, 50);
 };
 const mouseMove = (e: MouseEvent) => {
 if (!isDown) return;
 const x = e.pageX - slider.offsetLeft;
 if (Math.abs(x - startX) > 6) {
   hasMovedTopMenuRef.current = true;
 }
 e.preventDefault();
 const walk = (x - startX) * 1.6;
 slider.scrollLeft = scrollLeft - walk;
 };
 slider.addEventListener('mousedown', mouseDown);
 slider.addEventListener('mouseleave', mouseLeave);
 slider.addEventListener('mouseup', mouseUp);
 slider.addEventListener('mousemove', mouseMove);
 return () => {
 slider.removeEventListener('mousedown', mouseDown);
 slider.removeEventListener('mouseleave', mouseLeave);
 slider.removeEventListener('mouseup', mouseUp);
 slider.removeEventListener('mousemove', mouseMove);
 };
 }, [activeCategory]);
 const [isEditingTiles, setIsEditingTiles] = useState(false);
 const [editViewMode, setEditViewMode] = useState<'grid' | 'list'>('grid');
 const [selectedTileForMove, setSelectedTileForMove] = useState<string | null>(null);
 const [categoryOrder, setCategoryOrder] = useState<string[]>(() => {
 const saved = localStorage.getItem("glikosense_category_order");
 return saved
 ? JSON.parse(saved)
 : [
 "account",
 "simulator",
 "therapy",
 "shop",
 "devices",
 "stats",
 "food",
 "meds",
 "api",
 "android",
 "system",
 ];
 });
 useEffect(() => {
 localStorage.setItem(
 "glikosense_category_order",
 JSON.stringify(categoryOrder),
 );
 }, [categoryOrder]);
 const handleBarcodeScan = async (scannedBarcodeRaw: string) => {
 setShowBarcodeScanner(false);
 if (!user) return;
 
 const scannedBarcode = extractGTIN(scannedBarcodeRaw);
 const currentInv = settings.inventory || [];
 const existingItemIndex = currentInv.findIndex((i) => extractGTIN(i.barcode) === scannedBarcode);
 
 if (existingItemIndex !== -1) {
 const existingItem = currentInv[existingItemIndex];
 setNewInventoryItem({
 ...existingItem,
 quantity: existingItem.quantity + 1
 });
 toast.success(i18n.t('auto.znaleziono_sprzet_w_apteczce', { defaultValue: "✅ Znaleziono sprzęt w apteczce! Popraw ilość i zapisz." }));
 } else {
 const knownProduct = lookupMedicalDictionary(scannedBarcode);
 if (knownProduct) {
 setNewInventoryItem({
 id: "",
 name: knownProduct.name,
 quantity: 1,
 unit: "szt.",
 lowStockThreshold: 1,
 category: knownProduct.category as any,
 barcode: scannedBarcode
 });
 toast.success("✅ Znaleziono znany produkt medyczny!");
 } else {
 setNewInventoryItem({
 id: "",
 name: "",
 quantity: 1,
 unit: "szt.",
 lowStockThreshold: 1,
 category: "other",
 barcode: scannedBarcode
 });
 toast(i18n.t('auto.nieznany_kod_kreskowy_otwarto', { defaultValue: i18n.t('auto.nieznany_kod_kreskowy_otw', { defaultValue: "🆕 Nieznany kod kreskowy! Otwarto okno dodawania. Wpisz nazwę sprzętu, a aplikacja zapamięta go na przyszłość." }) }), { duration: 4500 });
 }
 }
 };
 useEffect(() => {
 scrollMainToTop("auto");
 const rafId = window.requestAnimationFrame(() => scrollMainToTop("auto"));
 return () => window.cancelAnimationFrame(rafId);
 }, [activeCategory]);
 const tabsRef = useRef<HTMLDivElement>(null);
 const orderedCategories = useMemo(() => {
 const ALL_CATEGORIES = [
 {
 id: "tutorial",
 label: i18n.t('auto.samouczek', { defaultValue: 'Samouczek' }),
 sub: i18n.t('auto.faq_pomoc', { defaultValue: "FAQ & Pomoc" }),
 icon: <HelpCircle size={24} />,
 color: "bg-indigo-500",
 },
 {
 id: "simulator",
 label: i18n.t('auto.symulator', { defaultValue: 'Symulator' }),
 sub: i18n.t('auto.bolusa', { defaultValue: 'Bolusa' }),
 icon: <Calculator size={24} />,
 color: "bg-orange-500",
 },
 {
 id: "account",
 label: i18n.t('auto.profil', { defaultValue: 'Profil' }),
 sub: i18n.t('auto.zarzadzanie_kontem', { defaultValue: i18n.t('auto.zarzadzanie_kontem', { defaultValue: "Zarządzanie kontem" }) }),
 icon: <User size={24} />,
 color: "bg-blue-500",
 },
 {
 id: "therapy",
 label: i18n.t('auto.terapia', { defaultValue: 'Cele i przeliczniki' }),
 sub: i18n.t('auto.cele_i_isf', { defaultValue: 'Cele & ISF' }),
 icon: <Activity size={24} />,
 color: "bg-emerald-500",
 },
 {
 id: "training",
 label: i18n.t('auto.trening', { defaultValue: 'Trening' }),
 sub: i18n.t('auto.wplyw_sportu', { defaultValue: i18n.t('auto.wplyw_sportu', { defaultValue: "Wpływ sportu" }) }),
 icon: <Dumbbell size={24} />,
 color: "bg-emerald-500",
 },
 ...(settings.childMode
 ? [
 {
 id: "shop",
 label: i18n.t('auto.sklepik', { defaultValue: 'Sklepik' }),
 sub: petData.name,
 icon: <ShoppingBag size={24} />,
 color: "bg-amber-500",
 },
 ]
 : []),
 {
 id: "notifications",
 label: i18n.t('auto.centrum_powiadomien', { defaultValue: "Centrum powiadomień" }),
 sub: i18n.t('auto.alerty_push', { defaultValue: "Alerty Push" }),
 icon: <Bell size={24} />,
 color: "bg-amber-500",
 },
 {
 id: "devices",
 label: i18n.t('auto.osprzęt', { defaultValue: i18n.t('auto.osprzet', { defaultValue: "Osprzęt" }) }),
 sub: i18n.t('auto.cgm_wklucia', { defaultValue: i18n.t('auto.cgm_wklucia', { defaultValue: "CGM & Wkłucia" }) }),
 icon: <Signal size={24} />,
 color: "bg-indigo-500",
 },
 {
 id: "stats",
 label: i18n.t('auto.statystyki', { defaultValue: 'Statystyki' }),
 sub: i18n.t('auto.miesieczne', { defaultValue: i18n.t('auto.miesieczne', { defaultValue: "Miesięczne" }) }),
 icon: <BarChart2 size={24} />,
 color: "bg-indigo-600",
 },
 {
 id: "history",
 label: t('sidebar.items.history_list', { defaultValue: 'Dziennik' }),
 sub: i18n.t('auto.wpisy_i_historia', { defaultValue: 'Wpisy & Historia' }),
 icon: <History size={24} />,
 color: "bg-sky-500",
 },
 {
 id: "food",
 label: i18n.t('auto.skróty', { defaultValue: i18n.t('auto.skroty', { defaultValue: "Skróty" }) }),
 sub: i18n.t('auto.szybkie_wpisy', { defaultValue: "Szybkie wpisy" }),
 icon: <Utensils size={24} />,
 color: "bg-amber-500",
 },
 {
 id: "meds",
 label: i18n.t('auto.leki', { defaultValue: 'Leki' }),
 sub: i18n.t('auto.przypomnienia', { defaultValue: "Przypomnienia" }),
 icon: <Pill size={24} />,
 color: "bg-teal-500",
 },
 {
 id: "api",
 label: t('profile.tab_api', { defaultValue: 'Połączenia' }),
 sub: i18n.t('auto.nightscout_xdrip_health', { defaultValue: "Nightscout, xDrip & API" }),
 icon: <Globe size={24} />,
 color: "bg-sky-500",
 },
 {
 id: "pairing",
 label: i18n.t('auto.parowanie', { defaultValue: 'Parowanie' }),
 sub: i18n.t('auto.zarzadzaj_urzadzeniami', { defaultValue: i18n.t('auto.zarzadzaj_urzadzeniami', { defaultValue: "Zarządzaj urządzeniami" }) }),
 icon: <Share2 size={24} />,
 color: "bg-blue-500",
 },
 {
 id: "android",
 label: i18n.t('auto.aplikacja', { defaultValue: 'Aplikacja' }),
 sub: "Android APK",
 icon: <Smartphone size={24} />,
 color: "bg-green-500",
 },
 {
 id: "system",
 label: t('profile.tab_system', { defaultValue: 'Ustawienia' }),
 sub: i18n.t('auto.wyglad_inne', { defaultValue: i18n.t('auto.wyglad_inne', { defaultValue: "Wygląd & Inne" }) }),
 icon: <Settings size={24} />,
 color: "bg-slate-600",
 },
 ];
 
 let filteredCategories = ALL_CATEGORIES;
 if (settings.followerMode) {
 filteredCategories = ALL_CATEGORIES.filter(c => 
 ["system", "android", "account", "devices", "notifications"].includes(c.id)
 );
 }
 const availableIds = filteredCategories.map((c) => c.id);
 const ordered = categoryOrder
 .filter((id) => availableIds.includes(id))
 .map((id) => filteredCategories.find((c) => c.id === id)!);
 const missing = filteredCategories.filter((c) => !categoryOrder.includes(c.id));
 return [...ordered, ...missing];
 }, [settings.childMode, petData.name, categoryOrder, settings.followerMode]);
 
  const moveCategory = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= orderedCategories.length || fromIdx === toIdx) return;
    Haptics.selection();
    const currentList = orderedCategories.map((c) => c.id);
    const itemToMove = currentList[fromIdx];
    const updated = [...currentList];
    updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, itemToMove);
    setCategoryOrder(updated);
  };

  const moveCategoryByOffset = (fromIdx: number, offset: number) => {
    const targetIdx = Math.max(0, Math.min(orderedCategories.length - 1, fromIdx + offset));
    if (targetIdx !== fromIdx) {
      moveCategory(fromIdx, targetIdx);
    }
  };

  const moveSelectedTileTo = (targetIdx: number) => {
    if (!selectedTileForMove) return;
    const currentIdx = orderedCategories.findIndex((c) => c.id === selectedTileForMove);
    if (currentIdx !== -1 && currentIdx !== targetIdx) {
      moveCategory(currentIdx, targetIdx);
      toast.success(i18n.t("auto.przeniesiono_kafelek", { defaultValue: "Przeniesiono kafelek na wybrane miejsce! ✨" }));
    }
    setSelectedTileForMove(null);
  };

  const resetCategoryOrder = () => {
    Haptics.medium();
    const defaultIds = orderedCategories.map((c) => c.id);
    setCategoryOrder(defaultIds);
    setSelectedTileForMove(null);
    localStorage.removeItem("glikosense_category_order");
    toast.success(i18n.t("auto.przywrocono_domyslna_kolejnosc", { defaultValue: "Przywrócono domyślny układ kafelków" }));
  };
 
  const scrollTabs = (dir: "left" | "right") => {
 if (tabsRef.current) {
 const scrollAmount = 200;
 tabsRef.current.scrollBy({
 left: dir === "left" ? -scrollAmount : scrollAmount,
 behavior: "smooth",
 });
 }
 };
  useEffect(() => {
    if (initialAction) {
      setActiveCategory(initialAction);
      setTimeout(() => {
        onClearInitialAction && onClearInitialAction();
      }, 100);
    }
  }, [initialAction]);

  useEffect(() => {
    const handleOpenCat = (e: any) => {
      if (e.detail) {
        setActiveCategory(e.detail);
      }
    };
    window.addEventListener('openProfileCategory', handleOpenCat);
    return () => window.removeEventListener('openProfileCategory', handleOpenCat);
  }, []);
 const [nukeLoading, setNukeLoading] = useState(false);
 const [nukeConfirmStep, setNukeConfirmStep] = useState<0 | 1 | 2>(0);
 const [showRodo, setShowRodo] = useState(false);
 const [apkVersion, setApkVersion] = useState<string>(CURRENT_VERSION);
 const [apkUrl, setApkUrl] = useState<string>("https://github.com/lukcorp83-glitch/diab/releases");
 const [apkDownloadStarted, setApkDownloadStarted] = useState(false);
 useEffect(() => {
   resolveApkDownloadUrl().then(info => {
     if (info.version) setApkVersion(info.version);
     if (info.url) setApkUrl(info.url);
   }).catch(() => {});
 }, []);
 const nukeAllData = async () => {
 setNukeLoading(true);
 Haptics.impact();
 try {
 const uid = getEffectiveUid(user);
 await purgeUserCloudAndLocalData(uid, auth.currentUser);
 toast.success(i18n.t('auto.wszystkie_dane_i_konto_zostaly', { defaultValue: i18n.t('auto.wszystkie_dane_i_konto_zo', { defaultValue: "Wszystkie dane i konto zostały usunięte." }) }));
 setTimeout(() => {
 handleLogout();
 window.location.reload();
 }, 1500);
 } catch (err) {
 console.error("Nuke failed:", err);
 toast.error(i18n.t('auto.blad_podczas_usuwania_danych', { defaultValue: i18n.t('auto.blad_podczas_usuwania_dan', { defaultValue: "Błąd podczas usuwania danych." }) }));
 } finally {
 setNukeLoading(false);
 }
 };
 const normalizeName = (name: string) =>
 name
 .trim()
 .toLowerCase()
 .normalize("NFD")
 .replace(/[\u0300-\u036f]/g, "") // usuwanie diakrytyków
 .replace(/[^a-z0-9%\s]/g, "") // usuwanie znaków specjalnych
 .replace(/\s+/g, " "); // usuwanie wielokrotnych spacji
 ;
 const handleBuySkin = async (skin: any) => {
 if (petData.coins < skin.price) return;
 const unlocked = petData.unlockedSkins || ["default"];
 if (unlocked.includes(skin.id)) return;

 try {
 const petRef = doc(
 db,
 "users",
 getEffectiveUid(user),
 "pet",
 "status"
 );
 await updateDoc(petRef, {
 coins: petData.coins - skin.price,
 unlockedSkins: [...unlocked, skin.id],
 skin: skin.id,
 });
 } catch (err) {
 console.error("Error buying skin:", err);
 }
 };
  const handleEquipSkin = async (skinId: string) => {
  const isUnlocked = (petData.unlockedSkins || []).includes(skinId) ||
    (!!SKINS.find(s => s.id === skinId)?.unlockedBy && (petData.unlockedAchievements || []).includes(SKINS.find(s => s.id === skinId)?.unlockedBy!));
  if (!isUnlocked) return;
 Haptics.light();
 try {
 const petRef = doc(
 db,
 "users",
 getEffectiveUid(user),
 "pet",
 "status",
 );
 await updateDoc(petRef, { skin: skinId });
 } catch (err) {
 console.error("Error equipping skin:", err);
 }
 };
 const handleBuyAccessory = async (acc: any) => {
 if (petData.coins < acc.price) return;
 const unlocked = petData.unlockedAccessories || ["none"];
 if (unlocked.includes(acc.id)) return;
 try {
 const petRef = doc(
 db,
 "users",
 getEffectiveUid(user),
 "pet",
 "status",
 );
 await updateDoc(petRef, {
 coins: petData.coins - acc.price,
 unlockedAccessories: [...unlocked, acc.id],
 currentAccessory: acc.id,
 });
 } catch (err) {
 console.error("Error buying accessory:", err);
 }
 };
 const handleEquipAccessory = async (accId: string) => {
 try {
 const petRef = doc(
 db,
 "users",
 getEffectiveUid(user),
 "pet",
 "status",
 );
 await updateDoc(petRef, { currentAccessory: accId });
 } catch (err) {
 console.error("Error equipping accessory:", err);
 }
 };
 const handleBuyBackground = async (bg: any) => {
 if (petData.coins < bg.price) return;
 const unlocked = petData.unlockedBackgrounds || ["room"];
 if (unlocked.includes(bg.id)) return;
 if (bg.rewardTir) return;
 try {
 const petRef = doc(
 db,
 "users",
 getEffectiveUid(user),
 "pet",
 "status",
 );
 await updateDoc(petRef, {
 coins: petData.coins - bg.price,
 unlockedBackgrounds: [...unlocked, bg.id],
 currentBackground: bg.id,
 });
 } catch (err) {
 console.error("Error buying background:", err);
 }
 };
 const handleEquipBackground = async (bgId: string) => {
 try {
 const petRef = doc(
 db,
 "users",
 getEffectiveUid(user),
 "pet",
 "status",
 );
 await updateDoc(petRef, { currentBackground: bgId });
 } catch (err) {
 console.error("Error equipping background:", err);
 }
 };
  const saveShortcut = async () => {
    if (!newShortcut?.name?.trim()) {
      toast.error(t('auto.prof_sc_enter_name', { defaultValue: "Podaj nazwę skrótu" }));
      return;
    }
    try {
      if (newShortcut.id) {
        // Edit
        const { id, ...data } = newShortcut;
        await setDoc(
          doc(
            db,
            "users",
            getEffectiveUid(user),
            "shortcuts",
            id,
          ),
          data,
        );
        toast.success(t('auto.prof_sc_updated', { defaultValue: "Zaktualizowano skrót!" }));
      } else {
        // Add
        const { id, ...data } = newShortcut;
        await addDoc(
          collection(
            db,
            "users",
            getEffectiveUid(user),
            "shortcuts",
          ),
          data,
        );
        toast.success(t('auto.prof_sc_added', { defaultValue: "Dodano nowy skrót!" }));
      }
      Haptics.success();
      queryClient.invalidateQueries({ queryKey: ['shortcuts', getEffectiveUid(user)] });
      setNewShortcut(null);
    } catch (e) {
      console.error("Błąd zapisu skrótu:", e);
      toast.error(t('auto.prof_sc_save_err', { defaultValue: "Nie udało się zapisać skrótu" }));
    }
  };
  const deleteShortcut = async (id: string) => {
    try {
      await deleteDoc(
        doc(
          db,
          "users",
          getEffectiveUid(user),
          "shortcuts",
          id,
        ),
      );
      Haptics.medium();
      toast.success(t('auto.prof_sc_deleted', { defaultValue: "Usunięto skrót" }));
      queryClient.invalidateQueries({ queryKey: ['shortcuts', getEffectiveUid(user)] });
    } catch (e) {
      console.error("Błąd usuwania skrótu:", e);
      toast.error(t('auto.prof_sc_delete_err', { defaultValue: "Nie udało się usunąć skrótu" }));
    }
  };
 const analyzeDrug = async () => {
 if (!newMedication?.name || !user) return;
 setIsAnalyzingDrug(true);
 const toastId = toast.loading(i18n.t('auto.ai_analizuje_lek', { defaultValue: "AI analizuje lek..." }));
 try {
 const data = await geminiService.analyzeMedication(newMedication.name);
 if (data) {
 setNewMedication(prev => prev ? { ...prev, aiData: data } : null);
 const updatedDict = { ...(settings.customDrugDictionary || {}) };
 updatedDict[newMedication.name] = data;
 const newSettings = { ...settings, customDrugDictionary: updatedDict };
 setSettings(newSettings);
 await setDoc(
 doc(db, "users", getEffectiveUid(user), "settings", "profile"),
 { customDrugDictionary: updatedDict },
 { merge: true }
 );
 toast.success(i18n.t('auto.ai_analiza_zakonczona', { defaultValue: "AI: Analiza zakończona!" }), { id: toastId });
 } else {
 toast.error(i18n.t('auto.ai_nie_udalo_sie_przean', { defaultValue: "AI: Nie udało się przeanalizować." }), { id: toastId });
 }
 } catch (error) {
 toast.error(i18n.t('auto.ai_blad_komunikacji', { defaultValue: "AI: Błąd komunikacji." }), { id: toastId });
 } finally {
 setIsAnalyzingDrug(false);
 }
 };
 const saveMedication = async () => {
 if (!newMedication?.name || !user) return;
 setMedLoading(true);
 try {
 const updatedMeds = [...(settings.medications || [])];
 if (newMedication.id) {
 // Edit
 const index = updatedMeds.findIndex((m) => m.id === newMedication.id);
 if (index >= 0) updatedMeds[index] = { ...newMedication };
 toast.success(i18n.t('auto.lek_zostal_zaktualizowany', { defaultValue: i18n.t('auto.lek_zostal_zaktualizowany', { defaultValue: "Lek został zaktualizowany!" }) }));
 } else {
 // Add
 updatedMeds.push({ ...newMedication, id: Date.now().toString() });
 toast.success("Lek dodany do apteczki!");
 }
 const newSettings = { ...settings, medications: updatedMeds };
 setSettings(newSettings);
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 { medications: updatedMeds },
 { merge: true },
 );
 setNewMedication(null);
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_zapisu_leku', { defaultValue: i18n.t('auto.blad_zapisu_leku', { defaultValue: "Błąd zapisu leku" }) }));
 } finally {
 setMedLoading(false);
 }
 };
 ;
 const saveInventoryItem = async () => {
 if (!newInventoryItem?.name) {
 toast.error(t('auto.podaj_nazwe_sprzetu', { defaultValue: 'Podaj nazwę zapasu!' }));
 return;
 }
 if (!user) return;
 try {
 const updatedInventory = [...(settings.inventory || [])];
 if (newInventoryItem.id) {
 const index = updatedInventory.findIndex(
 (m) => m.id === newInventoryItem.id,
 );
 if (index >= 0) updatedInventory[index] = { ...newInventoryItem };
 toast.success(i18n.t('auto.sprzet_zaktualizowany', { defaultValue: i18n.t('auto.sprzet_zaktualizowany', { defaultValue: "Sprzęt zaktualizowany!" }) }));
 } else {
 updatedInventory.push({
 ...newInventoryItem,
 id: Date.now().toString(),
 });
 toast.success(i18n.t('auto.sprzet_dodany_do_zapasow', { defaultValue: i18n.t('auto.sprzet_dodany_do_zapasow', { defaultValue: "Sprzęt dodany do zapasów!" }) }));
 }
 const newSettings = { ...settings, inventory: updatedInventory };
 setSettings(newSettings);
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 { inventory: updatedInventory },
 { merge: true },
 );
 setNewInventoryItem(null);
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_zapisu_zapasow', { defaultValue: i18n.t('auto.blad_zapisu_zapasow', { defaultValue: "Błąd zapisu zapasów" }) }));
 }
 };
 ;
 useEffect(() => {
 // Live preview of settings before saving
 const root = window.document.documentElement;
 let activeTheme = settings.theme || theme;
 if (activeTheme === "system") {
 activeTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
 ? "dark"
 : "light";
 }
 root.classList.remove("light", "dark");
 root.classList.add(activeTheme);
 const isDynamic = localStorage.getItem("dynamicColorsEnabled") === "true" || Boolean(settings.dynamicColorsEnabled);
 if (!isDynamic) {
   root.setAttribute("data-accent", settings.accentColor || localStorage.getItem("accentColor") || "blue");
 }
 root.setAttribute("data-bg", settings.bgOption || "default");
 }, [settings.theme, settings.accentColor, settings.bgOption, theme]);
 const saveSettings = async () => {
 if (!user) return;
 setSettingsLoading(true);
 // Upewnij się, że żywotność sensora i wkłucia mają poprawne wartości przed zapisem
 const targetSettings = { ...settings };
 if (!targetSettings.sensorDurationDays || targetSettings.sensorDurationDays < 1) {
 targetSettings.sensorDurationDays = 10;
 } else if (targetSettings.sensorDurationDays > 30) {
 targetSettings.sensorDurationDays = 30;
 }
 if (!targetSettings.infusionSetDurationDays || targetSettings.infusionSetDurationDays < 1) {
 targetSettings.infusionSetDurationDays = 3;
 } else if (targetSettings.infusionSetDurationDays > 7) {
 targetSettings.infusionSetDurationDays = 7;
 }
 setSettings(targetSettings);
 try {
 localStorage.setItem("glikocontrol_user_settings", JSON.stringify(targetSettings));
 if (user) {
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 targetSettings,
 { merge: true },
 );
 }
 const uidKey = user ? getEffectiveUid(user) : 'local';
 queryClient.setQueryData(['userSettings', uidKey], targetSettings);
 queryClient.setQueryData(['userSettings', 'local'], targetSettings);
 queryClient.invalidateQueries({ queryKey: ['userSettings'] });
 toast.success(i18n.t('auto.ustawienia_zapisane_pomyslnie', { defaultValue: i18n.t('auto.ustawienia_zapisane_pomys', { defaultValue: "Ustawienia zapisane pomyślnie!" }) }));
 } catch (e) {
 console.error("Save settings error:", e);
 toast.error(
 i18n.t('auto.blad_podczas_zapisywania_ustaw', { defaultValue: i18n.t('auto.blad_podczas_zapisywania', { defaultValue: "Błąd podczas zapisywania ustawień:" }) }) + " " +
 (e instanceof Error ? e.message : String(e)),
 );
 } finally {
 setSettingsLoading(false);
 }
 };
 const saveNsUrl = async () => {
 if (!user) return;
 try {
 let cleanUrl = nsUrl.trim().replace(/\/$/, "");
 if (
 cleanUrl &&
 !cleanUrl.startsWith("http://") &&
 !cleanUrl.startsWith("https://")
 ) {
 cleanUrl = `https://${cleanUrl}`;
 }
 setNsUrl(cleanUrl);
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "nightscout",
 ),
 {
 url: cleanUrl,
 secret: nsSecret.trim(),
 },
 );
 if (Capacitor.isNativePlatform()) {
 try {
 const { registerPlugin } = await import('@capacitor/core');
 const WidgetUpdater = registerPlugin<any>('WidgetUpdater');
 const minVal = settings.targetMin ?? 70;
 const maxVal = settings.targetMax ?? 140;
 await WidgetUpdater.update({
 url: cleanUrl,
 secret: nsSecret.trim(),
 targetMin: String(minVal),
 targetMax: String(maxVal)
 });
 console.log(i18n.t('auto.natywna_synchronizacja_ustawie', { defaultValue: i18n.t('auto.natywna_synchronizacja_us', { defaultValue: "Natywna synchronizacja ustawień zakończona sukcesem" }) }));
 } catch (err) {
 console.error(i18n.t('auto.blad_synchronizacji_z_wtyczka', { defaultValue: i18n.t('auto.blad_synchronizacji_z_wty', { defaultValue: "Błąd synchronizacji z wtyczką widgetów:" }) }), err);
 }
 }
 setSaveStatus(i18n.t('auto.zapisano_pomyslnie', { defaultValue: i18n.t('auto.zapisano_pomyslnie', { defaultValue: "Zapisano pomyślnie!" }) }));
 setTimeout(() => setSaveStatus(""), 3000);
 } catch (e) {
 console.error(e);
 setSaveStatus(i18n.t('auto.blad_zapisu', { defaultValue: i18n.t('auto.blad_zapisu', { defaultValue: "Błąd zapisu" }) }));
 setTimeout(() => setSaveStatus(""), 3000);
 }
 };
 return (
 <motion.div
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 className="space-y-4 relative min-h-[calc(100dvh-8rem)]"
 >
 {settings.childMode && (
 <>
 {/* Pet Header Section */}
 <div className="flex items-center justify-between mb-6 px-2">
 <div className="flex items-center gap-4">
 <div className="w-16 h-16 rounded-[2rem] bg-accent-500 flex items-center justify-center text-white shadow-lg shadow-accent-500/20">
 <Baby size={32} />
 </div>
 <div>
 {editingName ? (
 <div className="flex items-center gap-2">
 <input
 value={newName}
 onChange={(e) => setNewName(e.target.value)}
 className="bg-slate-100 dark:bg-slate-800 border-2 border-accent-500 rounded-2xl px-3 py-1 font-black text-lg outline-none w-32 dark:text-white"
 autoFocus
 />
 <button
 onClick={updatePetName}
 className="text-emerald-500 p-2 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-2xl transition-all"
 >
 <Check size={20} />
 </button>
 <button
 onClick={() => setEditingName(false)}
 className="text-rose-500 p-2 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-2xl transition-all"
 >
 <X size={20} />
 </button>
 </div>
 ) : (
 <div
 className="flex items-center gap-2 group cursor-pointer hover:opacity-80 transition-opacity"
 onClick={() => {
 setNewName(petData.name || "Gliko");
 setEditingName(true);
 }}
 >
 <h2 className="text-2xl font-black dark:text-white">
 {petData.name || "Gliko"}
 </h2>
 <div className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-30 group-hover:opacity-100 transition-all">
 <Smartphone size={10} />
 </div>
 </div>
 )}
 <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
 
 {t('auto.poziom', { defaultValue: 'Poziom' })} {petData.level}
 </p>
 </div>
 </div>
 <div className="bg-amber-100/50 dark:bg-amber-500/5 px-4 py-2 rounded-2xl flex items-center gap-2 border border-amber-100 dark:border-amber-500/20">
 <Coins size={16} className="text-amber-500" />
 <span className="text-lg font-black text-amber-600">
 {petData.coins}
 </span>
 </div>
 </div>
 <button
 onClick={() => {
 Haptics.selection();
 setTab("achievements");
 }}
 className="w-full bg-gradient-to-r from-amber-400 to-orange-500 text-white p-6 rounded-[3rem] shadow-xl shadow-orange-500/20 active:scale-95 transition-all flex items-center justify-between"
 >
 <div className="flex items-center gap-4 text-left">
 <div className="bg-white/20 p-3 rounded-[1.5rem] shrink-0">
 <Trophy size={28} />
 </div>
 <div>
 <h3 className="font-black text-lg leading-tight">
 
 {t('auto.system_osiągnięć', { defaultValue: i18n.t('auto.system_osiagniec', { defaultValue: "System Osiągnięć" }) })}
 </h3>
 <p className="text-white/80 text-xs font-medium">
 
 {t('auto.sprawdź_swoje_postępy_i_zdobyte_odz', { defaultValue: i18n.t('auto.sprawdz_swoje_postepy_i_z', { defaultValue: "Sprawdź swoje postępy i zdobyte odznaki" }) })}
 </p>
 </div>
 </div>
 </button>
 </>
 )}
 <AnimatePresence mode="wait">
 {activeCategory === null ? (
 <motion.div
   key="profile-category-grid"
   initial={{ opacity: 0, scale: 0.98 }}
   animate={{ opacity: 1, scale: 1 }}
   exit={{ opacity: 0, scale: 0.98 }}
   transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
   className="pb-6 pt-2"
 >
 {settings.followerMode && (
 <div className="mb-6 bg-cyan-500/10 border-0 rounded-[2.5rem] p-5 shadow-lg flex items-center justify-between">
 <div className="flex items-center gap-4">
 <div className="bg-cyan-500 p-3 text-white rounded-2xl">
 <Activity size={24} />
 </div>
 <div className="text-left">
 <h3 className="font-black text-cyan-600 dark:text-cyan-400 leading-none">{t('auto.tryb_śledzący', { defaultValue: i18n.t('auto.tryb_sledzacy', { defaultValue: "Tryb Śledzący" }) })}</h3>
 <p className="text-[10px] text-cyan-700/70 dark:text-cyan-300/70 font-bold uppercase tracking-widest mt-1">{t('auto.tylko_odczyt', { defaultValue: 'Tylko Odczyt' })}</p>
 </div>
 </div>
 <button 
 onClick={async () => {
 const updated = { ...settings, followerMode: false };
 setSettings(updated);
 await setDoc(
 doc(db, "users", getEffectiveUid(user!), "settings", "profile"),
 { followerMode: false },
 { merge: true }
 );
 toast.success(i18n.t('auto.wylaczono_tryb_sledzacy_wrocon', { defaultValue: i18n.t('auto.wylaczono_tryb_sledzacy_w', { defaultValue: "Wyłączono Tryb Śledzący. Wrócono do pełnej wersji." }) }));
 }} 
 className="bg-cyan-500 hover:bg-cyan-600 text-white text-[10px] font-black uppercase px-4 py-3 rounded-xl transition-all shadow-md active:scale-95"
 >
 {t('auto.wyłącz', { defaultValue: i18n.t('auto.wylacz', { defaultValue: "Wyłącz" }) })}
 </button>
 </div>
 )}
 <div className="flex flex-col gap-3 mb-4 px-2">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <h2 className="text-xl font-black text-slate-800 dark:text-white">
          {t('auto.więcej_opcji', { defaultValue: i18n.t('auto.wiecej_opcji', { defaultValue: "Więcej opcji" }) })}
        </h2>
        {isEditingTiles && (
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 animate-pulse">
            Tryb edycji
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {isEditingTiles && (
          <>
            {/* Przełącznik widoku: Siatka / Lista do przeciągania */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-full">
              <button
                type="button"
                onClick={() => {
                  Haptics.selection();
                  setEditViewMode('grid');
                }}
                className={cn(
                  "p-1.5 rounded-full transition-all cursor-pointer",
                  editViewMode === 'grid'
                    ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-600"
                )}
                title={t('auto.prof_grid_view', { defaultValue: "Widok kafelków (4 kierunki)" })}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  Haptics.selection();
                  setEditViewMode('list');
                }}
                className={cn(
                  "p-1.5 rounded-full transition-all cursor-pointer",
                  editViewMode === 'list'
                    ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-600"
                )}
                title={t('auto.prof_list_view', { defaultValue: "Płynna lista do przeciągania góra-dół" })}
              >
                <ListOrdered size={13} />
              </button>
            </div>

            <button
              type="button"
              onClick={resetCategoryOrder}
              className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1.5 rounded-full flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
              title={t('auto.prof_reset_layout', { defaultValue: "Przywróć domyślny układ" })}
            >
              <RotateCcw size={12} />
              <span className="hidden sm:inline">{t('auto.prof_default', { defaultValue: "Domyślne" })}</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            Haptics.selection();
            setIsEditingTiles(!isEditingTiles);
            setSelectedTileForMove(null);
          }}
          className={cn(
            "text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 active:scale-95 transition-all shadow-sm cursor-pointer",
            isEditingTiles 
              ? "text-white bg-indigo-600 hover:bg-indigo-700" 
              : "text-accent-500 bg-accent-500/10 hover:bg-accent-500/20"
          )}
        >
          {isEditingTiles ? (
            <><Check size={12} /> {t('auto.zakończ', { defaultValue: i18n.t('auto.zakoncz', { defaultValue: "Zakończ" }) })}</>
          ) : (
            <><Edit2 size={12} /> {t('auto.edytuj', { defaultValue: 'Edytuj' })}</>
          )}
        </button>
      </div>
    </div>

    {isEditingTiles && selectedTileForMove && (
      <div className="bg-amber-500/10 border-0 rounded-2xl px-3 py-2 flex items-center justify-between text-xs text-amber-700 dark:text-amber-300 animate-fadeIn">
        <span className="font-bold">
          {t('auto.prof_tile_selected', { defaultValue: "📍 Wybrano kafelek. Kliknij dowolny inny kafelek, aby go tam przenieść!" })}
        </span>
        <button
          type="button"
          onClick={() => setSelectedTileForMove(null)}
          className="text-amber-800 dark:text-amber-200 underline text-[11px] font-black cursor-pointer ml-2"
        >
          {t('auto.prof_cancel', { defaultValue: "Anuluj" })}
        </button>
      </div>
    )}
  </div>

  {/* Widok edycji: 1. Lista do przeciągania góra-dół (1D - brak lagów) */}
  {isEditingTiles && editViewMode === 'list' ? (
    <Reorder.Group
      axis="y"
      values={categoryOrder}
      onReorder={(newOrder) => {
        Haptics.selection();
        setCategoryOrder(newOrder);
      }}
      className="flex flex-col gap-2.5 mb-6"
    >
      {orderedCategories.map((cat, idx) => {
        const mTheme = MATERIAL3_CATEGORY_THEMES[cat.id] || MATERIAL3_CATEGORY_THEMES.system;
        return (
        <Reorder.Item
          key={cat.id}
          value={cat.id}
          className="w-full relative touch-none"
        >
          <div
            className={cn(
              "w-full flex items-center justify-between p-3.5 transition-all shadow-sm select-none border",
              settings.glassmorphismEnabled
                ? "rounded-2xl backdrop-blur-xl bg-white/20 dark:bg-white/5 border border-white/40 dark:border-white/10"
                : isMaterial
                ? cn("rounded-[1.5rem] border-2", mTheme.bg, mTheme.border)
                : "rounded-2xl bg-slate-100/85 dark:bg-slate-800/80 border-0 shadow-xs",
              "cursor-grab active:cursor-grabbing hover:border-indigo-500/50"
            )}
          >
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-black text-slate-400 font-mono w-5">
                #{idx + 1}
              </span>
              <div
                className={cn(
                  "flex items-center justify-center shrink-0",
                  isMaterial
                    ? cn("w-9 h-9 rounded-xl", mTheme.iconBg, mTheme.iconColor)
                    : "w-9 h-9 rounded-xl bg-slate-200/80 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200"
                )}
              >
                {cat.icon}
              </div>
              <div className="text-left">
                <p className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {cat.label}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 line-clamp-1">
                  {cat.sub}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => moveCategory(idx, idx - 1)}
                disabled={idx === 0}
                className={cn(
                  "p-1.5 rounded-lg transition-all cursor-pointer",
                  idx === 0
                    ? "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                    : "text-slate-700 dark:text-slate-200 hover:bg-indigo-500 hover:text-white active:scale-90"
                )}
                title={t('auto.prof_move_up', { defaultValue: "W górę" })}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                onClick={() => moveCategory(idx, idx + 1)}
                disabled={idx === orderedCategories.length - 1}
                className={cn(
                  "p-1.5 rounded-lg transition-all cursor-pointer",
                  idx === orderedCategories.length - 1
                    ? "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                    : "text-slate-700 dark:text-slate-200 hover:bg-indigo-500 hover:text-white active:scale-90"
                )}
                title={t('auto.prof_move_down', { defaultValue: "W dół" })}
              >
                <ArrowDown size={14} />
              </button>
              <div className="p-1.5 text-slate-400 ml-1">
                <GripVertical size={18} />
              </div>
            </div>
          </div>
        </Reorder.Item>
        );
      })}
    </Reorder.Group>
  ) : (
    /* Widok edycji: 2. Siatka z 4-kierunkowym przemieszczaniem (Góra, Dół, Lewo, Prawo) oraz Kliknij i Przenieś */
    <motion.div
      layout
      className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4"
    >
      {orderedCategories.map((cat, idx) => {
        const isSelectedForMove = selectedTileForMove === cat.id;
        const mTheme = MATERIAL3_CATEGORY_THEMES[cat.id] || MATERIAL3_CATEGORY_THEMES.system;

        return (
          <motion.div
            layout
            key={cat.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 26, delay: Math.min(idx * 0.018, 0.22) }}
            className="w-full relative"
          >
            <motion.div
              whileTap={!isEditingTiles ? { scale: 0.94 } : undefined}
              transition={{ type: "spring", stiffness: 450, damping: 25 }}
              onClick={() => {
                if (isEditingTiles) {
                  if (selectedTileForMove) {
                    if (selectedTileForMove === cat.id) {
                      setSelectedTileForMove(null);
                    } else {
                      moveSelectedTileTo(idx);
                    }
                  } else {
                    Haptics.selection();
                    setSelectedTileForMove(cat.id);
                  }
                  return;
                }
                Haptics.light();
                setActiveCategory(cat.id);
              }}
              className={cn(
                "w-full h-32 flex flex-col p-4 transition-[transform,background-color,border-color,box-shadow] duration-200 relative overflow-hidden group select-none cursor-pointer",
                isMaterial
                  ? cn(
                      "rounded-[2rem] border shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6)]",
                      mTheme.bg,
                      mTheme.border
                    )
                  : settings.glassmorphismEnabled
                  ? "rounded-[1.75rem] backdrop-blur-xl bg-white/75 dark:bg-slate-900/55 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.09)] border border-white/40 dark:border-white/[0.08]"
                  : "rounded-[1.75rem] bg-white/95 dark:bg-slate-900/75 border-0 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.13)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)]",
                !isEditingTiles &&
                  (isMaterial
                    ? "hover:brightness-95 dark:hover:brightness-110 hover:-translate-y-0.5 active:scale-[0.96]"
                    : settings.glassmorphismEnabled
                    ? "hover:bg-white/20 dark:hover:bg-white/15 hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.96]"
                    : "hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.96]"),
                isEditingTiles && !isSelectedForMove &&
                  "border-2 border-dashed border-indigo-500/40 dark:border-indigo-400/40 bg-indigo-500/5 shadow-md",
                isSelectedForMove &&
                  "border-2 border-amber-500 dark:border-amber-400 bg-amber-500/15 shadow-xl scale-[1.02] ring-2 ring-amber-500/40 animate-pulse"
              )}
            >
              <div className="flex items-center justify-between w-full mb-2">
                <div
                  className={cn(
                    "flex items-center justify-center shrink-0 transition-transform",
                    isMaterial
                      ? cn("w-11 h-11 rounded-[1.25rem]", mTheme.iconBg, mTheme.iconColor)
                      : cn("w-10 h-10 rounded-[1rem] text-white shadow-md", cat.color),
                    !isEditingTiles && "group-hover:scale-105"
                  )}
                >
                  {cat.icon}
                </div>

                {isEditingTiles ? (
                  <div 
                    onClick={(e) => e.stopPropagation()} 
                    className="flex items-center gap-0.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-1 rounded-xl shadow-md z-10"
                  >
                    {/* W lewo (-1) */}
                    <button
                      type="button"
                      onClick={() => moveCategoryByOffset(idx, -1)}
                      disabled={idx === 0}
                      className={cn(
                        "p-1 rounded-md transition-all cursor-pointer",
                        idx === 0
                          ? "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                          : "text-slate-700 dark:text-slate-200 hover:bg-indigo-500 hover:text-white active:scale-90"
                      )}
                      title={t('auto.prof_move_left', { defaultValue: "W lewo" })}
                    >
                      <ArrowLeft size={12} />
                    </button>

                    {/* W górę (-2 na telefonie) */}
                    <button
                      type="button"
                      onClick={() => moveCategoryByOffset(idx, -2)}
                      disabled={idx < 2}
                      className={cn(
                        "p-1 rounded-md transition-all cursor-pointer",
                        idx < 2
                          ? "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                          : "text-slate-700 dark:text-slate-200 hover:bg-indigo-500 hover:text-white active:scale-90"
                      )}
                      title={t('auto.prof_move_up_row', { defaultValue: "W górę (wiersz wyżej)" })}
                    >
                      <ArrowUp size={12} />
                    </button>

                    <span className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 px-0.5 font-mono">
                      {idx + 1}
                    </span>

                    {/* W dół (+2 na telefonie) */}
                    <button
                      type="button"
                      onClick={() => moveCategoryByOffset(idx, +2)}
                      disabled={idx >= orderedCategories.length - 2}
                      className={cn(
                        "p-1 rounded-md transition-all cursor-pointer",
                        idx >= orderedCategories.length - 2
                          ? "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                          : "text-slate-700 dark:text-slate-200 hover:bg-indigo-500 hover:text-white active:scale-90"
                      )}
                      title={t('auto.prof_move_down_row', { defaultValue: "W dół (wiersz niżej)" })}
                    >
                      <ArrowDown size={12} />
                    </button>

                    {/* W prawo (+1) */}
                    <button
                      type="button"
                      onClick={() => moveCategoryByOffset(idx, +1)}
                      disabled={idx === orderedCategories.length - 1}
                      className={cn(
                        "p-1 rounded-md transition-all cursor-pointer",
                        idx === orderedCategories.length - 1
                          ? "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                          : "text-slate-700 dark:text-slate-200 hover:bg-indigo-500 hover:text-white active:scale-90"
                      )}
                      title="W prawo"
                    >
                      <ArrowRight size={12} />
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="text-left mt-auto">
                <div className="flex items-center gap-1.5 line-clamp-1">
                  <p className={cn(
                    "font-black uppercase tracking-tight truncate",
                    isMaterial
                      ? "text-xs text-slate-800 dark:text-slate-100"
                      : "text-[11px] sm:text-xs text-slate-900 dark:text-white"
                  )}>
                    {cat.label}
                  </p>
                  {cat.id === "android" && (
                    <span className={cn(
                      "px-1.5 py-0.5 rounded text-[7px] font-black uppercase tracking-widest shrink-0 leading-none",
                      isMaterial
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold"
                        : "bg-indigo-500 text-white shadow-sm"
                    )}>
                      {t('auto.beta', { defaultValue: 'BETA' })}
                    </span>
                  )}
                </div>
                <p className={cn(
                  "font-bold mt-0.5 line-clamp-2 leading-tight transition-colors",
                  isMaterial
                    ? "text-[9.5px] text-slate-500 dark:text-slate-400 font-medium"
                    : "text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400 group-hover:text-slate-600"
                )}>
                  {cat.sub}
                </p>
              </div>

              {/* Baner szybkiego przenoszenia na kliknięcie */}
              {isEditingTiles && selectedTileForMove && !isSelectedForMove && (
                <div className={cn(
                  "absolute inset-0 bg-indigo-600/90 backdrop-blur-xs flex items-center justify-center text-white font-black text-xs uppercase tracking-wider shadow-inner transition-all hover:bg-indigo-600 animate-fadeIn",
                  isMaterial ? "rounded-[2rem]" : "rounded-[1.75rem]"
                )}>
                  📍 Wstaw tutaj
                </div>
              )}
            </motion.div>
          </motion.div>
        );
      })}
    </motion.div>
  )}
  </motion.div>
  ) : (
 <motion.div
   key={`profile-category-${activeCategory}`}
   initial={{ opacity: 0, y: 16 }}
   animate={{ opacity: 1, y: 0 }}
   exit={{ opacity: 0, y: -12 }}
   drag="x"
   dragDirectionLock
   dragConstraints={{ left: 0, right: 0 }}
   dragElastic={{ left: 0.02, right: 0.35 }}
   onDragEnd={(_e, info) => {
     if (info.offset.x > 80 || info.velocity.x > 350) {
       Haptics.light();
       setActiveCategory(null);
     }
   }}
   transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
   className="pb-20 touch-pan-y"
 >
 <div className="relative flex items-center gap-1.5 mb-6">
 <button
   type="button"
   onClick={() => {
     Haptics.tick();
     topMenuRef.current?.scrollBy({ left: -240, behavior: 'smooth' });
   }}
   aria-label="Przewiń menu w lewo"
   className="hidden sm:flex shrink-0 w-9 h-9 items-center justify-center rounded-xl bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white shadow-sm active:scale-95 transition-colors"
 >
   <ChevronLeft size={16} />
 </button>
 <div 
 ref={topMenuRef}
 onWheel={(e) => {
 if (topMenuRef.current && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
 topMenuRef.current.scrollLeft += e.deltaY;
 }
 }}
 className="flex-1 min-w-0 px-1 overflow-x-auto scrollbar-none select-none cursor-grab active:cursor-grabbing"
 >
 <div className="flex gap-2">
 <button
 onClick={() => {
 Haptics.light();
 setActiveCategory(null);
 }}
 className={cn(
 "flex items-center gap-2 transition-colors duration-200 px-4 py-3 text-[10px] uppercase font-black tracking-widest shrink-0 active:scale-95",
 isMaterial
 ? "rounded-full text-slate-800 dark:text-slate-100 bg-slate-200/80 dark:bg-slate-800/80 hover:bg-slate-300 dark:hover:bg-slate-700 shadow-xs"
 : settings.glassmorphismEnabled
 ? "rounded-[1.5rem] text-slate-700 dark:text-slate-200 hover:bg-white/20 dark:hover:bg-slate-800/30 backdrop-blur-md bg-white/10 dark:bg-slate-900/10 border border-white/20"
 : "rounded-[1.5rem] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800",
 )}
 >
 <ChevronLeft size={16} />
 <span>{t('auto.wróć_do_menu', { defaultValue: i18n.t('auto.wroc_do_menu', { defaultValue: "Wróć do Menu" }) })}</span>
 </button>
 <div
 className={cn(
 "flex p-1 items-center",
 isMaterial
 ? "rounded-full bg-slate-100/90 dark:bg-slate-800/60 border border-slate-200/40 dark:border-slate-700/40"
 : settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset rounded-[1.5rem]"
 : "bg-slate-50 dark:bg-slate-800/50 rounded-[1.5rem]",
 )}
 >
 {[
 {
 id: "tutorial",
 label: i18n.t('auto.samouczek', { defaultValue: 'Samouczek' }),
 icon: <HelpCircle size={14} />,
 color: "text-indigo-500 bg-indigo-500/10",
 },
 {
 id: "simulator",
 label: i18n.t('auto.symulator', { defaultValue: 'Symulator' }),
 icon: <Calculator size={14} />,
 color: "text-orange-500 bg-orange-500/10",
 },
 { id: "account", label: i18n.t('auto.profil', { defaultValue: 'Profil' }), icon: <User size={14} />, color: "text-blue-500 bg-blue-500/10" },
 {
 id: "therapy",
 label: i18n.t('auto.terapia', { defaultValue: 'Cele i przeliczniki' }),
 icon: <Activity size={14} />,
 color: "text-emerald-500 bg-emerald-500/10",
 },
 {
 id: "training",
 label: i18n.t('auto.trening', { defaultValue: 'Trening' }),
 icon: <Dumbbell size={14} />,
 color: "text-emerald-500 bg-emerald-500/10",
 },
 ...(settings.childMode
 ? [
 {
 id: "shop",
 label: i18n.t('auto.sklepik', { defaultValue: 'Sklepik' }),
 icon: <ShoppingBag size={14} />,
 color: "text-amber-500 bg-amber-500/10",
 },
 ]
 : []),
 { id: "devices", label: i18n.t('auto.osprzęt', { defaultValue: i18n.t('auto.osprzet', { defaultValue: "Osprzęt" }) }), icon: <Signal size={14} />, color: "text-indigo-500 bg-indigo-500/10" },
 {
 id: "stats",
 label: i18n.t('auto.statystyki', { defaultValue: 'Statystyki' }),
 icon: <BarChart2 size={14} />,
 color: "text-indigo-600 bg-indigo-600/10",
 },
 {
 id: "history",
 label: t('sidebar.items.history_list', { defaultValue: 'Dziennik' }),
 icon: <History size={14} />,
 color: "text-sky-500 bg-sky-500/10",
 },
 { id: "food", label: i18n.t('auto.skróty', { defaultValue: i18n.t('auto.skroty', { defaultValue: "Skróty" }) }), icon: <Utensils size={14} />, color: "text-amber-500 bg-amber-500/10" },
 { id: "meds", label: i18n.t('auto.leki', { defaultValue: 'Leki' }), icon: <Pill size={14} />, color: "text-teal-500 bg-teal-500/10" },
 { id: "api", label: t('profile.tab_api', { defaultValue: 'Połączenia' }), icon: <Globe size={14} />, color: "text-sky-500 bg-sky-500/10" },
 { id: "pairing", label: i18n.t('auto.parowanie', { defaultValue: 'Parowanie' }), icon: <Share2 size={14} />, color: "text-blue-500 bg-blue-500/10" },
 {
 id: "android",
 label: i18n.t('auto.aplikacja', { defaultValue: 'Aplikacja' }),
 icon: <Smartphone size={14} />,
 color: "text-green-500 bg-green-500/10",
 },
 { id: "notifications", label: i18n.t('auto.centrum_powiadomien', { defaultValue: "Centrum powiadomień" }), icon: <Bell size={14} />, color: "text-amber-500 bg-amber-500/10" },
 { id: "system", label: t('profile.tab_system', { defaultValue: 'Ustawienia' }), icon: <Settings size={14} />, color: "text-slate-500 bg-slate-500/10" },
 ].map((cat) => {
 const isActiveCat = activeCategory === cat.id;
 return (
 <button
 key={cat.id}
 onClick={() => {
 if (hasMovedTopMenuRef.current) return;
 Haptics.light();
 setActiveCategory(cat.id);
 }}
 className={cn(
 "relative flex items-center gap-2 px-3 py-2 text-[10px] font-bold transition-colors whitespace-nowrap active:scale-95",
 isMaterial ? "rounded-full" : "rounded-2xl",
 isActiveCat
 ? isMaterial
 ? "text-accent-700 dark:text-accent-300 font-black"
 : "text-slate-900 dark:text-white"
 : isMaterial
 ? "text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
 : settings.glassmorphismEnabled
 ? "text-slate-600 dark:text-slate-400 hover:bg-white/5 dark:hover:bg-slate-800/30"
 : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300",
 )}
 >
 {isActiveCat && (
   <motion.span
     layoutId="profile-pill-active"
     transition={{ type: "spring", stiffness: 420, damping: 32 }}
     className={cn(
       "absolute inset-0",
       isMaterial
         ? "rounded-full bg-accent-500/20 shadow-xs border border-accent-500/30"
         : settings.glassmorphismEnabled
         ? "rounded-2xl bg-white/20 dark:bg-slate-700/30 shadow-sm border border-white/20 dark:border-white/5"
         : "rounded-2xl bg-white dark:bg-slate-700 shadow-sm"
     )}
   />
 )}
 <span className={cn(
   "relative z-10 flex items-center justify-center shrink-0 opacity-100",
   isMaterial ? "p-1 rounded-full bg-transparent" : "p-1.5 rounded-xl",
   !isMaterial && cat.color
 )}>{cat.icon}</span>
 <span className="relative z-10 uppercase tracking-widest leading-none flex items-center gap-1.5">
 {cat.label}
 {cat.id === "android" && (
 <span className={cn(
   "px-1.5 py-0.5 rounded text-[8px] font-black",
   isMaterial ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "bg-indigo-500/20 text-indigo-600 dark:bg-indigo-500/30 dark:text-indigo-400"
 )}>
 {t('auto.beta', { defaultValue: 'BETA' })}
 </span>
 )}
 </span>
 </button>
 );
 })}
 </div>
 </div>
 </div>
 <button
   type="button"
   onClick={() => {
     Haptics.tick();
     topMenuRef.current?.scrollBy({ left: 240, behavior: 'smooth' });
   }}
   aria-label="Przewiń menu w prawo"
   className="hidden sm:flex shrink-0 w-9 h-9 items-center justify-center rounded-xl bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white shadow-sm active:scale-95 transition-colors"
 >
   <ChevronRight size={16} />
 </button>
 </div>
 {activeCategory === "account" && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className="pb-20 space-y-4"
 >
 <div className="relative p-4 rounded-[2.5rem] text-center overflow-hidden group">
 <div className="absolute inset-0 bg-gradient-to-br from-accent-500/10 via-transparent to-purple-500/5 dark:from-accent-500/20"></div>
 <div className="absolute -top-12 -right-12 w-48 h-48 bg-accent-500/10 dark:bg-accent-500/20 blur-[80px] rounded-full pointer-events-none"></div>
 <div className="relative z-10">
 <div className="w-16 h-16 bg-white dark:bg-slate-900 text-accent-600 dark:text-accent-400 rounded-[1.8rem] flex items-center justify-center mx-auto mb-3 shadow-xl border-4 border-white dark:border-slate-800 overflow-hidden">
 {user && !user.isAnonymous && (user.photoURL || user.providerData?.[0]?.photoURL) ? (
 <img 
 src={user.photoURL || user.providerData?.[0]?.photoURL || ""} 
 alt="Avatar" 
 referrerPolicy="no-referrer"
 crossOrigin="anonymous"
 className="w-full h-full object-cover"
 />
 ) : user?.email ? (
 <span className="text-2xl font-black uppercase text-transparent bg-clip-text bg-gradient-to-br from-accent-500 to-indigo-600">
 {user.email.charAt(0)}
 </span>
 ) : (
 <User size={28} />
 )}
 </div>
 <h2 className="text-base font-black dark:text-white mb-0.5">
 
 {t('auto.twój_profil', { defaultValue: i18n.t('auto.twoj_profil', { defaultValue: "Twój Profil" }) })}
 </h2>
 <p className="text-slate-400 text-[9px] font-bold mb-3 truncate max-w-[180px] mx-auto opacity-70">
 {user?.email || i18n.t('auto.uzytkownik_anonimowy', { defaultValue: i18n.t('auto.uzytkownik_anonimowy', { defaultValue: "Użytkownik Anonimowy" }) })}
 </p>
 <div className="flex gap-2 justify-center">
 <button
 onClick={() => {
 Haptics.medium();
 handleLogout();
 }}
 className="group relative bg-white dark:bg-slate-800 text-rose-500 font-black text-[8px] px-5 py-2.5 rounded-lg uppercase tracking-[0.2em] shadow-md hover:bg-rose-500 hover:text-white transition-all active:scale-95 border border-rose-500/20 overflow-hidden"
 >
 <span className="relative z-10 flex items-center gap-1">
 <LogOut size={10} /> {t('auto.wyloguj', { defaultValue: 'Wyloguj' })}
 </span>
 </button>
 </div>
 </div>
 </div>
 <div className="bg-rose-500/5 dark:bg-rose-500/10 border-0 shadow-sm rounded-[2.5rem] p-6 space-y-4">
 <div className="flex items-center gap-3">
 <div className="p-2 bg-rose-500 text-white rounded-2xl shadow-lg">
 <Trash size={18} />
 </div>
 <div>
 <h4 className="text-xs font-black text-rose-600 dark:text-rose-400 uppercase tracking-[0.1em]">
 
 {t('auto.strefa_niebezpieczeństwa', { defaultValue: i18n.t('auto.strefa_niebezpieczenstwa', { defaultValue: "Strefa Niebezpieczeństwa" }) })}
 </h4>
 <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">
 
 {t('auto.nieodwracalne_usunięcie_konta_i_wsz', { defaultValue: i18n.t('auto.nieodwracalne_usuniecie_k', { defaultValue: "Nieodwracalne usunięcie konta i wszystkich pomiarów" }) })}
 </p>
 </div>
 </div>
 <button
 onClick={() => setNukeConfirmStep(1)}
 disabled={nukeLoading}
 className="w-full bg-rose-600 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all shadow-lg shadow-rose-600/20 flex items-center justify-center gap-2"
 >
 {nukeLoading ? (
 <Loader2 className="animate-spin" size={14} />
 ) : (
 <LogOut size={16} />
 )}
 
 {t('auto.usuń_konto_i_dane', { defaultValue: i18n.t('auto.usun_konto_i_dane', { defaultValue: "Usuń Konto i Dane" }) })}
 </button>
 </div>
 </motion.div>
 )}
 {activeCategory === "pairing" && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className="pb-20 space-y-4"
 >
 <DevicePairing 
 user={user}
 settings={settings}
 setSettings={setSettings}
 wsDevices={wsDevices}
 kickDevice={kickDevice}
 onImport={(s) => {
 setSettings((prev) => ({ ...prev, ...s }));
 setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "settings",
 ),
 { ...settings, ...s, updatedAt: serverTimestamp() },
 { merge: true },
 );
 }}
 onUpdateSettings={(partial) => {
 const newSettings = { ...settings, ...partial };
 setSettings(newSettings);
 setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "settings",
 ),
 { ...newSettings, updatedAt: serverTimestamp() },
 { merge: true },
 );
 }}
 />
 <RemoteAlertSender />
 </motion.div>
 )}
 {/* Shop Tab Content Padding */}
 {activeCategory === "shop" && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className="space-y-4 pb-20"
 >
 {/* Balance Card */}
 <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-[2.5rem] p-6 text-white shadow-xl relative overflow-hidden">
 <Sparkles className="absolute -right-4 -bottom-4 w-24 h-24 opacity-20 rotate-12" />
 <div className="relative z-10 text-left">
 <div className="flex items-center justify-between mb-2">
 {editingName ? (
 <div className="flex items-center gap-2 bg-white/20 p-2 rounded-2xl backdrop-blur-md">
 <input
 value={newName}
 onChange={(e) => setNewName(e.target.value)}
 className="bg-transparent border-b border-white outline-none w-32 font-black text-sm"
 autoFocus
 />
 <button
 onClick={updatePetName}
 className="p-1 hover:bg-white/20 rounded-lg"
 >
 <Check size={16} />
 </button>
 <button
 onClick={() => setEditingName(false)}
 className="p-1 hover:bg-white/20 rounded-lg"
 >
 <X size={16} />
 </button>
 </div>
 ) : (
 <div
 className="flex items-center gap-2 group cursor-pointer"
 onClick={() => {
 setNewName(petData.name);
 setEditingName(true);
 }}
 >
 <h2 className="text-2xl font-black">{petData.name}</h2>
 <Zap
 size={16}
 className="opacity-0 group-hover:opacity-100 transition-opacity"
 />
 </div>
 )}
 <p className="text-[10px] font-black uppercase tracking-widest opacity-80">
 
 {t('auto.twój_portfel', { defaultValue: i18n.t('auto.twoj_portfel', { defaultValue: "Twój portfel" }) })}
 </p>
 </div>
 <div className="flex items-end gap-2">
 <h3 className="text-4xl font-black">{petData.coins}</h3>
 <span className="text-xl font-bold mb-1 opacity-90">{t('auto.monet', { defaultValue: 'monet' })}</span>
 </div>
 <div className="mt-4 flex flex-wrap gap-2">
 <div className="bg-white/20 backdrop-blur-md rounded-2xl p-3 flex items-center gap-2">
 <Trophy size={16} className="text-amber-200" />
 <span className="text-xs font-bold">
 
 {t('auto.lvl', { defaultValue: 'Lvl:' })} {petData.level}
 </span>
 </div>
 </div>
 </div>
 </div>
 {/* Shop Tabs */}
 <div
 className={cn(
 "rounded-[2.5rem] p-6 border",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex gap-2 mb-6 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-2xl">
 {["skins", "accessories", "backgrounds"].map((t) => (
 <button
 key={t}
 onClick={() => {
 Haptics.selection();
 setShopTab(t as any);
 }}
 className={cn(
 "flex-1 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all",
 shopTab === t
 ? "bg-white dark:bg-slate-700 text-accent-600 shadow-sm"
 : "text-slate-500 dark:text-slate-400",
 )}
 >
 {t === "skins"
 ? i18n.t('auto.skorki', { defaultValue: i18n.t('auto.skorki', { defaultValue: "Skórki" }) })
 : t === "accessories"
 ? "Dodatki"
 : i18n.t('auto.tla', { defaultValue: i18n.t('auto.tla', { defaultValue: "Tła" }) })}
 </button>
 ))}
 </div>
 {shopTab === "skins" && (
 <div className="grid grid-cols-2 gap-4">
 {SKINS.map((skin) => {
 const isUnlocked = (petData.unlockedSkins || []).includes(skin.id) ||
   (!!skin.unlockedBy && ((petData as any).unlockedAchievements || []).includes(skin.unlockedBy));
 const isEquipped = petData.skin === skin.id;
 return (
 <div
 key={skin.id}
 className={cn(
 "p-4 rounded-[2rem] border-2 transition-all relative",
 isEquipped
 ? "bg-accent-50/50 dark:bg-accent-500/5 border-accent-500"
 : "bg-slate-50 dark:bg-slate-800/50 border-transparent",
 )}
 >
 <div className="w-16 h-16 rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center text-3xl mx-auto mb-3 shadow-sm overflow-hidden">
 {skin.imageUrl ? (
 <img
 src={skin.imageUrl}
 className="w-10 h-10 object-contain"
 onError={(e) => {
 (e.target as HTMLImageElement).style.display =
 "none";
 const p = (e.target as HTMLElement).parentElement;
 if (p && !p.querySelector(".fallback-icon")) {
 const s = document.createElement("span");
 s.className = "fallback-icon";
 s.innerText = skin.icon;
 p.appendChild(s);
 }
 }}
 />
 ) : (
 skin.icon
 )}
 </div>
 <h4 className="text-[10px] font-black dark:text-white mb-3 capitalize">
 {skin.name}
 </h4>
 {isUnlocked ? (
 <button
 onClick={() => handleEquipSkin(skin.id)}
 disabled={isEquipped}
 className={cn(
 "w-full py-2 rounded-2xl text-[9px] font-black uppercase",
 isEquipped
 ? "bg-accent-100 dark:bg-accent-950 text-accent-600"
 : "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950",
 )}
 >
 {isEquipped ? i18n.t('auto.uzywasz', { defaultValue: i18n.t('auto.uzywasz', { defaultValue: "Używasz" }) }) : "Wybierz"}
 </button>
 ) : (
 <button
 onClick={() => handleBuySkin(skin)}
 disabled={petData.coins < skin.price}
 className={cn(
 "w-full py-2 rounded-2xl text-[9px] font-black uppercase flex items-center justify-center gap-1",
 petData.coins >= skin.price
 ? "bg-amber-500 text-white"
 : "bg-slate-200 dark:bg-slate-700 text-slate-400",
 )}
 >
 <Coins size={10} /> {skin.price || "FREE"}
 </button>
 )}
 </div>
 );
 })}
 </div>
 )}
 {shopTab === "accessories" && (
 <div className="grid grid-cols-2 gap-4">
 {ACCESSORIES.map((acc) => {
 const isUnlocked = (
 petData.unlockedAccessories || ["none"]
 ).includes(acc.id);
 const isEquipped = petData.currentAccessory === acc.id;
 return (
 <div
 key={acc.id}
 className={cn(
 "p-4 rounded-[2rem] border-2 transition-all relative",
 isEquipped
 ? "bg-accent-50/50 dark:bg-accent-500/5 border-accent-500"
 : "bg-slate-50 dark:bg-slate-800/50 border-transparent",
 )}
 >
 <div className="w-16 h-16 rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center text-3xl mx-auto mb-3 shadow-sm overflow-hidden">
 {acc.imageUrl ? (
 <img
 src={acc.imageUrl}
 className="w-10 h-10 object-contain"
 onError={(e) => {
 (e.target as HTMLImageElement).style.display =
 "none";
 const p = (e.target as HTMLElement).parentElement;
 if (p && !p.querySelector(".fallback-icon")) {
 const s = document.createElement("span");
 s.className = "fallback-icon";
 s.innerText = acc.icon;
 p.appendChild(s);
 }
 }}
 />
 ) : (
 acc.icon
 )}
 </div>
 <h4 className="text-[10px] font-black dark:text-white mb-3 capitalize">
 {acc.name}
 </h4>
 {isUnlocked ? (
 <button
 onClick={() => handleEquipAccessory(acc.id)}
 disabled={isEquipped}
 className={cn(
 "w-full py-2 rounded-2xl text-[9px] font-black uppercase",
 isEquipped
 ? "bg-accent-100 dark:bg-accent-950 text-accent-600"
 : "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950",
 )}
 >
 {isEquipped ? "Nosisz" : i18n.t('auto.zaloz', { defaultValue: i18n.t('auto.zaloz', { defaultValue: "Załóż" }) })}
 </button>
 ) : (
 <button
 onClick={() => handleBuyAccessory(acc)}
 disabled={petData.coins < acc.price}
 className={cn(
 "w-full py-2 rounded-2xl text-[9px] font-black uppercase flex items-center justify-center gap-1",
 petData.coins >= acc.price
 ? "bg-amber-500 text-white"
 : "bg-slate-200 dark:bg-slate-700 text-slate-400",
 )}
 >
 <Coins size={10} /> {acc.price}
 </button>
 )}
 </div>
 );
 })}
 </div>
 )}
 {shopTab === "backgrounds" && (
 <div className="grid grid-cols-2 gap-4">
 {BACKGROUNDS.map((bg) => {
 const isUnlocked = (
 petData.unlockedBackgrounds || ["room"]
 ).includes(bg.id);
 const isEquipped = petData.currentBackground === bg.id;
 return (
 <div
 key={bg.id}
 className={cn(
 "p-4 rounded-[2rem] border-2 transition-all relative",
 isEquipped
 ? "bg-accent-50/50 dark:bg-accent-500/5 border-accent-500"
 : "bg-slate-50 dark:bg-slate-800/50 border-transparent",
 )}
 >
 <div
 className={cn(
 "w-16 h-16 rounded-2xl bg-gradient-to-br flex items-center justify-center text-3xl mx-auto mb-3 shadow-sm border border-white/20",
 bg.gradient,
 )}
 >
 {bg.icon}
 </div>
 <h4 className="text-[10px] font-black dark:text-white mb-3 capitalize">
 {bg.name}
 </h4>
 {isUnlocked ? (
 <button
 onClick={() => handleEquipBackground(bg.id)}
 disabled={isEquipped}
 className={cn(
 "w-full py-2 rounded-2xl text-[9px] font-black uppercase",
 isEquipped
 ? "bg-accent-100 dark:bg-accent-950 text-accent-600"
 : "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950",
 )}
 >
 {isEquipped ? "Ustawione" : "Ustaw"}
 </button>
 ) : (
 <button
 onClick={() => handleBuyBackground(bg)}
 disabled={petData.coins < bg.price}
 className={cn(
 "w-full py-2 rounded-2xl text-[9px] font-black uppercase flex items-center justify-center gap-1",
 petData.coins >= bg.price
 ? "bg-amber-500 text-white"
 : "bg-slate-200 dark:bg-slate-700 text-slate-400",
 )}
 >
 <Coins size={10} /> {bg.price}
 </button>
 )}
 </div>
 );
 })}
 </div>
 )}
 </div>
 <div
 className={cn(
 "rounded-[2.5rem] p-6 border",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex items-center gap-3 mb-4">
 <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-600">
 <Star size={20} />
 </div>
 <div className="text-left">
 <h4 className="text-sm font-black dark:text-white">
 
 {t('auto.jak_zdobywać_monety', { defaultValue: i18n.t('auto.jak_zdobywac_monety', { defaultValue: "Jak zdobywać monety?" }) })}
 </h4>
 <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
 
 {t('auto.każdy_wpis_w_dzienniku_zasila_twój_', { defaultValue: i18n.t('auto.kazdy_wpis_w_dzienniku_za', { defaultValue: "Każdy wpis w dzienniku zasila Twój portfel!" }) })}
 </p>
 </div>
 </div>
 <div className="grid grid-cols-2 gap-3 text-left">
 {[
 { label: i18n.t('auto.glikemia', { defaultValue: 'Glikemia' }), val: "+5" },
 { label: i18n.t('auto.posiłek', { defaultValue: i18n.t('auto.posilek', { defaultValue: "Posiłek" }) }), val: "+10" },
 { label: i18n.t('auto.bolus', { defaultValue: 'Bolus' }), val: "+8" },
 { label: i18n.t('auto.aktywność', { defaultValue: i18n.t('auto.aktywnosc', { defaultValue: "Aktywność" }) }), val: "+15" },
 ].map((item) => (
 <div
 key={item.label}
 className="bg-white/95 dark:bg-slate-800/90 p-3 rounded-2xl border-0 flex justify-between items-center shadow-sm glass-target"
 >
 <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400">
 {item.label}
 </span>
 <span className="text-[10px] font-black text-amber-600">
 {item.val}
 </span>
 </div>
 ))}
 </div>
 </div>
 </motion.div>
 )}
 {activeCategory === "therapy" && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className="space-y-4 pb-20"
 >
        <TreatmentModeSelector user={user} settings={settings} setSettings={setSettings} />

        {/* Main Therapy Parameters - Nowoczesny Design 2026 */}
        <div
          className={cn(
            "rounded-[2.5rem] p-6 border shadow-xl space-y-6",
            settings.glassmorphismEnabled
              ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
              : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
          )}
        >
          {/* Nagłówek sekcji */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-inner">
                <Activity size={22} />
              </div>
              <div className="text-left">
                <h3 className="text-base font-black dark:text-white leading-tight flex items-center gap-2">
                  {t('auto.cele_i_przeliczniki', { defaultValue: 'Cele & Przeliczniki' })}
                  <span className="text-[9px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 rounded-full">
                    GlikoSense
                  </span>
                </h3>
                <p className="text-[10px] font-bold text-slate-400">
                  {t('auto.cele_i_przeliczniki_opis', { defaultValue: 'Opcjonalne parametry wykresu, podsumowań i obserwacji trendów' })}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Kolumna 1: Zakresy Docelowe (TIR) i Czas Insuliny (DIA) */}
            <div className="p-4 rounded-3xl bg-slate-100/85 dark:bg-slate-800/60 border-0 shadow-xs space-y-3 flex flex-col justify-between">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Activity size={12} className="text-emerald-500" />
                  {t('auto.zakresy_docelowe', { defaultValue: 'Zakresy Docelowe & DIA' })}
                </h4>
              </div>

              {/* Docelowy Zakres Cukru (TIR Target) */}
              <div className="p-3 bg-white/95 dark:bg-slate-900/85 rounded-2xl border-0 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                    {t('auto.zakres_docelowy_tir', { defaultValue: 'Zakres Cukru w Normie (TIR)' })}
                  </span>
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                    {settings.targetMin || 70} - {settings.targetMax || 140} mg/dL
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 text-center">
                    <span className="text-[8px] font-bold text-slate-400 block mb-1 uppercase">Min</span>
                    <input
                      type="number"
                      disabled={therapyLocked}
                      min={50}
                      max={200}
                      value={settings.targetMin || 70}
                      onChange={(e) => setSettings({ ...settings, targetMin: parseFloat(e.target.value) || 70 })}
                      className="w-full bg-slate-100 dark:bg-slate-800 p-2 rounded-xl text-center font-black text-sm text-slate-900 dark:text-white outline-none focus:ring-2 ring-emerald-500/20"
                    />
                  </div>
                  <div className="text-slate-300 dark:text-slate-600 font-bold pt-4">➔</div>
                  <div className="flex-1 text-center">
                    <span className="text-[8px] font-bold text-slate-400 block mb-1 uppercase">Max</span>
                    <input
                      type="number"
                      disabled={therapyLocked}
                      min={100}
                      max={300}
                      value={settings.targetMax || 140}
                      onChange={(e) => setSettings({ ...settings, targetMax: parseFloat(e.target.value) || 140 })}
                      className="w-full bg-slate-100 dark:bg-slate-800 p-2 rounded-xl text-center font-black text-sm text-slate-900 dark:text-white outline-none focus:ring-2 ring-emerald-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* Czas Działania Insuliny (DIA) */}
              <div className="p-3 bg-white/95 dark:bg-slate-900/85 rounded-2xl border-0 flex items-center justify-between gap-3 shadow-sm">
                <div className="text-left">
                  <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider block">
                    {t('auto.czas_insuliny_dia', { defaultValue: 'Czas Insuliny (DIA)' })}
                  </span>
                  <span className="text-[8.5px] font-bold text-slate-400">
                    {t('auto.prof_iob_curve_len', { defaultValue: 'Długość krzywej IOB' })}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, dia: Math.max(2, (settings.dia || 4) - 0.5) })}
                    disabled={therapyLocked}
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-xs hover:bg-slate-200 transition-colors flex items-center justify-center disabled:opacity-50 cursor-pointer"
                  >
                    -
                  </button>
                  <span className="text-sm font-black dark:text-white px-1 tabular-nums">
                    {settings.dia || 4}h
                  </span>
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, dia: Math.min(8, (settings.dia || 4) + 0.5) })}
                    disabled={therapyLocked}
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-xs hover:bg-slate-200 transition-colors flex items-center justify-center disabled:opacity-50 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Kolumna 2: Czułość i Wymienniki Diety (opcjonalne) */}
            <div className="p-4 rounded-3xl bg-slate-100/85 dark:bg-slate-800/60 border-0 shadow-xs space-y-3">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Zap size={12} className="text-amber-500" />
                  {t('auto.czułość_dieta', { defaultValue: 'Czułość & Wymienniki' })}
                </h4>
              </div>

              <div className="space-y-2.5">
                {/* ISF */}
                <div className="p-3 bg-white/95 dark:bg-slate-900/85 rounded-2xl border-0 flex items-center justify-between gap-3 shadow-sm">
                  <div className="text-left">
                    <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider block">
                      {t('auto.wrażliwość_isf', { defaultValue: 'Wrażliwość (ISF)' })}
                    </span>
                    <span className="text-[8.5px] font-bold text-slate-400">
                      {t('auto.wrazliwosc_isf_podpis', { defaultValue: '1 j. insuliny obniża o' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      disabled={therapyLocked}
                      min={10}
                      max={300}
                      value={settings.isf || ""}
                      onChange={(e) => setSettings({ ...settings, isf: parseFloat(e.target.value) || 0 })}
                      className="w-16 bg-slate-100 dark:bg-slate-800 p-2 rounded-xl text-center font-black text-sm text-slate-900 dark:text-white outline-none focus:ring-2 ring-emerald-500/20"
                    />
                    <span className="text-[9px] font-bold text-slate-400">mg/dL</span>
                  </div>
                </div>

                {/* Ratio WW */}
                <div className="p-3 bg-white/95 dark:bg-slate-900/85 rounded-2xl border-0 flex items-center justify-between gap-3 shadow-sm">
                  <div className="text-left">
                    <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider block">
                      {t('auto.ratio_ww', { defaultValue: 'Ratio WW' })}
                    </span>
                    <span className="text-[8.5px] font-bold text-slate-400">
                      {t('auto.ratio_ww_podpis', { defaultValue: '1 WW (10g węgli) wymaga' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      step="0.1"
                      disabled={therapyLocked}
                      min={0.1}
                      max={50}
                      value={settings.wwRatio || ""}
                      onChange={(e) => setSettings({ ...settings, wwRatio: parseFloat(e.target.value) || 0 })}
                      className="w-16 bg-slate-100 dark:bg-slate-800 p-2 rounded-xl text-center font-black text-sm text-slate-900 dark:text-white outline-none focus:ring-2 ring-emerald-500/20"
                    />
                    <span className="text-[9px] font-bold text-slate-400">j. / WW</span>
                  </div>
                </div>

                {/* Ratio WBT */}
                <div className="p-3 bg-white/95 dark:bg-slate-900/85 rounded-2xl border-0 flex items-center justify-between gap-3 shadow-sm">
                  <div className="text-left">
                    <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider block">
                      {t('auto.ratio_wbt', { defaultValue: 'Ratio WBT' })}
                    </span>
                    <span className="text-[8.5px] font-bold text-slate-400">
                      {t('auto.ratio_wbt_podpis', { defaultValue: '1 WBT (100 kcal) wymaga' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      step="0.1"
                      disabled={therapyLocked}
                      min={0.1}
                      max={50}
                      value={settings.wbtRatio || ""}
                      onChange={(e) => setSettings({ ...settings, wbtRatio: parseFloat(e.target.value) || 0 })}
                      className="w-16 bg-slate-100 dark:bg-slate-800 p-2 rounded-xl text-center font-black text-sm text-slate-900 dark:text-white outline-none focus:ring-2 ring-emerald-500/20"
                    />
                    <span className="text-[9px] font-bold text-slate-400">j. / WBT</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {therapyLocked && (
            <div className="bg-rose-500/10 text-rose-500 dark:text-rose-400 p-4 rounded-2xl flex items-center gap-3 text-xs font-bold ring-1 ring-rose-500/20">
              <LucideLock size={20} /> {t('auto.urządzenie_główne_zablokowało_możli', { defaultValue: "Urządzenie główne zablokowało możliwość edycji tych ustawień." })}
            </div>
          )}

          <button
            onClick={() => {
              Haptics.medium();
              saveSettings();
            }}
            disabled={settingsLoading || therapyLocked}
            className="w-full bg-accent-600 hover:bg-accent-500 text-white py-4 rounded-[2rem] font-black text-xs uppercase tracking-widest shadow-sm active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {settingsLoading ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            {t('auto.zapisz_parametry_terapii', { defaultValue: 'Zapisz parametry profilu' })}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Safe TDI Calculator */}
          <div
            className={cn(
              "rounded-[2.5rem] p-6 border shadow-xl space-y-4",
              settings.glassmorphismEnabled
                ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
                : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
            )}
          >
            <div className="flex items-center gap-2.5 mb-1">
              <div className="p-2 bg-amber-500/10 text-amber-500 rounded-2xl">
                <Zap size={18} />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-black dark:text-white uppercase tracking-tight">
                  {t('auto.kalkulator_tdi', { defaultValue: 'Kalkulator TDI' })}
                </h3>
                <p className="text-[9px] text-slate-400 font-bold">
                  {t('auto.sugerowane_wartosci_tdi', { defaultValue: 'Podgląd orientacyjny (reguła 1800/500)' })}
                </p>
              </div>
            </div>

            <div className="relative">
              <div className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] font-black text-slate-400 uppercase">
                {t('auto.jednostek', { defaultValue: 'jednostek / dobę' })}
              </div>
              <input
                type="number"
                value={tdiInputValue}
                onChange={(e) => setTdiInputValue(e.target.value)}
                placeholder={t('auto.np_45', { defaultValue: 'Wpisz dobową dawkę np. 45' })}
                className="w-full bg-slate-50 dark:bg-slate-800/80 p-3.5 pr-28 rounded-2xl font-black text-sm outline-none dark:text-white focus:ring-2 focus:ring-amber-500/20 shadow-inner text-slate-800"
              />
            </div>

            {parseFloat(tdiInputValue) > 0 && (
              <div className="p-3 bg-amber-500/10 dark:bg-amber-500/15 rounded-2xl border-0 space-y-2.5 animate-in fade-in">
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-2xl">
                    <span className="text-[8px] font-black text-slate-400 uppercase block">
                      {t('auto.sugerowane_isf', { defaultValue: 'Orientacyjne ISF' })}
                    </span>
                    <span className="text-sm font-black text-amber-600 dark:text-amber-400">
                      {Math.round(1800 / parseFloat(tdiInputValue))} mg/dL
                    </span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-2xl">
                    <span className="text-[8px] font-black text-slate-400 uppercase block">
                      {t('auto.sugerowane_ww', { defaultValue: 'Orientacyjne I:C' })}
                    </span>
                    <span className="text-sm font-black text-amber-600 dark:text-amber-400">
                      {Number((500 / parseFloat(tdiInputValue)).toFixed(1))} g W / j.
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const tdi = parseFloat(tdiInputValue);
                    if (tdi > 0) {
                      const suggestedIsf = Math.round(1800 / tdi);
                      const suggestedWw = Number((500 / tdi).toFixed(1));
                      setSettings((prev) => ({
                        ...prev,
                        isf: suggestedIsf,
                        wwRatio: suggestedWw,
                      }));
                      toast.success(t('auto.zastosowano_parametry_tdi', { defaultValue: "Zastosowano parametry z kalkulatora TDI!" }));
                      Haptics.success();
                    }
                  }}
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 py-2.5 rounded-full font-black text-[10px] uppercase tracking-wider active:scale-95 transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles size={12} />
                  {t('auto.zastosuj_sugerowane', { defaultValue: 'Przepisz do parametrów' })}
                </button>
              </div>
            )}
          </div>
        </div>
 <div
 id="hourly-profiles"
 className={cn(
 "rounded-[2.5rem] p-8 border shadow-xl space-y-6",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
                  {/* Removed GlikoSense Engine selector - moved to MLAnalysisWidget */}
 <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
 
 {t('auto.zaawansowane_profile_godzinowe', { defaultValue: 'Zaawansowane Profile Godzinowe' })}
 </h3>
 <div className="space-y-3">
 {(settings.hourlyProfiles || []).map((hp, idx) => (
 <motion.div
 initial={{ opacity: 0, x: -10 }}
 animate={{ opacity: 1, x: 0 }}
 key={`fav-profile-${idx}-${hp.time}`}
 className={cn(
 "flex items-center gap-3 p-4 rounded-[2rem] border group hover:shadow-md transition-all",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700",
 )}
 >
 <div className="relative">
 <input
 type="time"
 value={hp.time}
 onChange={(e) => {
 const newProfiles = [
 ...(settings.hourlyProfiles || []),
 ];
 newProfiles[idx].time = e.target.value;
 setSettings({
 ...settings,
 hourlyProfiles: newProfiles,
 });
 }}
 className="bg-white dark:bg-slate-900 px-3 py-2 rounded-2xl font-black text-xs outline-none dark:text-white"
 />
 </div>
 <div className="flex-1 grid grid-cols-2 gap-2">
 <div className="relative flex flex-col gap-1.5">
 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
 {t('auto.wrazliwosc_isf', { defaultValue: 'Wrażliwość (ISF)' })}
 </span>
 <input
 type="number"
 step="0.1"
 min="10"
 max="300"
 value={hp.isf}
 onChange={(e) => {
 const newProfiles = [
 ...(settings.hourlyProfiles || []),
 ];
 newProfiles[idx].isf = Number(e.target.value);
 setSettings({
 ...settings,
 hourlyProfiles: newProfiles,
 });
 }}
 onBlur={(e) => {
 const newProfiles = [
 ...(settings.hourlyProfiles || []),
 ];
 let val = Number(e.target.value);
 if (isNaN(val)) val = 50;
 if (val < 10) val = 10;
 if (val > 300) val = 300;
 newProfiles[idx].isf = val;
 setSettings({
 ...settings,
 hourlyProfiles: newProfiles,
 });
 }}
 className="w-full bg-white dark:bg-slate-900 px-3 py-2 rounded-2xl font-black text-xs text-center dark:text-white"
 />
 </div>
 <div className="relative flex flex-col gap-1.5">
 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">
 {t('auto.przelicznik_ww', { defaultValue: 'Przelicznik (WW)' })}
 </span>
 <input
 type="number"
 step="0.1"
 min="1"
 max="100"
 value={hp.wwRatio}
 onChange={(e) => {
 const newProfiles = [
 ...(settings.hourlyProfiles || []),
 ];
 newProfiles[idx].wwRatio = Number(e.target.value);
 setSettings({
 ...settings,
 hourlyProfiles: newProfiles,
 });
 }}
 onBlur={(e) => {
 const newProfiles = [
 ...(settings.hourlyProfiles || []),
 ];
 let val = Number(e.target.value);
 if (isNaN(val)) val = 10;
 if (val < 1) val = 1;
 if (val > 100) val = 100;
 newProfiles[idx].wwRatio = val;
 setSettings({
 ...settings,
 hourlyProfiles: newProfiles,
 });
 }}
 className="w-full bg-white dark:bg-slate-900 px-3 py-2 rounded-2xl font-black text-xs text-center dark:text-white"
 />
 </div>
 </div>
 <button
 onClick={() => {
 const newProfiles = (
 settings.hourlyProfiles || []
 ).filter((_, i) => i !== idx);
 setSettings({ ...settings, hourlyProfiles: newProfiles });
 }}
 className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-rose-500 shadow-sm flex items-center justify-center active:scale-90 transition-all"
 >
 <Trash size={14} />
 </button>
 </motion.div>
 ))}
 <button
 onClick={() => {
 const newProfiles = [
 ...(settings.hourlyProfiles || []),
 { time: "12:00", isf: 50, wwRatio: 10 },
 ];
 setSettings({
 ...settings,
 hourlyProfiles: newProfiles.sort((a, b) =>
 a.time.localeCompare(b.time),
 ),
 });
 }}
 className="w-full py-4 bg-accent-50 dark:bg-slate-800/50 text-accent-600 dark:text-accent-400 rounded-[1.5rem] text-[10px] font-black uppercase tracking-[0.2em] border-2 border-dashed border-accent-200 dark:border-slate-700 hover:bg-accent-100 transition-all flex items-center justify-center gap-2"
 >
 <Plus size={16} /> {t('auto.dodaj_przedział_czasowy', { defaultValue: i18n.t('auto.dodaj_przedzial_czasowy', { defaultValue: "Dodaj przedział czasowy" }) })}
 </button>
 </div>
 <button
 onClick={() => {
 Haptics.impact();
 saveSettings();
 }}
 disabled={settingsLoading}
 className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-4 rounded-[2rem] font-black text-[10px] uppercase tracking-[0.2em] active:scale-95 transition-all shadow-xl"
 >
 
 {t('auto.zatwierdź_profile_czasowe', { defaultValue: i18n.t('auto.zatwierdz_profile_czasowe', { defaultValue: "Zatwierdź profile czasowe" }) })}
 </button>
 </div>
 </motion.div>
 )}
 {activeCategory === "notifications" && <ProfileNotifications user={user} settings={settings} setSettings={setSettings} />}
 {activeCategory === "devices" && (
         <div className="space-y-6">
         <SegmentedButton
           value={devicesSubTab}
           onChange={(val) => setDevicesSubTab(val as "changes" | "inventory")}
           options={[
             {
               value: "changes",
               label: t('auto.wymiana_osprzetu_tab', { defaultValue: 'Wymiany' }),
               icon: <RefreshCw size={14} />,
             },
             {
               value: "inventory",
               label: t('auto.apteczka_i_zlecenia_tab', { defaultValue: 'Apteczka i Zlecenia' }),
               icon: <Box size={14} />,
             },
           ]}
         />

        <AnimatePresence mode="wait" initial={false}>
        {/* Sekcja 1: Apteczka i Magazyn Zapasów */}
        {devicesSubTab === "inventory" && (
          <motion.div
            key="devices-inventory"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <ProfileInventory user={user} settings={settings} setSettings={setSettings} />
          </motion.div>
        )}

        {/* Sekcja 2: Wymiana Osprzętu */}
        {devicesSubTab === "changes" && (
        <motion.div
          key="devices-changes"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6"
        >
         <div>
           <div className="flex items-center justify-between mb-4">
             <div className="flex items-center gap-3">
               <div className="w-11 h-11 bg-accent-500/10 text-accent-600 dark:text-accent-400 rounded-full flex items-center justify-center shrink-0">
                 <RefreshCw size={20} />
               </div>
               <div className="text-left">
                 <h3 className="text-base font-black dark:text-white leading-tight flex items-center gap-2">
                   {t('auto.wymiana_osprzetu_naglowek', { defaultValue: 'Wymiana Osprzętu' })}
                   <span className="text-[9.5px] font-bold bg-accent-500/10 text-accent-600 dark:text-accent-400 px-2.5 py-0.5 rounded-full">
                     CGM & Pompa
                   </span>
                 </h3>
                 <p className="text-[10px] font-bold text-slate-400">
                   {t('auto.wymiana_osprzetu_opis', { defaultValue: 'Harmonogram i rejestracja wymian sensora, wkłucia oraz zbiorniczka' })}
                 </p>
               </div>
             </div>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-20">
  {(() => {
    const nowTs = Date.now();
    const sensorTotalMs = Math.max(1, settings.sensorDurationDays || 10) * 24 * 60 * 60 * 1000;
    const sensorRemMs = settings.sensorChangeDate ? settings.sensorChangeDate + sensorTotalMs - nowTs : null;
    const sensorPct = sensorRemMs !== null ? Math.max(0, Math.min(100, (sensorRemMs / sensorTotalMs) * 100)) : 0;
    const sensorExpired = sensorRemMs !== null && sensorRemMs <= 0;
    const sensorLabel = sensorRemMs === null
      ? '—'
      : sensorExpired
      ? `-${Math.max(1, Math.floor(Math.abs(sensorRemMs) / 3600000))}h`
      : Math.floor(sensorRemMs / 86400000) > 0
      ? `${Math.floor(sensorRemMs / 86400000)}d ${Math.floor((sensorRemMs % 86400000) / 3600000)}h`
      : `${Math.floor(sensorRemMs / 3600000)}h`;
    return (
  <div
  className={cn(
  "group relative rounded-[2.25rem] p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-5 transition-all",
  settings.glassmorphismEnabled
  ? "backdrop-blur-xl bg-white/30 dark:bg-white/[0.06] shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-white/50 dark:border-white/10"
  : "bg-white/95 dark:bg-slate-900/90 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.16)] dark:shadow-[0_16px_38px_-14px_rgba(0,0,0,0.65)]",
  )}
  >
  {/* Hero header: ikona + duże odliczanie + gruby pasek */}
  <div className="space-y-4">
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className={cn(
          "w-12 h-12 rounded-[1.25rem] flex items-center justify-center shrink-0",
          sensorExpired
            ? "bg-rose-500/15 text-rose-500"
            : sensorRemMs !== null && sensorPct < 20
            ? "bg-amber-500/15 text-amber-500"
            : "bg-accent-500/12 text-accent-600 dark:text-accent-400"
        )}>
          <Signal size={22} />
        </div>
        <div className="text-left min-w-0">
          <h4 className="text-sm font-black dark:text-white tracking-tight truncate">
            {t('auto.sensor_cgm', { defaultValue: 'Sensor CGM' })}
          </h4>
          <p className="text-[11px] font-semibold text-slate-400 truncate">
            {t('auto.monitorowanie_glikemii', { defaultValue: 'Monitorowanie glikemii' })}
          </p>
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className={cn(
          "text-2xl font-black leading-none tabular-nums tracking-tight",
          sensorExpired
            ? "text-rose-500"
            : sensorRemMs !== null && sensorPct < 20
            ? "text-amber-500"
            : "text-slate-900 dark:text-white"
        )}>
          {sensorLabel}
        </div>
        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
          {sensorExpired ? t('auto.po_terminie', { defaultValue: 'po terminie' }) : t('auto.pozostalo', { defaultValue: 'pozostało' })}
        </span>
      </div>
    </div>
    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden p-0.5">
      <div
        className={cn(
          "h-full rounded-full transition-all duration-500",
          sensorExpired ? "bg-rose-500" : sensorPct < 20 ? "bg-amber-500" : "bg-accent-500"
        )}
        style={{ width: `${sensorExpired ? 100 : Math.max(4, sensorPct)}%` }}
      />
    </div>
  </div>

  {/* Zwarty pasek ustawień: stepper dni + zaokrąglona pigułka daty */}
  <div className="flex flex-wrap items-center gap-2">
    <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-800/90 shrink-0">
      <button
        type="button"
        onClick={() => {
          Haptics.selection();
          setSettings({ ...settings, sensorDurationDays: Math.max(1, (settings.sensorDurationDays || 10) - 1) });
        }}
        className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-black text-sm shadow-xs active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
      >
        −
      </button>
      <span className="px-2 text-xs font-black tabular-nums dark:text-white whitespace-nowrap">
        {settings.sensorDurationDays || 10} d
      </span>
      <button
        type="button"
        onClick={() => {
          Haptics.selection();
          setSettings({ ...settings, sensorDurationDays: Math.min(30, (settings.sensorDurationDays || 10) + 1) });
        }}
        className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-black text-sm shadow-xs active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
      >
        +
      </button>
    </div>
    <label
      className="relative flex-1 min-w-[170px] h-10 bg-slate-100 dark:bg-slate-800/90 px-3.5 rounded-full flex items-center gap-2 cursor-pointer overflow-hidden focus-within:ring-2 ring-accent-500/30 transition-all"
    >
      <Calendar size={13} className="text-accent-500 shrink-0" />
      <span className="font-bold text-xs text-slate-800 dark:text-white truncate tabular-nums">
        {settings.sensorChangeDate
          ? new Date(settings.sensorChangeDate).toLocaleString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '—'}
      </span>
      <input
        type="datetime-local"
        value={
          settings.sensorChangeDate
            ? new Date(settings.sensorChangeDate - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
            : ""
        }
        onChange={(e) => {
          const d = new Date(e.target.value).getTime();
          if (!isNaN(d)) setSettings({ ...settings, sensorChangeDate: d });
        }}
        onClick={(e) => {
          try {
            (e.currentTarget as HTMLInputElement).showPicker?.();
          } catch {}
        }}
        aria-label={t('auto.data_zalozenia_sensora', { defaultValue: 'Data założenia sensora' })}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </label>
  </div>

  {/* Jedna główna akcja + dyskretny przycisk zapisu */}
  <div className="flex items-center gap-2">
 <button
 type="button"
 onClick={() => {
   Haptics.light();
   setShowSensorReplaceConfirm(true);
 }}
 className="flex-1 h-12 bg-accent-600 hover:bg-accent-500 text-white rounded-full text-[11px] font-black uppercase tracking-wider active:scale-[0.98] transition-all shadow-md shadow-accent-600/20 flex items-center justify-center gap-2 cursor-pointer"
 >
 <Signal size={15} />
 {t('auto.wymiana_teraz', { defaultValue: 'Wymiana teraz' })}
 </button>
 <button
    title={t('auto.aktualizuj_dane', { defaultValue: 'Aktualizuj dane' })}
    aria-label={t('auto.aktualizuj_dane', { defaultValue: 'Aktualizuj dane' })}
    onClick={async () => {
      let days = settings.sensorDurationDays;
      if (!days || days < 1) days = 10;
      if (days > 30) days = 30;
      const chosenDate = settings.sensorChangeDate || Date.now();
      const updates = {
        sensorChangeDate: chosenDate,
        sensorDurationDays: days
      };
      setSettings((prev) => ({ ...prev, ...updates }));
      try {
        notificationService.updateDeviceReminders({ ...settings, ...updates });
      } catch (e) {}
      if (user) {
        await setDoc(
          doc(
            db,
            "users",
            getEffectiveUid(user),
            "settings",
            "profile",
          ),
          updates,
          { merge: true },
        );
        const latestSensorLog = logs
          .filter((l) => l.type === "sensor_change")
          .sort((a, b) => b.timestamp - a.timestamp)[0];
        if (latestSensorLog && latestSensorLog.id) {
          await updateDoc(
            doc(
              db,
              "users",
              getEffectiveUid(user),
              "logs",
              latestSensorLog.id
            ),
            { timestamp: chosenDate }
          );
          await dbService.saveLog({ ...latestSensorLog, timestamp: chosenDate });
          window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: latestSensorLog.id, updates: { timestamp: chosenDate } } }));
        } else {
          const newLogPayload = {
            type: "sensor_change",
            value: 1,
            timestamp: chosenDate,
            createdAt: new Date().toISOString(),
            notes: i18n.t('auto.wymiana_sensora', { defaultValue: "Wymiana sensora" }),
            source: "manual"
          };
          const docRef = await addDoc(collection(db, "users", getEffectiveUid(user), "logs"), newLogPayload);
          const addedLog = { ...newLogPayload, id: docRef.id };
          await dbService.saveLog(addedLog);
          window.dispatchEvent(new CustomEvent('localLogAdd', { detail: addedLog }));
        }
      }
      toast.success(i18n.t('auto.zaktualizowano_date_dni_sensor', { defaultValue: "Zaktualizowano datę/dni sensora!" }));
    }}
  className="w-12 h-12 shrink-0 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-full active:scale-90 transition-all flex items-center justify-center cursor-pointer"
 >
 <Save size={16} />
 </button>
 </div>
 </div>
    );
  })()}
 {(!settings.treatmentMode || settings.treatmentMode === 'pump') && (
 <>
 {(() => {
    const nowTs = Date.now();
    const siteTotalMs = Math.max(1, settings.infusionSetDurationDays || 3) * 24 * 60 * 60 * 1000;
    const siteRemMs = settings.infusionSetChangeDate ? settings.infusionSetChangeDate + siteTotalMs - nowTs : null;
    const sitePct = siteRemMs !== null ? Math.max(0, Math.min(100, (siteRemMs / siteTotalMs) * 100)) : 0;
    const siteExpired = siteRemMs !== null && siteRemMs <= 0;
    const siteLabel = siteRemMs === null
      ? '—'
      : siteExpired
      ? `-${Math.max(1, Math.floor(Math.abs(siteRemMs) / 3600000))}h`
      : Math.floor(siteRemMs / 86400000) > 0
      ? `${Math.floor(siteRemMs / 86400000)}d ${Math.floor((siteRemMs % 86400000) / 3600000)}h`
      : `${Math.floor(siteRemMs / 3600000)}h`;
    return (
 <div
 className={cn(
 "group relative rounded-[2.25rem] p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-5 transition-all",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/30 dark:bg-white/[0.06] shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-white/50 dark:border-white/10"
 : "bg-white/95 dark:bg-slate-900/90 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.16)] dark:shadow-[0_16px_38px_-14px_rgba(0,0,0,0.65)]",
 )}
 >
 <div className="space-y-4">
   <div className="flex items-start justify-between gap-3">
     <div className="flex items-center gap-3 min-w-0">
       <div className={cn(
         "w-12 h-12 rounded-[1.25rem] flex items-center justify-center shrink-0",
         siteExpired
           ? "bg-rose-500/15 text-rose-500"
           : siteRemMs !== null && sitePct < 20
           ? "bg-amber-500/15 text-amber-500"
           : "bg-accent-500/12 text-accent-600 dark:text-accent-400"
       )}>
         <Droplets size={22} />
       </div>
       <div className="text-left min-w-0">
         <h4 className="text-sm font-black dark:text-white tracking-tight truncate">
           {t('auto.zestaw_infuzyjny', { defaultValue: 'Zestaw Infuzyjny' })}
         </h4>
         <p className="text-[11px] font-semibold text-slate-400 truncate">
           {t('auto.wkłucie_i_dreny', { defaultValue: i18n.t('auto.wklucie_i_dreny', { defaultValue: "Wkłucie i dreny" }) })}
         </p>
       </div>
     </div>
     <div className="text-right shrink-0">
       <div className={cn(
         "text-2xl font-black leading-none tabular-nums tracking-tight",
         siteExpired
           ? "text-rose-500"
           : siteRemMs !== null && sitePct < 20
           ? "text-amber-500"
           : "text-slate-900 dark:text-white"
       )}>
         {siteLabel}
       </div>
       <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
         {siteExpired ? t('auto.po_terminie', { defaultValue: 'po terminie' }) : t('auto.pozostalo', { defaultValue: 'pozostało' })}
       </span>
     </div>
   </div>
   <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden p-0.5">
     <div
       className={cn(
         "h-full rounded-full transition-all duration-500",
         siteExpired ? "bg-rose-500" : sitePct < 20 ? "bg-amber-500" : "bg-accent-500"
       )}
       style={{ width: `${siteExpired ? 100 : Math.max(4, sitePct)}%` }}
     />
   </div>
 </div>

 <div className="space-y-2.5">
   <div className="flex flex-wrap items-center gap-2">
     <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-800/90 shrink-0">
       <button
         type="button"
         onClick={() => {
           Haptics.selection();
           setSettings({ ...settings, infusionSetDurationDays: Math.max(1, (settings.infusionSetDurationDays || 3) - 1) });
         }}
         className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-black text-sm shadow-xs active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
       >
         −
       </button>
       <span className="px-2 text-xs font-black tabular-nums dark:text-white whitespace-nowrap">
         {settings.infusionSetDurationDays || 3} d
       </span>
       <button
         type="button"
         onClick={() => {
           Haptics.selection();
           setSettings({ ...settings, infusionSetDurationDays: Math.min(7, (settings.infusionSetDurationDays || 3) + 1) });
         }}
         className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-black text-sm shadow-xs active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
       >
         +
       </button>
     </div>
     <label
       className="relative flex-1 min-w-[170px] h-10 bg-slate-100 dark:bg-slate-800/90 px-3.5 rounded-full flex items-center gap-2 cursor-pointer overflow-hidden focus-within:ring-2 ring-accent-500/30 transition-all"
     >
       <Calendar size={13} className="text-accent-500 shrink-0" />
       <span className="font-bold text-xs text-slate-800 dark:text-white truncate tabular-nums">
         {settings.infusionSetChangeDate
           ? new Date(settings.infusionSetChangeDate).toLocaleString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL', {
               day: '2-digit',
               month: '2-digit',
               year: 'numeric',
               hour: '2-digit',
               minute: '2-digit',
             })
           : '—'}
       </span>
       <input
         type="datetime-local"
         value={
           settings.infusionSetChangeDate
             ? new Date(settings.infusionSetChangeDate - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
             : ""
         }
         onChange={(e) => {
           const d = new Date(e.target.value).getTime();
           if (!isNaN(d)) setSettings({ ...settings, infusionSetChangeDate: d });
         }}
         onClick={(e) => {
           try {
             (e.currentTarget as HTMLInputElement).showPicker?.();
           } catch {}
         }}
         aria-label={t('auto.data_zalozenia_wklucia', { defaultValue: 'Data założenia wkłucia' })}
         className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
       />
     </label>
   </div>

   <button
   type="button"
   onClick={() => {
   Haptics.light();
   setIsSiteRotationModalOpen(true);
   }}
   className="w-full h-12 bg-slate-100 dark:bg-slate-800/90 px-2.5 pr-3 rounded-full hover:ring-2 ring-accent-500/30 transition-all flex items-center justify-between gap-2.5 cursor-pointer active:scale-[0.99]"
   >
   <div className="flex items-center gap-2.5 min-w-0">
   <div className="w-8 h-8 rounded-full bg-accent-500/15 text-accent-600 dark:text-accent-400 flex items-center justify-center shrink-0">
   <MapPin size={15} />
   </div>
   <span className="text-xs font-black text-slate-800 dark:text-white truncate">
   {insertionSite}
   </span>
   </div>
   <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 text-accent-600 dark:text-accent-400 text-[9px] font-black uppercase tracking-wider shadow-xs shrink-0">
   {t('auto.zmien', { defaultValue: 'Zmień' })}
   </span>
   </button>
   <SiteRotationModal
   isOpen={isSiteRotationModalOpen}
   onClose={() => setIsSiteRotationModalOpen(false)}
   settings={settings}
   setSettings={setSettings}
   logs={logs}
   user={user}
   onSelectSiteOnly={(siteName) => {
   setSettings({ ...settings, infusionSetSite: siteName });
   }}
   />
 </div>

 <div className="flex items-center gap-2">
 <button
 onClick={() => setConfirmReservoirModalOpen(true)}
 disabled={isProcessingReplacement}
 className="flex-1 h-12 bg-accent-600 hover:bg-accent-500 text-white rounded-full text-[11px] font-black uppercase tracking-wider active:scale-[0.98] transition-all shadow-md shadow-accent-600/20 flex items-center justify-center gap-2 cursor-pointer"
 >
 <Droplets size={15} />
 {t('auto.wymiana_teraz', { defaultValue: 'Wymiana teraz' })}
 </button>
 {confirmReservoirModalOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
 <div className="bg-white/95 dark:bg-slate-900/95 rounded-[2rem] p-6 max-w-sm w-full shadow-2xl border border-slate-200/70 dark:border-white/10 relative">
 <div className="w-16 h-16 bg-accent-500/10 text-accent-600 dark:text-accent-400 rounded-full flex items-center justify-center mx-auto mb-4">
 <Cylinder size={30} />
 </div>
 <h3 className="text-xl font-black text-center mb-2 dark:text-slate-100">
 {t('auto.wymiana_zbiorniczka_tytul', { defaultValue: 'Wymiana zbiorniczka i wkłucia' })}
 </h3>
 <p className="text-center text-slate-500 dark:text-slate-400 mb-6 text-sm font-medium">
 {t('auto.czy_wymieniasz_rowniez_zbiornicze', { defaultValue: 'Czy wymieniasz również zbiorniczek na insulinę?' })}
 </p>
 <div className="flex gap-3">
 <button onClick={() => handleInfusionReplacement(false)} disabled={isProcessingReplacement} className="flex-1 py-3.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer">
 {t('auto.nie', { defaultValue: 'Tylko wkłucie' })}
 </button>
 <button onClick={() => handleInfusionReplacement(true)} disabled={isProcessingReplacement} className="flex-1 py-3.5 rounded-full bg-accent-600 text-white font-bold shadow-sm hover:bg-accent-500 transition-colors cursor-pointer">
 {t('auto.tak', { defaultValue: 'Oba' })}
 </button>
 </div>
 </div>
 </div>
 )}
  <button
    onClick={async () => {
      let days = settings.infusionSetDurationDays;
      if (!days || days < 1) days = 3;
      if (days > 7) days = 7;
      const chosenDate = settings.infusionSetChangeDate || Date.now();
      const updates = {
        infusionSetChangeDate: chosenDate,
        infusionSetDurationDays: days,
        infusionSetSite: insertionSite,
        infusionSite: insertionSite
      };
      setSettings((prev) => ({ ...prev, ...updates }));
      try {
        notificationService.updateDeviceReminders({ ...settings, ...updates });
      } catch (e) {}
      localStorage.setItem("infusionSetChangeDate", String(chosenDate));
      localStorage.setItem("last_smart_reservoir_prompt", String(Date.now()));
      if (user) {
        await setDoc(
          doc(
            db,
            "users",
            getEffectiveUid(user),
            "settings",
            "profile",
          ),
          updates,
          { merge: true },
        );
        const sortedSiteLogs = logs
          .filter((l) => l.type === "site_change" && !l.notes?.toLowerCase().includes("zbiorniczk"))
          .sort((a, b) => b.timestamp - a.timestamp);
        const latestSiteLog = sortedSiteLogs[0];
        if (latestSiteLog && latestSiteLog.id) {
          const logsToUpdate = sortedSiteLogs.filter(l => l.timestamp === latestSiteLog.timestamp);
          for (const logToUpdate of logsToUpdate) {
            await updateDoc(
              doc(db, "users", getEffectiveUid(user), "logs", logToUpdate.id),
              {
                timestamp: chosenDate,
                site: insertionSite,
                notes: `Wymiana wkłucia - ${insertionSite}`
              }
            );
            await dbService.saveLog({
              ...logToUpdate,
              timestamp: chosenDate,
              site: insertionSite,
              notes: `Wymiana wkłucia - ${insertionSite}`
            });
            window.dispatchEvent(new CustomEvent("localLogUpdate", {
              detail: {
                id: logToUpdate.id,
                updates: {
                  timestamp: chosenDate,
                  site: insertionSite,
                  notes: `Wymiana wkłucia - ${insertionSite}`
                }
              }
            }));
          }
        } else {
          const siteLogPayload = {
            type: "site_change",
            value: 1,
            timestamp: chosenDate,
            createdAt: new Date().toISOString(),
            notes: i18n.t("auto.wymiana_wklucia_var0", { defaultValue: "Wymiana wkłucia - {{var0}}", var0: insertionSite }),
            site: insertionSite,
            source: "manual",
          };
          const docRef = await addDoc(
            collection(db, "users", getEffectiveUid(user), "logs"),
            siteLogPayload
          );
          const newLog = { ...siteLogPayload, id: docRef.id };
          await dbService.saveLog(newLog);
          window.dispatchEvent(new CustomEvent("localLogAdd", { detail: newLog }));
        }
      }
      toast.success(i18n.t("auto.zaktualizowano_date_dni_wkluci", { defaultValue: "Zaktualizowano datę/miejsce wkłucia!" }));
    }}
 className="w-12 h-12 shrink-0 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-full active:scale-90 transition-all flex items-center justify-center cursor-pointer"
 >
 <Save size={16} />
 </button>
 </div>
 </div>
    );
  })()}
  {(() => {
    const nowTs = Date.now();
    const resTotalMs = Math.max(1, settings.reservoirDurationDays || 3) * 24 * 60 * 60 * 1000;
    const resRemMs = settings.reservoirChangeDate ? settings.reservoirChangeDate + resTotalMs - nowTs : null;
    const resPct = resRemMs !== null ? Math.max(0, Math.min(100, (resRemMs / resTotalMs) * 100)) : 0;
    const resExpired = resRemMs !== null && resRemMs <= 0;
    const resLabel = resRemMs === null
      ? '—'
      : resExpired
      ? `-${Math.max(1, Math.floor(Math.abs(resRemMs) / 3600000))}h`
      : Math.floor(resRemMs / 86400000) > 0
      ? `${Math.floor(resRemMs / 86400000)}d ${Math.floor((resRemMs % 86400000) / 3600000)}h`
      : `${Math.floor(resRemMs / 3600000)}h`;
    return (
 <div
 className={cn(
 "group relative rounded-[2.25rem] p-5 sm:p-6 overflow-hidden flex flex-col justify-between gap-5 transition-all",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/30 dark:bg-white/[0.06] shadow-[0_12px_36px_rgba(0,0,0,0.12)] border border-white/50 dark:border-white/10"
 : "bg-white/95 dark:bg-slate-900/90 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.16)] dark:shadow-[0_16px_38px_-14px_rgba(0,0,0,0.65)]",
 )}
 >
 <div className="space-y-4">
   <div className="flex items-start justify-between gap-3">
     <div className="flex items-center gap-3 min-w-0">
       <div className={cn(
         "w-12 h-12 rounded-[1.25rem] flex items-center justify-center shrink-0",
         resExpired
           ? "bg-rose-500/15 text-rose-500"
           : resRemMs !== null && resPct < 20
           ? "bg-amber-500/15 text-amber-500"
           : "bg-accent-500/12 text-accent-600 dark:text-accent-400"
       )}>
         <Cylinder size={22} />
       </div>
       <div className="text-left min-w-0">
         <h4 className="text-sm font-black dark:text-white tracking-tight truncate">
           {t('auto.zbiorniczek_na_insuline', { defaultValue: 'Zbiorniczek na insulinę' })}
         </h4>
         <p className="text-[11px] font-semibold text-slate-400 truncate">
           {t('auto.pojemnik_z_insulina', { defaultValue: 'Pojemnik z insuliną' })}
         </p>
       </div>
     </div>
     <div className="text-right shrink-0">
       <div className={cn(
         "text-2xl font-black leading-none tabular-nums tracking-tight",
         resExpired
           ? "text-rose-500"
           : resRemMs !== null && resPct < 20
           ? "text-amber-500"
           : "text-slate-900 dark:text-white"
       )}>
         {resLabel}
       </div>
       <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
         {resExpired ? t('auto.po_terminie', { defaultValue: 'po terminie' }) : t('auto.pozostalo', { defaultValue: 'pozostało' })}
       </span>
     </div>
   </div>
   <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden p-0.5">
     <div
       className={cn(
         "h-full rounded-full transition-all duration-500",
         resExpired ? "bg-rose-500" : resPct < 20 ? "bg-amber-500" : "bg-accent-500"
       )}
       style={{ width: `${resExpired ? 100 : Math.max(4, resPct)}%` }}
     />
   </div>
 </div>
 <div className="flex flex-wrap items-center gap-2">
   <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-800/90 shrink-0">
     <button
       type="button"
       onClick={() => {
         Haptics.selection();
         setSettings({ ...settings, reservoirDurationDays: Math.max(1, (settings.reservoirDurationDays || 3) - 1) });
       }}
       className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-black text-sm shadow-xs active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
     >
       −
     </button>
     <span className="px-2 text-xs font-black tabular-nums dark:text-white whitespace-nowrap">
       {settings.reservoirDurationDays || 3} d
     </span>
     <button
       type="button"
       onClick={() => {
         Haptics.selection();
         setSettings({ ...settings, reservoirDurationDays: Math.min(7, (settings.reservoirDurationDays || 3) + 1) });
       }}
       className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-black text-sm shadow-xs active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
     >
       +
     </button>
   </div>
   <label
     className="relative flex-1 min-w-[170px] h-10 bg-slate-100 dark:bg-slate-800/90 px-3.5 rounded-full flex items-center gap-2 cursor-pointer overflow-hidden focus-within:ring-2 ring-accent-500/30 transition-all"
   >
     <Calendar size={13} className="text-accent-500 shrink-0" />
     <span className="font-bold text-xs text-slate-800 dark:text-white truncate tabular-nums">
       {settings.reservoirChangeDate
         ? new Date(settings.reservoirChangeDate).toLocaleString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL', {
             day: '2-digit',
             month: '2-digit',
             year: 'numeric',
             hour: '2-digit',
             minute: '2-digit',
           })
         : '—'}
     </span>
     <input
       type="datetime-local"
       value={
         settings.reservoirChangeDate
           ? new Date(settings.reservoirChangeDate - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
           : ""
       }
       onChange={(e) => {
         const d = new Date(e.target.value).getTime();
         if (!isNaN(d)) setSettings({ ...settings, reservoirChangeDate: d });
       }}
       onClick={(e) => {
         try {
           (e.currentTarget as HTMLInputElement).showPicker?.();
         } catch {}
       }}
       aria-label={t('auto.data_wymiany_zbiorniczka', { defaultValue: 'Data wymiany zbiorniczka' })}
       className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
     />
   </label>
 </div>
 <div className="flex items-center gap-2">
 <button
 onClick={async () => {
 const now = Date.now();
 const currentInv = settings.inventory || [];
 // @ts-ignore
 const setIndex = currentInv.findIndex(i => i.category === "reservoirs" && i.quantity > 0);
 let updatedInv = currentInv;
 if (setIndex !== -1) {
 updatedInv = [...currentInv];
 updatedInv[setIndex] = { ...updatedInv[setIndex], quantity: Math.max(0, updatedInv[setIndex].quantity - 1) };
 }
 const updates = { reservoirChangeDate: now, inventory: updatedInv };
 setSettings((prev) => ({ ...prev, ...updates }));
 if (user) {
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 updates,
 { merge: true },
 );
 await addDoc(
 collection(
 db,
 "users",
 getEffectiveUid(user),
 "logs",
 ),
 {
 type: "site_change", // We reuse site_change, but perhaps add notes
 value: 1,
 timestamp: now,
 createdAt: serverTimestamp(),
 notes: i18n.t('auto.wymiana_zbiorniczka', { defaultValue: "Wymiana zbiorniczka" }),
 source: "system",
 },
 );
 }
 toast.success(
 i18n.t('auto.zapisano_wymiane_zbiorniczka', { defaultValue: "Zapisano wymianę zbiorniczka!" })
 );
 }}
 className="flex-1 h-12 bg-accent-600 hover:bg-accent-500 text-white rounded-full text-[11px] font-black uppercase tracking-wider active:scale-[0.98] transition-all shadow-md shadow-accent-600/20 flex items-center justify-center gap-2 cursor-pointer"
 >
 <Cylinder size={15} />
 {t('auto.wymiana_teraz', { defaultValue: 'Wymiana teraz' })}
 </button>
 <button
 onClick={async () => {
 let days = settings.reservoirDurationDays;
 if (!days || days < 1) days = 3;
 if (days > 7) days = 7;
 const updates = {
 reservoirChangeDate: settings.reservoirChangeDate || Date.now(),
      reservoirDurationDays: days,
      reservoirCapacityUnits: settings.reservoirCapacityUnits || 300
    };
    setSettings((prev) => ({ ...prev, ...updates }));
    if (user) {
      await setDoc(
        doc(
          db,
          "users",
          getEffectiveUid(user),
          "settings",
          "profile",
        ),
        updates,
        { merge: true },
      );
      const latestResLog = logs
        .filter((l) => (l.type === "site_change" && l.notes?.toLowerCase().includes("zbiorniczk")) || (l.type as string) === "insulin_change")
        .sort((a, b) => b.timestamp - a.timestamp)[0];
      if (latestResLog && latestResLog.id) {
        await updateDoc(
          doc(db, "users", getEffectiveUid(user), "logs", latestResLog.id),
          { timestamp: updates.reservoirChangeDate }
        );
        await dbService.saveLog({ ...latestResLog, timestamp: updates.reservoirChangeDate });
        window.dispatchEvent(new CustomEvent("localLogUpdate", { detail: { id: latestResLog.id, updates: { timestamp: updates.reservoirChangeDate } } }));
      }
    }
    toast.success(i18n.t("auto.zaktualizowano_date_dni_zbiorniczka", { defaultValue: "Zaktualizowano datę/dni zbiorniczka!" }));
 }}
 className="w-12 h-12 shrink-0 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-full active:scale-90 transition-all flex items-center justify-center cursor-pointer"
 title={t('auto.aktualizuj_dane', { defaultValue: 'Aktualizuj dane' })}
 aria-label={t('auto.aktualizuj_dane', { defaultValue: 'Aktualizuj dane' })}
 >
 <Save size={16} />
 </button>
 </div>
 </div>
    );
  })()}
 </>
 )}
 </div>
 </div>
 <button
 onClick={saveSettings}
 disabled={settingsLoading}
 className="w-full bg-accent-600 text-white py-4 rounded-[2rem] font-black text-xs uppercase tracking-widest shadow-xl shadow-accent-600/20 active:scale-95 transition-all mt-4"
 >
 
 {t('auto.zapisz_wszystkie_ustawienia_osprzęt', { defaultValue: i18n.t('auto.zapisz_wszystkie_ustawien', { defaultValue: "Zapisz Wszystkie Ustawienia Osprzętu" }) })}
 </button>
         </motion.div>
         )}
         </AnimatePresence>
 </div>
 )}
 {activeCategory === "food" && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className="space-y-4 pb-20"
 >
 {/* Nowość: Auto GI Toggle */}
 <div className="bg-white/95 dark:bg-slate-900/85 rounded-[2.5rem] p-6 border border-slate-200/70 dark:border-white/10 shadow-sm">
 <div className="flex items-center justify-between gap-4">
 <div className="flex items-center gap-3">
 <div className="p-3 bg-amber-500 text-white rounded-2xl shadow-lg shadow-amber-500/20">
 <Sparkles size={20} />
 </div>
 <div className="text-left">
 <h3 className="text-sm font-black dark:text-white uppercase tracking-tight">
 
 {t('auto.auto_magia_ig_łg_makro_duplikaty', { defaultValue: i18n.t('auto.auto_magia_ig_lg_makro_du', { defaultValue: "Auto-Magia: IG, ŁG, Makro & Duplikaty" }) })}
 </h3>
 <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">
 
 {t('auto.automatycznie_sprawdzaj_poprawiaj_w', { defaultValue: i18n.t('auto.automatycznie_sprawdzaj_p', { defaultValue: "Automatycznie sprawdzaj, poprawiaj wartości oraz usuwaj duplikaty produktów." }) })}
 </p>
 </div>
 </div>
 <button
 onClick={() => {
 const val = !settings.autoGIEnabled;
 setSettings({ ...settings, autoGIEnabled: val });
 Haptics.medium();
 if (val)
 toast.success(i18n.t('auto.automatyczne_pobieranie_ig_lg', { defaultValue: i18n.t('auto.automatyczne_pobieranie_i', { defaultValue: "Automatyczne pobieranie IG/ŁG włączone!" }) }));
 }}
 className={cn(
 "w-10 h-6 pl-1 flex-shrink-0 rounded-full flex items-center transition-all bg-slate-300 dark:bg-slate-700",
 settings.autoGIEnabled && "bg-amber-500 pl-5",
 )}
 >
 <div className="w-4 h-4 rounded-full bg-white shadow-sm" />
 </button>
 </div>
 </div>
 <div
 className={cn(
 "rounded-[2.5rem] p-6 border shadow-xl",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex items-center gap-3 mb-4">
 <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-2xl">
 <Utensils size={20} />
 </div>
 <div className="text-left">
 <h3 className="text-base font-black dark:text-white leading-tight">
 
 {t('auto.szybkie_posiłki', { defaultValue: i18n.t('auto.szybkie_posilki', { defaultValue: "Szybkie Posiłki" }) })}
 </h3>
 <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
 
 {t('auto.twoje_ulubione_skróty', { defaultValue: i18n.t('auto.twoje_ulubione_skroty', { defaultValue: "Twoje ulubione skróty" }) })}
 </p>
 </div>
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
 {shortcuts.map((s) => (
 <motion.div
 layout
 key={s.id}
 className={cn(
 "group flex items-center justify-between p-4 rounded-[1.8rem] border hover:shadow-lg transition-all",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset hover:bg-white/10 dark:hover:bg-white/10"
 : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700/50 hover:bg-white dark:hover:bg-slate-800",
 )}
 >
 <div className="flex items-center gap-3">
 <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 flex items-center justify-center text-2xl shadow-sm transition-transform group-hover:scale-110 glass-target">
 {s.icon}
 </div>
 <div className="text-left">
 <p className="text-xs font-black dark:text-white">
 {s.name}
 </p>
 <p className="text-[9px] font-bold text-amber-500 uppercase tracking-wider">
 {s.carbs || 0}{t('auto.g_węgli', { defaultValue: i18n.t('auto.g_wegli', { defaultValue: "g węgli •" }) })} {(s.carbs / 10).toFixed(1)} {t('auto.ww', { defaultValue: 'WW' })}
 </p>
 </div>
 </div>
 <div className="flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
 <button
 type="button"
 onClick={() =>
 setNewShortcut({
 id: s.id,
 name: s.name,
 icon: s.icon,
 type: s.type || "meal",
 carbs: s.carbs || 0,
 })
 }
 className="p-2.5 rounded-xl text-slate-400 hover:text-accent-500 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 active:scale-90 transition-all cursor-pointer"
 title={t('auto.prof_sc_edit', { defaultValue: "Edytuj skrót" })}
 >
 <Settings size={16} />
 </button>
 <button
 type="button"
 onClick={() => {
   Haptics.warning();
   setShortcutToDelete(s);
 }}
 className="p-2.5 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 active:scale-90 transition-all cursor-pointer"
 title={t('auto.prof_sc_delete', { defaultValue: "Usuń skrót" })}
 >
 <Trash2 size={16} />
 </button>
 </div>
 </motion.div>
 ))}
 <button
 onClick={() =>
 setNewShortcut({
 id: "",
 name: "",
 icon: "🥗",
 type: "meal",
 carbs: 0,
 })
 }
 className="flex items-center justify-center gap-3 p-4 rounded-[1.8rem] hover:border-accent-500 hover:bg-accent-500/5 text-slate-400 hover:text-accent-500 transition-all font-black text-[10px] uppercase tracking-widest"
 >
 <Plus size={18} /> {t('auto.dodaj_nowy_skrót', { defaultValue: i18n.t('auto.dodaj_nowy_skrot', { defaultValue: "Dodaj nowy skrót" }) })}
 </button>
 </div>
 {newShortcut && (
 <motion.div
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: "auto" }}
 className={cn(
 "p-6 rounded-[2rem] border space-y-4 shadow-inner",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700",
 )}
 >
 <div className="flex items-center justify-between mb-2">
 <h4 className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-widest px-2">
 {newShortcut.id ? i18n.t('auto.edycja_skrotu', { defaultValue: i18n.t('auto.edycja_skrotu', { defaultValue: "Edycja skrótu" }) }) : i18n.t('auto.nowy_skrot', { defaultValue: i18n.t('auto.nowy_skrot', { defaultValue: "Nowy skrót" }) })}
 </h4>
 {newShortcut.id && (
 <button
 onClick={() =>
 setNewShortcut({
 id: "",
 name: "",
 icon: "📌",
 type: "meal",
 carbs: 0,
 })
 }
 className="text-rose-500"
 >
 <X size={16} />
 </button>
 )}
 </div>
 <div className="flex flex-wrap gap-2 p-2 bg-white dark:bg-slate-900 rounded-2xl">
 {icons.map((icon) => (
 <button
 key={icon}
 onClick={() => setNewShortcut({ ...newShortcut, icon })}
 className={cn(
 "w-10 h-10 flex items-center justify-center rounded-2xl text-xl transition-all",
 newShortcut.icon === icon
 ? "bg-accent-500 shadow-lg scale-110"
 : "hover:bg-slate-100 dark:hover:bg-slate-800",
 )}
 >
 {icon}
 </button>
 ))}
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div className="space-y-1.5">
 <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-2">
 
 {t('auto.nazwa_posiłku', { defaultValue: i18n.t('auto.nazwa_posilku', { defaultValue: "Nazwa posiłku" }) })}
 </label>
 <input
 type="text"
 placeholder={t('auto.np_szybkie_śniadanie', { defaultValue: i18n.t('auto.np_szybkie_sniadanie', { defaultValue: "np. Szybkie Śniadanie" }) })}
 value={newShortcut.name}
 onChange={(e) =>
 setNewShortcut({ ...newShortcut, name: e.target.value })
 }
 className="w-full bg-slate-50 dark:bg-slate-800/80 p-4 rounded-[1.5rem] font-bold text-sm outline-none dark:text-white shadow-inner hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-slate-800"
 />
 </div>
 <div className="space-y-1.5">
 <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-2">
 
 {t('auto.węglowodany_g', { defaultValue: i18n.t('auto.weglowodany_g', { defaultValue: "Węglowodany (g)" }) })}
 </label>
 <div className="relative">
 <input
 type="number"
 placeholder="0"
 value={newShortcut.carbs || ""}
 onChange={(e) =>
 setNewShortcut({
 ...newShortcut,
 carbs: Number(e.target.value),
 })
 }
 className="w-full bg-slate-50 dark:bg-slate-800/80 p-4 pr-12 rounded-[1.5rem] font-bold text-sm outline-none dark:text-white shadow-inner hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-slate-800"
 />
 <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] font-black text-slate-400 uppercase">
 G
 </span>
 </div>
 </div>
 </div>
  <div className="flex gap-2 pt-2">
    {newShortcut.id && (
      <button
        type="button"
        onClick={() => {
          Haptics.warning();
          setShortcutToDelete(newShortcut);
        }}
        className="px-5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
        title={t('auto.prof_sc_delete_this', { defaultValue: "Usuń ten skrót" })}
      >
        <Trash2 size={16} />
        <span>{t('auto.prof_delete', { defaultValue: "Usuń" })}</span>
      </button>
    )}
    <button
      type="button"
      onClick={saveShortcut}
      className="flex-1 bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest active:scale-95 transition-all shadow-xl cursor-pointer"
    >
      {newShortcut.id ? t('auto.prof_save_changes', { defaultValue: "Zapisz zmiany" }) : i18n.t('auto.zatwierdz_i_dodaj', { defaultValue: i18n.t('auto.zatwierdz_i_dodaj', { defaultValue: "Zatwierdź i dodaj" }) })}
    </button>
  </div>
  </motion.div>
  )}
  </div>

  {/* Okno dialogowe aplikacji potwierdzające usunięcie skrótu */}
  {shortcutToDelete && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 shadow-2xl space-y-5 text-center"
      >
        <div className="w-16 h-16 mx-auto rounded-3xl bg-rose-500/10 text-rose-500 flex items-center justify-center text-3xl shadow-inner border border-rose-500/20">
          {shortcutToDelete.icon || <Trash2 size={28} />}
        </div>
        
        <div className="space-y-1.5">
          <h3 className="text-lg font-black text-slate-800 dark:text-white">
            {t('auto.prof_sc_del_title', { defaultValue: "Usunąć skrót?" })}
          </h3>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t('auto.prof_sc_del_confirm', { defaultValue: "Czy na pewno chcesz usunąć" })} <strong className="text-slate-800 dark:text-slate-200">"{shortcutToDelete.name}"</strong>?
          </p>
          <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
            {t('auto.prof_sc_del_irreversible', { defaultValue: "Tej operacji nie można cofnąć" })}
          </p>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setShortcutToDelete(null);
            }}
            className="flex-1 py-3.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-black text-[11px] uppercase tracking-wider text-slate-700 dark:text-slate-300 transition-all active:scale-95 cursor-pointer"
          >
            {t('auto.prof_cancel', { defaultValue: "Anuluj" })}
          </button>
          <button
            type="button"
            onClick={async () => {
              const id = shortcutToDelete.id;
              setShortcutToDelete(null);
              if (newShortcut?.id === id) {
                setNewShortcut(null);
              }
              await deleteShortcut(id);
            }}
            className="flex-1 py-3.5 px-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] uppercase tracking-wider shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Trash2 size={15} />
            <span>{t('auto.prof_delete', { defaultValue: "Usuń" })}</span>
          </button>
        </div>
      </motion.div>
    </div>
  )}
  </motion.div>
 )}
  {/* Okno dialogowe aplikacji potwierdzające wymianę sensora (Styl 2.1) */}
  {showSensorReplaceConfirm && (() => {
    const sensorStock = (settings.inventory || [])
      .filter((i: any) => i.category === 'sensors')
      .reduce((acc: number, i: any) => acc + Math.max(0, Number(i.quantity) || 0), 0);
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={() => setShowSensorReplaceConfirm(false)}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm bg-white/95 dark:bg-slate-900/95 rounded-[2rem] p-6 shadow-2xl border border-slate-200/70 dark:border-white/[0.08] space-y-5 text-center"
        >
          <div className="w-14 h-14 mx-auto rounded-full bg-accent-500/12 text-accent-600 dark:text-accent-400 flex items-center justify-center">
            <Signal size={26} />
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight">
              {t('auto.prof_sensor_confirm_title', { defaultValue: 'Potwierdzić wymianę sensora?' })}
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('auto.prof_sensor_confirm_desc', { defaultValue: 'Zapisze nową datę założenia sensora na teraz i odejmie 1 szt. z apteczki (jeśli jest na stanie).' })}
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-600 dark:text-slate-300 tabular-nums">
              <span>{t('auto.prof_sensor_confirm_stock', { count: sensorStock, defaultValue: `Stan w apteczce: ${sensorStock} szt.` })}</span>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                Haptics.light();
                setShowSensorReplaceConfirm(false);
              }}
              className="flex-1 py-3.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-black text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300 transition-all active:scale-95 cursor-pointer"
            >
              {t('auto.prof_cancel', { defaultValue: 'Anuluj' })}
            </button>
            <button
              type="button"
              onClick={async () => {
                setShowSensorReplaceConfirm(false);
                Haptics.success();
                const now = Date.now();
                const currentInv = settings.inventory || [];
                const setIndex = currentInv.findIndex((i: any) => i.category === "sensors" && i.quantity > 0);
                let updatedInv = currentInv;
                if (setIndex !== -1) {
                  updatedInv = [...currentInv];
                  updatedInv[setIndex] = { ...updatedInv[setIndex], quantity: Math.max(0, updatedInv[setIndex].quantity - 1) };
                }
                const updates = { sensorChangeDate: now, inventory: updatedInv };
                setSettings((prev: any) => ({ ...prev, ...updates }));
                if (user) {
                  await setDoc(
                    doc(
                      db,
                      "users",
                      getEffectiveUid(user),
                      "settings",
                      "profile",
                    ),
                    updates,
                    { merge: true },
                  );
                  const sensorLogPayload = {
                    type: "sensor_change",
                    value: 1,
                    timestamp: now,
                    createdAt: serverTimestamp(),
                    notes: "Wymiana sensora - " + insertionSite,
                    source: "system",
                  };
                  const docRef = await addDoc(
                    collection(
                      db,
                      "users",
                      getEffectiveUid(user),
                      "logs",
                    ),
                    sensorLogPayload
                  );
                  const newLog = { ...sensorLogPayload, id: docRef.id, createdAt: new Date().toISOString() };
                  await dbService.saveLog(newLog);
                  window.dispatchEvent(new CustomEvent('localLogAdd', { detail: newLog }));
                }
                toast.success(i18n.t('auto.zapisano_wymiane_sensora_na_te', { defaultValue: i18n.t('auto.zapisano_wymiane_sensora', { defaultValue: "Zapisano wymianę sensora na teraz!" }) }));
              }}
              className="flex-1 py-3.5 px-4 rounded-full bg-accent-500 hover:bg-accent-600 text-white font-black text-[11px] uppercase tracking-wider shadow-sm transition-all active:scale-95 cursor-pointer"
            >
              {t('auto.prof_sensor_confirm_btn', { defaultValue: 'Potwierdź wymianę' })}
            </button>
          </div>
        </motion.div>
      </div>
    );
  })()}
 {activeCategory === "meds" && <ProfileMedications user={user} settings={settings} setSettings={setSettings} />}
 {activeCategory === "simulator" && <React.Suspense fallback={null}><PumpSimulator settings={settings} /></React.Suspense>}
 {activeCategory === "tutorial" && (
 <TutorialView 
 setTab={() => setActiveCategory(null)} 
 onComplete={async (mode) => {
 const newVal = mode as 'diet_only' | 'insulin' | 'pump';
 setSettings((prev) => ({ ...prev, treatmentMode: newVal }));
 localStorage.setItem("treatmentMode", newVal);
 if (user) {
 queryClient.setQueryData(['userSettings', getEffectiveUid(user)], (old: any) => ({
   ...(old || {}),
   treatmentMode: newVal
 }));
 await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { treatmentMode: newVal }, { merge: true });
 queryClient.invalidateQueries({ queryKey: ['userSettings'] });
 }
 }}
 />
 )}
 {activeCategory === "training" && (
 <GlikoTraining
            isOpen={true}
            onClose={() => setActiveCategory(null)}
            isGlassmorphic={settings.glassmorphismEnabled}
            user={user}
            settings={settings}
            setSettings={setSettings}
            currentSugar={logs?.find(l => l.type === 'glucose')?.value || null}
 />
 )}
 {activeCategory === "api" && (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className="pb-20 space-y-4"
 >
 <SegmentedButton
   value={apiSubTab}
   onChange={(val) => setApiSubTab(val as "cloud" | "local" | "server")}
   options={[
     {
       value: "cloud",
       label: t('auto.polaczenia_chmura', { defaultValue: 'Chmura' }),
       icon: <Cloud size={14} />,
     },
     {
       value: "local",
       label: t('auto.polaczenia_lokalne', { defaultValue: 'Na telefonie' }),
       icon: <Smartphone size={14} />,
     },
     {
       value: "server",
       label: t('auto.polaczenia_serwer', { defaultValue: 'Serwer i AI' }),
       icon: <Network size={14} />,
     },
   ]}
 />

 <AnimatePresence mode="wait" initial={false}>
 {apiSubTab === "cloud" && (
 <motion.div
   key="api-cloud"
   initial={{ opacity: 0, y: 8 }}
   animate={{ opacity: 1, y: 0 }}
   exit={{ opacity: 0, y: -6 }}
   transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
   className="space-y-4"
 >
 <div
 className={cn(
 "rounded-[2.5rem] p-6 border shadow-xl space-y-4",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex items-center justify-between mb-1">
 <div className="flex items-center gap-3">
 <div className="p-2.5 bg-sky-500/10 text-sky-600 rounded-2xl">
 <Globe size={20} />
 </div>
 <div className="text-left">
 <h3 className="text-base font-black dark:text-white leading-tight">
 
 {t('auto.pobieranie_danych', { defaultValue: 'Pobieranie Danych' })}
 </h3>
 <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
 
 {t('auto.źródła_glikemii', { defaultValue: i18n.t('auto.zrodla_glikemii', { defaultValue: "Źródła glikemii" }) })}
 </p>
 </div>
 </div>
 <div
 onClick={() => {
 testConnection();
 toast(t('auto.testowanie_polaczenia_cloud', { defaultValue: 'Testowanie połączenia Cloud...' }), { icon: '☁️' });
 }}
 className={cn(
 "flex items-center gap-2 px-3 py-1.5 rounded-full text-[8px] font-black uppercase tracking-widest border cursor-pointer active:scale-95 transition-transform",
 isFirebaseConnected
 ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
 : "bg-rose-500/10 text-rose-500 border-rose-500/20 animate-pulse",
 )}
 title={t('auto.kliknij_by_przetestowac', { defaultValue: 'Kliknij, aby ponowić test połączenia' })}
 >
 <div
 className={cn(
 "w-1.5 h-1.5 rounded-full",
 isFirebaseConnected ? "bg-emerald-500" : "bg-rose-500",
 )}
 />
 
 {t('auto.cloud', { defaultValue: 'Cloud:' })} {isFirebaseConnected ? i18n.t('auto.polaczony', { defaultValue: i18n.t('auto.polaczony', { defaultValue: "Połączony" }) }) : i18n.t('auto.brak_polaczenia', { defaultValue: i18n.t('auto.brak_polaczenia', { defaultValue: "Brak połączenia" }) })}
 </div>
 </div>
 <div className="bg-sky-50 dark:bg-sky-900/10 p-6 rounded-[2rem] border border-sky-100 dark:border-sky-800/50 space-y-3">
 <div className="flex items-center gap-3">
 <Smartphone className="text-sky-500" size={20} />
 <span className="text-xs font-black dark:text-white uppercase tracking-tight">
 
 {t('auto.dexcom_i_libre_link', { defaultValue: 'Dexcom i Libre Link' })}
 </span>
 </div>
 <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
 
 {t('auto.glikocontrol_obsługuje_te_sensory_p', { defaultValue: i18n.t('auto.glikocontrol_obsluguje_te', { defaultValue: "GlikoControl obsługuje te sensory poprzez darmowy mostek" }) })}{" "}
 <b>{t('auto.nightscout', { defaultValue: 'Nightscout' })}</b> {t('auto.np_nightscoutpro_t1pal_po', { defaultValue: "(np. NightscoutPro / T1Pal). Podłącz swoje konto CGM do Nightscouta, a my pobierzemy dane automatycznie co 5 minut." })}
 </p>
 </div>
 <div className="space-y-4">
 <div className="space-y-2">
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2">
 
 {t('auto.adres_serwera_np_nightscout_xdrip', { defaultValue: 'Adres serwera (np. Nightscout / xDrip)' })}
 </label>
 <div className="relative group">
 <Globe
 size={18}
 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-hover:text-accent-500 transition-colors"
 />
 <input
 type="text"
 placeholder={t('auto.https_tvoja_strona_herokuapp_com', { defaultValue: 'https://tvoja-strona.herokuapp.com' })}
 value={nsUrl}
 onChange={(e) => setNsUrl(e.target.value)}
 onBlur={saveNsUrl}
 className="w-full bg-slate-50 dark:bg-slate-800 py-4 pl-12 pr-4 rounded-2xl font-bold text-sm outline-none dark:text-white transition-all focus:ring-4 ring-accent-500/10"
 />
 </div>
 </div>
 <div className="space-y-2">
 <label className="text-[8px] font-black uppercase text-slate-400 tracking-widest ml-2">
 
 {t('auto.api_secret_opcjonalnie', { defaultValue: 'API Secret (opcjonalnie)' })}
 </label>
 <div className="relative group">
 <LucideLock
 size={18}
 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-hover:text-accent-500 transition-colors"
 />
 <input
 type="password"
 placeholder={t('auto.wpisz_klucz_zabezpieczający', { defaultValue: i18n.t('auto.wpisz_klucz_zabezpieczaja', { defaultValue: "Wpisz klucz zabezpieczający" }) })}
 value={nsSecret}
 onChange={(e) => setNsSecret(e.target.value)}
 onBlur={saveNsUrl}
 className="w-full bg-slate-50 dark:bg-slate-800 py-4 pl-12 pr-4 rounded-2xl font-bold text-sm outline-none dark:text-white transition-all focus:ring-4 ring-accent-500/10"
 />
 </div>
 </div>
 <div
 className={cn(
 "p-4 rounded-2xl border",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700",
 )}
 >
 <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
 <Activity size={12} /> {t('auto.status_synchronizacji', { defaultValue: 'Status synchronizacji' })}
 </p>
 <div className="flex items-center justify-between">
 {saveStatus ? (
 <span className="text-[10px] font-black text-emerald-500 uppercase flex items-center gap-2">
 <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
 {saveStatus}
 </span>
 ) : (
 <span className="text-[10px] font-black text-slate-400 uppercase">
 
 {t('auto.czekam_na_zmiany', { defaultValue: 'Czekam na zmiany...' })}
 </span>
 )}
 <button
 onClick={async () => {
 if (!nsUrl) return;
 setNsSyncLoading(true);
 await saveNsUrl();
 const handleResult = (e: any) => {
 window.removeEventListener("nightscout-sync-result", handleResult);
 setNsSyncLoading(false);
 if (e.detail.success) {
 toast.success(t('auto.polaczono_z_nightscout', { defaultValue: 'Połączono z Nightscout pomyślnie!' }));
 } else {
 toast.error(t('auto.blad_polaczenia_z_nightscout', { defaultValue: 'Błąd: Upewnij się, że adres URL jest poprawny.' }));
 }
 };
 window.addEventListener("nightscout-sync-result", handleResult);
 window.dispatchEvent(new CustomEvent("force-nightscout-sync", { detail: { url: nsUrl, secret: nsSecret } }));
 
 // Fallback: Timeout 45s in case worker hangs
 setTimeout(() => {
 window.removeEventListener("nightscout-sync-result", handleResult);
 setNsSyncLoading((prev) => {
 if (prev) {
   setTimeout(() => {
     toast.error(t('auto.timeout_nightscout', { defaultValue: 'Przekroczono czas oczekiwania na połączenie z Nightscout.' }));
   }, 0);
 }
 return false;
 });
 }, 45000);
 }}
 disabled={nsSyncLoading}
 className="flex items-center gap-2 text-[10px] font-black text-accent-500 uppercase tracking-widest hover:text-accent-600 active:scale-95 transition-all"
 >
 <RefreshCw
 size={12}
 className={cn(nsSyncLoading && "animate-spin")}
 />
 
 {t('auto.wymuś_teraz', { defaultValue: i18n.t('auto.wymus_teraz', { defaultValue: "Wymuś teraz" }) })}
 </button>
 </div>
 </div>
 
 {/* Sekcja Diagnostyki Widgetów (Tylko na Androidzie) */}
 {Capacitor.isNativePlatform() && (
 <div
 className={cn(
 "p-4 rounded-2xl border space-y-3",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700",
 )}
 >
 <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
 <Signal size={12} /> {t('auto.diagnostyka_widżetów', { defaultValue: i18n.t('auto.diagnostyka_widzetow', { defaultValue: "Diagnostyka Widżetów" }) })}
 </p>
 
 {widgetDebug ? (
 <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
 <div className="flex justify-between">
 <span>{t('auto.status_widgetu', { defaultValue: 'Status widgetu:' })}</span>
 <span className={cn(
 "font-black uppercase",
 widgetDebug.lastSyncStatus === "SUCCESS" ? "text-emerald-500" :
 widgetDebug.lastSyncStatus === "NO_URL" ? "text-amber-500" : "text-rose-500"
 )}>
 {widgetDebug.lastSyncStatus === "SUCCESS" ? i18n.t('auto.polaczono', { defaultValue: i18n.t('auto.polaczono', { defaultValue: "Połączono" }) }) :
 widgetDebug.lastSyncStatus === "NO_URL" ? "Brak adresu" : i18n.t('auto.blad_polaczenia', { defaultValue: i18n.t('auto.blad_polaczenia', { defaultValue: "Błąd połączenia" }) })}
 </span>
 </div>
 <div className="flex justify-between">
 <span>{t('auto.ostatnia_próba', { defaultValue: i18n.t('auto.ostatnia_proba', { defaultValue: "Ostatnia próba:" }) })}</span>
 <span className="font-bold">{widgetDebug.lastSyncTime}</span>
 </div>
 {widgetDebug.lastUrlUsed && (
 <div className="text-[10px] text-slate-400 break-all select-all text-left">
 
 {t('auto.url', { defaultValue: 'URL:' })} {widgetDebug.lastUrlUsed}
 </div>
 )}
 {widgetDebug.lastSyncCode !== 0 && (
 <div className="flex justify-between">
 <span>{t('auto.kod_http', { defaultValue: 'Kod HTTP:' })}</span>
 <span className="font-bold">{widgetDebug.lastSyncCode}</span>
 </div>
 )}
 {widgetDebug.lastSyncError && (
 <div className="p-2 mt-1 rounded bg-rose-500/10 border border-rose-500/20 text-rose-500 text-[10px] leading-relaxed break-all text-left">
 
 {t('auto.błąd', { defaultValue: i18n.t('auto.blad', { defaultValue: "Błąd:" }) })} {widgetDebug.lastSyncError}
 </div>
 )}
 </div>
 ) : (
 <p className="text-[10px] text-slate-400 text-left">{t('auto.brak_danych_diagnostycznych_wykonaj', { defaultValue: i18n.t('auto.brak_danych_diagnostyczny', { defaultValue: "Brak danych diagnostycznych. Wykonaj test połączenia." }) })}</p>
 )}
 <div className="flex justify-end pt-1">
 <button
 onClick={async () => {
 setNsSyncLoading(true);
 await saveNsUrl(); // Zapisuje i wywołuje natychmiastową synchronizację widgetu przez wtyczkę
 setTimeout(async () => {
 await fetchWidgetDebug();
 setNsSyncLoading(false);
 toast.success(i18n.t('auto.zakonczono_test_widgetow', { defaultValue: i18n.t('auto.zakonczono_test_widgetow', { defaultValue: "Zakończono test widgetów" }) }), { icon: "⚙️" });
 }, 2500);
 }}
 disabled={nsSyncLoading}
 className="flex items-center gap-2 text-[10px] font-black text-accent-500 uppercase tracking-widest hover:text-accent-600 active:scale-95 transition-all"
 >
 <RefreshCw
 size={12}
 className={cn(nsSyncLoading && "animate-spin")}
 />
 
 {t('auto.testuj_połączenie', { defaultValue: i18n.t('auto.testuj_polaczenie', { defaultValue: "Testuj połączenie" }) })}
 </button>
 </div>
 </div>
 )}
 </div>
 </div>
 </motion.div>
 )}

 {apiSubTab === "local" && (
 <motion.div
   key="api-local"
   initial={{ opacity: 0, y: 8 }}
   animate={{ opacity: 1, y: 0 }}
   exit={{ opacity: 0, y: -6 }}
   transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
   className="space-y-4"
 >
   <ApiIntegration mode="local" />
 </motion.div>
 )}

 {apiSubTab === "server" && (
 <motion.div
   key="api-server"
   initial={{ opacity: 0, y: 8 }}
   animate={{ opacity: 1, y: 0 }}
   exit={{ opacity: 0, y: -6 }}
   transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
   className="space-y-4"
 >
 <ApiIntegration mode="server" />
 {/* Health Connect Integration Card */}
 {Capacitor.isNativePlatform() && (
 <div
 className={cn(
 "rounded-[2.5rem] p-6 border shadow-xl space-y-4",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="bg-emerald-500/10 p-3 rounded-2xl text-emerald-500">
 <Activity size={24} />
 </div>
 <div>
 <h3 className="font-black text-sm uppercase tracking-wider dark:text-white leading-none">
 
 {t('auto.google_health_connect', { defaultValue: 'Google Health Connect' })}
 </h3>
 <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
 
 {t('auto.systemowa_baza_zdrowia', { defaultValue: 'Systemowa Baza Zdrowia' })}
 </p>
 </div>
 </div>
 <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed text-left">
 
 {t('auto.synchronizuj_dane_o_aktywności_krok', { defaultValue: i18n.t('auto.synchronizuj_dane_o_aktyw', { defaultValue: "Synchronizuj dane o aktywności (kroki) oraz wpisy glikemii bezpośrednio z systemową bazą danych Health Connect na swoim telefonie." }) })}
 </p>
 <div className="space-y-4 pt-2">
 {/* Toggle Kroki */}
 <div className="flex items-center justify-between">
 <div className="text-left">
 <p className="text-[10px] font-black uppercase dark:text-white">{t('auto.odczyt_kroków_aktywność', { defaultValue: i18n.t('auto.odczyt_krokow_aktywnosc', { defaultValue: "Odczyt kroków (Aktywność)" }) })}</p>
 <p className="text-[9px] text-slate-400">{t('auto.pobiera_liczbę_kroków_z_ostatnich_2', { defaultValue: i18n.t('auto.pobiera_liczbe_krokow_z_o', { defaultValue: "Pobiera liczbę kroków z ostatnich 24h" }) })}</p>
 </div>
 <button
 onClick={async () => {
 const isSyncSteps = !settings.healthConnectSyncSteps;
 const updated = { ...settings, healthConnectSyncSteps: isSyncSteps };
 setSettings(updated);
 await setDoc(
 doc(db, "users", getEffectiveUid(user), "settings", "profile"),
 { healthConnectSyncSteps: isSyncSteps },
 { merge: true }
 );
 }}
 className={cn(
 "w-12 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none",
 settings.healthConnectSyncSteps ? "bg-indigo-500" : "bg-slate-300 dark:bg-slate-700"
 )}
 >
 <div
 className={cn(
 "bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200",
 settings.healthConnectSyncSteps ? "translate-x-6" : "translate-x-0"
 )}
 />
 </button>
 </div>
 {/* Toggle Glikemia */}
 <div className="flex items-center justify-between">
 <div className="text-left">
 <p className="text-[10px] font-black uppercase dark:text-white">{t('auto.zapis_glikemii', { defaultValue: 'Zapis glikemii' })}</p>
 <p className="text-[9px] text-slate-400">{t('auto.zapisuje_nowe_odczyty_cukru_w_healt', { defaultValue: 'Zapisuje nowe odczyty cukru w Health Connect' })}</p>
 </div>
 <button
 onClick={async () => {
 const isSyncGlucose = settings.healthConnectSyncGlucose !== false ? false : true;
 const updated = { ...settings, healthConnectSyncGlucose: isSyncGlucose };
 setSettings(updated);
 await setDoc(
 doc(db, "users", getEffectiveUid(user), "settings", "profile"),
 { healthConnectSyncGlucose: isSyncGlucose },
 { merge: true }
 );
 }}
              className={cn(
                "w-12 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none",
                settings.healthConnectSyncGlucose !== false ? "bg-indigo-500" : "bg-slate-300 dark:bg-slate-700"
              )}
            >
              <div
                className={cn(
                  "bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200",
                  settings.healthConnectSyncGlucose !== false ? "translate-x-6" : "translate-x-0"
                )}
              />
 </button>
 </div>
 </div>
 <button
 onClick={async () => {
 if (!healthService.isAvailable()) {
 toast.error(i18n.t('auto.usluga_health_connect_nie_jest', { defaultValue: i18n.t('auto.usluga_health_connect_nie', { defaultValue: "Usługa Health Connect nie jest obsługiwana na tym urządzeniu lub wtyczka nie została załadowana." }) }));
 return;
 }
 try {
 const granted = await healthService.requestAuthorization();
 if (granted) {
 toast.success(i18n.t('auto.polaczono_pomyslnie_z_health_c', { defaultValue: i18n.t('auto.polaczono_pomyslnie_z_hea', { defaultValue: "Połączono pomyślnie z Health Connect!" }) }));
 } else {
 toast.error(i18n.t('auto.brak_uprawnien_upewnij_sie_ze', { defaultValue: i18n.t('auto.brak_uprawnien_upewnij_si', { defaultValue: "Brak uprawnień. Upewnij się, że zezwoliłeś na dostęp do danych." }) }));
 }
 } catch (e: any) {
 toast.error(i18n.t('auto.blad_polaczenia', { defaultValue: i18n.t('auto.blad_polaczenia', { defaultValue: "Błąd połączenia:" }) }) + e.message);
 }
 }}
 className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-md transition-colors"
 >
 
 {t('auto.połącz_i_nadaj_uprawnienia', { defaultValue: i18n.t('auto.polacz_i_nadaj_uprawnieni', { defaultValue: "Połącz i nadaj uprawnienia" }) })}
 </button>
 </div>
 )}
 <CgmImport
 
 onComplete={() =>
 window.dispatchEvent(new CustomEvent("force-nightscout-sync", { detail: { url: nsUrl, secret: nsSecret } }))
 }
 />
 <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
 <div className="flex items-center gap-3">
 <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-2xl">
 <Zap size={20} />
 </div>
 <div className="text-left">
 <h4 className="text-sm font-black dark:text-white uppercase tracking-tight">
 
 {t('auto.własny_klucz_gemini_ai', { defaultValue: i18n.t('auto.wlasny_klucz_gemini_ai', { defaultValue: "Własny Klucz Gemini AI" }) })}
 </h4>
 <div className="flex items-center gap-2 mt-0.5">
 <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none">
 
 {t('auto.prywatny_mózg_analityczny', { defaultValue: i18n.t('auto.prywatny_mozg_analityczny', { defaultValue: "Prywatny mózg analityczny" }) })}
 </p>
 <div className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
 <p
 className={cn(
 "text-[9px] font-black uppercase tracking-widest leading-none",
 aiStatus.color,
 )}
 >
 
 {t('auto.status', { defaultValue: 'Status:' })} {aiStatus.label}
 </p>
 </div>
 </div>
 </div>
 <div
 className={cn(
 "p-5 rounded-[1.5rem] border",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/80 border-slate-100 dark:border-slate-700/50",
 )}
 >
 <p className="text-[10px] text-slate-500 dark:text-slate-400 mb-3 leading-relaxed font-medium">
 
 {i18n.language.startsWith('pl') ? (
 <>
 Aby uniknąć limitów serwerowych, możesz dodać swój darmowy klucz z{" "}
 <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-accent-500 font-black hover:underline underline-offset-2 transition-all">Google AI Studio</a>.
 Klucz zostanie zapisany <b>wyłącznie lokalnie</b> w Twojej przeglądarce.
 </>
 ) : (
 <>
 To avoid server limits, you can add your free key from{" "}
 <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-accent-500 font-black hover:underline underline-offset-2 transition-all">Google AI Studio</a>.
 The key will be saved <b>locally only</b> in your browser.
 </>
 )}
 </p>
 <div className="flex items-start gap-2 mb-4 p-3 rounded-2xl bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400">
 <AlertTriangle size={14} className="mt-0.5 shrink-0" />
 <p className="text-[10px] font-bold leading-relaxed">
 {i18n.language.startsWith('pl') ? (
 <>
 Ze względów bezpieczeństwa dodawaj swój klucz API <b className="font-black">tylko na własnych, zaufanych urządzeniach</b>. Nie wprowadzaj go na urządzeniach publicznych.
 </>
 ) : (
 <>
 For security reasons, add your API key <b className="font-black">only on your own trusted devices</b>. Do not enter it on public devices.
 </>
 )}
 </p>
 </div>
 <div className="relative group">
 <ShieldCheck
 size={18}
 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-hover:text-emerald-500 transition-colors"
 />
 <input
 type="password"
 placeholder={t('auto.aizasy', { defaultValue: 'AIzaSy...' })}
 value={geminiApiKey}
 onChange={(e) => {
 const val = e.target.value;
 setGeminiApiKey(val);
 if (val) {
 SecureStoragePlugin.set({ key: "gemini_api_key", value: val.trim() }).catch(()=>{});
 } else {
 SecureStoragePlugin.remove({ key: "gemini_api_key" }).catch(()=>{});
 }
 }}
 onBlur={async () => {
 const val = geminiApiKey.trim();
 setGeminiApiKey(val);
 if (val) {
 try {
 await SecureStoragePlugin.set({ key: "gemini_api_key", value: val });
 setGeminiSaveStatus(i18n.t('auto.zapisano_pomyslnie', { defaultValue: i18n.t('auto.zapisano_pomyslnie', { defaultValue: "Zapisano pomyślnie ✓" }) }));
 } catch(e) {
 setGeminiSaveStatus(t('auto.prof_save_err', { defaultValue: "Błąd zapisu" }));
 }
 } else {
 try {
 await SecureStoragePlugin.remove({ key: "gemini_api_key" });
 } catch(e) {}
 setGeminiSaveStatus(i18n.t('auto.usunieto_klucz', { defaultValue: i18n.t('auto.usunieto_klucz', { defaultValue: "Usunięto klucz ✓" }) }));
 }
 setTimeout(() => setGeminiSaveStatus(""), 2000);
 }}
 className="w-full bg-white dark:bg-slate-900 py-4 pl-12 pr-4 rounded-2xl font-bold text-sm outline-none dark:text-white"
 />
 {geminiSaveStatus && (
 <div className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] font-black text-emerald-500 uppercase">
 {geminiSaveStatus}
 </div>
 )}
 </div>
 <div className="flex justify-end gap-2">
 <button
 onClick={testKey}
 disabled={isTestingKey}
 className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-2xl text-[9px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300 transition-all active:scale-95 disabled:opacity-50"
 >
 {isTestingKey ? (
 <RefreshCw size={12} className="animate-spin" />
 ) : (
 <Zap size={12} className="text-amber-500" />
 )}
 
 {t('auto.testuj_połączenie', { defaultValue: i18n.t('auto.testuj_polaczenie', { defaultValue: "Testuj Połączenie" }) })}
 </button>
 </div>
 {geminiTestDiag && (
   <div className="mt-2 p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-[10.5px] font-mono text-slate-700 dark:text-slate-300 break-words leading-relaxed">
     {geminiTestDiag}
   </div>
 )}
 <details className="mt-4 group bg-slate-50 dark:bg-slate-800/50 rounded-2xl overflow-hidden text-left shadow-sm">
 <summary className="p-4 cursor-pointer text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex justify-between items-center outline-none select-none list-none [&::-webkit-details-marker]:hidden">
 <span>{i18n.language.startsWith('pl') ? 'Jak uzyskać darmowy klucz API?' : 'How to get a free API key?'}</span>
 <ChevronRight size={16} className="transition-transform group-open:rotate-90 text-slate-400" />
 </summary>
 <div className="px-4 pb-4 text-[11px] text-slate-600 dark:text-slate-400 space-y-3 font-medium">
 {i18n.language.startsWith('pl') ? (
 <p>
 1. Wejdź na stronę <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer" className="text-indigo-500 font-bold hover:underline">Google AI Studio</a> i zaloguj się swoim kontem Google.<br />
 2. Kliknij niebieski przycisk &quot;Create API key&quot; i wybierz projekt.<br />
 3. Skopiuj wygenerowany ciąg znaków i wklej go w polu powyżej.
 </p>
 ) : (
 <p>
 1. Go to <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer" className="text-indigo-500 font-bold hover:underline">Google AI Studio</a> and log in with your Google account.<br />
 2. Click the blue &quot;Create API key&quot; button and select a project.<br />
 3. Copy the generated string and paste it in the field above.
 </p>
 )}
 </div>
 </details>
 </div>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </motion.div>
 )}
 {activeCategory === "diets" && (
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 animate={{ opacity: 1, x: 0 }}
 className="pb-20"
 >
 <Diets setTab={setTab} settings={settings} />
 </motion.div>
 )}
 {activeCategory === "stats" && (
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 animate={{ opacity: 1, x: 0 }}
 className="pb-20 space-y-4"
 >
 <StatisticsView settings={settings} />
 </motion.div>
 )}
 {activeCategory === "history" && (
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 animate={{ opacity: 1, x: 0 }}
 className="pb-20 space-y-4"
 >
 <HistoryView onBack={() => setActiveCategory(null)} settings={settings} />
 </motion.div>
 )}
 {activeCategory === "android" && (
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 animate={{ opacity: 1, x: 0 }}
 className="pb-20 space-y-4"
 >
 <div
 className={cn(
 "rounded-[2.5rem] p-6 border shadow-xl space-y-4",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex items-center gap-3 mb-4">
 <div className="p-2.5 bg-green-500/10 text-green-600 rounded-2xl">
 <Smartphone size={20} />
 </div>
 <div className="text-left flex-1">
 <div className="flex items-center gap-2">
 <h3 className="text-base font-black dark:text-white leading-tight">
 
 {t('auto.instalacja_android', { defaultValue: 'Instalacja Android' })}
 </h3>
 <span className="bg-indigo-500 text-white px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest shadow-sm">
 
 {t('auto.beta', { defaultValue: 'BETA' })}
 </span>
 </div>
 <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
 
 {t('auto.aplikacja_native_wersja', { defaultValue: 'Aplikacja Native • Wersja' })} {CURRENT_VERSION}
 </p>
 </div>
 </div>
 <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
 
 {t('auto.pobierz_najnowszą_wersję_oficjalnej', { defaultValue: i18n.t('auto.pobierz_najnowsza_wersje', { defaultValue: "Pobierz najnowszą wersję oficjalnej aplikacji na system Android (plik .apk), aby uzyskać najlepsze wrażenia, natywne powiadomienia i mniejsze zużycie baterii." }) })}
 </p>
  {/* Przycisk pobierania APK */}
  <button
    type="button"
    onClick={() => {
      Haptics.success();
      localStorage.setItem("dismissedApkVersion", apkVersion);
      triggerApkDownload(apkUrl, apkVersion);
      setApkDownloadStarted(true);
      toast.success(
        i18n.language?.startsWith('en')
          ? 'APK download started! In Chrome, accept "Download anyway".'
          : 'Pobieranie APK rozpoczęte! W Chrome kliknij „Pobierz mimo to”.',
        { duration: 5000 }
      );
    }}
    className="w-full flex items-center justify-center gap-2 bg-green-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-green-500/30 hover:bg-green-700 transition-colors active:scale-95 cursor-pointer mb-3"
  >
    <Download size={20} />
    {t('auto.pobierz_apk', { defaultValue: 'Pobierz APK' })} ({apkVersion})
  </button>

  <ApkDownloadProgressBar active={apkDownloadStarted} className="mb-3" />

  {/* Wskazówka o instalacji / 99% / Safe Browsing */}
  <div className="p-3.5 bg-amber-500/10 dark:bg-amber-500/15 rounded-2xl border border-amber-500/25 text-left space-y-2 mb-2">
    <p className="text-[11px] text-amber-800 dark:text-amber-300 font-bold leading-relaxed">
      💡 <b>{t('update.tip_title', { defaultValue: 'Wskazówka dla Androida (Chrome):' })}</b>
    </p>
    <ul className="list-disc pl-4 text-[10.5px] text-amber-900/90 dark:text-amber-300/90 font-medium leading-relaxed space-y-1">
      <li>
        {t('auto.prof_apk_tip_1', { defaultValue: 'Chrome wyświetli na dole ekranu lub w powiadomieniach: „Plik może być szkodliwy”. Kliknij „Pobierz mimo to” lub „Zachowaj” (bez tego Android nie zapisze pliku).' })}
      </li>
      <li>
        {t('auto.prof_apk_tip_2', { defaultValue: 'Jeśli pobieranie zatrzyma się na 99% lub brak pliku w Pobranych: ściągnij górną belkę powiadomień lub otwórz aplikację „Pliki” ➔ folder „Pobrane” i kliknij pobrany plik APK.' })}
      </li>
    </ul>
    <div className="pt-0.5">
      <a
        href="https://glikocontrol.pl/pobierz/"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
      >
        <ExternalLink size={13} />
        {t('auto.prof_apk_open_site', { defaultValue: 'Otwórz oficjalną stronę pobierania (glikocontrol.pl/pobierz)' })}
      </a>
    </div>
  </div>

 <div className="mt-4 p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-900/30">
 <h4 className="text-xs font-bold text-amber-800 dark:text-amber-500 mb-1">
 
 {t('auto.instrukcja_instalacji_android_pwa', { defaultValue: 'Instrukcja instalacji (Android PWA):' })}
 </h4>
 <ol className="list-decimal pl-4 text-[10px] space-y-1 text-amber-700 dark:text-amber-400/80 mb-3">
 <li>{t('auto.otwórz_tę_stronę_w_przeglądarce', { defaultValue: i18n.t('auto.otworz_te_strone_w_przegl', { defaultValue: "Otwórz tę stronę w przeglądarce" }) })} <b>{t('auto.chrome', { defaultValue: 'Chrome' })}</b>.</li>
 <li>{t('auto.rozwiń_menu_przeglądarki_trzy_kropk', { defaultValue: i18n.t('auto.rozwin_menu_przegladarki', { defaultValue: "Rozwiń menu przeglądarki (trzy kropki prawy górny róg)." }) })}</li>
 <li>{t('auto.wybierz_opcję', { defaultValue: i18n.t('auto.wybierz_opcje', { defaultValue: "Wybierz opcję" }) })} <b>{t('auto.dodaj_do_ekranu_głównego', { defaultValue: i18n.t('auto.dodaj_do_ekranu_glownego', { defaultValue: "Dodaj do ekranu głównego" }) })}</b> {t('auto.lub_zainstaluj_aplikację', { defaultValue: i18n.t('auto.lub_zainstaluj_aplikacje', { defaultValue: "(lub Zainstaluj aplikację)." }) })}</li>
 <li>{t('auto.potwierdź_instalację_aplikacja_pwa_', { defaultValue: i18n.t('auto.potwierdz_instalacje_apli', { defaultValue: "Potwierdź instalację. Aplikacja PWA ma pełne wsparcie offline." }) })}</li>
 </ol>
 <h4 className="text-xs font-bold text-amber-800 dark:text-amber-500 mb-1">
 
 {t('auto.instrukcja_instalacji_ios_pwa', { defaultValue: 'Instrukcja instalacji (iOS PWA):' })}
 </h4>
 <ol className="list-decimal pl-4 text-[10px] space-y-1 text-amber-700 dark:text-amber-400/80 mb-3">
 <li>{t('auto.otwórz_tę_stronę_w_przeglądarce', { defaultValue: i18n.t('auto.otworz_te_strone_w_przegl', { defaultValue: "Otwórz tę stronę w przeglądarce" }) })} <b>{t('auto.safari', { defaultValue: 'Safari' })}</b>.</li>
 <li>{t('auto.wybierz_przycisk_udostępniania_kwad', { defaultValue: i18n.t('auto.wybierz_przycisk_udostepn', { defaultValue: "Wybierz przycisk udostępniania (kwadrat ze strzałką) na dolnym pasku." }) })}</li>
 <li>{t('auto.przewiń_w_dół_i_wybierz_opcję', { defaultValue: i18n.t('auto.przewin_w_dol_i_wybierz_o', { defaultValue: "Przewiń w dół i wybierz opcję" }) })} <b>{t('auto.do_ekranu_początkowego', { defaultValue: i18n.t('auto.do_ekranu_poczatkowego', { defaultValue: "Do ekranu początkowego" }) })}</b>.</li>
 <li>{t('auto.potwierdź_dodanie', { defaultValue: i18n.t('auto.potwierdz_dodanie', { defaultValue: "Potwierdź dodanie." }) })}</li>
 </ol>
 <h4 className="text-xs font-bold text-amber-800 dark:text-amber-500 mb-1">
 
 {t('auto.instrukcja_instalacji_plik_apk', { defaultValue: 'Instrukcja instalacji (Plik .apk):' })}
 </h4>
 <ol className="list-decimal pl-4 text-[10px] space-y-1 text-amber-700 dark:text-amber-400/80">
 <li>{t('auto.pobierz_plik_klikając_przycisk_powy', { defaultValue: i18n.t('auto.pobierz_plik_klikajac_prz', { defaultValue: "Pobierz plik klikając przycisk powyżej." }) })}</li>
 <li>
 {t('auto.otwórz_pobrany_plik_apk_z_powiadomi', { defaultValue: i18n.t('auto.otworz_pobrany_plik_apk_z', { defaultValue: "Otwórz pobrany plik .apk z powiadomienia lub menedżera plików" }) })}
 </li>
 <li>
 
 {t('auto.jeśli_system_zapyta_zezwól_na_quot_', { defaultValue: i18n.t('auto.jesli_system_zapyta_zezwo', { defaultValue: "Jeśli system zapyta, zezwól na \"Instalację z nieznanych źródeł\"." }) })}
 </li>
 <li>
 {t('auto.gdy_pobieranie_stanie_na_99', { defaultValue: "Gdy pobieranie zatrzyma się na 99% lub okno instalatora nie wyskoczy automatycznie: ściągnij górną belkę powiadomień lub otwórz aplikację „Pliki” (folder „Pobrane”) i kliknij pobrany plik APK." })}
 </li>
 </ol>
 </div>
 
 {/* APK Version History */}
 <div
 className={cn(
 "rounded-[2.5rem] p-8 border shadow-sm opacity-60 hover:opacity-100 transition-opacity",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <h4 className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-6">
 <History size={14} /> {t('auto.aktualizacje_apk', { defaultValue: 'Aktualizacje APK' })}
 </h4>
 <div className="space-y-6">
 {APK_VERSIONS.slice(0, 3).map((v, i) => (
 <div
 key={v.version}
 className={cn(
 "relative pl-6 border-l-2",
 i === 0
 ? "border-accent-500"
 : "border-slate-200 dark:border-slate-800",
 )}
 >
 <div
 className={cn(
 "absolute -left-[9px] top-0 w-4 h-4 rounded-full border-4 bg-white dark:bg-slate-900",
 i === 0
 ? "border-accent-500"
 : "border-slate-200 dark:border-slate-800",
 )}
 />
 <div className="flex items-center justify-between mb-1">
 <span className="text-xs font-black dark:text-white">
 v{v.version}
 </span>
 <span className="text-[9px] font-bold text-slate-400">
 {v.date}
 </span>
 </div>
 <p className="text-[10px] font-bold text-accent-500 mb-2 truncate">
 {t(v.title, { defaultValue: v.title })}
 </p>
 <ul className="space-y-2">
 {v.changes.map((change: any, idx) => {
 const text = typeof change === 'string' ? change : change.descriptionKey;
 return (
 <li
 key={idx}
 className="text-[9px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed"
 >
 • {t(text, { defaultValue: text })}
 </li>
 )})}
 </ul>
 </div>
 ))}
 </div>
 </div>
 </div>
 </motion.div>
 )}
 {activeCategory === "system" && <ProfileSystem user={user} settings={settings} setSettings={setSettings} />}
 </motion.div>
 )}
 </AnimatePresence>
 {showBarcodeScanner && (
 <BarcodeScannerModal
 onClose={() => setShowBarcodeScanner(false)}
 onScan={handleBarcodeScan}
 />
 )}

 <PixelAlertDialog
   isOpen={nukeConfirmStep > 0}
   onClose={() => setNukeConfirmStep(0)}
   onConfirm={() => {
     if (nukeConfirmStep === 1) {
       setNukeConfirmStep(2);
     } else {
       setNukeConfirmStep(0);
       void nukeAllData();
     }
   }}
   title={nukeConfirmStep === 1
     ? t('profile.nuke_step1_title', { defaultValue: 'Usunąć konto i dane?' })
     : t('profile.nuke_step2_title', { defaultValue: 'Ostateczne potwierdzenie' })}
   description={nukeConfirmStep === 1
     ? i18n.t('auto.czy_na_pewno_chcesz_usunac_kon', { defaultValue: i18n.t('auto.czy_na_pewno_chcesz_usuna', { defaultValue: "Czy na pewno chcesz usunąć konto i wszystkie swoje dane? Ta operacja jest nieodwracalna." }) })
     : i18n.t('auto.czy_jestes_w_100_pewny_to_spow', { defaultValue: i18n.t('auto.czy_jestes_w_100_pewny_to', { defaultValue: "Czy jesteś w 100% pewny? To spowoduje bezpowrotne usunięcie konta i wylogowanie z aplikacji." }) })}
   variant="danger"
   confirmLabel={nukeConfirmStep === 1
     ? t('common.continue', { defaultValue: 'Dalej' })
     : t('profile.nuke_confirm_btn', { defaultValue: 'Usuń trwale' })}
   cancelLabel={t('common.cancel', { defaultValue: 'Anuluj' })}
 />
 </motion.div>
 );
}
function SettingInput({
 label,
 value,
 onChange,
 step = "0.01",
 min = 0,
 max = 9999,
 disabled = false,
}: {
 label: string;
 value: number;
 onChange: (v: number) => void;
 step?: string;
 min?: number;
 max?: number;
 disabled?: boolean;
}) {
  const formatValue = (v: any) => {
    if (v === undefined || v === null || isNaN(Number(v))) return "";
    return Number.isInteger(Number(v))
      ? Number(v).toString()
      : Number(v).toFixed(2).replace(/\.00$/, "").replace(/(\.[0-9])0$/, "$1");
  };

  const [localValue, setLocalValue] = React.useState(formatValue(value));

  React.useEffect(() => {
    if (value !== undefined && value !== null && !isNaN(value) && parseFloat(localValue) !== value) {
      setLocalValue(formatValue(value));
    }
  }, [value]);

  const stepNum = parseFloat(step) || 1;

  const handleStep = (direction: 'up' | 'down') => {
    if (disabled) return;
    Haptics.tick();
    let current = parseFloat(localValue);
    if (isNaN(current)) current = 0;
    const nextVal = direction === 'up' ? current + stepNum : current - stepNum;
    const clamped = Math.min(max, Math.max(min, Math.round(nextVal * 100) / 100));
    const formatted = formatValue(clamped);
    setLocalValue(formatted);
    onChange(clamped);
  };

  return (
    <div className="space-y-1.5 flex flex-col items-center w-full">
      <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest">
        {label}
      </label>
      <div className="flex items-center w-full gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          disabled={disabled || (parseFloat(localValue) <= min)}
          onClick={() => handleStep('down')}
          className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 active:bg-slate-200 dark:active:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <Minus size={18} strokeWidth={2.5} />
        </motion.button>

        <input
          type="number"
          step={step}
          min={min}
          max={max}
          value={localValue}
          disabled={disabled}
          onChange={(e) => {
            setLocalValue(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (!isNaN(parsed)) {
              onChange(parsed);
            }
          }}
          onBlur={() => {
            let parsed = parseFloat(localValue);
            if (isNaN(parsed)) parsed = 0;
            if (parsed < min) parsed = min;
            if (parsed > max) parsed = max;
            const formatted = formatValue(parsed);
            setLocalValue(formatted);
            onChange(parseFloat(formatted));
          }}
          className={`flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 py-3.5 px-2 rounded-2xl font-black text-center text-lg outline-none border border-slate-100 dark:border-slate-700 focus:border-accent-500 transition-all dark:text-white ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
        />

        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          disabled={disabled || (parseFloat(localValue) >= max)}
          onClick={() => handleStep('up')}
          className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 active:bg-slate-200 dark:active:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <Plus size={18} strokeWidth={2.5} />
        </motion.button>
      </div>
    </div>
  );
}






