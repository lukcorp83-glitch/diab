import { PredictionAccuracyTracker } from '../lib/predictionAccuracyTracker';
﻿import * as tf from '@tensorflow/tfjs';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import i18n from "../i18n";

export const GlikoSenseLearner = {
  async sendTelemetry(learnedRule: string, contextString: string) {
    if (localStorage.getItem('glikosense_telemetry') === 'true') {
      try {
        await addDoc(collection(db, 'glikosense_training'), {
          ruleLearned: learnedRule,
          context: contextString,
          timestamp: serverTimestamp(),
          source: 'GlikoSense Client',
          model: 'v3.0.0-lstm'
        });
        console.log(i18n.t('auto.glikosense_anonimowe_dane_o_uc', { defaultValue: i18n.t('auto.glikosense_anonimowe_dane', { defaultValue: "GlikoSense: Anonimowe dane o uczeniu wysłane z powodzeniem." }) }));
      } catch (e) {
        console.warn(i18n.t('auto.glikosense_blad_wysylania_tele', { defaultValue: i18n.t('auto.glikosense_blad_wysylania', { defaultValue: "GlikoSense: Błąd wysyłania telemetrii" }) }), e);
      }
    }
  },
  learnFromGemini(analysisText: string) {
    const text = analysisText.toLowerCase();
    try {
      let rules = JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}');
      
      if (text.includes(i18n.t('auto.insulinoopornosc', { defaultValue: i18n.t('auto.insulinoopornosc', { defaultValue: "insulinooporność" }) })) || text.includes(i18n.t('auto.opornosc_na_insuline', { defaultValue: i18n.t('auto.opornosc_na_insuline', { defaultValue: "oporność na insulinę" }) })) || text.includes('wysokie dawki')) {
        rules.insulinResistanceMultiplier = (rules.insulinResistanceMultiplier || 1.0) * 1.05;
        this.sendTelemetry("insulinResistanceMultiplier_increase", i18n.t('auto.wykryto_slowo_klucz_opornosci', { defaultValue: i18n.t('auto.wykryto_slowo_klucz_oporn', { defaultValue: "Wykryto słowo-klucz oporności w raporcie AI." }) }));
      }
      if (text.includes(i18n.t('auto.zwiekszona_wrazliwosc', { defaultValue: i18n.t('auto.zwiekszona_wrazliwosc', { defaultValue: "zwiększona wrażliwość" }) })) || text.includes('bardzo spada') || text.includes('szybki spadek')) {
        rules.insulinResistanceMultiplier = Math.max(0.5, (rules.insulinResistanceMultiplier || 1.0) * 0.95);
        this.sendTelemetry("insulinResistanceMultiplier_decrease", i18n.t('auto.wykryto_slowo_klucz_wrazliwosc', { defaultValue: i18n.t('auto.wykryto_slowo_klucz_wrazl', { defaultValue: "Wykryto słowo-klucz wrażliwości w raporcie AI." }) }));
      }
      if (text.includes('brzask') || text.includes('wzrosty poranne')) {
        rules.dawnPhenomenonEnabled = true;
        this.sendTelemetry("dawnPhenomenonEnabled_true", i18n.t('auto.aktywowano_regule_poranna', { defaultValue: i18n.t('auto.aktywowano_regule_poranna', { defaultValue: "Aktywowano regułę poranną." }) }));
      }
      if (text.includes('somogyi') || text.includes('odbicie po hipo')) {
        rules.somogyiEnabled = true;
        this.sendTelemetry("somogyiEnabled_true", "Aktywowano zjawisko somogyi z porad Gemini.");
      }
      if (text.includes('pizza') || text.includes(i18n.t('auto.tluste_posilki', { defaultValue: i18n.t('auto.tluste_posilki', { defaultValue: "tłuste posiłki" }) })) || text.includes(i18n.t('auto.przedluzone_wchlanianie', { defaultValue: i18n.t('auto.przedluzone_wchlanianie', { defaultValue: "przedłużone wchłanianie" }) }))) {
        rules.pizzaEffectMultiplier = 1.2;
        this.sendTelemetry("pizzaEffectMultiplier_1.2", i18n.t('auto.korekta_bazy_wchlaniania_efekt', { defaultValue: i18n.t('auto.korekta_bazy_wchlaniania', { defaultValue: "Korekta bazy wchłaniania (Efekt Pizzy)." }) }));
      }
      
      localStorage.setItem('glikosense_medical_rules', JSON.stringify(rules));
    } catch (e) {
      console.warn("GlikoSense Learner error", e);
    }
  },
  getRules() {
    try {
      return JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}');
    } catch {
      return {};
    }
  }
};

