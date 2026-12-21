import { Capacitor } from '@capacitor/core';
import { CURRENT_VERSION } from '../constants/versions';
import { IS_BETA_CHANNEL } from '../constants';

export interface ApkDownloadInfo {
  url: string;
  version: string;
  isBeta: boolean;
  filename: string;
  releasePageUrl: string;
  verifiedOnReleases: boolean;
}

/**
 * Dynamicznie rozwiązuje aktualny adres pliku APK z GitHuba / version.json.
 * Żadne wersje nie są zahardkodowane na sztywno — numery i linki są
 * pobierane w czasie rzeczywistym z GitHub Releases API lub plików konfiguracyjnych.
 */
export async function resolveApkDownloadUrl(): Promise<ApkDownloadInfo> {
  const isBeta = IS_BETA_CHANNEL || localStorage.getItem("betaProgramEnabled") === "true" || localStorage.getItem("gliko_beta_channel") === "true";
  const targetTag = isBeta ? 'aktualizacja-beta' : 'aktualizacja';

  // 1. Sprawdź GitHub Releases API (najbardziej aktualne źródło rzeczywistych plików binarnych)
  try {
    const res = await fetch('https://api.github.com/repos/lukcorp83-glitch/diab/releases', {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });

    if (res.ok) {
      const releases = await res.json();
      if (Array.isArray(releases)) {
        const targetRelease = releases.find((r: any) => r.tag_name === targetTag);
        const apkAsset = targetRelease?.assets?.find((a: any) => a.name?.toLowerCase().endsWith('.apk'));

        if (apkAsset) {
          const versionMatch = apkAsset.name.match(/(\d+\.\d+\.\d+)/);
          const detectedVersion = versionMatch ? versionMatch[1] : (targetRelease.name || CURRENT_VERSION);

          return {
            url: apkAsset.browser_download_url,
            version: detectedVersion,
            isBeta: apkAsset.name.toLowerCase().includes('beta') || isBeta,
            filename: apkAsset.name,
            releasePageUrl: targetRelease?.html_url || `https://github.com/lukcorp83-glitch/diab/releases/tag/${targetTag}`,
            verifiedOnReleases: true,
          };
        }
      }
    }
  } catch (err) {
    console.warn('[apkDownloader] Nie udało się odpytać GitHub Releases API, sprawdzam zdalny version.json:', err);
  }

  // 2. Fallback: Pobierz version.json ze zdalnego serwera odpowiedniego dla kanału
  try {
    const jsonUrl = isBeta
      ? 'https://raw.githubusercontent.com/lukcorp83-glitch/diab/beta/version.json?t=' + Date.now()
      : 'https://glikocontrol.pl/version.json?t=' + Date.now();

    const jsonRes = await fetch(jsonUrl);
    if (jsonRes.ok) {
      const data = await jsonRes.json();
      if (data && (data.apkUrl || data.version)) {
        const v = data.version || CURRENT_VERSION;
        const dynamicUrl = data.apkUrl || (isBeta
          ? `https://github.com/lukcorp83-glitch/diab/releases/download/aktualizacja-beta/GlikoControl_${v}-beta_OTA.apk`
          : `https://github.com/lukcorp83-glitch/diab/releases/download/aktualizacja/GlikoControl_${v}_OTA.apk`);

        return {
          url: dynamicUrl,
          version: v,
          isBeta,
          filename: isBeta ? `GlikoControl_${v}-beta_OTA.apk` : `GlikoControl_${v}_OTA.apk`,
          releasePageUrl: `https://github.com/lukcorp83-glitch/diab/releases/tag/${targetTag}`,
          verifiedOnReleases: false,
        };
      }
    }
  } catch (jsonErr) {
    console.warn('[apkDownloader] Nie udało się odpytać zdalnego version.json:', jsonErr);
  }

  // 3. Ostateczny dynamiczny fallback oparty o CURRENT_VERSION z kodu aplikacji
  const fallbackVersion = CURRENT_VERSION;
  const fallbackUrl = isBeta
    ? `https://github.com/lukcorp83-glitch/diab/releases/download/aktualizacja-beta/GlikoControl_${fallbackVersion}-beta_OTA.apk`
    : `https://github.com/lukcorp83-glitch/diab/releases/download/aktualizacja/GlikoControl_${fallbackVersion}_OTA.apk`;

  return {
    url: fallbackUrl,
    version: fallbackVersion,
    isBeta,
    filename: isBeta ? `GlikoControl_${fallbackVersion}-beta_OTA.apk` : `GlikoControl_${fallbackVersion}_OTA.apk`,
    releasePageUrl: `https://github.com/lukcorp83-glitch/diab/releases/tag/${targetTag}`,
    verifiedOnReleases: false,
  };
}

