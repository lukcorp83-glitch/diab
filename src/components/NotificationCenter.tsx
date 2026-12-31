import { useAuthStore } from '../stores/useAuthStore';
import React, { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { motion, AnimatePresence } from 'motion/react';
import { CURE_SPRING_SOFT } from '../lib/cureMotion';
import { 
  Bell, 
  X, 
  AlertTriangle, 
  Info, 
  Clock, 
  CheckCircle2, 
  Pill, 
  Trash2, 
  Check, 
  Sliders, 
  Utensils, 
  Activity, 
  Zap, 
  Shield,
  Volume2,
  Square,
  Play
} from 'lucide-react';
import { playMp3Alert, stopAllAudio } from '../lib/audioUtils';
import { UserSettings } from '../types';
import { cn, getEffectiveUid } from '../lib/utils';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { notificationService } from '../services/notificationService';
import { Haptics } from '../lib/haptics';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { toast } from 'react-hot-toast';
import { NotificationBridge } from '../lib/notificationBridge';
import PixelSwitch from './common/PixelSwitch';
import SegmentedButton from './common/SegmentedButton';
import EmptyStateIllustration from './common/EmptyStateIllustration';
import { useBackButton } from '../hooks/useBackButton';

interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'warning' | 'info' | 'alert' | 'success' | 'medication';
  timestamp: number;
  read: boolean;
}

const DEFAULT_NOTIFICATION_PREFS = {
  hypo: true,
  hyper: true,
  reminders: true,
  predictions: true,
  pumpBolusPreMeal: true,
  mealDetected: true,
  nightSnackReminder: false,
  hypoProtection: true
};

const safeGetStoredArray = (key: string): string[] => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : [];
  } catch {
    return [];
  }
};

interface NotificationCenterProps {
  userSettings: UserSettings | null;
  theme: 'light' | 'dark' | 'system';
  setUserSettings?: (settings: any) => void;
}

