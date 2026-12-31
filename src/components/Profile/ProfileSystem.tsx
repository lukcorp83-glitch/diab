import * as React from 'react';
import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Settings2, Activity, Globe, Signal, Apple, Baby, Utensils, CloudRain, Moon, Sun, RefreshCw, Lock as LucideLock, Sparkles, ChevronRight, Info, Cloud, ShieldCheck, LogOut, History, Bell, AlertTriangle, AlertCircle, Clock, Volume2, Shield, Palette, Layers, Monitor, RotateCcw, Smartphone, Zap, FileJson, Share2, Search, Database, FlaskConical, MessageSquare, Check, X, Download } from 'lucide-react';
import { resolveApkDownloadUrl, triggerApkDownload } from '../../utils/apkDownloader';
import { cn } from '../../lib/utils';
import { cureBentoDirectional } from '../../lib/cureMotion';
import { updateDoc, doc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getEffectiveUid } from '../../lib/utils';
import toast from 'react-hot-toast';
import i18n from '../../i18n';
import { dbService } from '../../services/databaseService';
import { Capacitor } from '@capacitor/core';


import { motion, AnimatePresence } from 'motion/react';
import { auth } from '../../lib/firebase';
import { logoutWithGuestCleanup } from '../../lib/authCleanup';
import { APP_VERSION, IS_BETA_CHANNEL } from '../../constants';
import { PWA_VERSIONS, CURRENT_OTA_REVISION } from '../../constants/versions';
import { NAV_SLOT_OPTIONS, resolveNavSlot, getNavSlotIcon } from '../../constants/navSlots';
import BottomSheet from '../common/BottomSheet';
import SegmentedButton from '../common/SegmentedButton';
import CloudPackageSync from '../CloudPackageSync';
import SettingsTransfer from '../SettingsTransfer';
import LocalSync from '../LocalSync';
import { Settings } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { useLogsStore } from '../../stores/useLogsStore';
import { useAppStore } from '../../stores/useAppStore';
import { Haptics } from '../../lib/haptics';
import { NotificationBridge } from '../../lib/notificationBridge';
import PixelSwitch from '../common/PixelSwitch';