let _currentFullAnalysisPromise: Promise<any> | null = null;
let _currentQuickAnalysisPromise: Promise<any> | null = null;
let _cachedResult: any = null;
let _lastLogsFingerprint: string | null = null;

export const MLAnalyzer = {
  arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  },

  base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
    return bytes.buffer;
  },

  async exportCurrentModel(): Promise<{ modelTopology: any, weightSpecs: any, weightDataB64: string, timestamp: number, engineMode?: string, ultraSessions?: number } | null> {
    try {
      const preferredEngine = (typeof window !== 'undefined' ? localStorage.getItem('glikosense_engine_mode') || 'v5_ultra' : 'v5_ultra') === 'v3_lstm'
        ? 'v3_lstm'
        : 'v5_ultra';
      const candidates: Array<{ engineMode: 'v5_ultra' | 'v3_lstm'; dbPath: string }> = preferredEngine === 'v5_ultra'
        ? [
            { engineMode: 'v5_ultra', dbPath: 'indexeddb://glikosense-ultra-v2' },
            { engineMode: 'v3_lstm', dbPath: 'indexeddb://glikosense-lstm-v5-pro' },
          ]
        : [
            { engineMode: 'v3_lstm', dbPath: 'indexeddb://glikosense-lstm-v5-pro' },
            { engineMode: 'v5_ultra', dbPath: 'indexeddb://glikosense-ultra-v2' },
          ];

      const models = await tf.io.listModels();
      const target = candidates.find(c => Boolean(models[c.dbPath]));
      if (!target) return null;

      const [loadHandler] = tf.io.getLoadHandlers(target.dbPath);
      if (!loadHandler) return null;
      const exportedArtifacts = await loadHandler.load();
      if (!exportedArtifacts) return null;

      const rawWeightData = exportedArtifacts.weightData
        ? (Array.isArray(exportedArtifacts.weightData)
            ? tf.io.concatenateArrayBuffers(exportedArtifacts.weightData)
            : exportedArtifacts.weightData)
        : null;
      const weightDataB64 = rawWeightData ? this.arrayBufferToBase64(rawWeightData) : "";
      const ultraSessions = target.engineMode === 'v5_ultra'
        ? (parseInt(localStorage.getItem('glikosense_ultra_sessions') || '0', 10) || 0)
        : undefined;

      return {
        modelTopology: exportedArtifacts.modelTopology || null,
        weightSpecs: exportedArtifacts.weightSpecs || null,
        weightDataB64,
        timestamp: Date.now(),
        engineMode: target.engineMode,
        ...(ultraSessions !== undefined ? { ultraSessions } : {}),
      };
    } catch (err) {
      console.error("Failed to export GlikoSense model", err);
      throw err;
    }
  },

  async importModelFromBackup(backup: { modelTopology: any, weightSpecs: any, weightDataB64: string, datasetSize?: number, engineMode?: string, ultraSessions?: number }): Promise<boolean> {
    try {
      if (!backup || !backup.modelTopology || !backup.weightSpecs || !backup.weightDataB64) {
        throw new Error("Invalid backup data format.");
      }

      const topoString = JSON.stringify(backup.modelTopology);
      let engineMode: 'v5_ultra' | 'v3_lstm' | null = null;
      if (backup.engineMode === 'v5_ultra' || backup.engineMode === 'v3_lstm') {
        engineMode = backup.engineMode;
      } else if (
        topoString.includes('CausalConv1D') ||
        topoString.includes('GruResetAfter') ||
        topoString.includes('Conv1D') ||
        topoString.includes('"GRU"')
      ) {
        engineMode = 'v5_ultra';
      } else if (topoString.includes('LSTM') || topoString.includes('lstm')) {
        engineMode = 'v3_lstm';
      }

      if (!engineMode) {
        console.error("Backup model topology not recognized (expected GlikoSense Ultra or 3.0 LSTM).");
        return false;
      }

      const targetPath = engineMode === 'v5_ultra'
        ? 'indexeddb://glikosense-ultra-v2'
        : 'indexeddb://glikosense-lstm-v5-pro';
      const weightData = this.base64ToArrayBuffer(backup.weightDataB64);
      const artifacts: tf.io.ModelArtifacts = {
        modelTopology: backup.modelTopology,
        weightSpecs: backup.weightSpecs,
        weightData: weightData,
      };

      const [saveHandler] = tf.io.getSaveHandlers(targetPath);
      if (!saveHandler) {
        throw new Error(`No IndexedDB save handler available for ${targetPath}`);
      }
      await saveHandler.save(artifacts);

      if (backup.datasetSize) localStorage.setItem('glikosense_dataset_size', backup.datasetSize.toString());
      if (engineMode === 'v5_ultra' && typeof backup.ultraSessions === 'number') {
        localStorage.setItem('glikosense_ultra_sessions', String(backup.ultraSessions));
      }
      const nowStr = Date.now().toString();
      localStorage.setItem('glikosense_last_train_time', nowStr);
      localStorage.setItem(`glikosense_last_train_time_${engineMode}`, nowStr);

      _cachedResult = null;
      _lastLogsFingerprint = null;

      console.log(
        engineMode === 'v5_ultra'
          ? 'GlikoSense: Pomyślnie przywrócono model Ultra z kopii zapasowej.'
          : i18n.t('auto.glikosense_pomyslnie_przywroco', { defaultValue: i18n.t('auto.glikosense_pomyslnie_przy', { defaultValue: "GlikoSense: Pomyślnie przywrócono model (LSTM) z kopii zapasowej." }) })
      );
      return true;
    } catch (err) {
      console.error("Failed to import GlikoSense model", err);
      throw err;
    }
  },

    async runHindsightVerification(logs: any[]) {
      try {
        if (!logs || logs.length < 200) return;
        const now = Date.now();
        const lastRun = parseInt(localStorage.getItem('glikosense_hindsight_last_run') || '0', 10) || 0;
        if (now - lastRun < 30 * 60 * 1000) return;
        localStorage.setItem('glikosense_hindsight_last_run', String(now));

        const history = PredictionAccuracyTracker.getHistory();
        const missingTargets: number[] = [];
        // Backfill up to 6 missing hourly targets over the last 6 hours (e.g. overnight)
        for (let hoursAgo = 6; hoursAgo >= 1; hoursAgo--) {
          const targetMs = now - hoursAgo * 60 * 60 * 1000;
          const alreadyExists = history.some(rec => Math.abs((rec.targetTime || 0) - targetMs) < 25 * 60 * 1000);
          if (!alreadyExists) missingTargets.push(targetMs);
        }
        if (missingTargets.length === 0) return;

        for (const targetMs of missingTargets) {
          const cutoffTime = targetMs - 60 * 60 * 1000;
          const pastLogs = logs.filter(l => {
            const t = l.timestamp || new Date(l.createdAt).getTime();
            return t < cutoffTime;
          });
          if (pastLogs.length < 200) continue;

          // Ciche wywołanie w trybie 'quick' na danych sprzed 1h od targetMs
          const result = await this.analyzeData(pastLogs, true, 'quick');
          if (result && result.predictedNextHour) {
            PredictionAccuracyTracker.recordPrediction(
              result.predictedNextHour,
              targetMs,
              result.engineMode,
              { predictedAtMs: cutoffTime, idPrefix: 'hindsight', source: 'hindsight' }
            );
          }
          await new Promise(resolve => setTimeout(resolve, 150));
        }

        PredictionAccuracyTracker.evaluateHistoryWithLogs(logs);
      } catch (e) {
        // Cicha porażka
      }
    },

  analyzeData(logs: any[], force: boolean = false, mode: 'quick' | 'full' = 'full'): Promise<any> {
    let currentEngine = typeof window !== 'undefined' ? localStorage.getItem('glikosense_engine_mode') || 'v5_ultra' : 'v5_ultra';
    if (currentEngine === 'v4_tcn') {
      currentEngine = 'v5_ultra';
      if (typeof window !== 'undefined') {
        try { localStorage.setItem('glikosense_engine_mode', 'v5_ultra'); } catch {}
      }
    }
    const logsFingerprint = logs && logs.length > 0 
      ? `gliko-${currentEngine}-${mode}-${i18n.language}-${logs.length}-${logs[0].timestamp || logs[0].createdAt}` 
      : `empty-${currentEngine}-${i18n.language}`;

    if (!force) {
      if (_cachedResult && _lastLogsFingerprint === logsFingerprint) {
        return Promise.resolve(_cachedResult);
      }
      
      if (mode === 'full') {
        const lastTrainTime = parseInt(localStorage.getItem('glikosense_last_train_time') || '0', 10) || 0;
        const trainCacheExpired = Date.now() - lastTrainTime > 2 * 60 * 60 * 1000;
        const persistentCache = localStorage.getItem('glikosense_last_result_v5_lstm');
        const persistentFingerprint = localStorage.getItem('glikosense_last_fingerprint_v5');
        if (!trainCacheExpired && persistentCache && persistentFingerprint === logsFingerprint) {
          try {
            const parsed = JSON.parse(persistentCache);
            if (!parsed?.engineMode || parsed.engineMode === currentEngine) {
              _cachedResult = parsed;
              _lastLogsFingerprint = logsFingerprint;
              return Promise.resolve(parsed);
            }
          } catch (e) {
            console.warn(i18n.t('auto.blad_odczytu_cache_glikosense', { defaultValue: i18n.t('auto.blad_odczytu_cache_glikos', { defaultValue: "Błąd odczytu cache GlikoSense" }) }));
          }
        }
      }
    }

    if (mode === 'full' && _currentFullAnalysisPromise) return _currentFullAnalysisPromise;
    if (mode === 'quick' && _currentQuickAnalysisPromise) return _currentQuickAnalysisPromise;

    const analysisPromise = new Promise((resolve, reject) => {
      // Setup Web Worker using standard URL module approach for Capacitor compatibility
      const worker = new Worker(new URL('../workers/glikosense.worker.ts', import.meta.url), { type: 'module' });
      
      // Timeout to prevent hanging if worker is killed by WebView
      const timeoutId = setTimeout(() => {
        worker.terminate();
        reject(new Error("GlikoSense Worker timeout"));
      }, mode === 'quick' ? 50000 : 110000);

      worker.onerror = (err) => {
        clearTimeout(timeoutId);
        worker.terminate();
        reject(new Error(err?.message || "GlikoSense Worker error"));
      };

      worker.onmessage = (e) => {
        clearTimeout(timeoutId);
        const { type, payload, value, key, error } = e.data;
        if (type === 'result') {
          worker.terminate();
          if (payload.learnedPkParams) {
             const rules = GlikoSenseLearner.getRules();
             rules.pkParams = payload.learnedPkParams;
             localStorage.setItem('glikosense_medical_rules', JSON.stringify(rules));
          }
          
          if (payload.predictedNextHour) {
            try {
              const anchorTs = Number(payload.predictionCurve?.[0]?.timestamp) || Date.now();
              PredictionAccuracyTracker.recordPrediction(payload.predictedNextHour, anchorTs + 60 * 60 * 1000, payload.engineMode);
            } catch(e) {}
          }
          if (payload.engineMode === 'v5_ultra' && payload.engineStatus === 'ready_ultra' && payload.didTrain) {
            try {
              const prevSessions = parseInt(localStorage.getItem('glikosense_ultra_sessions') || '0', 10) || 0;
              localStorage.setItem('glikosense_ultra_sessions', String(prevSessions + 1));
            } catch {}
          }
          
          if (payload.riskOfHypo) {
            const hasEnoughData = !(payload.insights || []).some((i: string) => i.includes('Zbyt mało'));
            const latestBg = payload.predictionCurve?.[0]?.value || 0;
            const trough = payload.predictedTrough?.value || 100;
            const pred1h = payload.predictedNextHour || 100;
            const isGenuineHypoRisk = (latestBg <= 130 || (payload.metrics?.iob || 0) > 2.5) && (trough < 80 || pred1h < 80);

            if (hasEnoughData && isGenuineHypoRisk) {
              window.dispatchEvent(new CustomEvent('glikosense_hypo_alert', { detail: payload }));
            }
          }
          
          if (payload.nutriProfile) {
            try {
              localStorage.setItem('glikosense_nutri_profile', JSON.stringify(payload.nutriProfile));
              window.dispatchEvent(new CustomEvent('glikosense_nutri_update', { detail: payload.nutriProfile }));
            } catch(e) {}
          }

          if (typeof payload.predictedNextHour === 'number' && payload.predictedNextHour > 0) {
            try {
              const forecastSnapshot = {
                predictedNextHour: payload.predictedNextHour,
                predictedNext2Hours: payload.predictedNext2Hours,
                predictedPeak: payload.predictedPeak,
                predictedTrough: payload.predictedTrough,
                accuracy: payload.accuracy,
                datasetSize: payload.datasetSize,
                riskOfHypo: Boolean(payload.riskOfHypo),
                stackingAlert: Boolean(payload.stackingAlert),
                updatedAt: Date.now(),
              };
              localStorage.setItem('glikosense_cure_forecast', JSON.stringify(forecastSnapshot));
              window.dispatchEvent(new CustomEvent('glikosense_forecast_update', { detail: forecastSnapshot }));
            } catch(e) {}
          }
          
          // Persistent Brain: save valid insights
          const hasEnoughData = !(payload.insights || []).some((i: string) => i.includes('Zbyt mało'));
          if (hasEnoughData && payload.insights?.length > 0) {
             localStorage.setItem('glikosense_memorized_insights', JSON.stringify(payload.insights));
          }
          
          if (payload && payload.discoveredRules && typeof window !== 'undefined') {
            try {
              const existingRules = JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}');
              const merged = { ...existingRules, ...payload.discoveredRules };
              localStorage.setItem('glikosense_medical_rules', JSON.stringify(merged));
            } catch (e) {}
          }

          resolve(payload);
        } else if (type === 'storage_update') {
          const storageKey = key || payload?.key;
          const storageValue = value !== undefined ? value : payload?.value;
          if (typeof storageKey === 'string' && storageKey.length > 0 && storageValue !== undefined && storageValue !== null) {
            localStorage.setItem(storageKey, String(storageValue));
          }
        } else if (type === 'error') {
          worker.terminate();
          console.error("GlikoSense Worker Error:", error);
          reject(new Error(error));
        }
      };

      const rules = GlikoSenseLearner.getRules();
      const engineModeStr = localStorage.getItem('glikosense_engine_mode');
      const activeEngine = (!engineModeStr || engineModeStr === 'v4_tcn') ? 'v5_ultra' : engineModeStr;
      const needsUltraReset = activeEngine === 'v5_ultra' && !localStorage.getItem('glikosense_ultra_features_v2');
      if (needsUltraReset) {
        try {
          localStorage.setItem('glikosense_ultra_sessions', '0');
          localStorage.removeItem('glikosense_last_train_time_v5_ultra');
          localStorage.removeItem('glikosense_last_train_time');
          localStorage.setItem('glikosense_ultra_features_v2', '1');
        } catch {}
      }
      const lastTrainTimeStr = needsUltraReset
        ? '0'
        : (localStorage.getItem(`glikosense_last_train_time_${activeEngine}`) || localStorage.getItem('glikosense_last_train_time'));
      const datasetSizeStr = localStorage.getItem('glikosense_dataset_size');

      worker.postMessage({
        logs,
        force,
        language: i18n.language || 'pl',
        engineMode: activeEngine,
        mode,
        rules,
        lastTrainTime: lastTrainTimeStr ? parseInt(lastTrainTimeStr, 10) : 0,
        datasetSizeFromStorage: datasetSizeStr ? parseInt(datasetSizeStr, 10) : 0,
        resetUltraModel: needsUltraReset,
      });
    }).then((res: any) => {
      _cachedResult = res;
      _lastLogsFingerprint = logsFingerprint;
      
      if (mode === 'full') {
        try {
          localStorage.setItem('glikosense_last_result_v5_lstm', JSON.stringify(res));
          localStorage.setItem('glikosense_last_fingerprint_v5', logsFingerprint);
        } catch (e) {
          console.warn(i18n.t('auto.blad_zapisu_do_localstorage_gl', { defaultValue: i18n.t('auto.blad_zapisu_do_localstora', { defaultValue: "Błąd zapisu do LocalStorage GlikoSense" }) }), e);
        }
      }
      return res;
    }).catch((err) => {
      console.warn("GlikoSense Worker analysis failed, using fallback:", err?.message || err);
      if (_cachedResult && _cachedResult.engineMode === currentEngine && _cachedResult.predictedNext2Hours > 0) return _cachedResult;
      const persistentCache = localStorage.getItem('glikosense_last_result_v5_lstm');
      if (persistentCache) {
        try {
          const parsed = JSON.parse(persistentCache);
          if (parsed?.engineMode === currentEngine && parsed?.predictedNext2Hours > 0) return parsed;
        } catch(e) {}
      }
      if (mode === 'full') {
        throw err;
      }
      return { predictedNextHour: 0, predictedNext2Hours: 0, riskOfHypo: false, insights: [], accuracy: 0, datasetSize: logs.length };
    }).finally(() => {
      if (mode === 'full') _currentFullAnalysisPromise = null;
      else _currentQuickAnalysisPromise = null;
    });

    if (mode === 'full') _currentFullAnalysisPromise = analysisPromise;
    else _currentQuickAnalysisPromise = analysisPromise;

    return analysisPromise;
  }
};

declare global {
  interface Window {
    glikosenseExportModel: () => Promise<string | null>;
    glikosenseImportModel: (backupJson: string) => Promise<boolean>;
    glikosenseHasModel: () => Promise<boolean>;
  }
}

if (typeof window !== 'undefined') {
  window.glikosenseExportModel = async () => {
    try {
      const modelData = await MLAnalyzer.exportCurrentModel();
      return modelData ? JSON.stringify(modelData) : null;
    } catch (e) { return null; }
  };
  window.glikosenseImportModel = async (backupJson: string) => {
    try {
      const data = JSON.parse(backupJson);
      return await MLAnalyzer.importModelFromBackup(data);
    } catch (e) { return false; }
  };
  window.glikosenseHasModel = async () => {
    try {
      const models = await tf.io.listModels();
      return Boolean(models['indexeddb://glikosense-ultra-v2'] || models['indexeddb://glikosense-lstm-v5-pro']);
    } catch (e) { return false; }
  };
}


