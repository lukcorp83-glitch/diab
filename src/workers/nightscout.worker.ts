/// <reference lib="webworker" />
import { getBasalFromProfile } from '../lib/nightscoutUtils';

interface NightscoutEntry {
  sgv: number;
  date: number;
  dateString: string;
  type: string;
  direction?: string;
  delta?: number;
}

interface NightscoutTreatment {
  _id: string;
  eventType: string;
  created_at: string;
  glucose?: number;
  insulin?: number;
  carbs?: number;
  notes?: string;
  amount?: number;
  timestamp?: number;
  date?: number;
}

let workingProxyIndex = -1; // -1 means direct, 0-3 means proxies

async function fetchWithFallbacks(directUrl: string, headers: Record<string, string>, parentSignal?: AbortSignal): Promise<any> {
  if (parentSignal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  console.log(`[Worker] Rozpoczynam fetchWithFallbacks dla URL: ${directUrl}, używany proxy: ${workingProxyIndex}`);
  let lastError = null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000); // 25s max na bezpośrednie połączenie

  const abortListener = () => controller.abort();
  if (parentSignal) {
    parentSignal.addEventListener('abort', abortListener, { once: true });
  }
  
  if (workingProxyIndex === -1) {
    console.log(`[Worker] Próbuję połączenia bezpośredniego...`);
    try {
      const directResponse = await fetch(directUrl, { headers, signal: controller.signal });
      clearTimeout(timeoutId);
      if (parentSignal) parentSignal.removeEventListener('abort', abortListener);
      console.log(`[Worker] Bezpośrednie połączenie zakończone ze statusem: ${directResponse.status}`);
      if (directResponse.ok) return await directResponse.json();
      lastError = `Direct fetch failed with status ${directResponse.status}`;
    } catch (e: any) {
      clearTimeout(timeoutId);
      if (parentSignal) parentSignal.removeEventListener('abort', abortListener);
      if (parentSignal?.aborted) throw e;
      if (e.name === 'AbortError') {
        console.warn(`[Worker] Bezpośrednie połączenie: TIMEOUT (25s)`);
        lastError = "Request timed out (25s limit)";
      } else {
        console.warn(`[Worker] Bezpośrednie połączenie: BŁĄD SIECI - ${e.message}`);
        lastError = e.message || "Network error on direct fetch";
      }
    }
  }

  if (parentSignal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // Try proxies if direct fails
  const proxies = [
    `/api/ns-proxy?url=${encodeURIComponent(directUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(directUrl)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(directUrl)}`,
    `https://proxy.cors.sh/${directUrl}`
  ];

  const startIndex = workingProxyIndex !== -1 ? workingProxyIndex : 0;

  for (let i = startIndex; i < proxies.length; i++) {
    if (parentSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const proxyUrl = proxies[i];
    console.log(`[Worker] Próbuję połączenia przez proxy [${i}]: ${proxyUrl}`);
    const proxyController = new AbortController();
    const proxyTimeoutId = setTimeout(() => proxyController.abort(), 12000);
    const proxyAbortListener = () => proxyController.abort();
    if (parentSignal) parentSignal.addEventListener('abort', proxyAbortListener, { once: true });

    try {
      const proxyResponse = await fetch(proxyUrl, { headers, signal: proxyController.signal });
      clearTimeout(proxyTimeoutId);
      if (parentSignal) parentSignal.removeEventListener('abort', proxyAbortListener);
      console.log(`[Worker] Proxy [${i}] zakończone ze statusem: ${proxyResponse.status}`);
      if (proxyResponse.ok) {
        workingProxyIndex = i; // Save working proxy for future requests
        return await proxyResponse.json();
      }
      lastError = `Proxy fetch failed with status ${proxyResponse.status}`;
    } catch (e: any) {
      clearTimeout(proxyTimeoutId);
      if (parentSignal) parentSignal.removeEventListener('abort', proxyAbortListener);
      if (parentSignal?.aborted) throw e;
      if (e.name === 'AbortError') {
        console.warn(`[Worker] Proxy [${i}] TIMEOUT (12s)`);
        lastError = "Proxy request timed out (12s limit)";
      } else {
        console.warn(`[Worker] Proxy [${i}] BŁĄD SIECI - ${e.message}`);
        lastError = e.message || "Network error on proxy";
      }
    }
  }

  console.error(`[Worker] Wszystkie próby fetch (direct i proxy) zawiodły.`);
  throw new Error(lastError || "All fetch attempts failed");
}

function processEntries(data: any[]): any[] {
  if (!Array.isArray(data)) return [];
  return data.filter((e: any) => e.sgv).map((e: any) => {
    let ts = Date.now();
    if (e.date) {
      if (typeof e.date === 'number') {
        ts = e.date;
      } else if (typeof e.date === 'string') {
        const parsed = parseInt(e.date, 10);
        if (!isNaN(parsed) && parsed > 1000000000) {
          ts = parsed;
        } else {
          ts = new Date(e.date).getTime() || Date.now();
        }
      }
    } else if (e.dateString) {
      ts = new Date(e.dateString).getTime() || Date.now();
    }
    
    return {
      id: e._id || `ns-entry-${ts}-${e.sgv}`,
      type: 'glucose',
      value: Number(e.sgv),
      timestamp: ts,
      source: 'nightscout',
      direction: e.direction,
      delta: e.delta,
    };
  });
}

function processTreatments(data: any[]): any[] {
  if (!Array.isArray(data)) return [];
  const logs: any[] = [];
  data.forEach((t: any) => {
    let ts = t.created_at ? new Date(t.created_at).getTime() : (t.date || t.timestamp);
    if (!ts) return;
    if (ts < 10000000000) ts *= 1000;
    const timestamp = ts;
    const rawInsulin = t.insulin ?? t.units ?? t.dose ?? t.enteredinsulin ?? t.amount ?? t.bolus ?? 0;
    const normalInsulin = Number(t.normal || 0);
    const extendedInsulin = Number(t.extended || 0);
    const comboSum = (normalInsulin + extendedInsulin) > 0 ? (normalInsulin + extendedInsulin) : 0;
    const insulin = Number(rawInsulin || comboSum || 0);
    const carbs = Number(t.carbs || 0);
    const mealName = t.food || t.description || (t.notes && t.notes !== '<none>' ? t.notes : '') || '';
    const cleanNotes = mealName || (t.eventType && t.eventType !== '<none>' ? t.eventType : '');
    const nsSource = t.enteredBy ? `nightscout (${t.enteredBy})` : 'nightscout';
    
    if (insulin > 0) {
      const payload: any = {
        id: `ns-insulin-${t._id || timestamp}`,
        nsId: t._id,
        type: 'bolus',
        value: insulin,
        timestamp,
        notes: cleanNotes,
        description: mealName || undefined,
        source: nsSource
      };
      if (carbs > 0) {
        payload.linkedMeal = {
          carbs,
          protein: Number(t.protein || 0),
          fat: Number(t.fat || 0),
          name: mealName || undefined
        };
      }
      logs.push(payload);
    } else if (carbs > 0) {
      logs.push({
        id: `ns-meal-${t._id || timestamp}`,
        nsId: t._id,
        type: 'meal',
        value: carbs,
        carbs,
        protein: Number(t.protein || 0),
        fat: Number(t.fat || 0),
        timestamp,
        notes: cleanNotes,
        description: mealName || undefined,
        name: mealName || undefined,
        source: nsSource
      });
    }

    const lowerEventType = (t.eventType || '').toLowerCase();
    if (lowerEventType.includes('temp basal') || (t.rate !== undefined && t.duration !== undefined) || (t.absolute !== undefined && t.duration !== undefined)) {
      const bRate = Number(t.rate ?? t.absolute ?? 0);
      const dur = Number(t.duration ?? 30);
      logs.push({
        id: `ns-basal-${t._id || timestamp}`,
        nsId: t._id,
        type: 'basal',
        value: bRate,
        rate: bRate,
        duration: dur,
        isTemp: true,
        timestamp,
        notes: `Temp Basal ${bRate} U/h (${dur}m)`,
        source: nsSource
      });
    } else if (lowerEventType.includes('suspend') || lowerEventType.includes('pump suspend') || lowerEventType === 'suspend pump') {
      const dur = Number(t.duration ?? 30);
      logs.push({
        id: `ns-suspend-${t._id || timestamp}`,
        nsId: t._id,
        type: 'basal',
        value: 0,
        rate: 0,
        duration: dur,
        isTemp: true,
        timestamp,
        notes: `Pump Suspend 0 U/h (${dur}m)`,
        source: nsSource
      });
    }
    if (lowerEventType === 'site change' || lowerEventType === 'cartridge change' || lowerEventType === 'pump battery change') {
      const enrichedNotes =
        lowerEventType === 'cartridge change' && !cleanNotes.toLowerCase().includes('zbiorniczk') && !cleanNotes.toLowerCase().includes('cartridge') && !cleanNotes.toLowerCase().includes('reservoir')
          ? (cleanNotes ? `Wymiana zbiorniczka: ${cleanNotes}` : 'Wymiana zbiorniczka')
          : lowerEventType === 'pump battery change' && !cleanNotes.toLowerCase().includes('bater') && !cleanNotes.toLowerCase().includes('battery')
            ? (cleanNotes ? `Wymiana baterii pompy: ${cleanNotes}` : 'Wymiana baterii pompy')
            : cleanNotes;
      logs.push({
        id: `ns-site-${t._id || timestamp}`,
        nsId: t._id,
        type: 'site_change',
        value: 1,
        timestamp,
        notes: enrichedNotes,
        source: nsSource
      });
    }
    if (lowerEventType === 'sensor change' || lowerEventType === 'sensor start') {
      logs.push({
        id: `ns-sensor-${t._id || timestamp}`,
        nsId: t._id,
        type: 'sensor_change',
        value: 1,
        timestamp,
        notes: cleanNotes,
        source: nsSource
      });
    }
  });
  return logs;
}

function processDeviceStatus(data: any[], profileData?: any): any {
  if (!Array.isArray(data) || data.length === 0) {
    if (profileData) {
      const fallbackBasal = getBasalFromProfile(profileData);
      if (fallbackBasal !== undefined && fallbackBasal !== null) {
        return {
          battery: 0,
          reservoir: undefined,
          activeInsulin: undefined,
          model: null,
          basal: {
            rate: fallbackBasal,
            isTemp: false
          },
          uploader: null,
          lastUpdate: { seconds: Math.floor(Date.now() / 1000) }
        };
      }
    }
    return null;
  }
  
  // Znajdź najświeższy wpis zawierający rzeczywiste dane z pompy lub poziom zbiorniczka.
  // Nie ograniczamy się sztywno do 60 minut – jeśli uploader nie miał zasięgu pompy przez 2h,
  // nadal zachowujemy ostatni znany stan pompy, zamiast zastępować go pustym rekordem z telefonu!
  let latestWithPump: any = null;
  for (const item of data) {
    if (!item) continue;
    const hasPumpObj = !!item.pump;
    const hasReservoir = item.reservoir !== undefined || item.pump?.reservoir !== undefined || item.openaps?.enacted?.reservoir !== undefined;
    if (hasPumpObj || hasReservoir) {
      latestWithPump = item;
      break;
    }
  }

  const latest = latestWithPump || data[0]; 

  const pumpInfo = latest?.pump;
  const uploaderInfo = latest?.uploader;
  const batteryPercent = pumpInfo?.battery?.percent ?? 
                        uploaderInfo?.battery ?? 
                        latest?.battery ?? 
                        pumpInfo?.battery?.voltage ?? 0;
  if (!pumpInfo && !uploaderInfo && !latest?.reservoir && !latest?.openaps) return null;

  let resVal = pumpInfo?.reservoir ?? latest?.reservoir ?? pumpInfo?.status?.reservoir ?? latest?.openaps?.enacted?.reservoir ?? latest?.openaps?.suggested?.reservoir;
  if (resVal && typeof resVal === 'object') {
    resVal = resVal.amount ?? resVal.units ?? resVal.value ?? resVal.reservoir;
  }
  if (typeof resVal === 'string') {
    resVal = parseFloat(resVal);
  }
  // Zbiornik musi być prawidłową liczbą dodatnią > 0. Wartości <= 0 oznaczają brak odczytu z pompy.
  const parsedRes = (typeof resVal === 'number' && !isNaN(resVal) && resVal > 0) ? resVal : undefined;
  
  let currentBasal = pumpInfo?.status?.currentbasal ?? pumpInfo?.currentbasal ?? pumpInfo?.basal?.rate ?? 0;
  if ((currentBasal == null || Number(currentBasal) <= 0) && profileData) {
    const profileBasal = getBasalFromProfile(profileData);
    if (profileBasal !== undefined && profileBasal !== null && profileBasal > 0) {
      currentBasal = profileBasal;
    }
  }

  return {
    battery: batteryPercent,
    reservoir: parsedRes,
    activeInsulin: pumpInfo?.iob?.iob ?? latest?.openaps?.enacted?.iob ?? undefined,
    model: pumpInfo?.model ?? pumpInfo?.name ?? null,
    basal: {
       rate: Number(currentBasal) || 0,
       isTemp: !!pumpInfo?.status?.tempbasal
    },
    uploader: uploaderInfo ? {
       battery: uploaderInfo.battery,
       type: uploaderInfo.type || uploaderInfo.name || 'Uploader'
    } : null,
    lastUpdate: { seconds: Math.floor(new Date(latest.created_at).getTime() / 1000) }
  };
}

let cachedProfileRaw: any = null;

async function fetchNightscoutData(url: string, secret: string | undefined, count: number, signal?: AbortSignal) {
  const headers: Record<string, string> = { 'Accept': 'application/json' };
  if (secret) headers['api-secret'] = secret;
  const baseUrl = url.replace(/\/$/, '');
  const cacheBust = `_t=${Date.now()}`;
  const isQuickPoll = count <= 20;
  
  const entriesCount = isQuickPoll ? 12 : Math.min(count, 3500); // Quick: ostatnia ~1h; pełny: do 3500 (~12 dni)
  // Optymalizacja: quick = ostatnie 25 wpisów, średni = 500 (~3-4 tyg), pełny = 2500 (~4 miesiące historii!)
  const treatmentsCount = isQuickPoll ? 25 : (count <= 150 ? 500 : 2500);
  
  const entriesUrl = secret && secret.includes('-') 
    ? `${baseUrl}/api/v1/entries.json?count=${entriesCount}&${cacheBust}&token=${secret}` 
    : `${baseUrl}/api/v1/entries.json?count=${entriesCount}&${cacheBust}`;
    
  const treatmentsUrl = secret && secret.includes('-') 
    ? `${baseUrl}/api/v1/treatments.json?count=${treatmentsCount}&${cacheBust}&token=${secret}` 
    : `${baseUrl}/api/v1/treatments.json?count=${treatmentsCount}&${cacheBust}`;

  const deviceUrl = secret && secret.includes('-') 
    ? `${baseUrl}/api/v1/devicestatus.json?count=5&${cacheBust}&token=${secret}` 
    : `${baseUrl}/api/v1/devicestatus.json?count=5&${cacheBust}`;

  const profileUrl = secret && secret.includes('-')
    ? `${baseUrl}/api/v1/profile.json?${cacheBust}&token=${secret}`
    : `${baseUrl}/api/v1/profile.json?${cacheBust}`;

  console.log(`[Worker] Pobieranie równoległe z Nightscout (tryb: ${isQuickPoll ? 'quick' : 'full'}, entries: ${entriesCount}, treatments: ${treatmentsCount})...`);
  const requests: Promise<any>[] = [
    fetchWithFallbacks(entriesUrl, headers, signal),
    fetchWithFallbacks(treatmentsUrl, headers, signal),
    fetchWithFallbacks(deviceUrl, headers, signal),
  ];
  if (!isQuickPoll || !cachedProfileRaw) {
    requests.push(fetchWithFallbacks(profileUrl, headers, signal));
  }

  const [entriesRes, treatmentsRes, deviceRes, profileRes] = await Promise.allSettled(requests);

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const entriesRaw = entriesRes.status === 'fulfilled' && Array.isArray(entriesRes.value) ? entriesRes.value : [];
  const treatmentsRaw = treatmentsRes.status === 'fulfilled' && Array.isArray(treatmentsRes.value) ? treatmentsRes.value : [];
  const deviceRaw = deviceRes.status === 'fulfilled' ? deviceRes.value : null;
  if (profileRes && profileRes.status === 'fulfilled' && profileRes.value) {
    cachedProfileRaw = profileRes.value;
  }
  const profileRaw = (profileRes && profileRes.status === 'fulfilled' ? profileRes.value : null) || cachedProfileRaw;

  if (entriesRes.status === 'rejected' && entriesRes.reason?.name !== 'AbortError') {
    console.warn('[Worker] Zapytanie entries nie powiodło się:', entriesRes.reason);
  }
  if (treatmentsRes.status === 'rejected' && treatmentsRes.reason?.name !== 'AbortError') {
    console.warn('[Worker] Zapytanie treatments nie powiodło się:', treatmentsRes.reason);
  }
  console.log(`[Worker] Zakończono pobieranie z Nightscout (otrzymano ${entriesRaw.length} entries, ${treatmentsRaw.length} treatments).`);

  const processedEntries = processEntries(entriesRaw);
  const processedDeviceStatus = processDeviceStatus(deviceRaw, profileRaw);

  return {
    entries: processedEntries,
    treatments: processTreatments(treatmentsRaw),
    deviceStatus: processedDeviceStatus
  };
}

let syncTimeout: any = null;
let currentSyncController: AbortController | null = null;
let lastLatestEntryTs = 0;
let lastMediumSyncAt = 0;
let consecutiveEmptyOrStalePolls = 0;
let activeRunQuickPoll: (() => void) | null = null;

const EXPECTED_CGM_INTERVAL_MS = 5 * 60 * 1000;
const FRESH_POLL_BUFFER_MS = 15 * 1000; // Sprawdzamy 15s po spodziewanym nowym odczycie
const HUNT_POLL_MS = 35 * 1000; // Gdy odczyt ma 5m10s–12m, pytamy lekko co 35s
const STALE_POLL_MS = 90 * 1000; // Chwilowy brak sygnału (12m–20m) -> spokojnie co 90s
const WARMUP_OFFLINE_POLL_MS = 5 * 60 * 1000; // Rozgrzewanie sensora (>20m) / puste dane -> co 5 min
const ERROR_RETRY_MS = 60 * 1000;
const MEDIUM_SYNC_EVERY_MS = 30 * 60 * 1000; // Co 30 min odświeżamy profile.json i 150 wpisów

function computeNextAdaptiveDelayMs(latestEntryTs: number, hadError: boolean, emptyOrStaleStreak: number): number {
  if (hadError) return ERROR_RETRY_MS;
  if (!latestEntryTs || latestEntryTs <= 0) {
    // Zupełnie brak danych: po 3 szybkich próbach zwalniamy do 5 min
    return emptyOrStaleStreak >= 3 ? WARMUP_OFFLINE_POLL_MS : HUNT_POLL_MS;
  }
  const ageMs = Date.now() - latestEntryTs;
  if (ageMs < 0) return HUNT_POLL_MS;
  if (ageMs < EXPECTED_CGM_INTERVAL_MS + 10 * 1000) {
    const untilNext = EXPECTED_CGM_INTERVAL_MS + FRESH_POLL_BUFFER_MS - ageMs;
    return Math.min(Math.max(untilNext, 20 * 1000), EXPECTED_CGM_INTERVAL_MS + FRESH_POLL_BUFFER_MS);
  }
  if (ageMs < 12 * 60 * 1000) {
    return HUNT_POLL_MS;
  }
  if (ageMs < 20 * 60 * 1000 && emptyOrStaleStreak < 4) {
    return STALE_POLL_MS;
  }
  // Rozgrzewanie nowego sensora (np. 2-3h) lub dłuższy brak sygnału -> spokojnie co 5 min
  return WARMUP_OFFLINE_POLL_MS;
}

self.onmessage = async (e: MessageEvent) => {
  const { type, payload } = e.data;

  if (type === 'START_SYNC') {
    const { url, secret, count = 3000 } = payload;
    
    // Przerwij wszelkie trwające w tle zapytania z poprzedniej sesji
    if (syncTimeout) {
      clearTimeout(syncTimeout);
      syncTimeout = null;
    }
    if (currentSyncController) {
      try { currentSyncController.abort(); } catch (ignored) {}
    }
    const syncController = new AbortController();
    currentSyncController = syncController;

    const computeGapFetchCount = (latestEntryTs: number): number => {
      if (!latestEntryTs || latestEntryTs <= 0) return 150;
      const gapMs = Date.now() - latestEntryTs;
      if (gapMs <= 50 * 60 * 1000) return 12;
      const needed = Math.ceil(gapMs / EXPECTED_CGM_INTERVAL_MS) + 10;
      return Math.min(Math.max(needed, 24), 3500);
    };

    const scheduleNext = (delayMs: number) => {
      if (syncController.signal.aborted) return;
      if (syncTimeout) clearTimeout(syncTimeout);
      syncTimeout = setTimeout(() => {
        if (syncController.signal.aborted) return;
        const needMedium = Date.now() - lastMediumSyncAt >= MEDIUM_SYNC_EVERY_MS;
        const gapCount = computeGapFetchCount(lastLatestEntryTs);
        runAdaptiveCycle(needMedium ? Math.max(150, gapCount) : gapCount);
      }, delayMs);
    };

    const runSync = async (fetchCount: number): Promise<{ ok: boolean; latestTs: number }> => {
      if (syncController.signal.aborted) return { ok: false, latestTs: lastLatestEntryTs };
      console.log(`[Worker] Wywołanie runSync z ilością: ${fetchCount}`);
      try {
        const { entries, treatments, deviceStatus } = await fetchNightscoutData(url, secret, fetchCount, syncController.signal);
        if (syncController.signal.aborted) return { ok: false, latestTs: lastLatestEntryTs };

        if (fetchCount >= 150) lastMediumSyncAt = Date.now();
        let newestTs = 0;
        for (const entry of entries) {
          if (entry.timestamp && entry.timestamp > newestTs) newestTs = entry.timestamp;
        }
        if (newestTs > lastLatestEntryTs) {
          lastLatestEntryTs = newestTs;
          consecutiveEmptyOrStalePolls = 0;
        } else if (!lastLatestEntryTs || Date.now() - lastLatestEntryTs >= 12 * 60 * 1000) {
          consecutiveEmptyOrStalePolls += 1;
        }

        console.log(`[Worker] runSync(${fetchCount}) SUCCESS. Wysyłam zdarzenie SYNC_SUCCESS (wiek najnowszego odczytu: ${lastLatestEntryTs ? Math.round((Date.now() - lastLatestEntryTs) / 1000) + 's' : 'brak'}).`);
        self.postMessage({ type: 'SYNC_SUCCESS', payload: { entries, treatments, deviceStatus } });
        return { ok: true, latestTs: lastLatestEntryTs };
      } catch (err: any) {
        if (syncController.signal.aborted || err?.name === 'AbortError') {
          console.log(`[Worker] runSync(${fetchCount}) przerwane (nowa sesja).`);
          return { ok: false, latestTs: lastLatestEntryTs };
        }
        console.error(`[Worker] runSync(${fetchCount}) ERROR:`, err);
        self.postMessage({ type: 'SYNC_ERROR', payload: err.message });
        return { ok: false, latestTs: lastLatestEntryTs };
      }
    };

    const runAdaptiveCycle = async (fetchCount: number) => {
      if (syncController.signal.aborted) return;
      const result = await runSync(fetchCount);
      if (syncController.signal.aborted) return;
      const nextDelay = computeNextAdaptiveDelayMs(result.latestTs, !result.ok, consecutiveEmptyOrStalePolls);
      console.log(`[Worker] Adaptive sync: następne sprawdzenie za ${Math.round(nextDelay / 1000)}s`);
      scheduleNext(nextDelay);
    };

    activeRunQuickPoll = () => {
      if (syncController.signal.aborted) return;
      if (syncTimeout) clearTimeout(syncTimeout);
      const gapCount = computeGapFetchCount(lastLatestEntryTs);
      console.log(`[Worker] POLL_NOW: wykryta luka -> pobieram ${gapCount} odczytów CGM.`);
      runAdaptiveCycle(gapCount);
    };

    console.log(`[Worker] Inicjalizuję pobieranie progresywne + adaptive polling...`);
    // Szybkie odświeżenie najnowszych wpisów (150), a w tle dociągnięcie historii i uruchomienie adaptacyjnego cyklu
    runSync(150).then(async (initialResult) => {
      if (syncController.signal.aborted) return;
      if (count > 150) {
        console.log(`[Worker] Pierwszy etap (150) gotowy, uruchamiam pełne pobranie (${count}).`);
        const fullResult = await runSync(count);
        if (syncController.signal.aborted) return;
        const nextDelay = computeNextAdaptiveDelayMs(fullResult.latestTs || initialResult.latestTs, !fullResult.ok && !initialResult.ok, consecutiveEmptyOrStalePolls);
        console.log(`[Worker] Adaptive sync: następne sprawdzenie za ${Math.round(nextDelay / 1000)}s`);
        scheduleNext(nextDelay);
      } else {
        const nextDelay = computeNextAdaptiveDelayMs(initialResult.latestTs, !initialResult.ok, consecutiveEmptyOrStalePolls);
        console.log(`[Worker] Adaptive sync: następne sprawdzenie za ${Math.round(nextDelay / 1000)}s`);
        scheduleNext(nextDelay);
      }
    });
  }

  if (type === 'POLL_NOW') {
    if (activeRunQuickPoll) {
      activeRunQuickPoll();
    }
  }

  if (type === 'STOP_SYNC') {
    activeRunQuickPoll = null;
    if (syncTimeout) {
      clearTimeout(syncTimeout);
      syncTimeout = null;
    }
    if (currentSyncController) {
      try { currentSyncController.abort(); } catch (ignored) {}
      currentSyncController = null;
    }
  }
};