export default function ProfileSystem({ user, settings, setSettings, isIOS, pushSupported, latestSensorLog, updates, sensorSite }: any) {
 const { t } = useTranslation();
 const queryClient = useQueryClient();

 const logs = useLogsStore((state: any) => state.logs || []);
 const [updateLoading, setUpdateLoading] = useState(false);
 const [cleaningResult, setCleaningResult] = useState<any>(null);
 const [showRodo, setShowRodo] = useState(false);
 const [showNavSlotModal, setShowNavSlotModal] = useState(false);
 const [systemTab, setSystemTab] = useState<'general' | 'appearance' | 'data'>('general');

 const isOffline = useAppStore((state) => state.isOffline);
 const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
   typeof navigator !== 'undefined' ? navigator.onLine : true
 );
 useEffect(() => {
   const handleOnline = () => setIsBrowserOnline(true);
   const handleOffline = () => setIsBrowserOnline(false);
   window.addEventListener('online', handleOnline);
   window.addEventListener('offline', handleOffline);
   return () => {
     window.removeEventListener('online', handleOnline);
     window.removeEventListener('offline', handleOffline);
   };
 }, []);
 const isFirebaseConnected = !isOffline && isBrowserOnline;

 
 // Note: any local states or functions from Profile.tsx that were used here
 // will need to be imported or recreated here.
 
 return (
 <>
 
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 animate={{ opacity: 1, x: 0 }}
 className="space-y-4 pb-20"
 >
 <SegmentedButton
   value={systemTab}
   onChange={(val) => setSystemTab(val as 'general' | 'appearance' | 'data')}
   options={[
     {
       value: 'general',
       label: t('system.tab_general', { defaultValue: 'Ogólne' }),
       icon: <Settings size={14} />,
     },
     {
       value: 'appearance',
       label: t('system.tab_appearance', { defaultValue: 'Wygląd' }),
       icon: <Palette size={14} />,
     },
     {
       value: 'data',
       label: t('system.tab_data', { defaultValue: 'Dane i System' }),
       icon: <Database size={14} />,
     },
   ]}
 />

 <AnimatePresence mode="wait" initial={false}>
 {systemTab === 'general' && (
 <motion.div
   key="system-general"
   initial={false}
   animate={{ opacity: 1 }}
   exit={{ opacity: 0 }}
   transition={{ duration: 0.12 }}
   className="space-y-4 lg:grid lg:grid-cols-12 lg:gap-5 lg:space-y-0 lg:items-start"
 >
 {/* Follower Mode (Tryb Obserwatora) */}
 <div
 style={cureBentoDirectional('left', 40, !settings?.ecoMode).style}
 className={cn(
 "rounded-[1.75rem] sm:rounded-[2.25rem] p-4 sm:p-6 border shadow-xl space-y-4 lg:col-span-4 min-w-0",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-0",
 cureBentoDirectional('left', 40, !settings?.ecoMode).className
 )}
 >
 <div className="flex items-center gap-4">
 <div className="bg-sky-500/10 p-3 rounded-2xl text-cyan-500">
 <Activity size={24} />
 </div>
 <div>
 <h3 className="font-black text-sm uppercase tracking-wider dark:text-white leading-none">
 
 {t('auto.tryb_śledzący_tylko_odczyt', { defaultValue: i18n.t('auto.tryb_sledzacy_tylko_odczy', { defaultValue: "Tryb Śledzący (Tylko Odczyt)" }) })}
 </h3>
 <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
 
 {t('auto.dla_obserwatorów_followers', { defaultValue: i18n.t('auto.dla_obserwatorow_follower', { defaultValue: "Dla obserwatorów (followers)" }) })}
 </p>
 </div>
 </div>

 <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed text-left">
 
 {t('auto.wyłącz_funkcje_zapisywania_bolusy_p', { defaultValue: i18n.t('auto.wylacz_funkcje_zapisywani', { defaultValue: "Wyłącz funkcje zapisywania (bolusy, posiłki, modyfikacje) oraz ukryj zaawansowane analizy. Aplikacja stanie się czystym podglądem wyników i wykresów – idealne rozwiązanie dla członków rodziny i śledzących." }) })}
 </p>

 <div className="flex items-center justify-between pt-2">
 <div className="text-left">
 <p className="text-[11px] font-black uppercase dark:text-white">{t('auto.aktywuj_tryb', { defaultValue: 'Aktywuj tryb' })}</p>
 </div>
 <PixelSwitch
  checked={Boolean(settings.followerMode)}
  activeColor="bg-sky-500"
  onChange={async (newVal) => {
    const isFollower = newVal;
    const updated = { ...settings, followerMode: isFollower };
    setSettings(updated);
    const uid = getEffectiveUid(user!);
    if (uid) {
      try {
        await setDoc(
          doc(db, "users", uid, "settings", "profile"),
          { followerMode: isFollower },
          { merge: true }
        );
      } catch (e) {
        console.warn("Could not sync followerMode to Firestore", e);
      }
    }
    
    if (isFollower) {
      toast.success(i18n.t('auto.wlaczono_tryb_sledzacy', { defaultValue: i18n.t('auto.wlaczono_tryb_sledzacy', { defaultValue: "Włączono Tryb Śledzący" }) }));
    } else {
      toast.success(i18n.t('auto.wylaczono_tryb_sledzacy', { defaultValue: i18n.t('auto.wylaczono_tryb_sledzacy', { defaultValue: "Wyłączono Tryb Śledzący" }) }));
    }
  }}
 />
 </div>
 </div>

 {/* System & Experience Section */}
 <div
 style={cureBentoDirectional('right', 130, !settings?.ecoMode).style}
 className={cn(
 "rounded-[1.75rem] sm:rounded-[2.25rem] p-4 sm:p-6 border shadow-xl space-y-4 lg:col-span-8 min-w-0",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-white dark:bg-slate-900 border-0",
 cureBentoDirectional('right', 130, !settings?.ecoMode).className
 )}
 >
 <div className="flex items-center gap-3 mb-1">
 <div className="p-2.5 bg-violet-500/10 text-violet-600 rounded-2xl">
 <Settings size={20} />
 </div>
 <div className="text-left">
 <h3 className="text-base font-black dark:text-white leading-tight">
 
 {t('auto.system_i_wygląd', { defaultValue: i18n.t('auto.system_i_wyglad', { defaultValue: "System" }) })}
 </h3>
 <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
 
 {t('auto.personalizacja', { defaultValue: 'Personalizacja' })}
 </p>
 </div>
 </div>

 <div className="space-y-4">
 {/* Language Selector */}
 <div className="group flex items-center justify-between p-5 bg-blue-50/90 dark:bg-blue-500/10 rounded-[2rem] border-0 shadow-xs transition-all hover:shadow-md">
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/30 text-blue-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <Globe size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-blue-500 leading-tight">
 {t('auto.jezyk_aplikacji', { defaultValue: i18n.t('auto.jezyk_aplikacji', { defaultValue: "Język aplikacji" }) })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 {t('auto.wybierz_jezyk_interfejsu', { defaultValue: i18n.t('auto.wybierz_jezyk_interfejsu', { defaultValue: "Wybierz język interfejsu (Polski / English)" }) })}
 </p>
 </div>
 </div>
 <div className="flex bg-slate-200 dark:bg-slate-700 rounded-full p-1">
 <button
 onClick={() => i18n.changeLanguage('pl')}
 className={cn(
 "px-3 py-1 rounded-full text-xs font-bold transition-all",
 i18n.language === 'pl' ? "bg-white dark:bg-slate-800 text-blue-500 shadow-sm" : "text-slate-500"
 )}
 >
 PL
 </button>
 <button
 onClick={() => i18n.changeLanguage('en')}
 className={cn(
 "px-3 py-1 rounded-full text-xs font-bold transition-all",
 i18n.language === 'en' ? "bg-white dark:bg-slate-800 text-blue-500 shadow-sm" : "text-slate-500"
 )}
 >
 EN
 </button>
 </div>
 </div>
 </div>

 {/* Toggles */}
 <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
 <div className="group flex items-center justify-between p-5 bg-amber-50/90 dark:bg-amber-500/10 rounded-[2rem] border-0 shadow-xs transition-all hover:shadow-md">
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <Baby size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-amber-500 leading-tight">
 
 {t('auto.tryb_dziecka', { defaultValue: 'Tryb Dziecka' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 
 {t('auto.aktywuje_wirtualnego_zwierzaka_glik', { defaultValue: 'Aktywuje wirtualnego zwierzaka Gliko' })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={Boolean(settings.childMode)}
   activeColor="bg-amber-500"
   onChange={async (newVal) => {
     setSettings((prev: any) => ({ ...prev, childMode: newVal }));
     if (user) {
       try {
         await setDoc(
           doc(db, "users", getEffectiveUid(user), "settings", "profile"),
           { childMode: newVal },
           { merge: true }
         );
       } catch (e) {
         console.error("Błąd zapisu childMode do settings/profile", e);
       }
       queryClient.invalidateQueries({ queryKey: ['userSettings'] });
     }
   }}
 />
 </div>

 <div
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <Smartphone size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-white leading-tight">
 
 {t('auto.status_pompy_na_pulpicie', { defaultValue: 'Status Pompy (Pulpit)' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 
 {t('auto.monitoruj_baterie_telefon', { defaultValue: "Monitoruj baterię telefonu i osprzętu na pulpicie" })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={settings.showPumpWidget !== false}
   activeColor="bg-accent-500"
   onChange={async (newVal) => {
     setSettings((prev: any) => ({
       ...prev,
       showPumpWidget: newVal,
     }));
     if (user)
       await setDoc(
         doc(
           db,
           "users",
           getEffectiveUid(user),
           "settings",
           "profile",
         ),
         { showPumpWidget: newVal },
         { merge: true },
       );
   }}
 />
 </div>

 {/* Informacje o cukrach na pasku powiadomień Androida */}
 <div
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <Bell size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-white leading-tight">
 {t('auto.informacje_o_cukrach_na_pasku', { defaultValue: 'Informacje o cukrach na pasku powiadomień' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 {t('auto.powiadomienia_na_systemowym_pasku_opis', { defaultValue: 'Bieżący poziom cukru i alerty na pasku stanu w telefonie' })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={settings.apkSystemNotificationsEnabled ?? true}
   activeColor="bg-emerald-500"
   onChange={async (targetState) => {
     setSettings((prev: any) => ({
       ...prev,
       apkSystemNotificationsEnabled: targetState,
     }));
     localStorage.setItem("apkSystemNotificationsEnabled", targetState ? "true" : "false");

     if (user) {
       await setDoc(
         doc(db, "users", getEffectiveUid(user), "settings", "profile"),
         { apkSystemNotificationsEnabled: targetState },
         { merge: true },
       );
     }

     if (Capacitor.isNativePlatform()) {
       try {
         await NotificationBridge.setOngoingNotificationEnabled({ enabled: targetState });
       } catch (e) {
         console.warn("Failed setting ongoing notification on Android:", e);
       }
     }

     toast.success(targetState ? t('auto.notif_bar_on', { defaultValue: 'Włączono informacje o cukrach na pasku powiadomień' }) : t('auto.notif_bar_off', { defaultValue: 'Wyłączono informacje o cukrach na pasku powiadomień' }));
   }}
 />
 </div>

 {Capacitor.isNativePlatform() && (
  <div
    className={cn(
      "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
      settings.glassmorphismEnabled
        ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
        : "bg-slate-50 dark:bg-slate-800/50 border-0",
    )}
  >
    <div className="flex items-center gap-4">
      <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
        <Moon size={22} />
      </div>
      <div className="text-left">
        <p className="text-sm font-black dark:text-white leading-tight">
          {t('auto.wygaszacz_ekranu_ladowanie', { defaultValue: "Wygaszacz podczas ładowania" })}
        </p>
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight mt-1">
          {t('auto.wygaszacz_ekranu_opis', { defaultValue: "Zegar Nocny OLED z odczytem cukru (systemowy Daydream Androida)" })}
        </p>
      </div>
    </div>
    <button
      onClick={async () => {
        Haptics.light();
        try {
          await NotificationBridge.openDreamSettings();
          toast.success(
            i18n.language.startsWith('pl')
              ? 'Otwarto ustawienia wygaszacza Androida. Wybierz GlikoControl jako wygaszacz.'
              : 'Opened Android screen saver settings. Select GlikoControl.',
            { duration: 4000 }
          );
        } catch (e) {
          console.warn("Failed to open dream settings:", e);
        }
      }}
      className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs font-black uppercase tracking-wider transition-all border border-indigo-200 dark:border-indigo-500/20 active:scale-95 shrink-0"
    >
      {t('auto.otworz_ustawienia', { defaultValue: "Ustawienia" })}
    </button>
  </div>
 )}

 <div
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <Utensils size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-white leading-tight">
 
 {t('auto.widżet_posiłku', { defaultValue: i18n.t('auto.widzet_posilku', { defaultValue: "Widżet Posiłku" }) })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 
 {t('auto.wymuś_pokazywanie_aktywnego_posiłku', { defaultValue: i18n.t('auto.wymus_pokazywanie_aktywne', { defaultValue: "Wymuś pokazywanie aktywnego posiłku po wchłonięciu" }) })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={Boolean(settings.showMealWidget)}
   activeColor="bg-amber-500"
   onChange={async (newVal) => {
     setSettings((prev: any) => ({
       ...prev,
       showMealWidget: newVal,
     }));
     if (user)
       await setDoc(
         doc(
           db,
           "users",
           getEffectiveUid(user),
           "settings",
           "profile",
         ),
         { showMealWidget: newVal },
         { merge: true },
       );
   }}
 />
 </div>

 {/* Pływająca Pigułka Czatu */}
 <div
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <MessageSquare size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-white leading-tight">
 {t('system.floating_chat_title', { defaultValue: 'Pływająca pigułka czatu' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 {t('system.floating_chat_desc', { defaultValue: 'Szybki dostęp do asystenta AI z każdego ekranu' })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={settings.floatingChatEnabled !== false}
   activeColor="bg-accent-500"
   onChange={async (newVal) => {
     setSettings((prev: any) => ({
       ...prev,
       floatingChatEnabled: newVal,
     }));
     if (user)
       await setDoc(
         doc(
           db,
           "users",
           getEffectiveUid(user),
           "settings",
           "profile",
         ),
         { floatingChatEnabled: newVal },
         { merge: true },
       );
   }}
 />
 </div>

 {/* Czwarty przycisk dolnego paska */}
 <div
 onClick={() => {
 Haptics.light();
 setShowNavSlotModal(true);
 }}
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md cursor-pointer",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 {getNavSlotIcon(resolveNavSlot(settings.customNavSlot, !!settings.childMode, settings.treatmentMode).iconName, 22)}
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-white leading-tight">
 {t('system.custom_nav_slot_title', { defaultValue: 'Czwarty przycisk dolnego paska' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 {t(resolveNavSlot(settings.customNavSlot, !!settings.childMode, settings.treatmentMode).labelKey, { defaultValue: resolveNavSlot(settings.customNavSlot, !!settings.childMode, settings.treatmentMode).defaultLabel })}
 </p>
 </div>
 </div>
 <div className="flex items-center gap-2">
 <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/40 px-3 py-1 rounded-xl">
 {t(resolveNavSlot(settings.customNavSlot, !!settings.childMode, settings.treatmentMode).labelKey, { defaultValue: resolveNavSlot(settings.customNavSlot, !!settings.childMode, settings.treatmentMode).defaultLabel })}
 </span>
 <ChevronRight size={18} className="text-slate-400 group-hover:translate-x-1 transition-transform" />
 </div>
 </div>

 <div
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-900/30 text-slate-500 dark:text-slate-400 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <Zap size={22} />
 </div>
 <div className="text-left">
 <p className="text-sm font-black dark:text-white leading-tight">
 
 {t('auto.haptyka', { defaultValue: 'Haptyka' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
 
 {t('auto.wibracje_przy_klikaniu_przycisków', { defaultValue: i18n.t('auto.wibracje_przy_klikaniu_pr', { defaultValue: "Wibracje przy klikaniu przycisków" }) })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={localStorage.getItem("gliko_haptics_enabled") !== "false"}
   activeColor="bg-accent-500"
   onChange={(newVal) => {
     localStorage.setItem("gliko_haptics_enabled", String(newVal));
     window.dispatchEvent(new Event("storage"));
     setSettings({ ...settings });
   }}
 />
 </div>

 {/* GlikoSense & Pogoda */}
 <div
 className={cn(
 "group flex items-center justify-between p-5 rounded-[2rem] border transition-all hover:shadow-md",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-4">
 <div className="w-12 h-12 rounded-2xl bg-teal-100 dark:bg-teal-900/30 text-teal-500 flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
 <CloudRain size={22} />
 </div>
 <div className="text-left max-w-[150px] sm:max-w-none">
 <p className="text-sm font-black dark:text-white leading-tight">
 
 {t('auto.glikosense_pogoda', { defaultValue: 'GlikoSense & Pogoda' })}
 </p>
 <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight flex-wrap">
 
 {t('auto.zaawansowane_analizowanie_i_przewid', { defaultValue: i18n.t('auto.zaawansowane_analizowanie', { defaultValue: "Zaawansowane analizowanie i przewidywanie rzepływu glikemii w oparciu o warunki pogodowe i biomet." }) })}
 </p>
 </div>
 </div>
 <PixelSwitch
   checked={Boolean(settings.weatherNeuralEnabled)}
   activeColor="bg-teal-500"
   onChange={async (newVal) => {
     setSettings((prev: any) => ({
       ...prev,
       weatherNeuralEnabled: newVal,
     }));
     if (user)
       await setDoc(
         doc(
           db,
           "users",
           getEffectiveUid(user),
           "settings",
           "profile",
         ),
         { weatherNeuralEnabled: newVal },
         { merge: true },
       );
   }}
 />
 </div>
 </div>
 </div>
 </motion.div>
 )}

 {systemTab === 'appearance' && (
 <motion.div
   key="system-appearance"
   initial={false}
   animate={{ opacity: 1 }}
   exit={{ opacity: 0 }}
   transition={{ duration: 0.12 }}
   className="space-y-4"
 >
 {/* Visual Appearance Cards */}
 <div
 className={cn(
 "p-4 sm:p-6 rounded-[1.75rem] sm:rounded-[2.25rem] border space-y-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0 lg:items-start",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div
   style={cureBentoDirectional('left', 40, !settings?.ecoMode).style}
   className={cn("space-y-3 lg:col-span-5 min-w-0", cureBentoDirectional('left', 40, !settings?.ecoMode).className)}
 >
 <div className="flex items-center gap-2 px-2 text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">
 <Palette size={14} className="text-accent-500" /> {t('auto.akcent_kolorystyczny', { defaultValue: 'Akcent Kolorystyczny' })}
 </div>
 <div className="flex items-center gap-4 px-2 overflow-x-auto scrollbar-none py-2">
 {["indigo", "emerald", "rose", "amber", "violet"].map(
 (color) => (
 <button
 key={color}
 onClick={async () => {
 setSettings((prev) => ({
 ...prev,
 accentColor: color,
 }));
 if (user)
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 { accentColor: color },
 { merge: true },
 );
 queryClient.invalidateQueries({ queryKey: ['userSettings'] });
 }}
 className={cn(
 "w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center transition-all relative",
 settings.accentColor === color ||
 (!settings.accentColor && color === "indigo")
 ? "scale-110 shadow-xl ring-2 ring-white dark:ring-slate-900 ring-offset-2"
 : "opacity-40 scale-90 hover:opacity-100 hover:scale-100",
 color === "indigo"
 ? "bg-indigo-500 shadow-indigo-500/20"
 : color === "emerald"
 ? "bg-emerald-500 shadow-emerald-500/20"
 : color === "rose"
 ? "bg-rose-500 shadow-rose-500/20"
 : color === "amber"
 ? "bg-amber-500 shadow-amber-500/20"
 : "bg-violet-500 shadow-violet-500/20",
 )}
 >
 {(settings.accentColor === color ||
 (!settings.accentColor && color === "indigo")) && (
 <div className="w-2 h-2 rounded-full bg-white animate-bounce" />
 )}
 </button>
 ),
 )}
 </div>
 </div>

 <div className="h-px bg-slate-200 dark:bg-slate-700 lg:hidden" />

 <div
   style={cureBentoDirectional('right', 130, !settings?.ecoMode).style}
   className={cn("space-y-3 lg:col-span-7 min-w-0", cureBentoDirectional('right', 130, !settings?.ecoMode).className)}
 >
 <div className="flex items-center gap-2 px-2 text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">
 <Moon size={14} className="text-violet-500" /> {t('auto.tryb_jasny_ciemny', { defaultValue: 'Tryb Jasny / Ciemny' })}
 </div>
 <div className="grid grid-cols-3 gap-3">
 {[
 { id: "light", label: i18n.t('auto.jasny', { defaultValue: 'Jasny' }), icon: <Sun size={18} /> },
 { id: "dark", label: i18n.t('auto.ciemny', { defaultValue: 'Ciemny' }), icon: <Moon size={18} /> },
 {
 id: "system",
 label: i18n.t('auto.auto', { defaultValue: 'Auto' }),
 icon: <RefreshCw size={18} />,
 },
 ].map((t) => (
 <button
 key={t.id}
 onClick={async () => {
 const newTheme = t.id as "light" | "dark" | "system";
 const updated = { ...settings, theme: newTheme };
 setSettings(updated);
 localStorage.setItem("theme", newTheme);
 localStorage.setItem("glikocontrol_user_settings", JSON.stringify(updated));
 if (user)
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 { theme: newTheme },
 { merge: true },
 );
 queryClient.invalidateQueries({ queryKey: ['userSettings'] });
 }}
 className={cn(
 "flex flex-col items-center justify-center gap-2 p-4 rounded-2xl transition-all border",
 settings.theme === t.id ||
 (!settings.theme && t.id === "light")
 ? "bg-slate-900 border-slate-900 text-white shadow-xl dark:bg-white dark:border-white dark:text-slate-900"
 : "bg-white border-transparent text-slate-400 hover:bg-slate-50 dark:bg-slate-800",
 )}
 >
 {t.icon}
 <span className="text-[8px] font-black uppercase tracking-widest">
 {t.label}
 </span>
 </button>
 ))}
 </div>
 </div>

 {(settings.theme === "dark" || settings.theme === "system") && (
 <div className="space-y-3 lg:col-span-5 min-w-0 animate-in fade-in slide-in-from-top-2 duration-300">
 <div className="flex items-center gap-2 px-2 text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">
 <LucideLock size={18} className="text-slate-400" /> {t('auto.styl_tła_ciemnego', { defaultValue: i18n.t('auto.styl_tla_ciemnego', { defaultValue: "Styl Tła Ciemnego" }) })}
 </div>
 <div className="grid grid-cols-2 gap-3">
 {[
 { id: "default", label: i18n.t('auto.głęboki_grafit', { defaultValue: i18n.t('auto.gleboki_grafit', { defaultValue: "Głęboki Grafit" }) }) },
 { id: "true-black", label: i18n.t('auto.prawdziwa_czerń', { defaultValue: i18n.t('auto.prawdziwa_czern', { defaultValue: "Prawdziwa Czerń" }) }) },
 ].map((option) => (
 <button
 key={option.id}
 onClick={async () => {
 const val = option.id as any;
 try { localStorage.setItem("bgOption", val); } catch {}
 document.documentElement.setAttribute("data-bg", val);
 setSettings((prev) => ({ ...prev, bgOption: val }));
 if (user)
 await setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 { bgOption: val },
 { merge: true },
 );
 queryClient.invalidateQueries({ queryKey: ['userSettings'] });
 }}
 className={cn(
 "py-4 rounded-2xl border transition-all text-left px-5",
 (!settings.bgOption && option.id === "default") ||
 settings.bgOption === option.id
 ? "bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-900"
 : "bg-white border-transparent text-slate-400 dark:bg-slate-800",
 )}
 >
 <p className="text-[10px] font-black uppercase tracking-widest leading-tight">
 {option.label}
 </p>
 <p className="text-[8px] font-medium opacity-60">
 
 {t('auto.tryb', { defaultValue: 'Tryb' })}{" "}
 {option.id === "true-black" ? "OLED" : "Neutral"}
 </p>
 </button>
 ))}
 </div>
 </div>
 )}
 </div>

 {/* UI Theme Selection Section */}
 <div className="pt-6 space-y-4">
 <div className="flex items-center gap-2 px-2 text-[10px] font-black uppercase text-slate-400 tracking-[0.2em]">
 <Sparkles size={18} className="text-pink-500" /> {t('auto.styl_interfejsu', { defaultValue: 'Styl Interfejsu' })}
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
 {[
 { id: 'default', label: i18n.t('auto.standard', { defaultValue: 'Standard' }), desc: i18n.t('auto.klasyczny_minimalizm', { defaultValue: 'Klasyczny minimalizm' }) },
 { id: 'glass', label: i18n.t('auto.efekt_szkła', { defaultValue: i18n.t('auto.efekt_szkla', { defaultValue: "Efekt Szkła" }) }), desc: i18n.t('auto.rozmycie_i_przezroczystości', { defaultValue: i18n.t('auto.rozmycie_i_przezroczystos', { defaultValue: "Rozmycie i przezroczystości" }) }) },
 { id: 'material3', label: i18n.t('auto.material_3', { defaultValue: 'Material 3' }), desc: i18n.t('auto.styl_systemu_android', { defaultValue: 'Styl systemu Android' }) }
 ].map((style) => (
 <button
 key={style.id}
 onClick={async () => {
 const glass = style.id === 'glass';
 const material = style.id === 'material3';
 const dynamic = style.id === 'material3';
 
 setSettings((prev: any) => ({
 ...prev,
 glassmorphismEnabled: glass,
 material3Enabled: material,
 dynamicColorsEnabled: dynamic,
 }));
 localStorage.setItem("glassmorphismEnabled", String(glass));
 localStorage.setItem("material3Enabled", String(material));
 localStorage.setItem("dynamicColorsEnabled", String(dynamic));
 
 if (user) {
 const uid = getEffectiveUid(user);
 const updates = { glassmorphismEnabled: glass, material3Enabled: material, dynamicColorsEnabled: dynamic };
 await setDoc(
 doc(db, "users", uid, "settings", "profile"),
 updates,
 { merge: true }
 );
 queryClient.setQueryData(['userSettings', uid], (old: any) => ({
 ...(old || {}),
 ...updates,
 }));
 queryClient.invalidateQueries({ queryKey: ['userSettings'] });
 }
 }}
 className={cn(
 "flex flex-col items-start p-4 rounded-2xl border transition-all text-left",
 (style.id === 'default' && !settings.glassmorphismEnabled && !settings.material3Enabled) ||
 (style.id === 'glass' && settings.glassmorphismEnabled) ||
 (style.id === 'material3' && settings.material3Enabled)
 ? "bg-accent-500/10 border-accent-500/50 text-accent-700 dark:text-accent-400"
 : "bg-white dark:bg-slate-800 border-transparent text-slate-500 dark:text-slate-400 opacity-70 hover:opacity-100"
 )}
 >
 <span className="text-xs font-black uppercase tracking-wider mb-1">
 {style.label}
 </span>
 <span className="text-[9px] font-bold opacity-70 leading-tight">
 {style.desc}
 </span>
 </button>
 ))}
 </div>

          {/* Inset Grouped Settings: Styl i Wydajność */}
          <div className={cn(
            "pixel-inset-group border mt-4 overflow-hidden lg:grid lg:grid-cols-3 lg:divide-x lg:divide-y-0 lg:divide-slate-200/70 dark:lg:divide-slate-700/70",
            settings.glassmorphismEnabled
              ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
              : "bg-white dark:bg-slate-800/80 border-0 shadow-xs"
          )}>
            {/* Dynamic Colors Item */}
            <div className="pixel-inset-item flex items-center justify-between p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-accent-500/10 flex items-center justify-center text-accent-500 shrink-0">
                  <Sparkles size={20} />
                </div>
                <div className="text-left">
                  <p className="text-sm font-black dark:text-white leading-tight">{t('auto.dynamiczne_kolory', { defaultValue: 'Dynamiczne Kolory' })}</p>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{t('auto.dopasowuje_kolory_aplikacji_do_twoj', { defaultValue: 'Dopasowuje kolory aplikacji do Twojej tapety' })}</p>
                </div>
              </div>
              <PixelSwitch
                checked={Boolean(settings.dynamicColorsEnabled)}
                activeColor="bg-accent-500"
                onChange={async (newVal) => {
                  const updated = {
                    ...settings,
                    dynamicColorsEnabled: newVal,
                    material3Enabled: newVal ? settings.material3Enabled : false
                  };
                  setSettings(updated);
                  localStorage.setItem("dynamicColorsEnabled", String(newVal));
                  if (!newVal) localStorage.setItem("material3Enabled", "false");
                  localStorage.setItem("glikocontrol_user_settings", JSON.stringify(updated));

                  if (user) {
                    const uid = getEffectiveUid(user);
                    const updates: any = { dynamicColorsEnabled: newVal };
                    if (!newVal) updates.material3Enabled = false;
                    await setDoc(
                      doc(db, "users", uid, "settings", "profile"),
                      updates,
                      { merge: true }
                    );
                    queryClient.setQueryData(['userSettings', uid], (old: any) => ({
                      ...(old || {}),
                      ...updates,
                    }));
                    queryClient.invalidateQueries({ queryKey: ['userSettings'] });
                  }
                }}
              />
            </div>

            {/* Eco Mode Item */}
            <div className="pixel-inset-item flex items-center justify-between p-4 sm:p-5">
              <div className="text-left pr-3">
                <h3 className="text-sm font-black dark:text-white leading-tight">{t('auto.tryb_eko_maksymalna_wydajność', { defaultValue: i18n.t('auto.tryb_eko_maksymalna_wydaj', { defaultValue: "Tryb Eko (Maksymalna wydajność)" }) })}</h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{t('auto.wyłącza_animacje_cienie_oraz_rozmyc', { defaultValue: i18n.t('auto.wylacza_animacje_cienie_o', { defaultValue: "Wyłącza animacje, cienie oraz rozmycia szklane by przyspieszyć działanie." }) })}</p>
              </div>
              <PixelSwitch
                checked={Boolean(settings.ecoMode)}
                activeColor="bg-accent-500"
                onChange={async (newVal) => {
                  setSettings(prev => ({ ...prev, ecoMode: newVal }));
                  localStorage.setItem("ecoMode", String(newVal));
                  if (user) {
                    await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { ecoMode: newVal }, { merge: true });
                    queryClient.invalidateQueries({ queryKey: ["userSettings"] });
                  }
                }}
              />
            </div>

            {/* At a Glance Item */}
            <div className="pixel-inset-item flex items-center justify-between p-4 sm:p-5">
              <div className="text-left pr-3">
                <h3 className="text-sm font-black dark:text-white leading-tight">{t('system.at_a_glance_title', { defaultValue: 'Pasek «W skrócie»' })}</h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{t('system.at_a_glance_desc', { defaultValue: 'Inteligentny pasek na górze pulpitu informujący o stoperze, osprzęcie i stanie cukru' })}</p>
              </div>
              <PixelSwitch
                checked={settings.atAGlanceEnabled ?? true}
                activeColor="bg-accent-500"
                onChange={async (newVal) => {
                  setSettings(prev => ({ ...prev, atAGlanceEnabled: newVal }));
                  localStorage.setItem("atAGlanceEnabled", String(newVal));
                  if (user) {
                    await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { atAGlanceEnabled: newVal }, { merge: true });
                    queryClient.invalidateQueries({ queryKey: ["userSettings"] });
                  }
                }}
              />
            </div>

            {/* Search icon inside At a Glance */}
            <div className={cn(
              "pixel-inset-item flex items-center justify-between p-4 sm:p-5 pl-6 sm:pl-8 transition-opacity",
              !(settings.atAGlanceEnabled ?? true) && "opacity-50 pointer-events-none"
            )}>
              <div className="text-left pr-3">
                <h3 className="text-xs font-black dark:text-white leading-tight">
                  {t('system.glance_search_title', { defaultValue: 'Wyszukiwarka w pasku «W skrócie»' })}
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('system.glance_search_desc', { defaultValue: 'Pokazuje ikonę lupy do szybkiego wyszukiwania funkcji i ustawień po słowach kluczowych' })}
                </p>
              </div>
              <PixelSwitch
                checked={settings.glanceSearchEnabled ?? (localStorage.getItem("glanceSearchEnabled") !== "false")}
                activeColor="bg-sky-500"
                onChange={async (newVal) => {
                  setSettings(prev => ({ ...prev, glanceSearchEnabled: newVal }));
                  localStorage.setItem("glanceSearchEnabled", String(newVal));
                  if (user) {
                    await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { glanceSearchEnabled: newVal }, { merge: true });
                    queryClient.invalidateQueries({ queryKey: ["userSettings"] });
                  }
                }}
              />
            </div>

            {/* Cure Context Card Item */}
            <div className="pixel-inset-item flex items-center justify-between p-4 sm:p-5">
              <div className="text-left pr-3">
                <h3 className="text-sm font-black dark:text-white leading-tight">{t('system.cure_title', { defaultValue: 'Karta kontekstowa «Cure» (2.0)' })}</h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{t('system.cure_desc', { defaultValue: 'Ucząca się karta w Dashboardzie 2.0 pokazująca najważniejsze dane i wzorce na dany moment' })}</p>
              </div>
              <PixelSwitch
                checked={settings.cureEnabled ?? (localStorage.getItem("cureEnabled") !== "false")}
                activeColor="bg-accent-500"
                onChange={async (newVal) => {
                  setSettings(prev => ({ ...prev, cureEnabled: newVal }));
                  localStorage.setItem("cureEnabled", String(newVal));
                  if (user) {
                    await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { cureEnabled: newVal }, { merge: true });
                    queryClient.invalidateQueries({ queryKey: ["userSettings"] });
                  }
                }}
              />
            </div>
          </div>
        </div>
        </motion.div>
        )}

 {systemTab === 'data' && (
 <motion.div
   key="system-data"
   initial={false}
   animate={{ opacity: 1 }}
   exit={{ opacity: 0 }}
   transition={{ duration: 0.12 }}
   className="space-y-4"
 >
 {/* Program Testów Beta OTA + Ostrzeżenie obok siebie (6/12 + 6/12) */}
 <div className="space-y-3 lg:grid lg:grid-cols-12 lg:gap-4 lg:space-y-0 lg:items-start mt-4">
 <div
 style={cureBentoDirectional('left', 40, !settings?.ecoMode).style}
 className={cn(
 "lg:col-span-7 min-w-0 p-4 sm:p-5 rounded-[1.75rem] sm:rounded-[2.25rem] border transition-all relative overflow-hidden",
 settings.betaProgram
 ? "bg-accent-500/10 dark:bg-accent-500/15 border-accent-500/30 shadow-sm"
 : settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 cureBentoDirectional('left', 40, !settings?.ecoMode).className
 )}
 >
 <div className="flex items-start justify-between gap-4">
 <div className="flex items-start gap-3.5">
 <div className={cn(
 "p-3 rounded-2xl shrink-0 mt-0.5 transition-colors",
 settings.betaProgram ? "bg-accent-600 text-white shadow-sm" : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
 )}>
 <FlaskConical size={22} />
 </div>
 <div className="flex flex-col gap-1 text-left">
 <div className="flex items-center gap-2 flex-wrap">
 <h3 className="text-sm font-black dark:text-white leading-tight">
 {t('auto.program_testow_beta', { defaultValue: 'Program Testów Beta' })}
 </h3>
 <span className={cn(
 "px-2 py-0.5 text-[9px] font-black uppercase tracking-wider rounded-full border",
 settings.betaProgram 
 ? "bg-pink-500/20 text-pink-600 dark:text-pink-400 border-pink-500/30 animate-pulse"
 : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 border-0"
 )}>
 {settings.betaProgram ? t('auto.kanal_beta_aktywny', { defaultValue: 'Kanał Beta Aktywny' }) : t('auto.wersja_stabilna', { defaultValue: 'Kanał Stabilny' })}
 </span>
 </div>
 <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium leading-relaxed mt-0.5">
 {t('auto.opis_programu_beta', { defaultValue: 'Otrzymuj najnowsze eksperymentalne funkcje i poprawki OTA szybciej niż inni bezpośrednio z gałęzi testowej.' })}
 </p>
 </div>
 </div>

              <PixelSwitch
                checked={Boolean(settings.betaProgram)}
                activeColor="bg-pink-500"
                className="shrink-0 mt-1"
                onChange={async (newVal) => {
                  const isBeta = newVal;
                  setSettings(prev => ({ ...prev, betaProgram: isBeta }));
                  localStorage.setItem("betaProgramEnabled", String(isBeta));
                  if (!isBeta) {
                    localStorage.removeItem("gliko_beta_channel");
                    localStorage.removeItem("is_beta_channel");
                  }
                  try {
                    if (Capacitor.isNativePlatform() && NotificationBridge?.syncAlertPreferences) {
                      NotificationBridge.syncAlertPreferences({ betaProgramEnabled: isBeta });
                    }
                  } catch (e) {}
                  if (user) {
                    await setDoc(doc(db, "users", getEffectiveUid(user), "settings", "profile"), { betaProgram: isBeta }, { merge: true });
                    queryClient.invalidateQueries({ queryKey: ["userSettings"] });
                  }
                  if (isBeta) {
                    toast.success(t('auto.sys_beta_on', { defaultValue: "Włączono kanał Beta! Zrestartuj aplikację, aby pobrać wersję testową." }));
                  } else {
                    toast.success(t('auto.sys_stable_on', { defaultValue: "Przywrócono kanał Stabilny." }));
                  }
                }}
              />
 </div>
 </div>

 {/* Ostrzeżenie o niestabilności */}
 <div
 style={cureBentoDirectional('right', 130, !settings?.ecoMode).style}
 className={cn(
 "lg:col-span-5 min-w-0 p-4 rounded-2xl border flex items-start gap-2.5 text-[11px] leading-relaxed transition-all h-full",
 settings.betaProgram
 ? "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-300"
 : "bg-slate-100/70 dark:bg-slate-800/40 border-slate-200/50 dark:border-slate-700/50 text-slate-500 dark:text-slate-400",
 cureBentoDirectional('right', 130, !settings?.ecoMode).className
 )}>
 <AlertTriangle size={16} className={cn("shrink-0 mt-0.5", settings.betaProgram ? "text-amber-500" : "text-slate-400")} />
 <div>
 <strong className="font-black uppercase tracking-wider block text-[10px] mb-0.5">
 {t('auto.ostrzezenie_o_niestabilnosci', { defaultValue: 'Uwaga dotycząca stabilności' })}
 </strong>
 <span>
 {t('auto.ostrzezenie_tekst_beta', { defaultValue: 'Wersje testowe (Beta) są stale rozwijane i mogą zawierać błędy, błędy wizualne lub powodować niestabilne działanie aplikacji. Włączasz na własną odpowiedzialność.' })}
 </span>
 </div>
 </div>
 </div>

 {/* Data Management Section */}
 <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 lg:items-start">
 <CloudPackageSync
 user={user}
 settings={settings}
 onImport={(s) => {
 setSettings((prev) => ({ ...prev, ...s }));
 setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 s,
 { merge: true },
 );
 toast.success(i18n.t('auto.ustawienia_zaimportowane_pomys', { defaultValue: i18n.t('auto.ustawienia_zaimportowane', { defaultValue: "Ustawienia zaimportowane pomyślnie!" }) }));
 }}
 />

 <SettingsTransfer
 settings={settings}
 onImport={(s) => {
 setSettings((prev) => ({ ...prev, ...s }));
 setDoc(
 doc(
 db,
 "users",
 getEffectiveUid(user),
 "settings",
 "profile",
 ),
 s,
 { merge: true },
 );
 toast.success(i18n.t('auto.synchronizacja_zakonczona', { defaultValue: i18n.t('auto.synchronizacja_zakonczona', { defaultValue: "Synchronizacja zakończona!" }) }));
 }}
 />

 {logs && logs.length > 0 && (
 <div className={cn(
 "p-4 rounded-2xl border flex flex-col gap-2",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700"
 )}>
 <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-2">
 <FileJson size={12} />
 Baza Danych (Local DB)
 </h4>
 <div className="flex justify-between items-center text-sm dark:text-white font-medium">
 <span>Zapisane logi:</span>
 <span className="text-indigo-600 dark:text-indigo-400">{logs.length}</span>
 </div>
 <div className="flex justify-between items-center text-sm dark:text-white font-medium">
 <span>Okres danych:</span>
 <span className="text-indigo-600 dark:text-indigo-400">
 {Math.max(1, Math.ceil((logs[0].timestamp - logs[logs.length - 1].timestamp) / (1000 * 60 * 60 * 24)))} dni
 </span>
 </div>
 <p className="text-[10px] text-slate-400 leading-tight mt-1">
 {t('auto.sys_storage_note', { defaultValue: 'Aplikacja przechowuje dane w pamięci przeglądarki. Po zalogowaniu na nowym urządzeniu pobiera 5 dni z chmury, a przy połączeniu z Nightscout pobiera historię do 34 dni.' })}
 </p>
 </div>
 )}

 <LocalSync settings={settings} />

 <a
 href="mailto:GlikoControl@proton.me"
 className={cn(
 "flex flex-col gap-2 p-5 rounded-[2rem] border transition-all hover:shadow-md cursor-pointer",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset hover:bg-white/10"
 : "bg-slate-50 dark:bg-slate-800/80 border-slate-100 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-800",
 )}
 >
 <div className="flex items-center gap-3">
 <Info className="text-accent-500" size={20} />
 <div className="flex flex-col">
 <span className="text-xs font-black dark:text-white uppercase tracking-tight">
 
 {t('auto.wsparcie_techniczne', { defaultValue: 'Wsparcie Techniczne' })}
 </span>
 <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-widest flex items-center gap-2">
 
 {t('auto.glikocontrol_proton_me', { defaultValue: 'GlikoControl@proton.me' })}
 </span>
 </div>
 </div>
 </a>
 </div>

 {/* Maintenance Tools */}
 <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
 <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center mb-2">
 
 {t('auto.administracja', { defaultValue: 'Administracja' })}
 </h3>

 <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
 <div
 className={cn(
 "p-4 rounded-2xl border flex items-center justify-between gap-2 min-w-0",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-3">
 <div
 className={cn(
 "p-2 rounded-2xl",
 isFirebaseConnected
 ? "bg-emerald-500/10 text-emerald-500"
 : "bg-rose-500/10 text-rose-500",
 )}
 >
 <Cloud size={16} />
 </div>
 <div className="text-left">
 <p className="text-[10px] font-black dark:text-white uppercase tracking-tight">
 
 {t('auto.status_firebase_cloud', { defaultValue: 'Status Firebase Cloud' })}
 </p>
 <p className="text-[8px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
 {isFirebaseConnected
 ? i18n.t('auto.polaczenie_stabilne', { defaultValue: i18n.t('auto.polaczenie_stabilne', { defaultValue: "Połączenie stabilne" }) })
 : i18n.t('auto.blad_polaczenia_offline', { defaultValue: i18n.t('auto.blad_polaczenia_offline', { defaultValue: "Błąd połączenia / Offline" }) })}
 </p>
 </div>
 </div>
 <div
 className={cn(
 "px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest",
 isFirebaseConnected
 ? "bg-emerald-500 text-white"
 : "bg-rose-500 text-white animate-pulse",
 )}
 >
 {isFirebaseConnected ? "Online" : "Offline"}
 </div>
 </div>

 <button
 onClick={async () => {
 Haptics.success();
 try {
 const info = await resolveApkDownloadUrl();
 triggerApkDownload(info.url, info.version, info.isBeta);
 if (Capacitor.isNativePlatform()) {
 toast.success(
 i18n.language?.startsWith('en')
 ? 'Downloading APK in background... Android installer will launch once ready.'
 : 'Pobieranie APK w toku... Po ukończeniu system uruchomi instalator.',
 { duration: 6000 }
 );
 } else {
 toast.success(
 i18n.language?.startsWith('en')
 ? 'APK download started! In Chrome, tap "Download anyway".'
 : 'Pobieranie APK rozpoczęte! W Chrome kliknij „Pobierz mimo to”.',
 { duration: 5000 }
 );
 }
 } catch {
 window.open('https://glikocontrol.pl/pobierz/', '_blank');
 }
 }}
 className={cn(
 "w-full p-4 rounded-2xl flex items-center justify-between text-left transition-all active:scale-95 group",
 settings.glassmorphismEnabled
 ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
 : "bg-slate-50 dark:bg-slate-800/50 border-0",
 )}
 >
 <div className="flex items-center gap-3">
 <div className="p-2 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
 <Download size={16} />
 </div>
 <div>
 <p className="text-[10px] font-black dark:text-white uppercase tracking-tight">
 {t('auto.sys_apk_title', { defaultValue: 'Pobierz Instalator APK (Android)' })}
 </p>
 <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium mt-1">
 {t('auto.sys_apk_desc', { defaultValue: 'Oficjalna aplikacja na telefon z widżetami i odczytem CGM w tle' })}
 </p>
 </div>
 </div>
 <Download size={18} className="text-slate-300 dark:text-slate-600 group-hover:text-emerald-500 transition-colors" />
 </button>

 <div className="flex flex-col gap-3">
 <button
 onClick={async () => {
 if (navigator.vibrate) navigator.vibrate(50);
 setUpdateLoading(true);
 setCleaningResult(i18n.t('auto.sprawdzanie_aktualizacji', { defaultValue: "Sprawdzanie dostępności aktualizacji..." }));
 
 try {
 const isBeta = IS_BETA_CHANNEL || localStorage.getItem("betaProgramEnabled") === "true" || localStorage.getItem("gliko_beta_channel") === "true";
 const urlsToTry = isBeta
   ? [
       'https://raw.githubusercontent.com/lukcorp83-glitch/diab/beta/version.json?t=' + Date.now(),
       'https://glikocontrol.pl/version.json?t=' + Date.now()
     ]
   : [
       'https://glikocontrol.pl/version.json?t=' + Date.now(),
       'https://raw.githubusercontent.com/lukcorp83-glitch/diab/main/version.json?t=' + Date.now()
     ];

 let remoteData: any = null;
 for (const url of urlsToTry) {
   try {
     const res = await fetch(url);
     if (res.ok) {
       const parsed = await res.json();
       if (parsed && (parsed.version || parsed.otaRevision)) {
         remoteData = parsed;
         break;
       }
     }
   } catch {
     // Spróbuj kolejny adres
   }
 }

 const isRemoteVersionNewer = (remoteVer: string, localVer: string) => {
   if (!remoteVer || !localVer) return false;
   const clean1 = remoteVer.replace(/^v/i, '').split('.').map(s => parseInt(s.replace(/\D+/g, ''), 10) || 0);
   const clean2 = localVer.replace(/^v/i, '').split('.').map(s => parseInt(s.replace(/\D+/g, ''), 10) || 0);
   for (let i = 0; i < Math.max(clean1.length, clean2.length); i++) {
     const n1 = clean1[i] || 0;
     const n2 = clean2[i] || 0;
     if (n1 > n2) return true;
     if (n1 < n2) return false;
   }
   return false;
 };

 if (remoteData) {
   const hasNewerVer = isRemoteVersionNewer(remoteData.version, APP_VERSION);
   const hasNewerOta = typeof remoteData.otaRevision === 'number' && remoteData.otaRevision > CURRENT_OTA_REVISION;
   if (!hasNewerVer && !hasNewerOta) {
     const latestMsg = i18n.t('auto.masz_juz_najnowsza_wersje', { defaultValue: "Masz już najnowszą wersję aplikacji!" });
     toast.success(latestMsg);
     setCleaningResult(latestMsg);
     setUpdateLoading(false);
     return;
   }
 }

 setCleaningResult(i18n.t('auto.czyszczenie_pamieci_podrecznej', { defaultValue: i18n.t('auto.czyszczenie_pamieci_podre', { defaultValue: "Czyszczenie pamięci podręcznej i sprawdzanie aktualizacji..." }) }));

 // 1. Clear all Cache Storage
 if ('caches' in window) {
 const cacheNames = await caches.keys();
 await Promise.all(
 cacheNames.map(name => caches.delete(name))
 );
 }

 // 2. Unregister all Service Workers
 if ('serviceWorker' in navigator) {
 const registrations = await navigator.serviceWorker.getRegistrations();
 await Promise.all(
 registrations.map(reg => reg.unregister())
 );
 }

 toast.success(i18n.t('auto.pamiec_podreczna_wyczyszczona', { defaultValue: i18n.t('auto.pamiec_podreczna_wyczyszc', { defaultValue: "Pamięć podręczna wyczyszczona. Trwa pobieranie nowej wersji..." }) }));
 setCleaningResult(i18n.t('auto.ladowanie_nowej_wersji', { defaultValue: i18n.t('auto.ladowanie_nowej_wersji', { defaultValue: "Ładowanie nowej wersji..." }) }));
 
 setTimeout(() => {
 window.location.reload();
 }, 1000);
 } catch (err) {
 console.error(i18n.t('auto.blad_podczas_aktualizacji_pwa', { defaultValue: i18n.t('auto.blad_podczas_aktualizacji', { defaultValue: "Błąd podczas aktualizacji PWA:" }) }), err);
 toast.error(i18n.t('auto.wystapil_blad_podczas_czyszcze', { defaultValue: i18n.t('auto.wystapil_blad_podczas_czy', { defaultValue: "Wystąpił błąd podczas czyszczenia pamięci podręcznej." }) }));
 setTimeout(() => {
 window.location.reload();
 }, 1000);
 }
 }}
 disabled={updateLoading}
 className="flex-1 bg-slate-50 dark:bg-slate-800 border border-transparent text-slate-500 dark:text-slate-400 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-100 transition-all flex items-center justify-center gap-2 glass-target"
 >
 <RefreshCw
 size={14}
 className={cn(updateLoading && "animate-spin")}
 />
 
 {t('auto.aktualizuj_v', { defaultValue: 'Aktualizuj v' })}{APP_VERSION}
 </button>
 </div>

 {cleaningResult && (
 <p className="text-center text-[9px] font-bold text-rose-500 uppercase tracking-widest px-4">
 {cleaningResult}
 </p>
 )}
 </div>
 </div>

 {/* RODO / Privacy Detail */}
 <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
 <button
 onClick={() => {
   Haptics.light();
   setShowRodo(!showRodo);
 }}
 className="w-full flex items-center justify-between p-2 text-[10px] font-black text-slate-400 hover:text-slate-600 transition-colors uppercase tracking-[0.2em]"
 >
 <div className="flex items-center gap-2">
 <ShieldCheck size={14} /> {t('auto.prywatność_i_rodo', { defaultValue: i18n.t('auto.prywatnosc_i_rodo', { defaultValue: "Prywatność i RODO" }) })}
 </div>
 <ChevronRight
 size={14}
 className={cn(
 "transition-transform",
 showRodo && "rotate-90",
 )}
 />
 </button>
 <AnimatePresence initial={false}>
 {showRodo && (
 <motion.div
 initial={{ height: 0, opacity: 0 }}
 animate={{ height: "auto", opacity: 1 }}
 exit={{ height: 0, opacity: 0 }}
 transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
 className="overflow-hidden pt-4 space-y-4 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed text-left"
 >
 <div className="p-4 bg-slate-100/80 dark:bg-slate-900/60 rounded-2xl border-0 shadow-xs space-y-3">
 <p>
 <span className="font-black text-slate-700 dark:text-slate-200 uppercase text-[9px]">
 
 {t('auto.prywatność_przede_wszystkim', { defaultValue: i18n.t('auto.prywatnosc_przede_wszystk', { defaultValue: "Prywatność przede wszystkim:" }) })}
 </span>{" "}
 
 {t('auto.po_co_podpisywać_kałuże_imieniem_i_', { defaultValue: i18n.t('auto.po_co_podpisywac_kaluze_i', { defaultValue: "Po co podpisywać kałuże imieniem i nazwiskiem? Twoja prywatność jest dla nas priorytetem. Twoje dane są używane wyłącznie do tworzenia Twojej" }) })}{" "}
 <b>{t('auto.indywidualnej_analizy_glikemii', { defaultValue: 'indywidualnej analizy glikemii' })}</b>.
 </p>
 <p>
 <span className="font-black text-slate-700 dark:text-slate-200 uppercase text-[9px]">
 
 {t('auto.bezpieczeństwo', { defaultValue: i18n.t('auto.bezpieczenstwo', { defaultValue: "Bezpieczeństwo:" }) })}
 </span>{" "}
 
 {t('auto.dane_są_szyfrowane_i_przechowywane_', { defaultValue: i18n.t('auto.dane_sa_szyfrowane_i_prze', { defaultValue: "Dane są szyfrowane i przechowywane w infrastrukturze Firebase (Google Cloud) na terenie UE. Nigdy nie sprzedajemy Twoich danych medycznych." }) })}
 </p>
 <p>
 <span className="font-black text-slate-700 dark:text-slate-200 uppercase text-[9px]">
 {t('auto.04_retencja_danych', { defaultValue: "04. Retencja danych:" })}
 </span>{" "}
 {t('auto.retencja_danych_opis', { defaultValue: "Dane są przechowywane do momentu usunięcia konta w ustawieniach. Tymczasowe konta Gościa oraz kody parowania wygasają i są czyszczone automatycznie." })}
 </p>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>

 {/* Logout Card + Version History — obok siebie (5/12 + 7/12) na PC */}
 <div className="space-y-4 lg:grid lg:grid-cols-12 lg:gap-4 lg:space-y-0 lg:items-start">
 <div className="lg:col-span-5 min-w-0 bg-rose-500/10 p-5 sm:p-6 rounded-[1.75rem] sm:rounded-[2.25rem] border-0 text-center space-y-4 shadow-sm">
 <div className="w-16 h-16 bg-rose-500 text-white rounded-[1.5rem] flex items-center justify-center mx-auto shadow-[0_10px_40px_-10px_rgba(244,63,94,0.5)]">
 <LogOut size={32} />
 </div>
 <div>
 <h4 className="text-lg font-black dark:text-rose-500 leading-tight">
 
 {t('auto.zakończ_sesję', { defaultValue: i18n.t('auto.zakoncz_sesje', { defaultValue: "Zakończ Sesję" }) })}
 </h4>
 <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium px-4 mt-1">
 
 {t('auto.twoje_dane_są_używane_wyłącznie_do_', { defaultValue: i18n.t('auto.twoje_dane_sa_uzywane_wyl', { defaultValue: "Twoje dane są używane wyłącznie do tworzenia indywidualnej analizy. Dokumentacja nie wymaga podawania imienia i nazwiska - Twoja prywatność jest dla nas priorytetem." }) })}
 </p>
 </div>
 <button
 onClick={() => logoutWithGuestCleanup()}
 className="bg-rose-500 hover:bg-rose-600 text-white w-full sm:w-auto px-7 py-3.5 rounded-full font-black text-[11px] uppercase tracking-[0.18em] active:scale-95 transition-all shadow-md shadow-rose-500/20 cursor-pointer"
 >
 
 {t('auto.wyloguj_się_z_glikocontrol', { defaultValue: i18n.t('auto.wyloguj_sie_z_glikocontro', { defaultValue: "Wyloguj się z GlikoControl" }) })}
 </button>
 </div>

       {/* Version History */}
      <div
        className={cn(
          "lg:col-span-7 min-w-0 rounded-[1.75rem] sm:rounded-[2.25rem] p-5 sm:p-6 border shadow-sm opacity-80 hover:opacity-100 transition-opacity",
          settings.glassmorphismEnabled
            ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset"
            : "bg-slate-50 dark:bg-slate-900 border-slate-100 dark:border-slate-800"
        )}
      >
        <div className="flex items-center justify-between mb-6">
          <h4 className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
            <History size={14} /> {t('auto.dziennik_aktualizacji', { defaultValue: 'Dziennik Aktualizacji' })}
          </h4>
          <button
            onClick={() => useAppStore.getState().setShowChangelog(true)}
            className="text-[9px] font-bold text-emerald-500 hover:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full active:scale-95 transition-all cursor-pointer"
          >
            {t('auto.pokaz_nowosci', { defaultValue: 'Pokaż okno nowości' })}
          </button>
        </div>
        <div className="space-y-6">
          {PWA_VERSIONS.slice(0, 3).map((v, i) => (
            <div
              key={v.version}
              className={cn(
                "relative pl-6 border-l-2",
                i === 0
                  ? "border-accent-500"
                  : "border-slate-200 dark:border-slate-800"
              )}
            >
              <div
                className={cn(
                  "absolute -left-[9px] top-0 w-4 h-4 rounded-full border-4 bg-white dark:bg-slate-900",
                  i === 0
                    ? "border-accent-500"
                    : "border-slate-200 dark:border-slate-800"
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
              <ul className="space-y-1">
                {v.changes.slice(0, 2).map((change, idx) => {
                  const text = typeof change === 'string' ? change : change.descriptionKey;
                  return (
                    <li
                      key={`v-change-${v.version}-${idx}`}
                      className="text-[9px] text-slate-500 dark:text-slate-400 flex items-start gap-2"
                    >
                      <span className="mt-1 w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
                      {t(text, { defaultValue: text })}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      </div>
      </motion.div>
      )}
      </AnimatePresence>

    {/* Modal wyboru czwartego przycisku */}
    <BottomSheet
      isOpen={showNavSlotModal}
      onClose={() => setShowNavSlotModal(false)}
      zIndexClass="z-50"
      maxWidthClass="max-w-lg"
      variant="solid"
      noPadding
      className={cn(
        "p-6 max-h-[85vh] flex flex-col relative",
        settings.glassmorphismEnabled
          ? "backdrop-blur-2xl bg-white/90 dark:bg-slate-900/90 border-white/40 dark:border-white/10"
          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
      )}
    >
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-lg font-black dark:text-white leading-tight">
                {t('system.custom_nav_slot_modal_title', { defaultValue: 'Wybierz czwarty przycisk' })}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('system.custom_nav_slot_modal_desc', { defaultValue: 'Wybierz zakładkę, która zastąpi domyślny czat na dolnym pasku:' })}
              </p>
            </div>
            <button
              onClick={() => {
                Haptics.light();
                setShowNavSlotModal(false);
              }}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          <div className="overflow-y-auto py-4 space-y-2 pr-1 scrollbar-none flex-1">
            {NAV_SLOT_OPTIONS.filter((opt) => {
              if (opt.childOnly && !settings.childMode) return false;
              if (opt.insulinOnly && settings.treatmentMode === 'diet_only') return false;
              return true;
            }).map((opt) => {
              const isSelected = (settings.customNavSlot || 'assistant') === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={async () => {
                    Haptics.selection();
                    setSettings((prev: any) => ({
                      ...prev,
                      customNavSlot: opt.id,
                    }));
                    localStorage.setItem("customNavSlot", opt.id);
                    if (user) {
                      try {
                        await setDoc(
                          doc(db, "users", getEffectiveUid(user), "settings", "profile"),
                          { customNavSlot: opt.id },
                          { merge: true }
                        );
                      } catch (e) {
                        console.error("Failed to save customNavSlot", e);
                      }
                    }
                    queryClient.invalidateQueries({ queryKey: ['userSettings'] });
                    setShowNavSlotModal(false);
                    toast.success(t('auto.zapisano', { defaultValue: 'Zapisano!' }), { id: 'nav-slot-saved' });
                  }}
                  className={cn(
                    "w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all text-left group",
                    isSelected
                      ? "bg-indigo-500/10 border-indigo-500 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 font-bold shadow-sm"
                      : "bg-slate-50/80 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105",
                        isSelected
                          ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/30"
                          : "bg-slate-200/70 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300"
                      )}
                    >
                      {getNavSlotIcon(opt.iconName, 20)}
                    </div>
                    <div>
                      <p className="text-sm font-bold leading-tight">
                        {t(opt.labelKey, { defaultValue: opt.defaultLabel })}
                      </p>
                      {opt.childOnly && (
                        <span className="inline-block text-[9px] font-black uppercase tracking-wider text-amber-500 mt-0.5">
                          {t('auto.tryb_dziecka', { defaultValue: 'Tryb Dziecka' })}
                        </span>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <div className="w-6 h-6 rounded-full bg-indigo-500 text-white flex items-center justify-center shadow-sm">
                      <Check size={14} strokeWidth={3} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {!settings.childMode && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
              <p className="text-[10px] text-slate-400 dark:text-slate-500">
                💡 {t('system.custom_nav_slot_child_note', { defaultValue: 'Salon gier oraz Sklepik są dostępne wyłącznie w trybie dziecka.' })}
              </p>
            </div>
          )}
    </BottomSheet>

  </motion.div>
  </>
  );
}