import { registerPlugin } from '@capacitor/core';

export interface ApkDownloadStatus {
  status: 'idle' | 'pending' | 'running' | 'paused' | 'successful' | 'failed' | 'unknown';
  progress: number;
  bytesDownloaded: number;
  totalBytes: number;
}

interface ApkInstallerPluginInterface {
  downloadAndInstall(options: { url: string; version: string; isBeta: boolean }): Promise<{ success: boolean; downloadId?: number; filename?: string }>;
  getDownloadStatus(): Promise<ApkDownloadStatus>;
  openApkInstaller(options: { path: string }): Promise<{ success: boolean }>;
}

const ApkInstaller: ApkInstallerPluginInterface =
  ((Capacitor as any).Plugins?.ApkInstaller as ApkInstallerPluginInterface) ||
  registerPlugin<ApkInstallerPluginInterface>('ApkInstaller');

/**
 * Bezpiecznie inicjuje pobieranie pliku APK na Androidzie i w przeglądarce.
 * Na Androidzie korzysta z wbudowanego systemowego DownloadManagera (zero zawieszania Chrome na 100%).
 * W przeglądarce Web/PWA tworzy czyste pobieranie przez element <a> z atrybutem download.
 */
export async function triggerApkDownload(url: string, version?: string, isBetaCustom?: boolean): Promise<{ inAppDownload: boolean; success: boolean }> {
  const isBeta = typeof isBetaCustom === 'boolean' 
    ? isBetaCustom 
    : (IS_BETA_CHANNEL || localStorage.getItem("betaProgramEnabled") === "true" || localStorage.getItem("gliko_beta_channel") === "true");

  const rawVersion = version || CURRENT_VERSION;
  const effectiveVersion = rawVersion.replace(/^v/i, '').replace(/-beta$/i, '');

  if (Capacitor.isNativePlatform()) {
    try {
      console.log(`[apkDownloader] Uruchamianie wbudowanego pobieracza APK dla wersji ${effectiveVersion} (Beta: ${isBeta})`);
      const res = await ApkInstaller.downloadAndInstall({
        url,
        version: effectiveVersion,
        isBeta
      });
      return { inAppDownload: true, success: res.success };
    } catch (pluginErr) {
      console.warn('[apkDownloader] Błąd wbudowanego instalatora APK, uruchamiam fallback systemowy:', pluginErr);
      try {
        window.open(url, '_system');
      } catch {
        window.location.href = url;
      }
      return { inAppDownload: false, success: true };
    }
  }

  // W przeglądarce Web / PWA:
  // Tworzymy ukryty element <a> z target="_blank" i atrybutem download
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.setAttribute('download', isBeta ? `GlikoControl_${effectiveVersion}-beta.apk` : `GlikoControl_${effectiveVersion}.apk`);
  document.body.appendChild(a);
  a.click();

  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {
      // Ignoruj
    }
  }, 1000);

  return { inAppDownload: false, success: true };
}

/**
 * Pobiera aktualny postęp pobierania APK z natywnego menedżera pobierania Androida.
 */
export async function getApkDownloadStatus(): Promise<ApkDownloadStatus> {
  const fallback: ApkDownloadStatus = {
    status: 'idle',
    progress: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
  };
  if (!Capacitor.isNativePlatform()) {
    return fallback;
  }
  try {
    return await ApkInstaller.getDownloadStatus();
  } catch {
    return { ...fallback, status: 'unknown' };
  }
}
