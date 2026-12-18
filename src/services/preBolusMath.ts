import i18n from '../i18n';

export interface PreBolusCalculation {
  waitMinutes: number;
  reason: string;
}

/**
 * Normalizuje angielskie i techniczne nazwy trendów CGM na czytelne strzałki Unicode
 */
export function normalizeTrendToArrow(trend?: string | null): string {
  if (!trend) return '';
  const t = trend.trim();
  const lower = t.toLowerCase();
  if (t === '↑↑' || t === '⇈' || lower === 'doubleup') return '↑↑';
  if (t === '↑' || lower === 'singleup') return '↑';
  if (t === '↗' || lower === 'fortyfiveup' || lower === 'rising') return '↗';
  if (t === '→' || lower === 'flat') return '→';
  if (t === '↘' || lower === 'fortyfivedown' || lower === 'falling') return '↘';
  if (t === '↓' || lower === 'singledown') return '↓';
  if (t === '↓↓' || t === '⇊' || lower === 'doubledown') return '↓↓';
  return t;
}

/**
 * Wylicza optymalny czas odstępu między podaniem bolusa a posiłkiem (Pre-Bolus Lag Time)
 */
export function calculatePreBolusWaitTime(
  glucoseValue: number | null,
  trend: string | null,
  insulinType?: string
): PreBolusCalculation {
  const normInsulin = (insulinType || '').toLowerCase();
  const isUltraFast = normInsulin.includes('fiasp') || normInsulin.includes('lyumjev') || normInsulin.includes('ultrafast');
  const isRegular = normInsulin.includes('actrapid') || normInsulin.includes('regular') || normInsulin.includes('gensulin') || normInsulin.includes('humulin') || normInsulin.includes('polhumin');

  if (glucoseValue === null || glucoseValue === undefined) {
    const defaultWait = isUltraFast ? 5 : (isRegular ? 25 : 10);
    return {
      waitMinutes: defaultWait,
      reason: `Czas bazowy dla insuliny (${defaultWait} min)`
    };
  }

  // 1. Precyzyjne progi kliniczne (wg wytycznych diabetologicznych PTD / ISPAD)
  let waitMinutes = 10;
  let reason = '';

  if (glucoseValue < 80) {
    return {
      waitMinutes: 0,
      reason: i18n.t('bolus.timing_hypo', { defaultValue: '⚠️ Niska glikemia – sugerowane natychmiastowe spożycie węglowodanów przed ewentualną insuliną.' })
    };
  } else if (glucoseValue <= 100) {
    waitMinutes = isUltraFast ? 0 : (isRegular ? 15 : 5);
    reason = 'glikemia 80-100 mg/dL (niska norma)';
  } else if (glucoseValue <= 130) {
    waitMinutes = isUltraFast ? 3 : (isRegular ? 20 : 10);
    reason = 'glikemia w normie';
  } else if (glucoseValue <= 160) {
    waitMinutes = isUltraFast ? 6 : (isRegular ? 25 : 12);
    reason = 'glikemia lekko podwyższona';
  } else if (glucoseValue <= 200) {
    waitMinutes = isUltraFast ? 10 : (isRegular ? 30 : 18);
    reason = 'glikemia podwyższona';
  } else if (glucoseValue <= 250) {
    waitMinutes = isUltraFast ? 15 : (isRegular ? 35 : 22);
    reason = 'wysoka glikemia';
  } else {
    waitMinutes = isUltraFast ? 20 : (isRegular ? 40 : 25);
    reason = 'bardzo wysoka glikemia';
  }

  // 2. Wpływ trendu glikemii (strzałki CGM, delty, kierunki)
  let trendMod = 0;
  let trendReason = '';

  const normTrend = (trend || '').toLowerCase().trim();
  if (normTrend.includes('doubledown') || normTrend === '↓↓' || normTrend === '⇊' || normTrend === '-2' || normTrend === '-3' || normTrend.startsWith('--')) {
    trendMod = -8;
    trendReason = ', szybki spadek ↓↓';
  } else if (normTrend.includes('fortyfivedown') || normTrend === '↘' || normTrend === '⬊') {
    trendMod = -3;
    trendReason = ', lekki spadek ↘';
  } else if (normTrend.includes('singledown') || normTrend === 'down' || normTrend === '↓' || normTrend === '⇣' || normTrend === '-1' || normTrend.includes('fall')) {
    trendMod = -5;
    trendReason = ', spadek ↓';
  } else if (normTrend.includes('doubleup') || normTrend === '↑↑' || normTrend === '⇈' || normTrend === '+2' || normTrend === '+3') {
    trendMod = 6;
    trendReason = ', szybki wzrost ↑↑';
  } else if (normTrend.includes('singleup') || normTrend === 'up' || normTrend === '↑' || normTrend === '⇡' || normTrend === '+1' || normTrend.includes('rise')) {
    trendMod = 3;
    trendReason = ', wzrost ↑';
  } else if (normTrend.includes('fortyfiveup') || normTrend === '↗' || normTrend === '⬈') {
    trendMod = 2;
    trendReason = ', lekki wzrost ↗';
  }

  // 3. GlikoSense 4.1: Sprawdzamy wyuczony osobisty czas opóźnienia insuliny z modelu ML
  let learnedLagMinutes: number | null = null;
  try {
    const cachedMl =
      typeof window !== 'undefined'
        ? localStorage.getItem('glikosense_last_result_v5_lstm') || localStorage.getItem('glikosense_last_result_v2')
        : null;
    if (cachedMl) {
      const parsed = JSON.parse(cachedMl);
      if (parsed?.learnedPkParams?.optimalLagMinutes && typeof parsed.learnedPkParams.optimalLagMinutes === 'number') {
        learnedLagMinutes = parsed.learnedPkParams.optimalLagMinutes;
      }
    }
  } catch (e) {}

  if (learnedLagMinutes !== null && learnedLagMinutes >= 5 && learnedLagMinutes <= 35) {
    const lagRatio = learnedLagMinutes / (isUltraFast ? 8 : (isRegular ? 25 : 15));
    waitMinutes = Math.round(waitMinutes * Math.max(0.6, Math.min(1.4, lagRatio)));
    reason += ` (GlikoSense 4.1: ~${learnedLagMinutes} min)`;
  }

  if (glucoseValue <= 105 && trendMod < 0) {
    return {
      waitMinutes: 0,
      reason: i18n.t('bolus.timing_immediate', { defaultValue: '🟢 Spadek glikemii przy normie: zjedz od razu bez czekania!' })
    };
  }

  const finalWait = Math.max(0, Math.min(40, waitMinutes + trendMod));

  if (finalWait === 0) {
    return {
      waitMinutes: 0,
      reason: i18n.t('bolus.timing_immediate', { defaultValue: '🟢 Zjedz od razu bez czekania' })
    };
  }

  return {
    waitMinutes: finalWait,
    reason: `Sugerowany odstęp: ${finalWait} min (${reason}${trendReason})`
  };
}
