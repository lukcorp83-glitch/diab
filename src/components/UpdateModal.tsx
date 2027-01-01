import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Download, X, Sparkles, AlertTriangle, ExternalLink, CheckCircle2, RefreshCw, Lightbulb } from 'lucide-react';
import { Haptics } from '../lib/haptics';
import { CURE_SPRING_SOFT } from '../lib/cureMotion';
import { CURRENT_VERSION } from '../constants/versions';
import { IS_BETA_CHANNEL } from '../constants';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import localVersionData from '../../version.json';
import { resolveApkDownloadUrl, triggerApkDownload, ApkDownloadInfo } from '../utils/apkDownloader';
import ApkDownloadProgressBar from './common/ApkDownloadProgressBar';
import { notificationService } from '../services/notificationService';
import { Capacitor } from '@capacitor/core';

export default function UpdateModal() {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const [versionData, setVersionData] = useState<any>(null);
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [apkInfo, setApkInfo] = useState<ApkDownloadInfo | null>(null);

  useEffect(() => {
    const checkUpdate = async (forceOpenFromNotif = false) => {
      try {
        const isBeta = IS_BETA_CHANNEL || localStorage.getItem("betaProgramEnabled") === "true" || localStorage.getItem("gliko_beta_channel") === "true";
        
        let data: any = null;
        if (import.meta.env.DEV) {
          data = localVersionData;
        } else {
          const urlsToTry = isBeta 
            ? [
                'https://raw.githubusercontent.com/lukcorp83-glitch/diab/beta/version.json?t=' + Date.now(),
                'https://glikocontrol.pl/version.json?t=' + Date.now()
              ]
            : [
                'https://glikocontrol.pl/version.json?t=' + Date.now(),
                'https://raw.githubusercontent.com/lukcorp83-glitch/diab/main/version.json?t=' + Date.now()
              ];

          for (const url of urlsToTry) {
            try {
              const res = await fetch(url);
              if (res.ok) {
                const parsed = await res.json();
                if (parsed && (parsed.version || parsed.buildNumber)) {
                  data = parsed;
                  break;
                }
              }
            } catch (err) {
              // Następny URL w łańcuchu
            }
          }
        }

        if (!data || !data.version) return;

        // Dynamiczne rozwiązanie działającego adresu APK
        const resolvedApk = await resolveApkDownloadUrl();
        setApkInfo(resolvedApk);
        if (resolvedApk?.url) {
          data.apkUrl = resolvedApk.url;
        }

        const dismissed = localStorage.getItem("dismissedApkVersion");
        
        // Bezpieczne numeryczne porównanie wersji, odporne na przyrostki "-beta"
        const compareVersions = (v1: string, v2: string) => {
          if (!v1 || !v2) return false;
          const clean1 = v1.replace(/^v/i, '').split('.').map(s => parseInt(s.replace(/\D+/g, ''), 10) || 0);
          const clean2 = v2.replace(/^v/i, '').split('.').map(s => parseInt(s.replace(/\D+/g, ''), 10) || 0);
          for (let i = 0; i < Math.max(clean1.length, clean2.length); i++) {
            const n1 = clean1[i] || 0;
            const n2 = clean2[i] || 0;
            if (n1 > n2) return true;
            if (n1 < n2) return false;
          }
          return false;
        };

        const effectiveApkVersion = (resolvedApk?.version || data.version || '').replace(/^v/i, '').replace(/-beta$/i, '');
        if (effectiveApkVersion) {
          data.version = effectiveApkVersion;
        }

        const isNewApkVersion = compareVersions(data.version, CURRENT_VERSION);

        if (forceOpenFromNotif) {
          setVersionData(data);
          setShow(true);
          return;
        }

        // Na Androidzie nie powiadamiaj o nowej wersji, dopóki plik .apk nie istnieje fizycznie w GitHub Releases
        if (Capacitor.isNativePlatform() && !resolvedApk?.verifiedOnReleases) {
          return;
        }

        if (isNewApkVersion && dismissed !== data.version) {
          // Wyślij powiadomienie push / lokalne w belce powiadomień Androida natychmiast
          notificationService.notifyAppUpdateAvailable(data.version, isBeta);

          const updateKey = `updateDetectedAt_${data.version}`;
          const detectedAt = localStorage.getItem(updateKey);
          
          if (!detectedAt) {
            localStorage.setItem(updateKey, String(Date.now()));
            // Po 30 sekundach od pierwszego wykrycia w bieżącej sesji wyświetlamy okno
            setTimeout(() => {
              if (localStorage.getItem("dismissedApkVersion") !== data.version) {
                setVersionData(data);
                setShow(true);
              }
            }, 30000);
          } else {
            // Jeśli aktualizacja była już wcześniej wykryta w storage, pokazujemy okno od razu
            setVersionData(data);
            setShow(true);
          }
        }
      } catch (e) {
        console.error("Failed to check version", e);
      }
    };

    const handleOpenFromNotification = () => {
      checkUpdate(true);
    };
    window.addEventListener('glikocontrol_open_update_modal', handleOpenFromNotification);

    // Sprawdzenie dostępności aktualizacji po załadowaniu
    setTimeout(() => checkUpdate(false), 2000);
    
    // Sprawdzaj dostępność aktualizacji co 5 minut w tle
    const intervalId = setInterval(() => checkUpdate(false), 5 * 60 * 1000);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('glikocontrol_open_update_modal', handleOpenFromNotification);
    };
  }, []);

  if (!show || !versionData) return null;

  const currentApkUrl = apkInfo?.url || versionData.apkUrl || 'https://github.com/lukcorp83-glitch/diab/releases';

  const handleDownloadApk = async () => {
    Haptics.success();
    const targetVersion = apkInfo?.version || versionData.version;
    localStorage.setItem("dismissedApkVersion", targetVersion);
    
    // Bezpieczne wywołanie pobierania w tle
    const isBeta = IS_BETA_CHANNEL || localStorage.getItem("betaProgramEnabled") === "true" || localStorage.getItem("gliko_beta_channel") === "true";
    triggerApkDownload(currentApkUrl, targetVersion, isBeta);
    setDownloadStarted(true);
  };

  const handleClose = () => {
    Haptics.light();
    localStorage.setItem("dismissedApkVersion", versionData.version);
    setShow(false);
    setDownloadStarted(false);
  };

  return (
    <AnimatePresence>
      <motion.div
        key="update-modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }}
        exit={{ opacity: 0, transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
        className="fixed inset-0 pt-safe pb-safe z-[999] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 24px) + 16px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 24px) + 16px)',
          paddingLeft: 'calc(env(safe-area-inset-left) + 16px)',
          paddingRight: 'calc(env(safe-area-inset-right) + 16px)'
        }}
      >
        <motion.div
          key="update-modal-panel"
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0, transition: CURE_SPRING_SOFT }}
          exit={{ opacity: 0, scale: 0.94, y: 20, transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] } }}
          className="gpu-layer will-change-transform bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-[2rem] p-6 shadow-2xl max-w-sm w-full relative overflow-y-auto custom-scrollbar max-h-full"
        >
          <button
            onClick={handleClose}
            aria-label={t('auto.zamknij', { defaultValue: 'Zamknij' })}
            className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>

          {!downloadStarted ? (
            <>
              <div className="flex items-center gap-3.5 mb-5 pr-8">
                <div className="w-12 h-12 bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center shrink-0">
                  <Download size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white leading-tight tracking-tight">
                    {t('auto.dostępna_wersja', { defaultValue: i18n.t('auto.dostepna_wersja', { defaultValue: "Dostępna Wersja" }) })} {versionData.version}
                  </h2>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                    {t('auto.oficjalna_aplikacja_apk', { defaultValue: 'Oficjalna aplikacja APK' })}
                  </p>
                </div>
              </div>

              {(() => {
                const rawText = (i18n.language?.startsWith('en') && versionData.whatsNewEn ? versionData.whatsNewEn : versionData.whatsNew) || '';
                const colonIdx = rawText.indexOf(': ');
                const hasPrefix = colonIdx > 0 && colonIdx < 48;
                const heading = hasPrefix ? rawText.slice(0, colonIdx) : null;
                const body = hasPrefix ? rawText.slice(colonIdx + 2) : rawText;
                const rawLines = body.split(/\n+/).map((s) => s.replace(/^[•\-–]\s*/, '').trim()).filter(Boolean);
                const items = rawLines.length > 1
                  ? rawLines
                  : body.split(/(?<=\.)\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/).map((s) => s.trim()).filter(Boolean);

                return (
                  <div className="mb-3.5 p-4 bg-slate-100/85 dark:bg-slate-800/65 rounded-[1.5rem] space-y-2.5 max-h-[38dvh] overflow-y-auto custom-scrollbar text-left">
                    {heading && (
                      <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        {heading}
                      </p>
                    )}
                    <ul className="space-y-2">
                      {items.map((item, idx) => (
                        <motion.li
                          key={idx}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, delay: 0.06 + idx * 0.045, ease: [0.22, 1, 0.36, 1] }}
                          className="flex items-start gap-2.5 text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed font-medium"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80 shrink-0 mt-2" />
                          <span>{item}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              {/* Wskazówka o pobieraniu */}
              <div className="mb-5 p-3.5 bg-amber-500/10 dark:bg-amber-500/12 rounded-[1.5rem] flex items-start gap-2.5 text-left">
                <Lightbulb size={15} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-800 dark:text-amber-200 font-medium leading-relaxed">
                  <b>{t('update.tip_title', { defaultValue: 'Wskazówka:' })}</b>{' '}
                  {t('update.tip_text', {
                    defaultValue: 'W przeglądarce Chrome na Androidzie kliknij "Pobierz mimo to" / "Zachowaj", jeśli pojawi się ostrzeżenie o pliku APK.'
                  })}
                </p>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  onClick={handleDownloadApk}
                  className="flex items-center justify-center gap-2 w-full bg-emerald-600 hover:bg-emerald-500 text-white py-3.5 rounded-full font-bold text-sm shadow-lg shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Download size={17} />
                  {t('auto.pobierz_aplikację_android_apk', { defaultValue: i18n.t('auto.pobierz_aplikacje_android', { defaultValue: "Pobierz plik APK" }) })}
                </button>
                <button
                  onClick={handleClose}
                  className="w-full py-2.5 rounded-full bg-slate-100/80 dark:bg-slate-800/70 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 font-bold text-slate-600 dark:text-slate-300 active:scale-[0.98] transition-all text-xs cursor-pointer"
                >
                  {t('auto.przypomnij_później', { defaultValue: i18n.t('auto.przypomnij_pozniej', { defaultValue: "Przypomnij później" }) })}
                </button>
              </div>
            </>
          ) : (
            /* EKRAN PO KLIKNIĘCIU POBIERZ: DOKŁADNE INSTRUKCJE FINALIZACJI CHROME ANDROID */
            <div className="space-y-4">
              <div className="flex items-center gap-3 pr-8">
                <div className="w-12 h-12 bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center shrink-0">
                  <Download size={22} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight tracking-tight">
                    {t('auto.upd_dl_in_prog', { defaultValue: 'Pobieranie w toku...' })}
                  </h3>
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                    <CheckCircle2 size={13} className="shrink-0" />
                    <span className="truncate">{t('auto.upd_sig_sent', { defaultValue: 'Sygnał wysłany do przeglądarki' })}</span>
                  </p>
                </div>
              </div>

              {Capacitor.isNativePlatform() ? (
                /* WIDOK DLA NATYWNEGO ANDROIDA */
                <>
                  <ApkDownloadProgressBar active={downloadStarted} />

                  <div className="p-4 bg-sky-500/10 dark:bg-sky-500/12 rounded-[1.5rem] text-left space-y-1">
                    <div className="text-sky-800 dark:text-sky-300 font-bold text-xs">
                      {t('auto.upd_auto_inst_title', { defaultValue: 'Automatyczne uruchomienie instalatora' })}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t('auto.upd_auto_inst_desc', { defaultValue: 'Zaraz po zakończeniu pobierania na ekranie pojawi się systemowe okno z pytaniem: „Czy chcesz zainstalować aktualizację tej aplikacji?”. Jeśli się nie pojawi, dotknij powiadomienia o pobraniu na belce.' })}
                    </p>
                  </div>
                </>
              ) : (
                /* WIDOK DLA PRZEGLĄDARKI (CHROME / PWA) */
                <>
                  <ApkDownloadProgressBar active={downloadStarted} />

                  <div className="p-4 bg-rose-500/10 dark:bg-rose-500/12 rounded-[1.5rem] text-left space-y-1.5">
                    <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-xs">
                      <AlertTriangle size={15} className="shrink-0" />
                      <span>{t('auto.upd_step1_title', { defaultValue: 'Krok 1: Zaakceptuj pobieranie w Chrome' })}</span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      {t('auto.upd_step1_warn', { defaultValue: 'Przeglądarka wyświetla ostrzeżenie o pliku APK:' })}
                      <br />
                      <b className="text-rose-700 dark:text-rose-300">{t('auto.upd_step1_quote', { defaultValue: '„Plik może być szkodliwy. Czy chcesz zachować plik...?”' })}</b>
                      <br />
                      <b>{t('auto.upd_step1_cta', { defaultValue: 'Koniecznie kliknij „Zachowaj” lub „Pobierz mimo to”!' })}</b>
                    </p>
                  </div>

                  <div className="p-4 bg-amber-500/10 dark:bg-amber-500/12 rounded-[1.5rem] text-left space-y-1">
                    <div className="text-amber-800 dark:text-amber-300 font-bold text-xs">
                      {t('auto.upd_step2_title', { defaultValue: 'Krok 2: Instalacja z folderu Pobrane' })}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t('auto.upd_step2_desc', { defaultValue: 'Jeśli plik ma rozszerzenie .crdownload, rozwiń pasek powiadomień i potwierdź jego zachowanie. Następnie otwórz aplikację „Pliki” ➔ „Pobrane” i kliknij pobrany plik .apk.' })}
                    </p>
                  </div>
                </>
              )}

              {/* PRZYCISKI AWARYJNE */}
              <div className="pt-1 flex flex-col gap-2">
                <a
                  href={currentApkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full bg-slate-100/85 hover:bg-slate-200/85 dark:bg-slate-800/75 dark:hover:bg-slate-700/75 text-slate-800 dark:text-white py-2.5 rounded-full font-bold text-xs transition-colors"
                >
                  <RefreshCw size={14} />
                  {t('auto.upd_retry_direct', { defaultValue: 'Pobierz ponownie (link bezpośredni)' })}
                </a>

                <a
                  href="https://glikocontrol.pl/pobierz/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full text-emerald-600 dark:text-emerald-400 py-1.5 font-bold text-xs hover:underline"
                >
                  <ExternalLink size={14} />
                  {t('auto.upd_open_page', { defaultValue: 'Otwórz dedykowaną stronę pobierania' })}
                </a>

                <button
                  onClick={handleClose}
                  className="w-full mt-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full font-bold text-sm shadow-lg shadow-emerald-600/20 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {t('auto.upd_got_it', { defaultValue: 'Rozumiem, zamknij' })}
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

