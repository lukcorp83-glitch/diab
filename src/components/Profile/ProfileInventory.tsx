import { useLogsStore } from "../../stores/useLogsStore";
import { geminiService } from "../../services/gemini";
import { Capacitor } from '@capacitor/core';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { Haptics } from "../../lib/haptics";
import { healthService } from "../../services/healthService";
import { toast } from "react-hot-toast";
import { PixelAlertDialog } from "../common/PixelAlertDialog";
import { getEffectiveUid, cn, isNativeApp } from "../../lib/utils";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, Reorder, AnimatePresence } from "motion/react";
import {
 Settings,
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
 FileText,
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
 FlaskConical,
 Syringe,
 Layers,
 Minus,
 Edit3,
 Download,
 Save,
 ArrowLeft,
 Share2,
 Network,
 Bot,
 MessageCircle,
 Camera,
 Pizza,
 FileJson,
 CalendarPlus,
} from "lucide-react";
import { db, auth, onConnectionChange } from "../../lib/firebase";
import { deleteUser } from "firebase/auth";

import {
 doc,
 getDoc,
 getDocs,
 setDoc,
 collection,
 onSnapshot,
 addDoc,
 deleteDoc,
 updateDoc,
 serverTimestamp,
} from "firebase/firestore";
import { notificationService } from "../../services/notificationService";
import { UserSettings, LogEntry, InventoryItem } from "../../types";
import { useQueryClient } from "@tanstack/react-query";
import {
 APP_VERSION,
 MEDICAL_DICTIONARY,
 extractGTIN,
 lookupMedicalDictionary,
} from "../../constants";
import { SKINS, PetSkin, ACCESSORIES, BACKGROUNDS, PetAccessory, PetBackground } from '../../data/petDatabase';
import { PWA_VERSIONS, APK_VERSIONS, CURRENT_VERSION } from "../../constants/versions";

import CgmImport from "../CgmImport";
import DevicePairing from "../DevicePairing";
import RemoteAlertSender from "../RemoteAlertSender";
import BarcodeScannerModal from "../BarcodeScannerModal";
import SettingsTransfer from "../SettingsTransfer";
import PixelSwitch from "../common/PixelSwitch";
import LocalSync from "../LocalSync";
import CloudPackageSync from "../CloudPackageSync";
import ApiIntegration from "../ApiIntegration";
import PumpSimulator from "../PumpSimulator";
import { Diets } from "../Diets";

import SiteRotationWidget from '../SiteRotationWidget';
import StatisticsView from "../StatisticsView";
import TutorialView from "../TutorialView";
import GlikoTraining from "../GlikoTraining";

import { ConnectedDevice } from "../../hooks/useGlikoServer";
import { useTranslation } from "react-i18next";
import i18n from '../../i18n';


export default function ProfileInventory({ user, settings, setSettings }: any) {
 const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [quickAddQty, setQuickAddQty] = useState<string>('10');
  const [customRestockId, setCustomRestockId] = useState<string | null>(null);
  const [customRestockAmount, setCustomRestockAmount] = useState<string>('10');

 const deleteMedication = async (id: string) => {
 if (!user) return;
 try {
 const updatedMeds = (settings.medications || []).filter((m: any) => m.id !== id);
 const cleanMeds = JSON.parse(JSON.stringify(updatedMeds));
   const newSettings = { ...settings, medications: cleanMeds };
 setSettings(newSettings);
 await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { medications: JSON.parse(JSON.stringify(updatedMeds)) }, { merge: true });
 toast.success(t('auto.inv_med_deleted', { defaultValue: "Lek usunięty" }));
 } catch (e) {
 toast.error(t('auto.inv_med_delete_err', { defaultValue: "Błąd usuwania leku" }));
 }
 };

 const deleteInventoryItem = async (id: string) => {
 if (!user) return;
 try {
 const updatedInv = (settings.inventory || []).filter((m: any) => m.id !== id);
 const newSettings = { ...settings, inventory: updatedInv };
 setSettings(newSettings);
 await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { inventory: updatedInv }, { merge: true });
 queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
 toast.success(t('auto.inv_stock_deleted', { defaultValue: "Zapas usunięty" }));
 } catch (e) {
 toast.error(t('auto.inv_stock_delete_err', { defaultValue: "Błąd usuwania zapasu" }));
 }
 };

 const [newMedication, setNewMedication] = useState<{
 id: string;
 name: string;
 dosage: string;
 reminders: string[];
 expiryDate: string;
 active: boolean;
 aiData?: any;
 } | null>(null);
const [isAnalyzingDrug, setIsAnalyzingDrug] = useState(false);
const [medLoading, setMedLoading] = useState(false);
  const [newInventoryItem, setNewInventoryItem] =
    useState<InventoryItem | null>(null);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ title: string; description: string; onConfirm: () => void | Promise<void> } | null>(null);

  const handleBarcodeScan = async (scannedBarcodeRaw: string) => {
    setShowBarcodeScanner(false);
    if (!user) return;
    
    const scannedBarcode = extractGTIN(scannedBarcodeRaw);

    // If the form is already open, just paste the barcode and try to fill known info, but preserve existing typed values!
    if (newInventoryItem) {
        const knownProduct = lookupMedicalDictionary(scannedBarcode);
        setNewInventoryItem(prev => {
            if (!prev) return prev;
            return {
                ...prev,
                barcode: scannedBarcode,
                name: prev.name || knownProduct?.name || "",
                category: prev.category === 'other' && knownProduct ? (knownProduct.category as any) : prev.category
            }
        });
        toast.success(i18n.t('auto.kod_zeskanowany', { defaultValue: "Kod zeskanowany i wprowadzony do formularza!" }));
        return;
    }

    const currentInv = settings.inventory || [];
    const existingItemIndex = currentInv.findIndex((i: any) => extractGTIN(i.barcode) === scannedBarcode);
    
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
        toast(i18n.t('auto.nieznany_kod_kreskowy_otwarto', { defaultValue: "🆕 Nieznany kod kreskowy! Otwarto okno dodawania. Wpisz nazwę sprzętu, a aplikacja zapamięta go na przyszłość." }), { duration: 4500 });
      }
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
 { customDrugDictionary: JSON.parse(JSON.stringify(updatedDict)) },
 { merge: true }
 );
 queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
 toast.success(i18n.t('auto.ai_analiza_zakonczona', { defaultValue: "AI: Analiza zakończona!" }), { id: toastId });
 } else {
 toast.error(i18n.t('auto.ai_nie_udalo_sie_przean', { defaultValue: "AI: Nie udało się przeanalizować." }), { id: toastId });
 }
 } catch (error) {
 toast.error(i18n.t('auto.ai_blad_komunikacji', { defaultValue: "AI: Błąd komunikacji." }), { id: toastId });
 } finally {
 setIsAnalyzingDrug(false);
 }
 }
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

 const cleanMeds = JSON.parse(JSON.stringify(updatedMeds));
   const newSettings = { ...settings, medications: cleanMeds };
 setSettings(newSettings);
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 { medications: JSON.parse(JSON.stringify(updatedMeds)) },
 { merge: true },
 );
 queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
 setNewMedication(null);
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_zapisu_leku', { defaultValue: i18n.t('auto.blad_zapisu_leku', { defaultValue: "Błąd zapisu leku" }) }));
 } finally {
 setMedLoading(false);
 }
 }
const persistInventoryUpdate = async (updatedInventory: InventoryItem[], extraSettings: Record<string, any> = {}) => {
  const cleanInventory = JSON.parse(JSON.stringify(updatedInventory));
  setSettings((prev) => ({
    ...prev,
    inventory: cleanInventory,
    ...extraSettings,
  }));
  if (!user) return;
  await setDoc(
    doc(
      db,
      "users",
      getEffectiveUid(user),
      "settings",
      "profile",
    ),
    {
      inventory: cleanInventory,
      ...extraSettings,
    },
    { merge: true },
  );
  queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
};

