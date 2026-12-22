export interface PredictionAuditRecord {
  id: string;
  predictedAt: number;     // timestamp when prediction was made
  targetTime: number;      // timestamp for target forecast time (e.g. +1h)
  predictedBg: number;     // predicted bg value
  actualBg?: number;       // actual matched CGM value
  errorMgDl?: number;      // absolute error in mg/dL
  isHit?: boolean;         // true if error <= 15 mg/dL or <= 15%
  engineMode?: string;     // engine version used for prediction
  source?: 'live' | 'hindsight'; // live forecast vs retrospective backfill
}

export interface AccuracyStats {
  totalEvaluated: number;
  avgErrorMgDl: number;
  realAccuracyPercentage: number;
  exactHitRatePercentage: number;
  recentRecords: PredictionAuditRecord[];
}

const STORAGE_KEY = 'glikosense_prediction_history_v1';

export const PredictionAccuracyTracker = {
  getHistory(): PredictionAuditRecord[] {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  },

  recordPrediction(
    predictedBg: number,
    targetTimeMs: number,
    engineMode?: string,
    options?: { predictedAtMs?: number; idPrefix?: string; source?: 'live' | 'hindsight' }
  ) {
    if (!predictedBg || predictedBg <= 0 || !targetTimeMs) return;
    const history = this.getHistory();
    const now = Date.now();
    const predictedAt = options?.predictedAtMs ?? now;
    const idPrefix = options?.idPrefix ?? 'pred';
    const source = options?.source ?? (idPrefix === 'hindsight' ? 'hindsight' : 'live');
    const MIN_GAP_MS = 20 * 60000;

    // Avoid recording predictions with targetTime too close to any existing point (min 20 min gap)
    const tooClose = history.some(rec => Math.abs((rec.targetTime || 0) - targetTimeMs) < MIN_GAP_MS);
    if (tooClose) {
      return;
    }

    const newRecord: PredictionAuditRecord = {
      id: `${idPrefix}_${now}_${Math.random().toString(36).substring(2, 6)}`,
      predictedAt,
      targetTime: targetTimeMs,
      predictedBg: Math.round(predictedBg),
      source,
      ...(engineMode ? { engineMode } : {}),
    };

    history.push(newRecord);
    history.sort((a, b) => a.targetTime - b.targetTime);
    // Keep maximum 50 most recent prediction audit records
    const trimmed = history.length > 50 ? history.slice(-50) : history;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  },

  evaluateHistoryWithLogs(logs: any[]): AccuracyStats {
    let history = this.getHistory();
    const glucoseLogs = logs
      .filter(l => (l.type === 'glucose' || l.bg) && (l.value || l.bg))
      .map(l => ({ timestamp: l.timestamp || new Date(l.createdAt).getTime(), value: l.value || l.bg }))
      .sort((a, b) => a.timestamp - b.timestamp);

    if (glucoseLogs.length === 0 || history.length === 0) {
      return { totalEvaluated: 0, avgErrorMgDl: 0, realAccuracyPercentage: 0, exactHitRatePercentage: 0, recentRecords: [] };
    }

    let updated = false;
    history.forEach(record => {
      if (record.actualBg === undefined && record.targetTime <= Date.now()) {
        // Find closest real glucose reading within +/- 15 minutes of targetTime
        let matched = null;
        let minDiff = 15 * 60000 + 1;
        glucoseLogs.forEach(g => {
          const diff = Math.abs(g.timestamp - record.targetTime);
          if (diff < minDiff) {
            minDiff = diff;
            matched = g;
          }
        });
        if (matched) {
          record.actualBg = Math.round(matched.value);
          record.errorMgDl = Math.abs(record.predictedBg - record.actualBg);
          const percentDiff = (record.errorMgDl / record.actualBg) * 100;
          record.isHit = record.errorMgDl <= 15 || percentDiff <= 15;
          updated = true;
        }
      }
    });

    if (updated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    }

    const evaluated = history.filter(
      r => r.source !== 'hindsight' && r.actualBg !== undefined && r.errorMgDl !== undefined
    );
    if (evaluated.length === 0) {
      return { totalEvaluated: 0, avgErrorMgDl: 0, realAccuracyPercentage: 0, exactHitRatePercentage: 0, recentRecords: [] };
    }

    const totalError = evaluated.reduce((sum, r) => sum + (r.errorMgDl || 0), 0);
    const avgError = totalError / evaluated.length;
    const hitsCount = evaluated.filter(r => r.isHit).length;
    const exactHitRate = (hitsCount / evaluated.length) * 100;
    
    // Overall accuracy percentage: 100% minus relative error %
    const totalRelativeError = evaluated.reduce((sum, r) => sum + ((r.errorMgDl || 0) / (r.actualBg || 1)), 0);
    const avgRelativeError = totalRelativeError / evaluated.length;
    const realAccuracy = Math.max(0, Math.min(100, Math.round((1 - avgRelativeError) * 100)));

    return {
      totalEvaluated: evaluated.length,
      avgErrorMgDl: Math.round(avgError),
      realAccuracyPercentage: realAccuracy,
      exactHitRatePercentage: Math.round(exactHitRate),
      recentRecords: evaluated.slice(-5)
    };
  }
};