export default function NotificationCenter({ userSettings, theme, setUserSettings }: NotificationCenterProps) {
  const user = useAuthStore(state => state.user);
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'list' | 'settings'>('list');
  useBackButton(isOpen, () => setIsOpen(false));
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [localPrefs, setLocalPrefs] = useState<any>(() => {
    let savedLocal: any = {};
    try {
      const saved = localStorage.getItem('notificationPrefs');
      if (saved) savedLocal = JSON.parse(saved);
    } catch(e) {}
    return {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...savedLocal,
      ...(userSettings?.notificationPrefs || {})
    };
  });

  const [apkNotificationsEnabled, setApkNotificationsEnabled] = useState(() => {
    return userSettings?.apkSystemNotificationsEnabled ?? true;
  });

  const [isPlayingTestSound, setIsPlayingTestSound] = useState(false);

  const handleToggleTestSound = async () => {
    if (isPlayingTestSound) {
      Haptics.light();
      await stopAllAudio();
      setIsPlayingTestSound(false);
      toast.success(t('auto.nc_test_stopped', { defaultValue: 'Zatrzymano dźwięk testowy' }));
    } else {
      Haptics.medium();
      setIsPlayingTestSound(true);
      toast.success(t('auto.nc_test_playing', { defaultValue: 'Odtwarzanie dźwięku alarmu MP3 (status_clear.mp3)...' }), { icon: '🔔' });
      await playMp3Alert();
      setTimeout(() => {
        setIsPlayingTestSound(false);
      }, 5000);
    }
  };

  useEffect(() => {
    if (userSettings?.notificationPrefs) {
      setLocalPrefs((prev: any) => ({
        ...DEFAULT_NOTIFICATION_PREFS,
        ...prev,
        ...userSettings.notificationPrefs
      }));
    }
    if (userSettings?.apkSystemNotificationsEnabled !== undefined) {
      setApkNotificationsEnabled(userSettings.apkSystemNotificationsEnabled);
    }
  }, [userSettings]);

  useEffect(() => {
    const checkNotifications = () => {
      const deletedIds = safeGetStoredArray('deletedNotifications');
      const readIds = safeGetStoredArray('readNotifications');
      const rawNotifiedIds = safeGetStoredArray('systemNotifiedIds');
      // Usuwamy ewentualne stare statyczne klucze, które mogły trwale zablokować alerty
      const notifiedIds = rawNotifiedIds.filter((k: string) => k !== 'infusion-warning-alert' && k !== 'sensor-warning-alert');

      const newNotifications: AppNotification[] = [];
      const now = Date.now();
      const warningThresholdMs = 12 * 60 * 60 * 1000;

      const triggerSystemAlert = (id: string, title: string, message: string) => {
        const isEnabled = userSettings?.apkSystemNotificationsEnabled ?? true;
        if (!isEnabled) return;

        if (!notifiedIds.includes(id)) {
          if (Capacitor.isNativePlatform()) {
            try {
              import('@capacitor/local-notifications').then(({ LocalNotifications }) => {
                LocalNotifications.schedule({
                  notifications: [
                    {
                      title: title,
                      body: message,
                      id: Math.floor(Math.random() * 100000),
                      schedule: { at: new Date() },
                      sound: null,
                      attachments: null,
                      actionTypeId: "",
                      extra: null
                    }
                  ]
                });
              });
            } catch(e) {
              console.error("Capacitor local notification error:", e);
            }
          } else if (typeof window !== 'undefined' && 'Notification' in window && typeof (window as any).Notification !== 'undefined' && (window as any).Notification?.permission === 'granted') {
            try {
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.ready.then(reg => {
                  if (reg) reg.showNotification(title, { body: message, icon: `${import.meta.env.BASE_URL}pwa-icon.svg`.replace(/\/+/g, '/'), vibrate: [200, 100, 200] } as any);
                  else if (typeof (window as any).Notification === 'function') {
                    try { new (window as any).Notification(title, { body: message }); } catch(err) {}
                  }
                }).catch(() => {
                  if (typeof (window as any).Notification === 'function') {
                    try { new (window as any).Notification(title, { body: message }); } catch(err) {}
                  }
                });
              }
            } catch(e) {}
          }
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
          
          notifiedIds.push(id);
          localStorage.setItem('systemNotifiedIds', JSON.stringify(notifiedIds));
        }
      };

      const dev = notificationService.getEffectiveDeviceDates(userSettings);

      if (dev.sensorChangeDate > 0 && dev.sensorDurationDays > 0) {
        const sensorExpiryDate = dev.sensorChangeDate + (dev.sensorDurationDays * 24 * 60 * 60 * 1000);
        const sensorMsLeft = sensorExpiryDate - now;
        const id = sensorMsLeft <= 0 ? 'sensor-expired' : (sensorMsLeft <= warningThresholdMs ? 'sensor-warning' : 'sensor-info');
        
        if (!deletedIds.includes(id)) {
          if (sensorMsLeft <= 0) {
            newNotifications.push({ id: 'sensor-expired', title: i18n.t('auto.sensor_wygasl', { defaultValue: "Sensor wygasł" }), message: i18n.t('auto.czas_na_wymiane_sensora', { defaultValue: "Czas na wymianę sensora!" }), type: 'alert', timestamp: sensorExpiryDate, read: false });
            triggerSystemAlert(`sensor-expired-alert-${sensorExpiryDate}`, i18n.t('auto.wymien_sensor', { defaultValue: "Wymień Sensor 📡" }), i18n.t('auto.twoj_sensor_wygasl_czas_n', { defaultValue: "Twój sensor wygasł. Czas na wymianę!" }));
          } else if (sensorMsLeft <= warningThresholdMs) {
            newNotifications.push({ id: 'sensor-warning', title: i18n.t('auto.zbliza_sie_wymiana_sensor', { defaultValue: "Zbliża się wymiana sensora" }), message: i18n.t('auto.pozostalo_mniej_niz_12_go', { defaultValue: "Pozostało mniej niż 12 godzin do końca cyklu życia sensora." }), type: 'warning', timestamp: sensorExpiryDate - warningThresholdMs, read: false });
            triggerSystemAlert(`sensor-warning-alert-${sensorExpiryDate}`, i18n.t('auto.zbliza_sie_wymiana_sensor', { defaultValue: "Zbliża się wymiana sensora 📡" }), i18n.t('auto.pozostalo_mniej_niz_12_go', { defaultValue: "Pozostało mniej niż 12 godzin do końca cyklu życia sensora." }));
          } else {
            newNotifications.push({ id: 'sensor-info', title: i18n.t('auto.aktywny_sensor', { defaultValue: 'Aktywny sensor' }), message: `${i18n.t('auto.kolejna_wymiana', { defaultValue: 'Kolejna wymiana:' })} ${new Date(sensorExpiryDate).toLocaleDateString()}`, type: 'info', timestamp: dev.sensorChangeDate, read: true });
          }
        }
      }

      if (dev.infusionSetChangeDate > 0 && dev.infusionSetDurationDays > 0) {
        const infusionExpiryDate = dev.infusionSetChangeDate + (dev.infusionSetDurationDays * 24 * 60 * 60 * 1000);
        const infusionMsLeft = infusionExpiryDate - now;
        const id = infusionMsLeft <= 0 ? 'infusion-expired' : (infusionMsLeft <= warningThresholdMs ? 'infusion-warning' : 'infusion-info');
        
        if (!deletedIds.includes(id)) {
          if (infusionMsLeft <= 0) {
            newNotifications.push({ id: 'infusion-expired', title: i18n.t('auto.wklucie_wygaslo', { defaultValue: "Wkłucie wygasło" }), message: i18n.t('auto.czas_na_wymiane_wklucia', { defaultValue: "Czas na wymianę wkłucia!" }), type: 'alert', timestamp: infusionExpiryDate, read: false });
            triggerSystemAlert(`infusion-expired-alert-${infusionExpiryDate}`, i18n.t('auto.wymien_wklucie', { defaultValue: "Wymień Wkłucie 💉" }), i18n.t('auto.twoje_wklucie_wygaslo_cz', { defaultValue: "Twoje wkłucie wygasło. Czas na zmianę miejsca!" }));
          } else if (infusionMsLeft <= warningThresholdMs) {
            newNotifications.push({ id: 'infusion-warning', title: i18n.t('auto.zbliza_sie_wymiana_wkluci', { defaultValue: "Zbliża się wymiana wkłucia" }), message: i18n.t('auto.pozostalo_mniej_niz_12_go', { defaultValue: "Pozostało mniej niż 12 godzin do końca cyklu życia wkłucia." }), type: 'warning', timestamp: infusionExpiryDate - warningThresholdMs, read: false });
            triggerSystemAlert(`infusion-warning-alert-${infusionExpiryDate}`, i18n.t('auto.zbliza_sie_wymiana_wkluci', { defaultValue: "Zbliża się wymiana wkłucia 💉" }), i18n.t('auto.pozostalo_mniej_niz_12_go', { defaultValue: "Pozostało mniej niż 12 godzin do końca cyklu życia wkłucia." }));
          } else {
            newNotifications.push({ id: 'infusion-info', title: i18n.t('auto.aktywne_wklucie', { defaultValue: 'Aktywne wkłucie' }), message: `${i18n.t('auto.kolejna_wymiana', { defaultValue: 'Kolejna wymiana:' })} ${new Date(infusionExpiryDate).toLocaleDateString()}`, type: 'info', timestamp: dev.infusionSetChangeDate, read: true });
          }
        }
      }

      const finalNotifications = newNotifications.map(n => ({
        ...n,
        read: n.read || readIds.includes(n.id)
      }));

      setNotifications(finalNotifications);
      setUnreadCount(finalNotifications.filter(n => !n.read).length);
    };

    checkNotifications();
    const interval = setInterval(checkNotifications, 60000);
    return () => clearInterval(interval);
  }, [userSettings]);

  const markAllAsRead = () => {
    Haptics.selection();
    const allIds = notifications.map(n => n.id);
    localStorage.setItem('readNotifications', JSON.stringify(allIds));
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const markAsRead = (id: string) => {
    Haptics.selection();
    const readIds = safeGetStoredArray('readNotifications');
    if (!readIds.includes(id)) {
      readIds.push(id);
      localStorage.setItem('readNotifications', JSON.stringify(readIds));
    }
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const deleteNotification = (id: string) => {
    Haptics.light();
    const deletedIds = safeGetStoredArray('deletedNotifications');
    if (!deletedIds.includes(id)) {
      deletedIds.push(id);
      localStorage.setItem('deletedNotifications', JSON.stringify(deletedIds));
    }
    setNotifications(prev => prev.filter(n => n.id !== id));
    setUnreadCount(prev => notifications.find(n => n.id === id && !n.read) ? Math.max(0, prev - 1) : prev);
  };

  const clearAllNotifications = () => {
    Haptics.light();
    const deletedIds = safeGetStoredArray('deletedNotifications');
    const merged = Array.from(new Set([...deletedIds, ...notifications.map((n) => n.id)]));
    localStorage.setItem('deletedNotifications', JSON.stringify(merged));
    setNotifications([]);
    setUnreadCount(0);
  };

  const togglePref = async (prefKey: string) => {
    Haptics.selection();
    const currentVal = localPrefs[prefKey] ?? (DEFAULT_NOTIFICATION_PREFS as any)[prefKey] ?? true;
    const newVal = !currentVal;
    const updatedPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...localPrefs, [prefKey]: newVal };

    // Jeśli wyłączamy/włączamy niedocukrzenia, synchronizujemy też regułę ochrony przed hipo
    if (prefKey === 'hypo') {
      updatedPrefs.hypoProtection = newVal;
    }

    setLocalPrefs(updatedPrefs);
    if (setUserSettings && userSettings) {
      setUserSettings({ ...userSettings, notificationPrefs: updatedPrefs });
    }

    localStorage.setItem('notificationPrefs', JSON.stringify(updatedPrefs));
    if (userSettings) {
      try {
        const fullSaved = { ...userSettings, notificationPrefs: updatedPrefs };
        localStorage.setItem('glikocontrol_user_settings', JSON.stringify(fullSaved));
      } catch(e) {}
    }

    // Natychmiastowa synchronizacja preferencji z natywnym serwisem Androida
    if (Capacitor.isNativePlatform()) {
      try {
        const notifsEnabled = (userSettings?.notificationsEnabled !== false) && (localStorage.getItem('notificationsEnabled') !== 'false');
        const hypoOn = notifsEnabled && (updatedPrefs.hypo !== false) && (updatedPrefs.hypoProtection !== false);
        const hyperOn = notifsEnabled && (updatedPrefs.hyper !== false);
        NotificationBridge.syncAlertPreferences({
          hypoEnabled: hypoOn,
          hyperEnabled: hyperOn,
          targetMin: userSettings?.targetMin || 70,
          targetMax: userSettings?.targetMax || 180
        }).catch(() => {});
      } catch (err) {}
    }

    if (user) {
      try {
        const uid = getEffectiveUid(user);
        await setDoc(
          doc(db, "users", uid, "settings", "profile"),
          { notificationPrefs: updatedPrefs },
          { merge: true }
        );
        queryClient.setQueryData(['userSettings', uid], (old: any) => ({
          ...(old || {}),
          notificationPrefs: updatedPrefs,
        }));
        queryClient.invalidateQueries({ queryKey: ['userSettings'] });
      } catch(e) {
        console.warn("Failed to sync notification preferences", e);
      }
    }

    toast.success(newVal ? t('notif.enabled_toast') : t('notif.disabled_toast'));
  };

  const toggleSystemNotifs = async () => {
    Haptics.medium();
    const targetState = !apkNotificationsEnabled;
    setApkNotificationsEnabled(targetState);

    if (setUserSettings && userSettings) {
      setUserSettings({ ...userSettings, apkSystemNotificationsEnabled: targetState });
    }

    localStorage.setItem('apkSystemNotificationsEnabled', targetState ? 'true' : 'false');
    if (userSettings) {
      try {
        const fullSaved = { ...userSettings, apkSystemNotificationsEnabled: targetState };
        localStorage.setItem('glikocontrol_user_settings', JSON.stringify(fullSaved));
      } catch(e) {}
    }

    if (Capacitor.isNativePlatform()) {
      try {
        NotificationBridge.setOngoingNotificationEnabled({ enabled: targetState }).catch(() => {});
      } catch (err) {}
    }

    if (user) {
      try {
        const uid = getEffectiveUid(user);
        await setDoc(
          doc(db, "users", uid, "settings", "profile"),
          { apkSystemNotificationsEnabled: targetState },
          { merge: true }
        );
        queryClient.setQueryData(['userSettings', uid], (old: any) => ({
          ...(old || {}),
          apkSystemNotificationsEnabled: targetState,
        }));
        queryClient.invalidateQueries({ queryKey: ['userSettings'] });
      } catch(e) {
        console.warn("Failed to sync apkSystemNotificationsEnabled", e);
      }
    }

    toast.success(targetState ? t('notif.system_enabled_toast') : t('notif.system_disabled_toast'));
  };

  const getIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'alert':
        return <AlertTriangle className="text-rose-500" size={16} />;
      case 'warning':
        return <AlertTriangle className="text-amber-500" size={16} />;
      case 'medication':
        return <Pill className="text-purple-500" size={16} />;
      case 'success':
        return <CheckCircle2 className="text-emerald-500" size={16} />;
      default:
        return <Info className="text-blue-500" size={16} />;
    }
  };

  const preferenceItems = [
    {
      id: 'pumpBolusPreMeal',
      title: t('notif.pref_pump_bolus_title'),
      desc: t('notif.pref_pump_bolus_desc'),
      icon: <Clock size={16} className="text-purple-400" />
    },
    {
      id: 'mealDetected',
      title: t('notif.pref_meal_detected_title'),
      desc: t('notif.pref_meal_detected_desc'),
      icon: <Utensils size={16} className="text-amber-400" />
    },
    {
      id: 'hypo',
      title: t('notif.pref_hypo_title'),
      desc: t('notif.pref_hypo_desc'),
      icon: <Activity size={16} className="text-rose-400" />
    },
    {
      id: 'hyper',
      title: t('notif.pref_hyper_title'),
      desc: t('notif.pref_hyper_desc'),
      icon: <Activity size={16} className="text-amber-400" />
    },
    {
      id: 'reminders',
      title: t('notif.pref_reminders_title'),
      desc: t('notif.pref_reminders_desc'),
      icon: <Bell size={16} className="text-blue-400" />
    },
    {
      id: 'predictions',
      title: t('notif.pref_predictions_title'),
      desc: t('notif.pref_predictions_desc'),
      icon: <Zap size={16} className="text-emerald-400" />
    }
  ];

  return (
    <>
      <button 
        onClick={() => { Haptics.light(); setIsOpen(true); }}
        className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-accent-400 border border-transparent dark:border-slate-700 transition-all active:scale-90 relative cursor-pointer"
        aria-label="Powiadomienia"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-rose-500 text-white font-black text-[9px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow-md shadow-rose-500/40 ring-2 ring-white dark:ring-slate-950 tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              key="notification-center-root"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-0 pt-safe pb-safe z-[100] flex justify-end"
            >
              <div
                onClick={() => setIsOpen(false)}
                className="absolute inset-0 bg-slate-900/40 dark:bg-slate-950/70 backdrop-blur-sm"
              />
              
              <motion.div
                key="notification-center-drawer"
                initial={{ x: '100%' }}
                animate={{ x: 0, transition: CURE_SPRING_SOFT }}
                exit={{ x: '100%', opacity: 0.92, transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }}
                className={cn(
                  "w-full max-w-[360px] h-full shadow-2xl relative flex flex-col z-10",
                  "bg-slate-50/95 dark:bg-slate-950/95 text-slate-900 dark:text-white"
                )}
                style={{ backdropFilter: 'blur(16px) saturate(150%)' }}
              >
                {/* Header */}
                <div className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-accent-500/10 rounded-xl">
                      <Bell size={18} className="text-accent-500" />
                    </div>
                    <div>
                      <h2 className="font-black text-sm uppercase tracking-widest font-display text-slate-900 dark:text-white">
                        {t('auto.centrum_powiadomien', { defaultValue: 'Centrum Powiadomień' })}
                      </h2>
                      {unreadCount > 0 && activeTab === 'list' && (
                        <p className="text-[10px] font-bold text-rose-500 uppercase tracking-tight">
                          {unreadCount} {t('auto.nowe_wiadomości', { defaultValue: 'nowe wiadomości' })}
                        </p>
                      )}
                    </div>
                  </div>
                  <button 
                    onClick={() => setIsOpen(false)}
                    className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 transition-colors text-slate-500 dark:text-slate-400 h-9 w-9 flex items-center justify-center border border-transparent dark:hover:border-white/10"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Tabs */}
                <div className="p-2 border-b border-slate-200 dark:border-white/10 bg-slate-100/50 dark:bg-white/5">
                  <SegmentedButton
                    size="sm"
                    value={activeTab}
                    onChange={(val) => {
                      Haptics.selection();
                      setActiveTab(val as 'list' | 'settings');
                    }}
                    options={[
                      {
                        value: 'list',
                        label: `${t('notif.tab_messages')} (${notifications.length})`,
                        icon: <Bell size={12} />,
                      },
                      {
                        value: 'settings',
                        label: t('notif.tab_settings'),
                        icon: <Sliders size={12} />,
                      },
                    ]}
                    className="w-full"
                  />
                </div>

                {/* Content */}
                {activeTab === 'list' ? (
                  <>
                    {notifications.length > 0 && (
                      <div className="p-2 px-4 flex items-center justify-between gap-2 shrink-0 bg-slate-100/50 dark:bg-white/[0.04]">
                        {unreadCount > 0 ? (
                          <button
                            onClick={markAllAsRead}
                            className="text-[9px] font-black uppercase tracking-[0.1em] text-accent-600 dark:text-accent-400 hover:text-accent-700 dark:hover:text-accent-300 transition-all active:scale-95 cursor-pointer"
                          >
                            {t('auto.oznacz_jako_przeczytane', { defaultValue: 'Oznacz jako przeczytane' })}
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          onClick={clearAllNotifications}
                          className="text-[9px] font-black uppercase tracking-[0.1em] text-rose-500 hover:text-rose-600 transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={11} />
                          {t('auto.wyczysc_wszystko', { defaultValue: 'Wyczyść wszystko' })}
                        </button>
                      </div>
                    )}

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
                      {notifications.length === 0 ? (
                        <div className="flex flex-col items-center justify-center p-10 mt-4 mx-2 bg-white/60 dark:bg-slate-900/40 rounded-[2rem] border border-slate-200/60 dark:border-white/[0.07] backdrop-blur-sm">
                          <EmptyStateIllustration variant="notifications" className="w-16 h-16 rounded-2xl mb-3" />
                          <p className="text-[11px] font-black text-accent-500 uppercase tracking-widest text-center">
                            {t('auto.brak_powiadomień', { defaultValue: 'Brak powiadomień' })}
                          </p>
                          <p className="text-[9px] font-bold text-slate-400 dark:text-slate-500 mt-1 text-center max-w-[200px]">
                            {t('auto.twoje_centrum_komunikatow', { defaultValue: 'Twoje centrum komunikatów jest puste.' })}
                          </p>
                        </div>
                      ) : (
                        notifications.map((notification, idx) => (
                          <motion.div 
                            key={notification.id}
                            initial={{ x: 16, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            transition={{ delay: Math.min(idx, 8) * 0.035, duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                            className={cn(
                              "glass-card !p-3.5 border-0 transition-all relative overflow-hidden group rounded-2xl",
                              notification.read 
                                ? "opacity-60 grayscale-[0.5]" 
                                : "shadow-lg shadow-indigo-500/5"
                            )}
                          >
                            {!notification.read && (
                              <div className="absolute top-0 right-0 w-1.5 h-1.5 rounded-full bg-accent-500 m-3 shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
                            )}
                            <div className="flex gap-3">
                              <div className={cn(
                                "mt-0.5 shrink-0 p-2 rounded-xl group-hover:scale-105 transition-transform",
                                notification.read ? 'bg-slate-100 dark:bg-white/5 text-slate-400' : 'bg-accent-500/10'
                              )}>
                                {getIcon(notification.type)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                  <h4 className="text-xs font-black leading-tight tracking-tight text-slate-900 dark:text-white">
                                    {notification.title}
                                  </h4>
                                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    {!notification.read && (
                                      <button 
                                        onClick={(e) => { e.stopPropagation(); markAsRead(notification.id); }}
                                        className="p-1 rounded-md hover:bg-emerald-500/10 text-emerald-500 transition-colors"
                                        title={t('auto.oznacz_jako_przeczytane', { defaultValue: 'Oznacz jako przeczytane' })}
                                      >
                                        <Check size={13} />
                                      </button>
                                    )}
                                    <button 
                                      onClick={(e) => { e.stopPropagation(); deleteNotification(notification.id); }}
                                      className="p-1 rounded-md hover:bg-rose-500/10 text-rose-500 transition-colors"
                                      title={t('auto.usun', { defaultValue: 'Usuń' })}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                                <p className="text-[11px] mt-1 font-medium leading-relaxed text-slate-600 dark:text-slate-300">
                                  {notification.message}
                                </p>
                                <div className="flex items-center gap-1.5 mt-2.5 text-[8px] text-slate-400 font-bold uppercase tracking-tight">
                                  <Clock size={9} />
                                  {new Date(notification.timestamp).toLocaleString([], {
                                    day: '2-digit',
                                    month: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  /* Tab: Settings / Toggles */
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {/* Główny przełącznik powiadomień systemowych */}
                    <div className="p-3.5 bg-accent-50/80 dark:bg-slate-900/60 rounded-2xl border border-accent-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 pr-2">
                        <Shield className="text-accent-500 shrink-0" size={18} />
                        <div>
                          <p className="text-xs font-black leading-tight text-slate-900 dark:text-white">
                            {t('notif.phone_alerts_title')}
                          </p>
                          <p className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                            {t('notif.phone_alerts_desc')}
                          </p>
                        </div>
                      </div>
                      <PixelSwitch
                        checked={Boolean(apkNotificationsEnabled)}
                        activeColor="bg-accent-500"
                        onChange={toggleSystemNotifs}
                      />
                    </div>

                    {/* Narzędzie testowe dźwięku alarmu MP3 */}
                    <div className="p-3.5 bg-slate-100/70 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 pr-2">
                        <div className={cn(
                          "p-2 rounded-xl shrink-0 transition-colors",
                          isPlayingTestSound ? "bg-rose-500 text-white animate-pulse" : "bg-accent-500/10 text-accent-500"
                        )}>
                          <Volume2 size={18} />
                        </div>
                        <div>
                          <p className="text-xs font-black leading-tight text-slate-900 dark:text-white">
                            {t('auto.nc_mp3_title', { defaultValue: 'Dźwięk alarmu glikemii (MP3)' })}
                          </p>
                          <p className="text-[9px] font-medium text-slate-500 dark:text-slate-400">
                            {t('auto.nc_mp3_desc', { defaultValue: 'Plik status_clear.mp3 (niski / wysoki cukier)' })}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={handleToggleTestSound}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer",
                          isPlayingTestSound 
                            ? "bg-rose-500 hover:bg-rose-600 text-white animate-pulse" 
                            : "bg-accent-500 hover:bg-accent-600 text-white"
                        )}
                      >
                        {isPlayingTestSound ? (
                          <>
                            <Square size={13} fill="currentColor" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Play size={13} fill="currentColor" />
                            <span>Testuj</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">
                        {t('notif.categories_title')}
                      </p>

                      <div className="space-y-2">
                        {preferenceItems.map(item => {
                          const isActive = localPrefs[item.id] ?? true;
                          return (
                            <div
                              key={item.id}
                              onClick={() => togglePref(item.id)}
                              className={cn(
                                "p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer select-none active:scale-[0.98]",
                                isActive 
                                  ? "bg-white/90 dark:bg-slate-900/60 border-accent-500/30 dark:border-slate-800 shadow-sm hover:border-accent-500/50" 
                                  : "bg-slate-100/50 dark:bg-slate-900/20 border-transparent opacity-60 hover:opacity-80"
                              )}
                            >
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <div className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 shrink-0 mt-0.5">
                                  {item.icon}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-black leading-tight break-words text-slate-900 dark:text-white">
                                    {item.title}
                                  </p>
                                  <p className="text-[9px] font-medium text-slate-500 dark:text-slate-400 leading-tight mt-0.5 break-words">
                                    {item.desc}
                                  </p>
                                </div>
                              </div>
                              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                                <PixelSwitch
                                  checked={isActive}
                                  activeColor="bg-accent-500"
                                  onChange={() => togglePref(item.id)}
                                  ariaLabel={item.title}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