const quickAddCategoryStock = async (
  category: 'infusion_sets' | 'sensors' | 'reservoirs',
  delta: number,
  defaultName: string,
) => {
  if (!user) return;
  Haptics.success();
  try {
    const updatedInventory = [...(settings.inventory || [])];
    const existingIndex = updatedInventory.findIndex((m) =>
      category === 'infusion_sets'
        ? (m.category === 'infusion_sets' || (m.category as string) === 'cannulas')
        : m.category === category
    );

    if (existingIndex >= 0) {
      const nextQty = Math.max(0, Number(updatedInventory[existingIndex].quantity || 0) + delta);
      updatedInventory[existingIndex] = {
        ...updatedInventory[existingIndex],
        quantity: nextQty,
      };
      await persistInventoryUpdate(updatedInventory);
      toast.success(`+${delta} → ${updatedInventory[existingIndex].name}: ${nextQty} ${updatedInventory[existingIndex].unit || 'szt.'}`);
    } else {
      const newItem: InventoryItem = {
        id: Date.now().toString(),
        name: defaultName,
        quantity: delta,
        unit: 'szt.',
        lowStockThreshold: 2,
        category,
      };
      updatedInventory.push(newItem);
      await persistInventoryUpdate(updatedInventory);
      toast.success(`Dodano ${defaultName}: ${delta} szt.`);
    }
  } catch (e) {
    console.error(e);
    toast.error(i18n.t('auto.blad_zapisu_zapasow', { defaultValue: "Błąd zapisu zapasów" }));
  }
};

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
 const normalizedName = newInventoryItem.name.trim().toLowerCase();
 const matchIdx = updatedInventory.findIndex((m) => {
   const sameCat = m.category === newInventoryItem.category ||
     (m.category === 'cannulas' as any && newInventoryItem.category === 'infusion_sets');
   if (!sameCat) return false;
   if (m.name.trim().toLowerCase() === normalizedName) return true;
   const isCoreSupply = newInventoryItem.category === 'sensors' || newInventoryItem.category === 'infusion_sets' || newInventoryItem.category === 'reservoirs';
   return isCoreSupply && updatedInventory.filter((x) => x.category === newInventoryItem.category).length === 1;
 });

 if (matchIdx >= 0) {
   const mergedQty = Number(updatedInventory[matchIdx].quantity || 0) + Number(newInventoryItem.quantity || 0);
   updatedInventory[matchIdx] = {
     ...updatedInventory[matchIdx],
     quantity: mergedQty,
     ...(newInventoryItem.barcode ? { barcode: newInventoryItem.barcode } : {}),
     ...(newInventoryItem.expiryDate ? { expiryDate: newInventoryItem.expiryDate } : {}),
   };
   toast.success(t('auto.inv_merged_stock', { qty: newInventoryItem.quantity, total: mergedQty, unit: updatedInventory[matchIdx].unit || 'szt.', defaultValue: `Połączono ze stanem (+${newInventoryItem.quantity} → łącznie ${mergedQty} ${updatedInventory[matchIdx].unit || 'szt.'})` }));
 } else {
   updatedInventory.push({
     ...newInventoryItem,
     id: Date.now().toString(),
   });
   toast.success(i18n.t('auto.sprzet_dodany_do_zapasow', { defaultValue: i18n.t('auto.sprzet_dodany_do_zapasow', { defaultValue: "Sprzęt dodany do zapasów!" }) }));
 }
 }

    const resCapacity = newInventoryItem.category === 'reservoirs' && newInventoryItem.reservoirCapacity ? newInventoryItem.reservoirCapacity : settings?.reservoirCapacityUnits;
    await persistInventoryUpdate(updatedInventory, resCapacity ? { reservoirCapacityUnits: resCapacity } : {});
 setNewInventoryItem(null);
 } catch (e) {
 console.error(e);
 toast.error(i18n.t('auto.blad_zapisu_zapasow', { defaultValue: i18n.t('auto.blad_zapisu_zapasow', { defaultValue: "Błąd zapisu zapasów" }) }));
 }
 }

 const renderInventoryFields = () => {
   if (!newInventoryItem) return null;
   return (
     <div className="space-y-4">
       <div className="flex items-center justify-between mb-2">
         <h4 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-white flex items-center gap-2">
           <Box size={14} className="text-rose-500" />
           {newInventoryItem.id
             ? i18n.t('auto.edytuj_sprzet', { defaultValue: "Edytuj Sprzęt" })
             : i18n.t('auto.nowy_sprzet', { defaultValue: "Nowy Sprzęt" })}
         </h4>
         <button
           type="button"
           onClick={() => setNewInventoryItem(null)}
           className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white bg-white dark:bg-slate-900 rounded-full shadow-sm cursor-pointer"
         >
           <X size={14} />
         </button>
       </div>

       <div className="space-y-4">
         <div className="space-y-1">
           <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
             {t('auto.nazwa', { defaultValue: 'Nazwa' })}
           </label>
           <input
             type="text"
             placeholder={t('auto.np_sensor_dexcom_g6', { defaultValue: 'np. Sensor Dexcom G6' })}
             value={newInventoryItem.name}
             onChange={(e) =>
               setNewInventoryItem({
                 ...newInventoryItem,
                 name: e.target.value,
               })
             }
             className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
           />
         </div>

         <div className="grid grid-cols-2 gap-4">
           <div className="space-y-1">
             <div className="flex items-center justify-between gap-1">
               <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
                 {t('auto.ilość', { defaultValue: "Ilość" })}
               </label>
               <div className="flex items-center gap-1">
                 {[5, 10].map((inc) => (
                   <button
                     key={inc}
                     type="button"
                     onClick={() => {
                       Haptics.tick();
                       setNewInventoryItem({
                         ...newInventoryItem,
                         quantity: Math.max(0, Number(newInventoryItem.quantity || 0)) + inc,
                       });
                     }}
                     className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[8px] font-black hover:bg-rose-500/25 active:scale-95 transition-all cursor-pointer"
                   >
                     +{inc}
                   </button>
                 ))}
               </div>
             </div>
             <input
               type="number"
               value={newInventoryItem.quantity}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   quantity: Number(e.target.value),
                 })
               }
               className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
             />
           </div>
           <div className="space-y-1">
             <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
               {t('auto.jednostka', { defaultValue: 'Jednostka' })}
             </label>
             <input
               type="text"
               placeholder={t('auto.np_szt_fiolki', { defaultValue: 'np. szt., fiolki' })}
               value={newInventoryItem.unit}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   unit: e.target.value,
                 })
               }
               className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
             />
           </div>
         </div>

         <div className="grid grid-cols-2 gap-4">
           <div className="space-y-1 relative">
             <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
               {t('auto.kategoria', { defaultValue: 'Kategoria' })}
             </label>
             <div className="relative">
               <select
                 value={newInventoryItem.category}
                 onChange={(e) =>
                   setNewInventoryItem({
                     ...newInventoryItem,
                     category: e.target.value as any,
                   })
                 }
                 className="w-full h-11 bg-white dark:bg-slate-900 pl-4 pr-10 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all appearance-none cursor-pointer"
               >
                 <option value="sensors">{t('auto.sensory', { defaultValue: 'Sensory' })}</option>
                 <option value="insulin">{t('auto.insulina', { defaultValue: 'Insulina' })}</option>
                 <option value="pens">{t('auto.peny', { defaultValue: 'Wstrzykiwacze (Peny)' })}</option>
                 {(!settings.treatmentMode || settings.treatmentMode === 'pump') && (
                   <>
                     <option value="reservoirs">{t('auto.zbiorniczki', { defaultValue: 'Zbiorniczki' })}</option>
                     <option value="infusion_sets">{t('auto.wkłucia', { defaultValue: "Wkłucia" })}</option>
                   </>
                 )}
                 <option value="strips">{t('auto.paski', { defaultValue: 'Paski' })}</option>
                 <option value="other">{t('auto.inne', { defaultValue: 'Inne' })}</option>
               </select>
               <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
             </div>
           </div>
           <div className="space-y-1">
             <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
               {t('auto.ostrzeżenie_poniżej_ilosc', { defaultValue: "Ostrzeżenie (poniżej ilosc)" })}
             </label>
             <input
               type="number"
               value={newInventoryItem.lowStockThreshold}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   lowStockThreshold: Number(e.target.value),
                 })
               }
               className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
             />
           </div>
         </div>

         <div className="space-y-1">
           <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
             {t('auto.kod_kreskowy_ean_upc', { defaultValue: 'Kod kreskowy (EAN/UPC)' })}
           </label>
           <div className="flex gap-2">
             <input
               type="text"
               placeholder={t('auto.skorzystaj_ze_skanera', { defaultValue: 'Skorzystaj ze skanera...' })}
               value={newInventoryItem.barcode || ""}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   barcode: e.target.value,
                 })
               }
               className="flex-1 h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
             />
             <button
               type="button"
               onClick={() => setShowBarcodeScanner(true)}
               className="w-11 h-11 bg-accent-500/12 text-accent-600 dark:text-accent-400 rounded-full hover:bg-accent-500/20 transition-all flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
             >
               <Camera size={16} />
             </button>
           </div>
         </div>

         {newInventoryItem.category === "insulin" && (
           <div className="space-y-1">
             <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
               {t('auto.dzienne_zapotrzebowanie_oczekiwane_', { defaultValue: "Dzienne zapotrzebowanie (oczekiwane spożycie, np. j.)" })}
             </label>
             <input
               type="number"
               placeholder={t('auto.np_45', { defaultValue: 'np. 45' })}
               value={newInventoryItem.dailyDose || ""}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   dailyDose: e.target.value ? Number(e.target.value) : null,
                 })
               }
               className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
             />
           </div>
         )}

         {newInventoryItem.category === "reservoirs" && (
           <div className="space-y-1.5">
             <div className="flex items-center justify-between">
               <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
                 {t('auto.pojemnosc_zbiorniczka_jednostki', { defaultValue: 'Pojemność zbiorniczka (Jednostki U)' })}
               </label>
               <div className="flex items-center gap-1">
                 {[160, 180, 200, 300].map((preset) => (
                   <button
                     key={preset}
                     type="button"
                     onClick={() => {
                       setNewInventoryItem({
                         ...newInventoryItem,
                         reservoirCapacity: preset,
                       });
                     }}
                     className={cn(
                       "px-2.5 py-0.5 rounded-full text-[8px] font-black transition-all active:scale-95 cursor-pointer",
                       (newInventoryItem.reservoirCapacity || 300) === preset
                         ? "bg-purple-600 text-white shadow-sm"
                         : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                     )}
                   >
                     {preset}U
                   </button>
                 ))}
               </div>
             </div>
             <input
               type="number"
               placeholder="np. 180 lub 300"
               value={newInventoryItem.reservoirCapacity || ""}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   reservoirCapacity: e.target.value ? Number(e.target.value) : null,
                 })
               }
               className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-purple-500/20 transition-all"
             />
           </div>
         )}

         {newInventoryItem.category === "pens" && (
           <div className="space-y-1">
             <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
               {t('auto.pojemnosc_pena_w_jednostkach', { defaultValue: 'Pojemność pojedynczego pena (w jednostkach)' })}
             </label>
             <input
               type="number"
               placeholder={t('auto.np_300', { defaultValue: 'np. 300' })}
               value={newInventoryItem.penCapacity || ""}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   penCapacity: e.target.value ? Number(e.target.value) : null,
                 })
               }
               className="w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-accent-500/30 transition-all"
             />
           </div>
         )}

         <div className="space-y-1">
           <label className="text-[7px] font-black text-slate-400 uppercase tracking-widest ml-1">
             {t('auto.krótka_data_ważności_opcjonalnie', { defaultValue: "Krótka data ważności (Opcjonalnie)" })}
           </label>
           <label className="relative w-full h-11 bg-white dark:bg-slate-900 px-4 rounded-full flex items-center gap-2 cursor-pointer overflow-hidden focus-within:ring-2 ring-accent-500/30 transition-all">
             <Calendar size={13} className="text-rose-500 shrink-0" />
             <span className={cn("font-bold text-xs truncate tabular-nums", newInventoryItem.expiryDate ? "text-slate-800 dark:text-white" : "text-slate-400")}>
               {newInventoryItem.expiryDate
                 ? new Date(newInventoryItem.expiryDate).toLocaleDateString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL')
                 : t('auto.wybierz_date', { defaultValue: 'Wybierz datę' })}
             </span>
             <input
               type="date"
               value={newInventoryItem.expiryDate || ""}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   expiryDate: e.target.value,
                 })
               }
               onClick={(e) => {
                 try {
                   (e.currentTarget as HTMLInputElement).showPicker?.();
                 } catch {}
               }}
               className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
             />
           </label>
         </div>

         <div className="p-4 rounded-[1.75rem] bg-indigo-500/10 border-0 shadow-xs space-y-2.5">
           <div className="flex items-center justify-between">
             <div className="flex items-center gap-2">
               <FileText size={14} className="text-indigo-400" />
               <div>
                 <p className="text-[10px] font-black uppercase tracking-wider text-indigo-400">
                   {t('inventory.reimbursement_item_title', { defaultValue: 'Zlecenie / Refundacja' })}
                 </p>
                 <p className="text-[8px] text-slate-400 font-medium">
                   {t('inventory.reimbursement_item_desc', { defaultValue: 'Przypomnienie o wygaśnięciu okresu zlecenia' })}
                 </p>
               </div>
             </div>
             <input
               type="checkbox"
               checked={Boolean(newInventoryItem.isReimbursed)}
               onChange={(e) =>
                 setNewInventoryItem({
                   ...newInventoryItem,
                   isReimbursed: e.target.checked,
                   reimbursementEndDate: e.target.checked ? (newInventoryItem.reimbursementEndDate || "") : undefined
                 })
               }
               className="w-4 h-4 accent-indigo-500 rounded cursor-pointer"
             />
           </div>

           {newInventoryItem.isReimbursed && (
             <div className="space-y-2 pt-1 border-t border-indigo-500/10">
               <div className="space-y-1">
                 <label className="text-[7px] font-black text-indigo-300 uppercase tracking-widest ml-1">
                   {t('inventory.reimbursement_end_date', { defaultValue: 'Koniec ważności zlecenia / refundacji:' })}
                 </label>
                 <label className="relative w-full h-10 bg-white dark:bg-slate-900 px-3.5 rounded-full flex items-center gap-2 cursor-pointer overflow-hidden focus-within:ring-2 ring-indigo-500/30 transition-all">
                   <Calendar size={12} className="text-indigo-400 shrink-0" />
                   <span className={cn("font-bold text-xs truncate tabular-nums", newInventoryItem.reimbursementEndDate ? "text-slate-800 dark:text-white" : "text-slate-400")}>
                     {newInventoryItem.reimbursementEndDate
                       ? new Date(newInventoryItem.reimbursementEndDate).toLocaleDateString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL')
                       : t('auto.wybierz_date', { defaultValue: 'Wybierz datę' })}
                   </span>
                   <input
                     type="date"
                     value={newInventoryItem.reimbursementEndDate || ""}
                     onChange={(e) =>
                       setNewInventoryItem({
                         ...newInventoryItem,
                         reimbursementEndDate: e.target.value,
                       })
                     }
                     onClick={(e) => {
                       try {
                         (e.currentTarget as HTMLInputElement).showPicker?.();
                       } catch {}
                     }}
                     className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                   />
                 </label>
               </div>

               {/* Szybki wybór cyklu: +1m, +3m, +6m dla konkretnego sprzętu */}
               <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                 <span className="text-[8px] font-black uppercase tracking-wider text-indigo-300">
                   {t('inventory.reimbursement_quick_add', { defaultValue: 'Cykl zlecenia:' })}
                 </span>
                 {[1, 3, 6].map((months) => (
                   <button
                     key={months}
                     type="button"
                     onClick={() => {
                       Haptics.light();
                       const targetDate = new Date();
                       targetDate.setMonth(targetDate.getMonth() + months);
                       const dateStr = targetDate.toISOString().split('T')[0];
                       setNewInventoryItem({
                         ...newInventoryItem,
                         reimbursementEndDate: dateStr,
                         reimbursementTotalTranches: months,
                         reimbursementClaimedTranches: 1
                       });
                     }}
                     className="text-[8px] font-black px-2.5 py-0.5 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 active:scale-95 text-indigo-500 dark:text-indigo-300 border border-indigo-500/20 transition-all cursor-pointer"
                   >
                     +{months} mies.
                   </button>
                 ))}
               </div>

               {/* Licznik transz dla tego przedmiotu w formularzu */}
               <div className="pt-1.5 border-t border-indigo-500/10 flex items-center justify-between gap-2">
                 <div>
                   <p className="text-[8px] font-black uppercase tracking-wider text-indigo-300">
                     {t('inventory.reimbursement_tranches_title', { defaultValue: 'Odebrane transze w aptece:' })}
                   </p>
                   <p className="text-[8px] text-slate-400">
                     {t('inventory.reimbursement_tranches_desc', { 
                       defaultValue: 'Odebrano {{claimed}} z {{total}} miesięcy zlecenia',
                       claimed: newInventoryItem.reimbursementClaimedTranches || 1,
                       total: newInventoryItem.reimbursementTotalTranches || 3
                     })}
                   </p>
                 </div>
                 <div className="flex items-center gap-1">
                   {Array.from({ length: newInventoryItem.reimbursementTotalTranches || 3 }).map((_, idx) => {
                     const trancheNum = idx + 1;
                     const isClaimed = trancheNum <= (newInventoryItem.reimbursementClaimedTranches || 1);
                     return (
                       <button
                         key={trancheNum}
                         type="button"
                         onClick={() => {
                           Haptics.light();
                           const newClaimed = isClaimed && trancheNum === (newInventoryItem.reimbursementClaimedTranches || 1)
                             ? trancheNum - 1
                             : trancheNum;
                           setNewInventoryItem({
                             ...newInventoryItem,
                             reimbursementClaimedTranches: newClaimed
                           });
                         }}
                         className={cn(
                           "w-7 h-7 rounded-full font-black text-[9px] flex items-center justify-center border transition-all active:scale-95 cursor-pointer",
                           isClaimed
                             ? "bg-indigo-500 text-white border-indigo-400 shadow-sm shadow-indigo-500/20"
                             : "bg-white/5 text-slate-400 border-white/10 hover:border-indigo-500/40"
                         )}
                       >
                         {isClaimed ? <Check size={10} strokeWidth={3} /> : trancheNum}
                       </button>
                     );
                   })}
                 </div>
               </div>
             </div>
           )}
         </div>
       </div>

       <button
         type="button"
         onClick={saveInventoryItem}
         className="w-full h-12 bg-accent-600 hover:bg-accent-500 text-white rounded-full font-black text-[11px] uppercase tracking-wider shadow-md shadow-accent-600/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
       >
         <CheckCircle2 size={14} />
         {newInventoryItem.id
           ? "Aktualizuj zapas"
           : "Zapisz w apteczce"}
       </button>
     </div>
   );
 };

 return (

 <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="space-y-4"
    >

      <div className="bg-slate-100/85 dark:bg-slate-900/75 rounded-[2rem] p-4 sm:p-5 border-0 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-accent-500/15 text-accent-500 rounded-full flex items-center justify-center shrink-0">
              <Sparkles size={17} />
            </div>
            <div className="text-left min-w-0">
              <h3 className="text-xs font-black dark:text-white uppercase tracking-tight truncate">
                {t('auto.inteligentne_wykrywanie_wymian', { defaultValue: 'Inteligentne wykrywanie wymian' })}
              </h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-snug line-clamp-2">
                {t('auto.automatycznie_pytaj_o_wymiane', { defaultValue: 'Automatycznie pytaj o wymianę sprzętu, gdy wykryto duży skok lub lukę w CGM.' })}
              </p>
            </div>
          </div>
          <PixelSwitch
            checked={Boolean(settings.smartEquipmentDetection)}
            activeColor="bg-accent-500"
            onChange={async (val) => {
              setSettings({ ...settings, smartEquipmentDetection: val });
              if (val) toast.success(i18n.t('auto.inteligentne_wykrywanie_wlaczone', { defaultValue: 'Inteligentne wykrywanie włączone!' }));
              
              const { doc, setDoc } = await import('firebase/firestore');
              await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { smartEquipmentDetection: val }, { merge: true });
            }}
          />
        </div>
      </div>
 <div
 className={cn(
 "rounded-[1.75rem] sm:rounded-[2.25rem] p-4 sm:p-6 border shadow-xl space-y-5 mt-3",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800",
 )}
 >
 <div className="flex items-center justify-between mb-1">
 <div className="flex items-center gap-3">
 <div className="w-11 h-11 bg-rose-500/10 text-rose-600 rounded-full flex items-center justify-center shrink-0">
 <Box size={20} />
 </div>
 <div className="text-left">
 <h3 className="text-base font-black dark:text-white leading-tight">
 
 {t('auto.apteczka', { defaultValue: 'Apteczka' })}{" "}
 <span className="text-[10px] bg-rose-500/10 text-rose-600 px-2 py-0.5 rounded-full ml-1 relative -top-0.5">
 
 {t('auto.zapasy', { defaultValue: 'Zapasy' })}
 </span>
 </h3>
 <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
 
 {t('auto.sprzęt_insulina', { defaultValue: i18n.t('auto.sprzet_insulina', { defaultValue: "Sprzęt & Insulina" }) })}
 </p>
 </div>
 </div>
 </div>

 {/* Globalne zlecenie na zaopatrzenie / refundacja NFZ */}
 <div className="p-4 sm:p-5 rounded-[2rem] bg-indigo-500/10 border-0 shadow-xs space-y-3">
   <div className="flex items-center justify-between">
     <div className="flex items-center gap-2.5">
       <div className="w-9 h-9 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center shrink-0">
         <FileText size={16} />
       </div>
       <div>
         <h4 className="text-xs font-black dark:text-white uppercase tracking-wider">
           {t('inventory.reimbursement_global_title', { defaultValue: 'Zlecenie na zaopatrzenie (Refundacja)' })}
         </h4>
         <p className="text-[10px] text-slate-400 font-medium">
           {t('inventory.reimbursement_global_desc', { defaultValue: 'Wcześniejsze przypomnienie w pasku «W skrócie» o końcu okresu' })}
         </p>
       </div>
     </div>
     <div className="flex items-center gap-1.5 flex-wrap justify-end">
       {settings.reimbursementEndDate && (() => {
         const daysLeft = Math.ceil((new Date(settings.reimbursementEndDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
         return (
           <span className={cn(
             "text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border",
             daysLeft <= 30
               ? "bg-amber-500/20 text-amber-400 border-amber-500/30 animate-pulse"
               : "bg-indigo-500/20 text-indigo-300 border-indigo-500/30"
           )}>
             {daysLeft > 0 
               ? (daysLeft === 1 
                   ? (i18n.language?.startsWith('en') ? '1 day' : '1 dzień') 
                   : `${daysLeft} dni`) 
               : t('inventory.reimbursement_expired', { defaultValue: 'Wygasło' })}
           </span>
         );
       })()}
       {(settings.reimbursementEndDate || settings.reimbursementNotes) && (
         <button
           type="button"
           onClick={() => {
             Haptics.medium();
             const confirmMsg = i18n.language?.startsWith('en') 
               ? 'Are you sure you want to remove and clear this supply prescription?' 
               : 'Czy na pewno chcesz usunąć i wyczyścić to zlecenie na zaopatrzenie?';
             setConfirmDialog({
               title: t('inventory.clear_reimbursement_title', { defaultValue: 'Usuń zlecenie' }),
               description: confirmMsg,
               onConfirm: async () => {
                 const newSettings = { 
                   ...settings, 
                   reimbursementEndDate: "", 
                   reimbursementNotes: "",
                   reimbursementTotalTranches: null,
                   reimbursementClaimedTranches: null
                 };
                 setSettings(newSettings);
                 if (user) {
                   await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), {
                     reimbursementEndDate: null,
                     reimbursementNotes: "",
                     reimbursementTotalTranches: null,
                     reimbursementClaimedTranches: null
                   }, { merge: true });
                   queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
                 }
                 try {
                   const todayStr = new Date().toISOString().split('T')[0];
                   localStorage.removeItem(`reimbursement_pill_dismissed_${todayStr}`);
                 } catch (e) {}
                 toast.success(t('inventory.reimbursement_cleared', { defaultValue: 'Usunięto zlecenie refundacji' }));
               }
             });
           }}
           title={t('inventory.reimbursement_clear_btn', { defaultValue: 'Usuń zlecenie' })}
           className="flex items-center gap-1 text-[9px] font-bold text-rose-500 hover:text-rose-600 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 rounded-full border border-rose-500/20 transition-all cursor-pointer active:scale-95"
         >
           <Trash size={11} />
           <span>{t('inventory.reimbursement_clear_btn', { defaultValue: 'Usuń zlecenie' })}</span>
         </button>
       )}
     </div>
   </div>

   <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-indigo-500/10">
     <div>
       <label className="text-[8px] font-black uppercase tracking-wider text-indigo-300 block mb-1">
         {t('inventory.reimbursement_end_date_label', { defaultValue: 'Koniec okresu refundacji:' })}
       </label>
       <label className="relative w-full h-10 bg-white dark:bg-slate-900 px-3.5 rounded-full flex items-center gap-2 cursor-pointer overflow-hidden focus-within:ring-2 ring-indigo-500/30 transition-all">
         <Calendar size={13} className="text-indigo-400 shrink-0" />
         <span className={cn("font-bold text-xs truncate tabular-nums", settings.reimbursementEndDate ? "text-slate-800 dark:text-white" : "text-slate-400")}>
           {settings.reimbursementEndDate
             ? new Date(settings.reimbursementEndDate).toLocaleDateString(i18n.language?.startsWith('en') ? 'en-US' : 'pl-PL')
             : t('auto.wybierz_date', { defaultValue: 'Wybierz datę' })}
         </span>
         <input
           type="date"
           value={settings.reimbursementEndDate || ""}
           onChange={async (e) => {
             const val = e.target.value;
             const newSettings = { ...settings, reimbursementEndDate: val };
             setSettings(newSettings);
             if (user) {
               await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { reimbursementEndDate: val }, { merge: true });
               queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
             }
           }}
           onClick={(e) => {
             try {
               (e.currentTarget as HTMLInputElement).showPicker?.();
             } catch {}
           }}
           className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
         />
       </label>
     </div>

     <div>
       <label className="text-[8px] font-black uppercase tracking-wider text-indigo-300 block mb-1">
         {t('inventory.reimbursement_notes_label', { defaultValue: 'Notatka / Nr zlecenia:' })}
       </label>
       <input
         type="text"
         placeholder={t('inventory.reimbursement_notes_ph', { defaultValue: 'np. Sensory CGM, Zlecenie do 12.2026' })}
         value={settings.reimbursementNotes || ""}
         onChange={async (e) => {
           const val = e.target.value;
           const newSettings = { ...settings, reimbursementNotes: val };
           setSettings(newSettings);
           if (user) {
             await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { reimbursementNotes: val }, { merge: true });
             queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
           }
         }}
         className="w-full h-10 bg-white dark:bg-slate-900 px-4 rounded-full font-bold text-xs outline-none dark:text-white focus:ring-2 ring-indigo-500/30 transition-all"
       />
     </div>
   </div>

   {/* Szybki wybór cyklu: 1 mies., 3 mies., 6 mies. & Dodaj do kalendarza */}
   <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-indigo-500/10">
     <div className="flex items-center gap-1.5 flex-wrap">
       <span className="text-[8px] font-black uppercase tracking-wider text-indigo-300">
         {t('inventory.reimbursement_quick_add', { defaultValue: 'Cykl zlecenia:' })}
       </span>
       {[1, 3, 6].map((months) => (
         <button
           key={months}
           type="button"
           onClick={async () => {
             Haptics.light();
             const targetDate = new Date();
             targetDate.setMonth(targetDate.getMonth() + months);
             const dateStr = targetDate.toISOString().split('T')[0];
             const newSettings = { 
               ...settings, 
               reimbursementEndDate: dateStr,
               reimbursementTotalTranches: months,
               reimbursementClaimedTranches: 1
             };
             setSettings(newSettings);
             if (user) {
               await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { 
                 reimbursementEndDate: dateStr,
                 reimbursementTotalTranches: months,
                 reimbursementClaimedTranches: 1
               }, { merge: true });
               queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
             }
             toast.success(t('inventory.reimbursement_set_toast', { defaultValue: `Ustawiono zlecenie na +${months} mies. (do ${dateStr})`, months, date: dateStr }));
           }}
           className="text-[9px] font-black px-3 py-1 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 active:scale-95 text-indigo-600 dark:text-indigo-300 transition-all cursor-pointer"
         >
           +{months} {months === 1 ? 'mies.' : 'mies.'}
         </button>
       ))}
     </div>

     {/* Przycisk eksportu do kalendarza systemowego */}
     {settings.reimbursementEndDate && (
       <button
         type="button"
         onClick={() => {
           Haptics.light();
           try {
             const endDate = new Date(settings.reimbursementEndDate);
             const startStr = endDate.toISOString().replace(/-|:|\.\d\d\d/g, "").slice(0, 8);
             const title = encodeURIComponent(t('inventory.calendar_event_title', { defaultValue: 'Wizyta / Nowe Zlecenie NFZ (Koniec Refundacji)' }));
             const details = encodeURIComponent(settings.reimbursementNotes 
               ? `${settings.reimbursementNotes} • ${t('inventory.calendar_event_desc', { defaultValue: 'Koniec okresu ważności zlecenia refundacyjnego na wyroby medyczne.' })}`
               : t('inventory.calendar_event_desc', { defaultValue: 'Koniec okresu ważności zlecenia refundacyjnego na wyroby medyczne. Zgłoś się do lekarza po nowe zlecenie.' }));
             
             const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startStr}/${startStr}&details=${details}`;
             window.open(gcalUrl, '_blank');
             toast.success(t('inventory.calendar_opened', { defaultValue: 'Otwarto Kalendarz!' }));
           } catch (err) {
             toast.error(t('auto.inv_cal_export_err', { defaultValue: 'Błąd eksportu do kalendarza' }));
           }
         }}
         className="flex items-center gap-1.5 text-[9px] font-black px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/60 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-200 transition-all cursor-pointer"
       >
         <CalendarPlus size={11} className="text-indigo-400" />
         {t('inventory.add_to_calendar', { defaultValue: 'Dodaj do Kalendarza' })}
       </button>
     )}
   </div>

   {/* Licznik pobranych transz w aptece */}
   <div className="pt-2 border-t border-indigo-500/10 flex flex-wrap items-center justify-between gap-2">
     <div>
       <p className="text-[8px] font-black uppercase tracking-wider text-indigo-300">
         {t('inventory.reimbursement_tranches_title', { defaultValue: 'Odebrane transze w aptece:' })}
       </p>
       <p className="text-[9px] text-slate-400 font-medium">
         {t('inventory.reimbursement_tranches_desc', { 
           defaultValue: 'Odebrano {{claimed}} z {{total}} miesięcy zlecenia',
           claimed: settings.reimbursementClaimedTranches || 1,
           total: settings.reimbursementTotalTranches || 3
         })}
       </p>
     </div>

     <div className="flex items-center gap-1.5">
       {Array.from({ length: settings.reimbursementTotalTranches || 3 }).map((_, idx) => {
         const trancheNum = idx + 1;
         const isClaimed = trancheNum <= (settings.reimbursementClaimedTranches || 1);
         return (
           <button
             key={trancheNum}
             type="button"
             onClick={async () => {
               Haptics.light();
               const newClaimed = isClaimed && trancheNum === (settings.reimbursementClaimedTranches || 1)
                 ? trancheNum - 1
                 : trancheNum;
               const newSettings = { ...settings, reimbursementClaimedTranches: newClaimed };
               setSettings(newSettings);
               if (user) {
                 await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { reimbursementClaimedTranches: newClaimed }, { merge: true });
                 queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
               }
             }}
             className={cn(
               "w-8 h-8 rounded-full font-black text-[10px] flex items-center justify-center transition-all active:scale-95 cursor-pointer",
               isClaimed
                 ? "bg-indigo-500 text-white border-indigo-400 shadow-sm shadow-indigo-500/20"
                 : "bg-white/5 text-slate-400 border-white/10 hover:border-indigo-500/40"
             )}
           >
             {isClaimed ? <Check size={12} strokeWidth={3} /> : trancheNum}
           </button>
         );
       })}
     </div>
   </div>
 </div>

 <div className="space-y-4">
 {/* Szybkie uzupełnianie stanu (domyślnie 10 lub własna liczba) łączące się z aktualnym stanem */}
 {(() => {
   const parsedQuickQty = Math.max(1, parseInt(quickAddQty, 10) || 10);
   return (
     <div className="flex flex-wrap items-center gap-2">
       <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/90 pl-3 pr-1.5 py-1.5 rounded-full">
         <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Szt.:</span>
         <input
           type="number"
           min={1}
           value={quickAddQty}
           onChange={(e) => setQuickAddQty(e.target.value)}
           onBlur={() => {
             const n = parseInt(quickAddQty, 10);
             if (!Number.isFinite(n) || n < 1) setQuickAddQty('10');
           }}
           aria-label="Liczba sztuk do szybkiego dodania"
           className="w-11 bg-white dark:bg-slate-900 rounded-full px-1.5 py-1 text-center text-xs font-black dark:text-white outline-none focus:ring-2 ring-accent-500/30 tabular-nums"
         />
       </div>
       {(!settings.treatmentMode || settings.treatmentMode === 'pump') && (
         <button
           type="button"
           onClick={() => quickAddCategoryStock('infusion_sets', parsedQuickQty, t('auto.inv_cat_sites', { defaultValue: 'Wkłucia' }))}
           className="px-3.5 py-2.5 rounded-full bg-teal-500/12 hover:bg-teal-500/20 text-teal-600 dark:text-teal-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
         >
           <Plus size={12} /> +{parsedQuickQty} {t('auto.inv_cat_sites_gen', { defaultValue: 'Wkłuć' })}
         </button>
       )}
       <button
         type="button"
         onClick={() => quickAddCategoryStock('sensors', parsedQuickQty, 'Sensory CGM')}
         className="px-3.5 py-2.5 rounded-full bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
       >
         <Plus size={12} /> +{parsedQuickQty} {t('auto.inv_cat_sensors_gen', { defaultValue: 'Sensorów' })}
       </button>
       {(!settings.treatmentMode || settings.treatmentMode === 'pump') && (
         <button
           type="button"
           onClick={() => quickAddCategoryStock('reservoirs', parsedQuickQty, 'Zbiorniczki')}
           className="px-3.5 py-2.5 rounded-full bg-purple-500/12 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
         >
           <Plus size={12} /> +{parsedQuickQty} {t('auto.inv_cat_reservoirs_gen', { defaultValue: 'Zbiorniczków' })}
         </button>
       )}
     </div>
   );
 })()}

 {(settings.inventory || []).map((item) => (
 <motion.div
 layout
 key={item.id}
 className={cn(
 "relative overflow-hidden p-5 rounded-[2.25rem] border transition-all flex flex-col group",
 newInventoryItem?.id === item.id
 ? "ring-2 ring-rose-500/50 border-rose-500/50 shadow-lg shadow-rose-500/5"
 : "",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700",
 )}
 >
 <div className="flex items-start justify-between relative z-10">
 <div className="flex items-center gap-4">
                  <div
                    className={cn(
                      "w-12 h-12 rounded-full flex items-center justify-center shrink-0",
                      item.quantity <= item.lowStockThreshold
                        ? "bg-rose-500/20 text-rose-600"
                        : item.category === 'reservoirs'
                        ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                        : item.category === 'sensors'
                        ? "bg-violet-500/10 text-violet-600 dark:text-violet-400"
                        : item.category === 'infusion_sets'
                        ? "bg-teal-500/10 text-teal-600 dark:text-teal-400"
                        : item.category === 'insulin'
                        ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                        : item.category === 'pens'
                        ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                        : item.category === 'strips'
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400",
                    )}
                  >
                    {item.category === 'reservoirs' ? (
                      <Cylinder size={20} />
                    ) : item.category === 'sensors' ? (
                      <Signal size={20} />
                    ) : item.category === 'infusion_sets' ? (
                      <Droplets size={20} />
                    ) : item.category === 'insulin' ? (
                      <FlaskConical size={20} />
                    ) : item.category === 'pens' ? (
                      <Syringe size={20} />
                    ) : item.category === 'strips' ? (
                      <Layers size={20} />
                    ) : (
                      <Box size={20} />
                    )}
                  </div>
 <div>
 <h4 className="font-bold text-sm dark:text-white leading-tight">
 {item.name}
 </h4>
  {(() => {
    const getCategoryLabel = (catKey: string) => {
      switch (catKey) {
        case 'sensors': return t('auto.sensory', { defaultValue: 'Sensory CGM' });
        case 'insulin': return t('auto.insulina', { defaultValue: 'Insulina' });
        case 'pens': return t('auto.peny', { defaultValue: 'Wstrzykiwacze (Peny)' });
        case 'reservoirs': return t('auto.zbiorniczki', { defaultValue: 'Zbiorniczki' });
        case 'infusion_sets': return t('auto.wkłucia', { defaultValue: 'Wkłucia' });
        case 'strips': return t('auto.paski', { defaultValue: 'Paski i Igły' });
        case 'other': return t('auto.inne', { defaultValue: 'Inne' });
        default: return catKey;
      }
    };
    return (
      <>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
          {t('auto.kategoria', { defaultValue: 'Kategoria:' })} {getCategoryLabel(item.category)}
        </p>
        {item.category === "pens" && item.penCapacity && (
          <p className="text-[10px] font-bold mt-0.5 uppercase tracking-widest text-indigo-500">
            {t('auto.pojemnosc', { defaultValue: 'Pojemność:' })} {item.penCapacity} j.
          </p>
        )}
        {item.category === "reservoirs" && (item.capacity || settings?.reservoirCapacityUnits) && (
          <p className="text-[10px] font-bold mt-0.5 uppercase tracking-widest text-purple-500">
            {t('auto.pojemnosc', { defaultValue: 'Pojemność:' })} {item.capacity || settings?.reservoirCapacityUnits} j.
          </p>
        )}
      </>
    );
  })()}
 {item.expiryDate && (
 <p className="text-[9px] font-bold mt-1 uppercase tracking-widest flex items-center gap-1 text-amber-600 dark:text-amber-500">
 <Calendar size={10} /> {t('auto.data_ważn', { defaultValue: i18n.t('auto.data_wazn', { defaultValue: "Data ważn:" }) })} {item.expiryDate}
 </p>
 )}
 {item.isReimbursed && item.reimbursementEndDate && (() => {
   const diffDays = Math.ceil((new Date(item.reimbursementEndDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
   let stockDays = 0;
   if (item.dailyDose && item.dailyDose > 0) {
     stockDays = Math.floor(item.quantity / item.dailyDose);
   } else if (item.category === 'sensors') {
     stockDays = item.quantity * (Number(settings?.sensorDurationDays) || 10);
   } else if (item.category === 'infusion_sets' || item.category === 'reservoirs') {
     stockDays = item.quantity * (Number(settings?.infusionSetDurationDays) || 3);
   }
   const hasStockMismatch = diffDays > 0 && stockDays > 0 && diffDays <= 30 && diffDays < stockDays;

   return (
     <div className="mt-1 space-y-0.5">
       <div className="flex items-center justify-between gap-1 flex-wrap">
         <p className={cn(
           "text-[9px] font-bold uppercase tracking-widest flex items-center gap-1 flex-wrap",
           diffDays <= 30 ? "text-indigo-600 dark:text-indigo-400 font-black animate-pulse" : "text-slate-400"
         )}>
           <FileText size={10} /> {t('inventory.reimbursement_badge', { defaultValue: 'Zlecenie do:' })} {item.reimbursementEndDate}
           <span className={cn(
             "text-[8px] px-1.5 py-0.2 rounded-full font-mono",
             diffDays <= 7 ? "bg-rose-500/20 text-rose-500 font-black animate-pulse" : "bg-indigo-500/10 text-indigo-500"
           )}>
             {diffDays > 0 ? `${diffDays}d` : t('inventory.reimbursement_expired', { defaultValue: 'Wygasło' })}
           </span>
         </p>
         <button
           type="button"
           onClick={(e) => {
             e.stopPropagation();
             Haptics.medium();
             const confirmMsg = i18n.language?.startsWith('en')
               ? 'Remove supply prescription from this item?'
               : 'Czy na pewno chcesz odłączyć zlecenie od tego przedmiotu?';
             setConfirmDialog({
               title: t('inventory.detach_reimbursement_title', { defaultValue: 'Odłącz zlecenie' }),
               description: confirmMsg,
               onConfirm: async () => {
                 const updatedInventory = [...settings.inventory!];
                 const itemIdx = updatedInventory.findIndex((m) => m.id === item.id);
                 if (itemIdx !== -1) {
                   updatedInventory[itemIdx].isReimbursed = false;
                   delete updatedInventory[itemIdx].reimbursementEndDate;
                   delete updatedInventory[itemIdx].reimbursementTotalTranches;
                   delete updatedInventory[itemIdx].reimbursementClaimedTranches;
                   setSettings((prev: any) => ({ ...prev, inventory: updatedInventory }));
                   if (user) {
                     await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { inventory: updatedInventory }, { merge: true });
                     queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
                   }
                   toast.success(t('inventory.reimbursement_item_cleared', { defaultValue: 'Usunięto zlecenie z przedmiotu' }));
                 }
               }
             });
           }}
           title={t('inventory.reimbursement_clear_btn', { defaultValue: 'Usuń zlecenie' })}
           className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 active:scale-95 transition-all cursor-pointer"
         >
           <X size={11} />
         </button>
       </div>
     {Boolean(item.reimbursementTotalTranches && item.reimbursementTotalTranches > 1) && (
       <div className="flex items-center gap-1 mt-0.5">
         <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider mr-0.5">
           {t('inventory.tranches_short', { defaultValue: 'Transze:' })}
         </span>
         {Array.from({ length: item.reimbursementTotalTranches || 3 }).map((_, idx) => {
           const trancheNum = idx + 1;
           const isClaimed = trancheNum <= (item.reimbursementClaimedTranches || 1);
           return (
             <button
               key={trancheNum}
               type="button"
               onClick={async (e) => {
                 e.stopPropagation();
                 Haptics.light();
                 const updatedInventory = [...settings.inventory!];
                 const itemIdx = updatedInventory.findIndex((m) => m.id === item.id);
                 if (itemIdx !== -1) {
                   const newClaimed = isClaimed && trancheNum === (item.reimbursementClaimedTranches || 1)
                     ? trancheNum - 1
                     : trancheNum;
                   updatedInventory[itemIdx].reimbursementClaimedTranches = newClaimed;
                   setSettings((prev: any) => ({ ...prev, inventory: updatedInventory }));
                   if (user) {
                     await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { inventory: updatedInventory }, { merge: true });
                     queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
                   }
                 }
               }}
               title={`Transza ${trancheNum} z ${item.reimbursementTotalTranches}`}
               className={cn(
                 "w-5 h-5 rounded-full font-black text-[7px] flex items-center justify-center border transition-all active:scale-95 cursor-pointer",
                 isClaimed
                   ? "bg-indigo-500 text-white border-indigo-400 shadow-2xs"
                   : "bg-white/10 dark:bg-slate-900 text-slate-400 border-slate-300 dark:border-slate-700"
               )}
             >
               {isClaimed ? <Check size={8} strokeWidth={3} /> : trancheNum}
             </button>
           );
         })}
       </div>
     )}
     {hasStockMismatch && (
       <p className="text-[8px] font-bold text-amber-500 dark:text-amber-400 flex items-center gap-1 leading-tight">
         ⚠️ {t('inventory.reimbursement_stock_warning', { 
           defaultValue: 'Zlecenie wygasa ({{reim}}d) przed zużyciem zapasów ({{stock}}d) – odbierz transzę wcześniej!',
           reim: diffDays,
           stock: stockDays
         })}
       </p>
     )}
   </div>
   );
 })()}
 </div>
 </div>

 <div className="text-right flex flex-col items-end">
 <h3
 className={cn(
 "text-3xl font-black leading-none tabular-nums tracking-tight",
 item.quantity <= item.lowStockThreshold
 ? "text-rose-500"
 : "dark:text-white",
 )}
 >
 {item.quantity}{" "}
 <span className="text-xs text-slate-400 uppercase font-bold">
 {item.unit}
 </span>
 </h3>
 {item.quantity <= item.lowStockThreshold && (
 <span className="text-[7px] bg-rose-500 text-white font-black px-1.5 py-0.5 rounded-full uppercase tracking-widest animate-pulse mt-1">
 
 {t('auto.mało', { defaultValue: i18n.t('auto.malo', { defaultValue: "Mało!" }) })}
 </span>
 )}
 {item.dailyDose && item.dailyDose > 0 && (
 <span className="text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1.5">
 ~{Math.floor(item.quantity / item.dailyDose)} {t('auto.dni', { defaultValue: 'dni' })}
 </span>
 )}
 </div>
 </div>

 {/* Pasek stanu zapasu (Bento 2.1) */}
 {(() => {
   const target = Math.max((Number(item.lowStockThreshold) || 2) * 4, 10);
   const pct = Math.max(4, Math.min(100, Math.round((Number(item.quantity || 0) / target) * 100)));
   const isLow = item.quantity <= item.lowStockThreshold;
   return (
     <div className="mt-3.5 h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800/90 overflow-hidden relative z-10">
       <div
         className={cn(
           "h-full rounded-full transition-all duration-500",
           isLow ? "bg-rose-500" : "bg-accent-500"
         )}
         style={{ width: `${item.quantity <= 0 ? 0 : pct}%` }}
       />
     </div>
   );
 })()}

 <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-700/40 flex flex-wrap items-center justify-between gap-2 relative z-10">
 <div className="flex items-center gap-1.5">
 <button
 onClick={() => {
 const updatedInventory = [...settings.inventory!];
 const index = updatedInventory.findIndex(
 (m) => m.id === item.id,
 );
 if (updatedInventory[index].quantity > 0) {
 Haptics.tick();
 updatedInventory[index].quantity -= 1;
 persistInventoryUpdate(updatedInventory);
 }
 }}
 className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-600 active:scale-95 transition-all text-slate-600 dark:text-slate-300 cursor-pointer"
 >
 <Minus size={14} />
 </button>
 <button
 onClick={() => {
 Haptics.tick();
 const updatedInventory = [...settings.inventory!];
 const index = updatedInventory.findIndex(
 (m) => m.id === item.id,
 );
 updatedInventory[index].quantity += 1;
 persistInventoryUpdate(updatedInventory);
 }}
 className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-600 active:scale-95 transition-all text-slate-600 dark:text-slate-300 cursor-pointer"
 >
 <Plus size={14} />
 </button>
 {[5, 10].map((step) => (
   <button
     key={step}
     type="button"
     onClick={() => {
       Haptics.light();
       const updatedInventory = [...settings.inventory!];
       const index = updatedInventory.findIndex((m) => m.id === item.id);
       if (index >= 0) {
         updatedInventory[index].quantity += step;
         persistInventoryUpdate(updatedInventory);
         toast.success(`+${step} → ${item.name}: ${updatedInventory[index].quantity} ${item.unit || 'szt.'}`);
       }
     }}
     className="h-8 px-2.5 rounded-full bg-accent-500/12 hover:bg-accent-500/20 text-accent-600 dark:text-accent-300 text-[10px] font-black active:scale-95 transition-all cursor-pointer"
   >
     +{step}
   </button>
 ))}
 <button
   type="button"
   onClick={() => {
     Haptics.light();
     if (customRestockId === item.id) {
       setCustomRestockId(null);
     } else {
       setCustomRestockAmount('10');
       setCustomRestockId(item.id);
     }
   }}
   title={t('auto.inv_add_custom_qty', { defaultValue: "Dodaj inną liczbę sztuk" })}
   className={cn(
     "h-8 px-2.5 rounded-full text-[10px] font-black active:scale-95 transition-all cursor-pointer",
     customRestockId === item.id
       ? "bg-accent-500 text-white"
       : "bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600"
   )}
 >
   +…
 </button>
 </div>
 <div className="flex gap-2">
 <button
 onClick={() => {
   Haptics.light();
   setNewInventoryItem(newInventoryItem?.id === item.id ? null : { ...item });
 }}
 className={cn(
   "w-9 h-9 rounded-full flex items-center justify-center shadow-xs transition-all cursor-pointer active:scale-90",
   newInventoryItem?.id === item.id
     ? "bg-rose-500 text-white border-rose-600 shadow-rose-500/20"
     : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
 )}
 title={newInventoryItem?.id === item.id ? t('auto.inv_collapse_edit', { defaultValue: "Zwiń edycję" }) : t('auto.inv_edit_item', { defaultValue: "Edytuj sprzęt" })}
 >
 <Edit3 size={14} />
 </button>
 <button
 onClick={() => deleteInventoryItem(item.id)}
 className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-rose-500 bg-white dark:bg-slate-900 shadow-xs transition-all cursor-pointer active:scale-90"
 >
 <Trash size={14} />
 </button>
 </div>
 </div>

 {/* Inline dodanie własnej liczby sztuk do stanu */}
 <AnimatePresence>
   {customRestockId === item.id && (
     <motion.div
       initial={{ opacity: 0, height: 0 }}
       animate={{ opacity: 1, height: 'auto' }}
       exit={{ opacity: 0, height: 0 }}
       transition={{ duration: 0.18 }}
       className="overflow-hidden pt-3 relative z-10"
     >
       <div className="flex items-center gap-2 bg-slate-100/90 dark:bg-slate-900/70 p-2 rounded-full">
         <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 pl-1 shrink-0">
           Dodaj szt.:
         </span>
         <input
           type="number"
           min={1}
           value={customRestockAmount}
           onChange={(e) => setCustomRestockAmount(e.target.value)}
           className="w-20 bg-white dark:bg-slate-800 rounded-full px-3 py-1.5 text-center text-xs font-black dark:text-white outline-none focus:ring-2 ring-accent-500/30 tabular-nums"
         />
         <button
           type="button"
           onClick={() => {
             const addVal = parseInt(customRestockAmount, 10);
             if (!Number.isFinite(addVal) || addVal <= 0) return;
             Haptics.success();
             const updatedInventory = [...settings.inventory!];
             const index = updatedInventory.findIndex((m) => m.id === item.id);
             if (index >= 0) {
               updatedInventory[index].quantity += addVal;
               persistInventoryUpdate(updatedInventory);
               toast.success(`+${addVal} → ${item.name}: ${updatedInventory[index].quantity} ${item.unit || 'szt.'}`);
             }
             setCustomRestockId(null);
           }}
           className="flex-1 py-2 px-4 rounded-full bg-accent-500 hover:bg-accent-600 text-white text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
         >
           {t('auto.inv_merge_btn', { defaultValue: 'Połącz ze stanem' })}
         </button>
       </div>
     </motion.div>
   )}
 </AnimatePresence>

 {/* Inline rozwijany formularz edycji */}
 <AnimatePresence>
   {newInventoryItem?.id === item.id && (
     <motion.div
       initial={{ opacity: 0, height: 0 }}
       animate={{ opacity: 1, height: "auto" }}
       exit={{ opacity: 0, height: 0 }}
       transition={{ duration: 0.25, ease: "easeInOut" }}
       className="overflow-hidden pt-4 mt-4 border-t border-slate-200/80 dark:border-slate-700/80 relative z-10"
     >
       <div className="bg-slate-100/85 dark:bg-slate-900/70 p-4 rounded-[2rem] border-0 shadow-xs">
         {renderInventoryFields()}
       </div>
     </motion.div>
   )}
 </AnimatePresence>
 </motion.div>
 ))}

 {(!newInventoryItem || Boolean(newInventoryItem.id)) && (
 <div className="flex gap-2">
 <button
 onClick={() => {
   Haptics.light();
   setNewInventoryItem({
     id: "",
     name: "",
     quantity: 1,
     unit: "szt.",
     lowStockThreshold: 1,
     category: "other",
   });
 }}
 className="flex-1 h-12 bg-accent-500/12 dark:bg-slate-800/70 text-accent-600 dark:text-accent-300 rounded-full text-[10px] font-black uppercase tracking-wider border-2 border-dashed border-accent-500/30 hover:bg-accent-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
 >
 <Plus size={16} /> {t('auto.dodaj_ręcznie', { defaultValue: i18n.t('auto.dodaj_recznie', { defaultValue: "Dodaj ręcznie" }) })}
 </button>
 <button
 onClick={() => setShowBarcodeScanner(true)}
 className="flex-1 h-12 bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 rounded-full text-[10px] font-black uppercase tracking-wider hover:bg-slate-200 dark:hover:bg-slate-700 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
 >
 <Camera size={16} /> {t('auto.skanuj_kod', { defaultValue: 'Skanuj Kod' })}
 </button>
 </div>
 )}
 </div>

 {/* Formularz tworzenia nowego sprzętu */}
 <AnimatePresence>
   {newInventoryItem && !newInventoryItem.id && (
     <motion.div
       initial={{ opacity: 0, height: 0 }}
       animate={{ opacity: 1, height: "auto" }}
       exit={{ opacity: 0, height: 0 }}
       transition={{ duration: 0.25, ease: "easeInOut" }}
       className="bg-slate-100/85 dark:bg-slate-800/80 p-5 rounded-[2rem] border-0 shadow-sm"
     >
       {renderInventoryFields()}
     </motion.div>
   )}
 </AnimatePresence>
 </div>
 
 {showBarcodeScanner && (
 <BarcodeScannerModal
 onClose={() => setShowBarcodeScanner(false)}
 onScan={handleBarcodeScan}
 />
 )}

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
   variant="danger"
   confirmLabel={t('common.confirm', { defaultValue: 'Potwierdź' })}
   cancelLabel={t('common.cancel', { defaultValue: 'Anuluj' })}
 />
 </motion.div>
 );
}

