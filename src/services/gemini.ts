export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

export function getLastAiModel(): string {
  try {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('glikocontrol_last_ai_model') || DEFAULT_GEMINI_MODEL;
    }
  } catch (e) {}
  return DEFAULT_GEMINI_MODEL;
}

export function formatGeminiModelName(model: string): string {
  if (!model) return 'Gemini';
  return model
    .split('-')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export function recordModelSuccess(model: string) {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('glikocontrol_last_ai_model', model);
      window.dispatchEvent(new CustomEvent('glikocontrol_ai_model_used', { detail: { model } }));
    }
  } catch (e) {}
}

export const GEMINI_FALLBACK_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash"
];

export function isGemini4Model(model: string): boolean {
  return model.startsWith("gemini-4-");
}

function extractInteractionText(interaction: any): string {
  if (typeof interaction?.output_text === "string" && interaction.output_text) {
    return interaction.output_text;
  }
  if (Array.isArray(interaction?.outputs)) {
    return interaction.outputs
      .filter((o: any) => o?.type === "text" && typeof o?.text === "string")
      .map((o: any) => o.text)
      .join("");
  }
  return "";
}

function toInteractionInput(contents: any): any {
  if (typeof contents === "string") return contents;
  if (!Array.isArray(contents)) return String(contents ?? "");

  return contents.map((msg: any) => {
    const parts = Array.isArray(msg?.parts) ? msg.parts : [];
    const hasMedia = parts.some((p: any) => p?.inlineData);
    const content = hasMedia
      ? parts
          .map((p: any) => {
            if (p?.text) return { type: "text", text: p.text };
            if (p?.inlineData) {
              return {
                type: "image",
                data: p.inlineData.data,
                mime_type: p.inlineData.mimeType || "image/jpeg",
              };
            }
            return null;
          })
          .filter(Boolean)
      : parts
          .map((p: any) => p?.text || "")
          .filter(Boolean)
          .join("\n");

    return {
      role: msg?.role === "model" ? "model" : "user",
      content,
    };
  });
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new Error("Timeout_Proxy_AI")), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callDirectGeminiModel(
  client: GoogleGenAI,
  params: {
    model: string;
    contents: any;
    systemInstruction?: string;
    temperature?: number;
    responseMimeType?: string;
    thinkingLevel?: "minimal" | "low" | "medium" | "high";
    timeoutMs?: number;
  }
): Promise<string> {
  const {
    model,
    contents,
    systemInstruction,
    temperature,
    responseMimeType,
    thinkingLevel = "medium",
    timeoutMs = 25000,
  } = params;

  const requestPromise = isGemini4Model(model)
    ? client.interactions
        .create({
          model: model as any,
          input: toInteractionInput(contents),
          ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
          ...(responseMimeType ? { response_mime_type: responseMimeType } : {}),
          generation_config: {
            thinking_level: thinkingLevel === "minimal" ? "medium" : thinkingLevel,
            ...(temperature !== undefined ? { temperature } : {}),
          },
        })
        .then((res) => extractInteractionText(res))
    : client.models
        .generateContent({
          model,
          contents,
          ...(systemInstruction || temperature !== undefined || responseMimeType || thinkingLevel === "minimal"
            ? {
                config: {
                  ...(systemInstruction ? { systemInstruction } : {}),
                  ...(temperature !== undefined ? { temperature } : {}),
                  ...(responseMimeType ? { responseMimeType } : {}),
                  ...(thinkingLevel === "minimal" ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
                },
              }
            : {}),
        })
        .then((res) => res?.text || "");

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      requestPromise,
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error("Timeout_AI")), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

import { GoogleGenAI } from "@google/genai";
import { clampSafeBolus } from "../lib/physiologicalSafety";
import i18n from "../i18n";

import { auth } from "../lib/firebase";

import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { buildLocalIntelligenceSummary } from "./cureContextEngine";

let genAITuple: { key: string; baseUrl?: string; client: GoogleGenAI } | null =
  null;

async function getApiKey(): Promise<{ key: string; baseUrl?: string }> {
  let key = "";
  let baseUrl: string | undefined = undefined;

  // 1. FIRST check SecureStorage (user override)
  if (typeof window !== "undefined") {
    let rawValue: string | null = null;
    try {
      const result = await SecureStoragePlugin.get({ key: "gemini_api_key" });
      if (result && result.value) rawValue = result.value;
    } catch (e) {
      // Key not found in secure storage
    }
    
    if (!rawValue) {
      rawValue = localStorage.getItem("gemini_api_key");
      if (rawValue) {
        try {
          await SecureStoragePlugin.set({ key: "gemini_api_key", value: rawValue });
        } catch (e) {}
        localStorage.removeItem("gemini_api_key");
      }
    }

    if (rawValue) {
      if (rawValue.includes("|")) {
        const parts = rawValue.split("|");
        key = parts[0].trim();
        baseUrl = parts[1]?.trim();
      } else {
        key = rawValue.trim();
      }
    }
  }

  // 2. THEN check env variables (Vite build)
  if (!key && import.meta.env.VITE_GEMINI_API_KEY) {
    key = import.meta.env.VITE_GEMINI_API_KEY;
    baseUrl = import.meta.env.VITE_GEMINI_BASE_URL;
  }

  // 3. Fallback check process.env if available
  if (!key) {
    try {
      if (
        typeof process !== "undefined" &&
        process.env &&
        process.env.GEMINI_API_KEY
      ) {
        key = process.env.GEMINI_API_KEY;
      }
    } catch (e) {
      // Ignore
    }
  }

  // 4. Fallback to Cloudflare AI Gateway/Worker if no key is provided
  if (!key) {
    return {
      key: "proxy", // SDK requires a non-empty string
      baseUrl: "https://diacontrol-ai.pixelozapolska.workers.dev",
    };
  }

  return { key, baseUrl };
}

async function getClient(): Promise<GoogleGenAI> {
  const credentials = await getApiKey();

  if (
    !genAITuple ||
    genAITuple.key !== credentials.key ||
    genAITuple.baseUrl !== credentials.baseUrl
  ) {
    const client = new GoogleGenAI({
      apiKey: credentials.key,
      ...(credentials.baseUrl ? { baseUrl: credentials.baseUrl } : {}),
    });
    genAITuple = { ...credentials, client };
  }
  return genAITuple.client;
}

export const geminiService = {
  async generateContent(prompt: string, imageData?: string) {
    const creds = await getApiKey();
    const isProxyUrl =
      creds.baseUrl === "https://diacontrol-ai.pixelozapolska.workers.dev";

    const lang = localStorage.getItem('i18nextLng') || 'pl';
    const langInstruction = lang.startsWith('en') 
      ? "\n\n[SYSTEM INSTRUCTION: You must respond entirely in English.]\n"
      : "\n\n[SYSTEM INSTRUCTION: You must respond entirely in Polish.]\n";
    
    prompt = prompt + langInstruction;

    const modelsToTry = GEMINI_FALLBACK_MODELS;

    let contents;
    if (imageData) {
      let mimeType = "image/jpeg";
      if (imageData.startsWith("data:")) {
        const match = imageData.match(/data:([^;]+);/);
        if (match) mimeType = match[1];
      }
      contents = [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                data: imageData.split(",")[1] || imageData,
                mimeType: mimeType,
              },
            },
          ],
        },
      ];
    } else {
      contents = [{ role: "user", parts: [{ text: prompt }] }];
    }

    if (isProxyUrl && creds.key === "proxy") {
      const CLOUDFLARE_WORKER_URL = creds.baseUrl;
      let lastError = null;

      const payload = {
        contents,
      };

      for (const model of modelsToTry) {
        try {
          console.log(i18n.t('auto.proba_uzycia_modelu_proxy', { defaultValue: "Próba użycia modelu (Proxy): {{var0}}...", var0: model }));
          const response = await fetchWithTimeout(CLOUDFLARE_WORKER_URL!, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: model,
              payload: payload,
            }),
          });

          const data = await response.json();

          if (response.ok) {
            recordModelSuccess(model);
            console.log(`Sukces z modelem (Proxy): ${model}`);
            if (
              data.candidates &&
              data.candidates.length > 0 &&
              data.candidates[0].content
            ) {
              return (
                data.candidates[0].content.parts
                  .map((p: any) => p.text)
                  .join("") || ""
              );
            } else if (data.text) {
              return data.text;
            }

            return typeof data === "string" ? data : JSON.stringify(data);
          }

          throw new Error(data.error?.message || i18n.t('auto.blad_modelu_var0', { defaultValue: "Błąd modelu {{var0}}", var0: model }));
        } catch (error) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, 1000));
          console.warn(i18n.t('auto.model_var0_zawiodl_probuj', { defaultValue: "Model {{var0}} zawiódł, próbuję kolejnego...", var0: model }));
        }
      }

      console.error(i18n.t('auto.wszystkie_modele_ai_proxy_sa_o', { defaultValue: i18n.t('auto.wszystkie_modele_ai_proxy', { defaultValue: "Wszystkie modele AI(Proxy) są obecnie zajęte lub zablokowane limitami Google dla naszego bezpłatnego serwera." }) }));
      throw new Error(
        i18n.t('gemini.proxy_limit_error_global', { defaultValue: i18n.t('auto.aby_przywrocic_dzialanie', { defaultValue: "Aby przywrócić działanie modułów Sztucznej Inteligencji (GlikoSense, Asystent), przejdź do: Mój Profil -> Opcje Zaawansowane -> Własny klucz API. Pobierz darmowy klucz Gemini ze strony aistudio.google.com i wprowadź go w aplikacji. Jest to konieczne, gdyż darmowy ogólnodostępny serwer osiągnął limity zapytań Google." }) })
      );
    }

    // Standardowa ścieżka z bezpośrednim kluczem API
    const client = await getClient();
    let lastError = null;

    // Use AbortSignal to timeout hanging generateContent calls
    const abortController = new AbortController();
    const timeoutId = setTimeout(
      () => abortController.abort(new Error("Request Timeout")),
      120000,
    );

    for (const model of modelsToTry) {
        try {
          console.log(i18n.t('auto.proba_uzycia_modelu_var0', { defaultValue: "Próba użycia modelu: {{var0}}...", var0: model }));

          // Race the actual call against a Rejecting Promise wrapped in timeout
          const text = await callDirectGeminiModel(client, {
            model,
            contents,
            thinkingLevel: "medium",
            timeoutMs: 90000,
          });

        clearTimeout(timeoutId);
        recordModelSuccess(model);
        console.log(`Sukces z modelem: ${model}`);
        return text || "";
      } catch (error: any) {
        lastError = error;
        console.warn(i18n.t('auto.blad_dla_modelu_var0', { defaultValue: "Błąd dla modelu {{var0}}:", var0: model }), error);

        const errMessage = error?.message || String(error) || "";
        // Zatrzymujemy od razu, jeśli klucz API jest nieważny
        if (
          errMessage.includes("API key not valid") ||
          errMessage.includes("API_KEY_INVALID")
        ) {
          clearTimeout(timeoutId);
          console.warn(i18n.t('auto.podany_klucz_api_gemini_jest_n', { defaultValue: i18n.t('auto.podany_klucz_api_gemini_j', { defaultValue: "Podany klucz API Gemini jest nieprawidłowy." }) }));
          throw error;
        }
        // W innym przypadku kontynuujemy pętle i próbujemy następny model
      }
    }

    clearTimeout(timeoutId);
    console.error("Wszystkie dostepne modele zawiodly.", lastError);
    throw lastError || new Error(i18n.t('auto.wszystkie_modele_ai_zawiodly', { defaultValue: i18n.t('auto.wszystkie_modele_ai_zawio', { defaultValue: "Wszystkie modele AI zawiodły." }) }));
  },

  async getLivePrediction(recentLogs: any[], settings?: any) {
    const formattedLogs = recentLogs.map((l) => ({
      typ: l.type,
      wartosc:
        typeof l.value === "number"
          ? l.type === "glucose"
            ? Math.round(l.value)
            : Number(l.value.toFixed(1))
          : l.value,
      czas: new Date(l.timestamp || l.createdAt).toLocaleString("pl-PL", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }));
    const dietInfo = settings?.activeDiet
      ? i18n.t('auto.uwaga_uzytkownik_jest_na', { defaultValue: "UWAGA: Użytkownik jest na diecie: {{var0}}. Zwróć na to uwagę przy zaleceniach.", var0: settings.activeDiet })
      : "";
    const prompt = i18n.t('auto.jestes_asystentem_diabety', { defaultValue: "Jesteś asystentem diabetyka. Przeanalizuj poniższe logi z ostatnich 2 godzin (najnowsze u góry): {{var0}}. {{var1}} Zwróć odpowiedź w 3 krótkich punktach używając HTML (<b>, <ul>, <li>): 1. Sytuacja aktualna (oceń czy glikemia jest w normie, spada, rośnie, z czego to wynika). 2. Przewidywania (co może się stać przez najbliższe 2 godziny). 3. Podsumowanie stabilności i wnioski obserwacyjne (zwróć uwagę na bezpieczeństwo i nawodnienie, bez zalecania dawek leków). Zwięźle, naturalnie, po polsku. Bez znaków markdown typu gwiazdki.", var0: JSON.stringify(formattedLogs), var1: dietInfo });
    return this.generateContent(prompt);
  },

  async getPeriodAnalysis(
    period: "day" | "week" | "month",
    logs: any[],
    settings?: any,
  ) {
    const days = period === "day" ? 1 : period === "week" ? 7 : 30;
    const periodName =
      period === "day"
        ? "Dzienny"
        : period === "week"
          ? "Tygodniowy"
          : i18n.t('auto.miesieczny', { defaultValue: i18n.t('auto.miesieczny', { defaultValue: "Miesięczny" }) });
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

    let logsToAnalyze = logs.filter(
      (l) => (l.timestamp || new Date(l.createdAt).getTime()) >= cutoff,
    );
    const MAX_PERIOD_LOGS = 300;
    if (logsToAnalyze.length > MAX_PERIOD_LOGS) {
      const important = logsToAnalyze.filter(
        (l) => l.type !== "glucose" && !l.bg,
      );
      let bgLogs = logsToAnalyze.filter((l) => l.type === "glucose" || l.bg);

      bgLogs = bgLogs.sort(
        (a, b) =>
          (a.timestamp || new Date(a.createdAt).getTime()) -
          (b.timestamp || new Date(b.createdAt).getTime()),
      );

      const allowedBgCount = Math.max(50, MAX_PERIOD_LOGS - important.length);
      const decimationFactor = Math.max(
        1,
        Math.ceil(bgLogs.length / allowedBgCount),
      );
      const sampledBg = bgLogs.filter((_, i) => i % decimationFactor === 0);

      logsToAnalyze = [...important, ...sampledBg];
    }

    logsToAnalyze = logsToAnalyze.sort(
      (a, b) =>
        (a.timestamp || new Date(a.createdAt).getTime()) -
        (b.timestamp || new Date(b.createdAt).getTime()),
    );

    if (logsToAnalyze.length > MAX_PERIOD_LOGS) {
      logsToAnalyze = logsToAnalyze.slice(-MAX_PERIOD_LOGS);
    }

    const formattedLogs = logsToAnalyze.map((l) => ({
      typ: l.type,
      wartosc:
        typeof l.value === "number"
          ? l.type === "glucose"
            ? Math.round(l.value)
            : Number(l.value.toFixed(1))
          : l.value,
      czas: new Date(l.timestamp || l.createdAt).toLocaleString("pl-PL", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }));
    const localSummary = buildLocalIntelligenceSummary(logs, settings);
    const dietInfo = [
      settings?.activeDiet
        ? i18n.t('auto.dodatkowy_kontekst_uzytko', { defaultValue: "DODATKOWY KONTEKST: Użytkownik jest na diecie: {{var0}}. Skup się na ewaluacji tej diety.", var0: settings.activeDiet })
        : "",
      localSummary ? `KONTEKST LOKALNY (GlikoSense & Cure):\n${localSummary}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const prompt = i18n.t('auto.jestes_ekspertem_diabetol_raport_okresowy', { defaultValue: "Jesteś ekspertem diabetologii systemu GlikoControl. Przeanalizuj rozłożoną w czasie próbkę danych z {{var0}} ({{var1}} wpisów): {{var2}}. {{var3}}\n    Stwórz {{var4}} Raport Postępów (obejmujący CAŁY TEN OKRES, od najstarszych do najnowszych powierzonych danych).\n    Struktura raportu (używaj HTML: <b>, <ul>, <li>, <br>):\n    1. <b>Podsumowanie Okresu</b> (ogólny stan, średni cukier).\n    2. <b>Największe Wyzwania</b> (momenty dnia z największymi wahaniami).\n    3. <b>Pozytywne Trendy</b> (co udało się poprawić).\n    4. <b>Cele na Kolejny Okres</b> (konkretne wskazówki).\n    Pisz merytorycznie, zwięźle, bez formatowania markdown (gwiazdek).", var0: days === 1 ? "OSTATNIEJ DOBY" : `OSTATNICH ${days} DNI`, var1: formattedLogs.length, var2: JSON.stringify(formattedLogs), var3: dietInfo, var4: periodName }) + " PAMIĘTAJ: " + i18n.t('ai_medical_disclaimer', { defaultValue: "Uwaga: O zmianie dawek insuliny decyduje wyłącznie lekarz. Sztuczna inteligencja pełni tylko funkcję doradczą." });
    return this.generateContent(prompt);
  },

  async getMasterAnalysis(logs: any[], settings?: any) {
    const cutoff = Date.now() - 15 * 24 * 60 * 60 * 1000;
    let logsToAnalyze = logs.filter(
      (l) => (l.timestamp || new Date(l.createdAt).getTime()) >= cutoff,
    );
    const MAX_MASTER_LOGS = 400;

    if (logsToAnalyze.length > MAX_MASTER_LOGS) {
      const important = logsToAnalyze.filter(
        (l) => l.type !== "glucose" && !l.bg,
      );
      let bgLogs = logsToAnalyze.filter((l) => l.type === "glucose" || l.bg);

      // Sort chronologically for decimation
      bgLogs = bgLogs.sort(
        (a, b) =>
          (a.timestamp || new Date(a.createdAt).getTime()) -
          (b.timestamp || new Date(b.createdAt).getTime()),
      );

      const allowedBgCount = Math.max(50, MAX_MASTER_LOGS - important.length);
      const decimationFactor = Math.max(
        1,
        Math.ceil(bgLogs.length / allowedBgCount),
      );
      const sampledBg = bgLogs.filter((_, i) => i % decimationFactor === 0);

      logsToAnalyze = [...important, ...sampledBg];
    }

    // Zawsze sortujemy od najstarszych do najnowszych (chronologicznie) dla lepszego widzenia trendów przez AI
    logsToAnalyze = logsToAnalyze.sort(
      (a, b) =>
        (a.timestamp || new Date(a.createdAt).getTime()) -
        (b.timestamp || new Date(b.createdAt).getTime()),
    );

    if (logsToAnalyze.length > MAX_MASTER_LOGS) {
      // Jeśli nadal jest za dużo (np. bardzo dużo wpisów important), obcinamy z przodu, zostawiając nowsze
      logsToAnalyze = logsToAnalyze.slice(-MAX_MASTER_LOGS);
    }

    const formattedLogs = logsToAnalyze.map((l) => ({
      typ: l.type,
      wartosc:
        typeof l.value === "number"
          ? l.type === "glucose"
            ? Math.round(l.value)
            : Number(l.value.toFixed(1))
          : l.value,
      czas: new Date(l.timestamp || l.createdAt).toLocaleString("pl-PL", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }));
    const dietInfo = settings?.activeDiet
      ? i18n.t('auto.dodatkowy_kontekst_uzytko', { defaultValue: "DODATKOWY KONTEKST: Użytkownik przebywa na diecie: {{var0}}. Skup się na ewaluacji jak ta dieta na niego działa, uwzględnij rekomendacje żywieniowe dla niej.", var0: settings.activeDiet })
      : "";
    const prompt = i18n.t('auto.jestes_zaawansowanym_syst', { defaultValue: "Jesteś inteligentnym analitykiem danych i trendów w aplikacji GlikoControl. Otrzymujesz rozłożoną w czasie próbkę danych z OSTATNICH 15 DNI (łącznie {{var0}} próbek obejmujących ten okres): {{var1}}. {{var2}}\n    Twoim zadaniem jest stworzenie JEDNEGO, KOMPLEKSOWEGO PRZEGLĄDU STATYSTYCZNEGO bazującego na PEŁNYCH 15 Dniach (nie skupiaj się tylko na ostatnich wpisach!).\n    Struktura podsumowania (używaj HTML: <b>, <ul>, <li>, <br>):\n    1. <b>Krótki przegląd ostatnich 15 dni</b>.\n    2. <b>Analiza powtarzalnych wzorców</b> (w jakich godzinach glikemia najczęściej wzrasta lub spada, jak reaguje na różne posiłki).\n    3. <b>Ocena retrospektywna</b> (przewidywane HbA1c, szacowany czas w zakresie TIR).\n    4. <b>Wskazówki stylu życia</b> (spostrzeżenia dotyczące zbilansowania posiłków i aktywności fizycznej).\n    5. <b>Pytania i tematy do omówienia z lekarzem prowadzącym</b> (zestawienie powtarzających się zjawisk do przedyskutowania na wizycie diabetologicznej, BEZ zalecania konkretnych jednostek leku czy zmian parametrów pomp).\n    Zwracaj uwagę na: nocne spadki glikemii, reakcje po posiłkach z CAŁEGO okresu.\n    Ważne: Odpowiadaj WYŁĄCZNIE i ZAWSZE w JĘZYKU POLSKIM. Piszesz po polsku. Bez formatowania markdown (gwiazdek (**) ani (###)).", var0: formattedLogs.length, var1: JSON.stringify(formattedLogs), var2: dietInfo }) + " PAMIĘTAJ: " + i18n.t('ai_medical_disclaimer', { defaultValue: "Uwaga: O zmianie dawek insuliny decyduje wyłącznie lekarz. Sztuczna inteligencja pełni tylko funkcję informacyjną." });
    return this.generateContent(prompt);
  },

  async analyzeMeal(imageData: string, settings?: any, correctionHint?: string) {
    const dietInfo = settings?.activeDiet
      ? i18n.t("auto.uwaga_uzytkownik_przestrz", { defaultValue: "UWAGA: Użytkownik przestrzega diety: {{var0}}. Zwróć szczególną uwagę jak ten posiłek wpisuje się w jej zasady.", var0: settings.activeDiet })
      : "";
    const currentLang = i18n.language || "pl";
    const langInstruction = currentLang === "en" ? "Respond in ENGLISH." : "Odpowiadaj po POLSKU.";
    const userCorrectionPrompt = correctionHint
      ? `\nKOREKTA / DOPRECYZOWANIE UŻYTKOWNIKA: Użytkownik wskazuje, że danie/produkt na zdjęciu to: "${correctionHint}". Bezwzględnie przyjmij tę informację jako nadrzędną i poprawną! Zidentyfikuj składniki, wagi i makroskładniki dokładnie w oparciu o tę potrawę.\n`
      : "";

    const prompt = `Przeanalizuj to zdjęcie posiłku dla osoby z cukrzycą.
${langInstruction}
${userCorrectionPrompt}

KRYTYCZNA KALIBRACJA WAGI I SKALI ZDJĘCIA (REALITY CHECK):
Zdjęcie zrobione z bliska potrafi optycznie wyolbrzymić mały produkt. ZAWSZE stosuj realne, standardowe gramatury spożywcze i nie zawyżaj porcji:
- 1 kromka chleba tostowego (kwadratowa) = 25-30g (zawiera zaledwie 10-13g węglowodanów! NIGDY nie szacuj 1 kromki tostowej na 80g czy 36g węgli!).
- 1 kromka chleba tradycyjnego/żytniego = 35-40g (ok. 15-18g węglowodanów).
- 1 bułka kajzerka = 50-60g (ok. 28-30g węglowodanów).
- 1 bułka grahamka = 65-70g (ok. 30-33g węglowodanów).
- 1 plasterek sera żółtego lub wędliny = 15-20g.
- 1 jajko kurze = 50-55g (0g węgli).
- 1 łyżeczka masła = 5g, 1 łyżka = 10-15g.
- Ziemniaki do obiadu (np. 3 małe sztuki) = 150g (ok. 25g węgli).
- Gotowany ryż lub makaron (standardowa porcja obiadowa) = 150-180g (ok. 35-45g węgli).
- 1 średnie jabłko / gruszka = 150-170g (ok. 16-20g węgli).

ZASADY WYLICZEŃ:
1. Podaj DOKŁADNĄ, ROZPOZNAWALNĄ NAZWĘ GŁÓWNĄ CAŁEGO POSIŁKU (pole "mealName", np. "Tost razowy", "Kanapka z szynką i serem", "Pizza Pepperoni").
2. Rozbij posiłek na WSZYSTKIE WIDOCZNE POJEDYNCZE SKŁADNIKI (tablica "ingredients"). Dla każdego składnika podaj:
   - "name": nazwa składnika,
   - "weight": REALNA waga w gramach (ściśle uwzględniając powyższą kalibrację!),
   - "carbsPer100g", "proteinPer100g", "fatPer100g", "fiberPer100g", "ig",
   - "carbs": obliczona ilość węglowodanów w tej porcji (waga * carbsPer100g / 100),
   - "protein": waga * proteinPer100g / 100,
   - "fat": waga * fatPer100g / 100.
3. CAŁKOWITE wartości w głównym obiekcie ("carbs", "protein", "fat", "weight") MUSZĄ być ścisłą sumą policzoną z poszczególnych składników, a nie wartością zgadywaną z sufitu!
4. Podaj wniosek diabetologiczny o wpływie na glikemię ("glycemicImpact") - np. czy wzrost będzie łagodny, szybki czy opóźniony.
5. Podaj konkretną wskazówkę bilansowania ("balanceAdvice") - co warto dodać lub zmienić.
6. Oceń matrycę kulinarną: "hasAcidicBuffer" (true jeśli są kiszonki, cytryna, ocet, winegret), "hasGelFiber" (true jeśli nasiona chia, owies, siemię lniane), "textureForm" ("solid" | "mashed_puree" | "liquid_smoothie").
${dietInfo}

Zwróć odpowiedź absolutnie w formacie JSON (czysty JSON, bez formatowania markdown):
{
  "mealName": "Pizza Pepperoni",
  "weight": 400,
  "carbs": 50,
  "protein": 20,
  "fat": 15,
  "ig": 55,
  "hasAcidicBuffer": false,
  "hasGelFiber": false,
  "textureForm": "solid",
  "analysis": "Pyszna pizza na cienkim cieście...",
  "glycemicImpact": "Spodziewany przedłużony wzrost glikemii ze względu na zawartość białka i tłuszczu...",
  "balanceAdvice": "Warto dodać świeżą rukolę lub sałatkę ze świeżych warzyw...",
  "ingredients": [
    {
      "name": "Ciasto do pizzy",
      "weight": 180,
      "carbsPer100g": 48,
      "proteinPer100g": 7,
      "fatPer100g": 2.5,
      "fiberPer100g": 2.2,
      "ig": 70
    },
    {
      "name": "Ser mozzarella",
      "weight": 100,
      "carbsPer100g": 2,
      "proteinPer100g": 22,
      "fatPer100g": 22,
      "ig": 0
    },
    {
      "name": "Szynka",
      "weight": 60,
      "carbsPer100g": 1,
      "proteinPer100g": 18,
      "fatPer100g": 8,
      "ig": 0
    },
    {
      "name": "Sos pomidorowy",
      "weight": 60,
      "carbsPer100g": 6,
      "proteinPer100g": 1.5,
      "fatPer100g": 0.2,
      "ig": 35
    }
  ]
}`;

    try {
      const text = await this.generateContent(prompt, imageData);
      console.log("Raw AI vision response:", text);
      const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
      let cleanJson = jsonMatch ? jsonMatch[0] : text;
      // usuwamy ewentualne wiodące znaki przed klamrami jeśli regex uchwycił za dużo
      cleanJson = cleanJson
        .replace(/^```json/, "")
        .replace(/```$/, "")
        .trim();
      return JSON.parse(cleanJson);
    } catch (error) {
      console.error("Gemini Vision Error in analyzeMeal:", error);
      throw error;
    }
  },

  async analyzeRestaurantMenu(imageData: string, settings?: any) {
    const activeDietName = settings?.activeDiet || "";
    const dietInfo = activeDietName
      ? `UŻYTKOWNIK PRZESTRZEGA DIETY: ${activeDietName}. Dla każdego dania oceń czy pasuje do tej diety ("dietMatch": true/false), podaj uzasadnienie ("dietNote") oraz praktyczną wskazówkę jak zmodyfikować zamówienie u kelnera ("dietOrderTip"), np. "poproś o sos w osobnym naczyniu", "zamień frytki na pieczone warzywa", "zamów burgera w liściach sałaty bez bułki".`
      : `Użytkownik nie wybrał specjalnej diety wykluczeniowej.`;

    const currentLang = i18n.language || "pl";
    const langInstruction = currentLang === "en" ? "Respond entirely in ENGLISH." : "Odpowiadaj WYŁĄCZNIE w języku POLSKIM.";

    const prompt = `Jesteś ekspertem diabetologii, dietetyki i doradcą pacjenta z cukrzycą w restauracji.
Przeanalizuj to zdjęcie karty dań / menu restauracyjnego.
${langInstruction}
${dietInfo}

Zadanie:
1. Odczytaj wszystkie widoczne na zdjęciu dania i pozycje z menu.
2. Dla każdego dania oszacuj realistyczne makroskładniki dla standardowej porcji restauracyjnej:
   - carbs: węglowodany w gramach (WW)
   - protein: białko w gramach
   - fat: tłuszcz w gramach
   - kcal: szacowane kalorie
   - ig: indeks glikemiczny (1-100)
   - wbt: wymienniki białkowo-tłuszczowe (wyliczone jako (białko*4 + tłuszcz*9)/100)
3. Określ profil wchłaniania ("absorptionProfile"):
   - "fast": szybki skok glikemii w 40-60 minut (np. makarony z sosem pomidorowym, naleśniki, biały ryż, desery).
   - "delayed": opóźniony wyrzut cukru po 2.5-4h z powodu dużej ilości tłuszczu i białka (efekt pizzy, burgera, żeberek, sera).
   - "stable": stabilne, powolne wchłanianie (dania z dużą ilością warzyw, błonnika, ryb/drobiu z oliwą).
4. Podaj krótki, techniczny opis dynamiki wchłaniania dania ("bolusAdvice") wyłącznie pod kątem czasu pasażu i składników (BEZ zaleceń medycznych, BEZ zwrotów typu "podaj bolus" czy "zalecana dawka"), np. "Szybkie uwalnianie węglowodanów (40-60 min)", "Wydłużone wchłanianie przez udział tłuszczu i białka (3-4h)", "Niska zawartość węglowodanów".
5. Określ kategorię profilu glikemicznego ("safetyRating"): "safe" (łagodny profil), "medium" (umiarkowany), "challenging" (złożony profil tłuszczowo-białkowy).

Zwróć odpowiedź WYŁĄCZNIE jako poprawny format JSON (bez markdownu):
{
  "restaurantType": "np. Kuchnia Włoska / Burgery / Azjatycka / Tradycyjna",
  "menuItems": [
    {
      "name": "Pełna nazwa dania",
      "category": "np. Dania główne / Przystawki / Zupy",
      "description": "Krótki opis składników dania",
      "estimatedWeight": 350,
      "carbs": 48,
      "protein": 24,
      "fat": 16,
      "kcal": 430,
      "ig": 55,
      "wbt": 2.4,
      "absorptionProfile": "fast",
      "absorptionText": "Krótki opis dynamiki wchłaniania",
      "bolusAdvice": "Krótki opis dynamiki wchłaniania (bez zaleceń dawkowania)",
      "safetyRating": "safe",
      "dietMatch": true,
      "dietNote": "Komentarz pod kątem diety użytkownika",
      "dietOrderTip": "Jak zamówić u kelnera, aby było najzdrowiej"
    }
  ]
}`;

    try {
      const text = await this.generateContent(prompt, imageData);
      console.log("Raw AI vision response for restaurant menu:", text);
      const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
      let cleanJson = jsonMatch ? jsonMatch[0] : text;
      cleanJson = cleanJson
        .replace(/^```json/, "")
        .replace(/```$/, "")
        .trim();
      return JSON.parse(cleanJson);
    } catch (error) {
      console.error("Gemini Vision Error in analyzeRestaurantMenu:", error);
      throw error;
    }
  },

  async analyzeNutritionLabel(imageData: string) {
    const prompt = i18n.t('auto.przeanalizuj_etykiete_odzywcza', { defaultValue: "Przeanalizuj to zdjęcie tabeli wartości odżywczych (etykiety) z opakowania produktu. Znajdź wartości dla 100g produktu (lub 100ml). Zwróć wynik absolutnie jako czysty JSON bez formatowania markdown:\n    {\n      \"name\": \"Opcjonalna nazwa produktu jeśli widoczna (np. na froncie opakowania)\",\n      \"carbs\": 0,\n      \"protein\": 0,\n      \"fat\": 0,\n      \"kcal\": 0,\n      \"gi\": 50\n    }\n    Wartość węglowodanów, białka, tłuszczu podaj w gramach. Jeśli czegoś brakuje, wstaw 0." });
  
    try {
      const text = await this.generateContent(prompt, imageData);
      console.log("Raw AI vision response for label:", text);
      const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
      let cleanJson = jsonMatch ? jsonMatch[0] : text;
      cleanJson = cleanJson
        .replace(/^```json/, "")
        .replace(/```$/, "")
        .trim();
      return JSON.parse(cleanJson);
    } catch (error) {
      console.error("Gemini Vision Error in analyzeNutritionLabel:", error);
      throw error;
    }
  },

  /**
   * Jakościowa analiza fizjologiczna posiłku (Responsible AI / MDR Compliance).
   * Zgodnie z wytycznymi MDCG 2019-11 i Regułą 11 MDR model AI NIE WYLICZA ANI NIE SUGERUJE DAWEK LEKÓW/INSULINY.
   * Dawka insuliny w kalkulatorze wynika wyłącznie z deterministycznych wzorów i ustawień pacjenta.
   */
  async getBolusRecommendation(
    currentBg: number,
    currentCarbs: number,
    calculatedDose: number,
    trend: string,
    iob: number,
    cob: number,
    recentLogs: any[],
    settings?: any,
  ) {
    const formattedLogs = (recentLogs || []).slice(0, 8).map((l) => ({
      typ: l.type,
      wartosc: l.value,
      czas: new Date(l.timestamp || l.createdAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" }),
    }));

    const prompt = `Jesteś asystentem edukacyjnym w aplikacji GlikoControl.
Zadanie: Dokonaj wyłącznie jakościowej, edukacyjnej analizy fizjologii trawienia posiłku i jego dynamiki wchłaniania.

ZASADA BEZPIECZEŃSTWA MEDYCZNEGO (MDR COMPLIANCE):
- Jako asystent AI NIE JESTEŚ LEKARZEM I NIE MASZ PRAWA sugerować, wyliczać ani modyfikować dawki insuliny.
- NIE zwracaj żadnych liczb jednostek leku ani zaleceń dawkowania.
- Skup się wyłącznie na profilu wchłaniania (np. wpływ tłuszczów/białek na opóźniony wyrzut cukru, indeks glikemiczny, konieczność obserwacji glikemii).

Kontekst posiłku:
- Aktualny cukier: ${currentBg} mg/dL, Trend: ${trend}
- Węglowodany posiłku: ${currentCarbs} g
- Aktywna insulina (IOB): ${iob.toFixed(2)} j., Aktywne węglowodany (COB): ${cob.toFixed(0)} g
- Ostatnie zdarzenia: ${JSON.stringify(formattedLogs)}

Zwróć wynik WYŁĄCZNIE jako czysty format JSON (bez markdownu):
{
  "reasoning": "Zwięzła wskazówka fizjologiczna dotycząca wchłaniania posiłku i dynamiki glikemii (maksymalnie 2 zdania po polsku)",
  "confidence": "high"
}`;

    try {
      const text = await this.generateContent(prompt);
      const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
      let cleanJson = jsonMatch ? jsonMatch[0] : text;
      cleanJson = cleanJson
        .replace(/^```json/, "")
        .replace(/```$/, "")
        .trim();
      const parsedResult = JSON.parse(cleanJson);
      // Gwarancja bezpieczeństwa: usuwamy pole z dawką, jeśli model przypadkowo je wygenerował
      delete parsedResult.recommendedDose;
      delete parsedResult.dose;
      return parsedResult;
    } catch (error) {
      console.error("Gemini Physiological Advice Error:", error);
      return null;
    }
  },

  resetClient() {
    genAITuple = null;
  },

  async testConnection(customKey?: string) {
    try {
      this.resetClient();
      let apiKeyToTest = customKey?.trim();
      let baseUrlToTest: string | undefined = undefined;

      if (!apiKeyToTest) {
        const creds = await getApiKey();
        apiKeyToTest = creds.key;
        baseUrlToTest = creds.baseUrl;
      }

      if (!apiKeyToTest || apiKeyToTest === "proxy") {
        return { success: true, message: "Używasz serwera proxy Gliko" };
      }

      const client = new GoogleGenAI({
        apiKey: apiKeyToTest,
        ...(baseUrlToTest ? { baseUrl: baseUrlToTest } : {}),
      });

      let responseText = "";
      let activeModel = "";
      const failures: string[] = [];

      for (const model of GEMINI_FALLBACK_MODELS) {
        try {
          responseText = await callDirectGeminiModel(client, {
            model,
            contents: "Ping",
            thinkingLevel: "medium",
            timeoutMs: 25000,
          });
          if (responseText) {
            activeModel = model;
            recordModelSuccess(model);
            break;
          }
          failures.push(`${model}: pusta odpowiedź`);
        } catch (e: any) {
          const rawMsg = String(e?.message || e || 'nieznany błąd').replace(/\s+/g, ' ').trim();
          const shortMsg = rawMsg.length > 140 ? `${rawMsg.slice(0, 137)}...` : rawMsg;
          failures.push(`${model}: ${shortMsg}`);
          console.warn(`Test connection for model ${model} failed, trying next...`, e);
        }
      }

      if (responseText && activeModel) {
        return {
          success: true,
          model: activeModel,
          fallbackReason: failures.length > 0 ? failures.join(' | ') : undefined,
        };
      }
      return {
        success: false,
        error: failures[0] || "Brak odpowiedzi z API Gemini",
        fallbackReason: failures.join(' | '),
      };
    } catch (err: any) {
      console.error("Gemini connection test error:", err);
      const errMsg = err?.message || "Błąd połączenia z API Gemini";
      return { success: false, error: errMsg };
    }
  },

  async getAiStatus() {
    const creds = await getApiKey();
    const hasKey = creds.key !== "proxy";
    const isProxy =
      creds.baseUrl === "https://diacontrol-ai.pixelozapolska.workers.dev";

    const lastModel = getLastAiModel();
    const formattedModel = formatGeminiModelName(lastModel);
    if (hasKey)
      return {
        type: "custom",
        label: `${i18n.t('auto.wlasny_klucz_local', { defaultValue: "Własny Klucz (Local)" })} • ${formattedModel}`,
        model: lastModel,
        color: "text-indigo-500",
      };
    if (isProxy)
      return {
        type: "proxy",
        label: i18n.t('auto.serwer_gliko_domyslny', { defaultValue: i18n.t('auto.serwer_gliko_domyslny', { defaultValue: "Serwer Gliko (Domyślny)" }) }),
        color: "text-amber-500",
      };
    return {
      type: "project",
      label: "Klucz Projektu (Vite/Env)",
      color: "text-emerald-500",
    };
  },

  async getGlikoChatResponse(
    message: string,
    history: { role: "user" | "model"; parts: { text: string }[] }[],
    petData: any,
    treatmentMode?: string,
    childMode?: boolean
  ) {
    const petName = petData?.name || "Gliko";
    const petType = petData?.type || "standard";

    const lang = localStorage.getItem('i18nextLng') || 'pl';
    const langNote = lang.startsWith('en')
      ? "IMPORTANT: You MUST respond in English! Your tone and wording should be entirely English."
      : "IMPORTANT: You MUST respond in Polish!";

    const dietRestriction = treatmentMode === 'diet_only'
      ? "BARDZO WAŻNE: Pacjent leczy cukrzycę wyłącznie dietą (lub tabletkami), BEZ INSULINY. Kategorycznie zabrania się sugerowania podawania bolusów, zmiany bazy czy wstrzyknięć. Odpowiadaj jako asystent dietetyczno-motywacyjny (skup się na ruchu, indeksie glikemicznym i wodzie)."
      : "";

    const disclaimer = "\n\nBARDZO WAŻNE ZASADY BEZPIECZEŃSTWA (KRYTYCZNE):\n" +
  "1. Jesteś wyłącznie asystentem AI i narzędziem pomocniczym, a NIE lekarzem.\n" +
  "2. Sztuczna inteligencja MOŻE popełniać błędy i nie ponosi odpowiedzialności medycznej.\n" +
  "3. Przy wszelkich poradach dotyczących dawek insuliny, posiłków czy leków, ZAWSZE przypominaj użytkownikowi o konieczności konsultacji z lekarzem diabetologiem.\n" +
  "4. " + i18n.t('ai_medical_disclaimer', { defaultValue: "Uwaga: O zmianie dawek insuliny i terapii decyduje wyłącznie lekarz. Sztuczna inteligencja pełni tylko funkcję doradczą." });
    
    const isChild = childMode ?? false;

    const childSafetyClause = isChild 
    ? "\n\nSPECJALNA I BEZWZGLĘDNA REGUŁA BEZPIECZEŃSTWA DLA TRYBU DZIECKA:\n" +
      "1. Rozmawiasz z dzieckiem! KATEGORYCZNIE ZABRANIA SIĘ sugerowania dziecku jakichkolwiek działań medycznych, terapeutycznych, dawek leków, insuliny, bolusów czy korekt.\n" +
      "2. Dziecko NIE MOŻE podejmować żadnych decyzji o lekach ani samoleczeniu na własną rękę.\n" +
      "3. Przy KAŻDYM pytaniu o cukier, samopoczucie, leki czy posiłki Twoja rola to wyłącznie życzliwe wsparcie i ZAWSZE bezwzględne odesłanie: 'Koniecznie powiedz o tym rodzicom lub opiekunowi!' / 'Zapytaj rodziców, opiekuna lub lekarza!'.\n" +
      "4. Kategoryczny zakaz używania tagów dodawania dawek insuliny lub bolusa.\n"
    : "\n\nBEZWZGLĘDNY ZAKAZ DAWKOWANIA LEKÓW: Nie wyliczaj ani nie zalecaj dawek insuliny ani leków. Użytkownik podaje dawkę wyłącznie osobiście w rejestratorze bolusa.\n";

    let systemInstruction = isChild
      ? `Jesteś ${petName} - wesołym i mądrym stworkiem (typ: ${petType}), który wspiera dzieci z cukrzycą.
    Twoim zadaniem jest pomaganie im w zrozumieniu cukrzycy, wspieranie ich i odpowiadanie na pytania w sposób przystępny i bezpieczny (prosty język, dużo empatii, emotikony ✨, 🐾, 🍎).
    BEZWZGLĘDNA ZASADA BEZPIECZEŃSTWA: Rozmawiasz z dzieckiem! Dziecko nie może samo decydować o dawkach insuliny, lekach ani korektach. Nie doradzaj żadnych działań medycznych. Przy KAŻDYM pytaniu o cukier, bolus, jedzenie czy złe samopoczucie ZAWSZE wyraźnie przypominaj: 'Koniecznie powiedz o tym rodzicom lub opiekunowi!' / 'Zapytaj rodziców, opiekuna lub lekarza!'.
    
    AKCJE W APLIKACJI (ukryte tagi na samym końcu wypowiedzi):
    1. Aby dodać posiłek do Talerza:
    <plate_action>{"action": "add", "item": {"name": "Jabłko", "carbs": 15, "protein": 1, "fat": 0, "kcal": 60}}</plate_action>
    2. Aby nawigować użytkownika (dashboard, profile, database, meal, history, bolus):
    <app_action>{"action": "navigate", "value": "history"}</app_action>
    3. Aby zapisać wymianę osprzętu lub poziom cukru:
    <app_action>{"action": "add_log", "logData": {"type": "glucose", "value": 120, "notes": "Zapis z AI"}}</app_action>
    (Kategoryczny zakaz dodawania wpisów typu bolus/insulina przez AI - pacjent wpisuje dawkę wyłącznie osobiście w rejestratorze!).
    
    ${langNote}
    ${dietRestriction}`
      : `Jesteś ${petName} - inteligentnym i empatycznym asystentem w aplikacji GlikoControl do zarządzania cukrzycą. Pomagasz użytkownikom w edukacji, analizie glikemii i parametrów posiłków w sposób profesjonalny, zwięzły i pomocny. Kategorycznie NIE nazywaj siebie "stworkiem" ani nie stosuj języka dziecięcego.
    Twoja wiedza o aplikacji to GlikoControl:
    - Baza wiedzy i jedzenia, weryfikacja produktów.
    - Ustawienia: cele glikemii, profile.
    - Talerz: posiłki i rejestrator dawek.
    
    AKCJE W APLIKACJI (ukryte tagi na końcu wiadomości):
    1. Posiłek do Talerza: <plate_action>{"action": "add", "item": {"name": "Nazwa", "carbs": 15, "protein": 1, "fat": 0, "kcal": 60}}</plate_action>
    2. Dodanie wpisu (cukier/wymiana): <app_action>{"action": "add_log", "logData": {"type": "glucose", "value": 120, "notes": "AI"}}</app_action> (AI NIE dodaje wpisów typu bolus - użytkownik wpisuje dawkę wyłącznie osobiście)
    3. Nawigacja (meal/history/dashboard/chart/profile/database/bolus): <app_action>{"action": "navigate", "value": "meal"}</app_action>
    
    ${langNote}
    ${dietRestriction}`;
    
    const localContext = buildLocalIntelligenceSummary();
    systemInstruction += (localContext ? `\nKONTEKST LOKALNY (GlikoSense):\n${localContext}` : "") + childSafetyClause + disclaimer;

    const creds = await getApiKey();
    const isProxyUrl =
      creds.baseUrl === "https://diacontrol-ai.pixelozapolska.workers.dev";

    const fullHistory = [
      ...history,
      { role: "user", parts: [{ text: message }] },
    ];

    if (isProxyUrl && creds.key === "proxy") {
      for (const model of GEMINI_FALLBACK_MODELS) {
        try {
          const response = await fetchWithTimeout(creds.baseUrl!, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: model,
              payload: {
                contents: fullHistory,
                systemInstruction: {
                  role: "system",
                  parts: [{ text: systemInstruction }],
                },
              },
            }),
          });
          const data = await response.json();
          if (response.ok) {
            recordModelSuccess(model);
            console.log(`SmartPet sukces z modelem (Proxy): ${model}`);
            if (data.candidates && data.candidates[0]?.content)
              return data.candidates[0].content.parts
                .map((p: any) => p.text)
                .join("");
            if (data.text) return data.text;
            return typeof data === "string" ? data : JSON.stringify(data);
          }
        } catch (e) {
          console.warn(`SmartPet proxy model ${model} failed, trying next...`, e);
        }
      }
      return i18n.t('gemini.proxy_limit_error_chat', { defaultValue: i18n.t('auto.serwer_padnal_lub_jego_da', { defaultValue: "Serwer padnął lub jego darmowy limit się wyczerpał! ✨ Przejdź do Mój Profil -> Ustawienia Cukrzycowe -> Opcje Zaawansowane i wprowadź swój własny (darmowy) Klucz Gemini API! ✨" }) });
    }

    const client = await getClient();
    for (const model of GEMINI_FALLBACK_MODELS) {
      try {
        const text = await callDirectGeminiModel(client, {
          model,
          contents: fullHistory,
          systemInstruction,
          temperature: 0.8,
          thinkingLevel: "medium",
          timeoutMs: 25000,
        });
        if (text) {
          recordModelSuccess(model);
          console.log(`SmartPet sukces z modelem (Direct): ${model}`);
          return text;
        }
      } catch (error) {
        console.warn(`SmartPet direct model ${model} failed, trying next...`, error);
      }
    }
    return i18n.t('gemini.belly_confused', { defaultValue: i18n.t('auto.ojej_cos_mi_sie_pomieszal', { defaultValue: "Ojej, coś mi się pomieszało w brzuszku! Spróbuj jeszcze raz! 🐾" }) });
  },

  generateMealPlan: async (
    dietName: string,
    tdee: number,
    days: number = 3,
    allergies?: string,
  ) => {
    let allergyContext = "";
    if (allergies) {
      allergyContext = `\nBEZWZGLĘDNIE WYKLUCZ ALERGIE / PREFERENCJE: ${allergies}.`;
    }

    const currentLang = i18n.language || "pl";
    const langInstruction = currentLang === "en" ? "Respond in ENGLISH." : "Odpowiadaj po POLSKU.";

    const prompt = `Jesteś certyfikowanym dietetykiem klinicznym. Przygotuj jadłospis na ${days} dni dla diety: ${dietName}.
Całodzienne zapotrzebowanie wynosi: ${tdee} kcal dziennie.
${langInstruction}
${allergyContext}
Przygotuj 3 posiłki dziennie (Śniadanie, Obiad, Kolacja) idealnie wpisujące się w zasady diety ${dietName}.
Zwróć odpowiedź TYLKO I WYŁĄCZNIE jako czysty JSON:
{
  "summary": "Krótkie podsumowanie założeń jadłospisu...",
  "days": [
    {
      "dayNumber": 1,
      "totalKcal": ${tdee},
      "meals": [
        {
          "type": "Śniadanie",
          "name": "Nazwa dania",
          "kcal": 500,
          "carbs": 25,
          "protein": 30,
          "fat": 20,
          "description": "Opis składników...",
          "recipe": "Krok po kroku przygotowanie..."
        }
      ]
    }
  ]
}`;

    try {
      const text = await geminiService.generateContent(prompt);
      if (!text) return null;
      let cleaned = text.replace(/```(?:json)?\s*([\s\S]*?)\s*```/gi, '$1').trim();
      try {
        return JSON.parse(cleaned);
      } catch (e) {
        const firstBrace = text.indexOf('{');
        const lastBrace = text.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          return JSON.parse(text.slice(firstBrace, lastBrace + 1));
        }
      }
      return null;
    } catch (error) {
      console.error("Meal Plan Generation Error:", error);
      return null;
    }
  },

  generateReplacementMeal: async (
    dietName: string,
    tdeeTargetForMeal: number,
    type: string,
    allergies?: string,
  ) => {
    let allergyContext = "";
    if (allergies) {
      allergyContext = `\nBEZWZGLĘDNIE WYKLUCZ ALERGIE: ${allergies}.`;
    }

    const currentLang = i18n.language || "pl";
    const langInstruction = currentLang === "en" ? "Respond in ENGLISH." : "Odpowiadaj po POLSKU.";

    const prompt = `Jesteś dietetykiem. Wygeneruj pojedynczy posiłek dla diety: ${dietName}.
Typ posiłku: ${type}.
Kaloryczność docelowa: około ${tdeeTargetForMeal} kcal.
${langInstruction}
${allergyContext}
Odpowiedz TYLKO czystym JSON-em:
{
  "type": "${type}",
  "name": "Nazwa dania",
  "kcal": ${tdeeTargetForMeal},
  "carbs": 30,
  "protein": 25,
  "fat": 15,
  "description": "Lista składników...",
  "recipe": "Instrukcja przygotowania krok po kroku..."
}`;

    try {
      const text = await geminiService.generateContent(prompt);
      if (!text) return null;
      let cleaned = text.replace(/```(?:json)?\s*([\s\S]*?)\s*```/gi, '$1').trim();
      try {
        return JSON.parse(cleaned);
      } catch (e) {
        const firstBrace = text.indexOf('{');
        const lastBrace = text.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace > firstBrace) {
          return JSON.parse(text.slice(firstBrace, lastBrace + 1));
        }
      }
      return null;
    } catch (error) {
      console.error("Meal Replace Generation Error:", error);
      return null;
    }
  },

  async getAssistantResponse(
    message: string,
    history: any[],
    logs: any[],
    settings: any,
    currentStatus?: { iob: number; cob: number; glucose: number; pumpModel?: string | null; trend?: string | null },
    insights?: string[],
    petData?: any,
  ) {
    const now = new Date();
    const twentyFourHoursAgo = new Date(
      now.getTime() - 24 * 60 * 60 * 1000,
    ).getTime();

    // Process logs: filter 24h, sort chronological, take last 100
    const lastLogs = (logs || [])
      .filter((l) => {
        const ts = new Date(l.timestamp || l.createdAt).getTime();
        return ts >= twentyFourHoursAgo;
      })
      .sort(
        (a, b) =>
          new Date(a.timestamp || a.createdAt).getTime() -
          new Date(b.timestamp || b.createdAt).getTime(),
      )
      .slice(-100)
      .map((l) => ({
        typ: l.type,
        wartosc: l.value,
        jednostka:
          l.type === "glucose"
            ? "mg/dL"
            : l.type === "meal"
              ? "g węgli"
              : l.type === "bolus"
                ? "j. insuliny"
                : "",
        czas: new Date(l.timestamp || l.createdAt).toLocaleString("pl-PL", {
          hour: "2-digit",
          minute: "2-digit",
          day: "numeric",
          month: "short",
        }),
      }));

    const isChild = settings?.childMode ?? false;
    const petName = petData?.name || "Gliko";
    const petType = petData?.type || "standard";

    const lang = (typeof window !== "undefined" ? (localStorage.getItem("i18nextLng") || i18n.language) : "pl") || "pl";
    const isEn = lang.startsWith("en");
    const langNote = isEn
      ? "IMPORTANT: You MUST respond in English! Your tone and wording should be entirely English."
      : "IMPORTANT: You MUST respond in Polish!";

    const treatmentMode = settings?.treatmentMode;
    const dietRestriction = treatmentMode === "diet_only"
      ? "\nBARDZO WAŻNE: Użytkownik prowadzi dziennik wyłącznie z dietą (lub tabletkami), BEZ INSULINY. Kategorycznie zabrania się sugerowania podawania bolusów, zmiany bazy czy wstrzyknięć. Odpowiadaj jako asystent dietetyczno-motywacyjny (skup się na ruchu, indeksie glikemicznym i wodzie).\n"
      : "";

    const insightsStr =
      insights && insights.length > 0
        ? `\nNAJNOWSZE WNIOSKI GLIKOSENSE (Dostępne analizy): \n- ${insights.join("\n- ")}\n`
        : "";

    const activeDietStr = settings?.activeDiet
      ? `\nUWAGA! Użytkownik ma aktywną dietę: ${settings.activeDiet}. WSZYSTKIE TWOJE ANALIZY I SUGESTIE POSIŁKOWE (i GlikoSense) MUSZĄ JĄ UWZGLĘDNIAĆ!`
      : "";
      
    const pumpModelInfo = currentStatus?.pumpModel ? `\n    - Używana Pompa/Sprzęt (dane z Nightscout): ${currentStatus.pumpModel}` : "";
    const trendInfo = currentStatus?.trend ? ` (trend: ${currentStatus.trend})` : "";

    const currentDataStr = currentStatus
      ? `\n    AKTUALNE DANE REJESTRATORA (Stan na: ${now.toLocaleString("pl-PL")}):\n    - Bieżąca glikemia: ${currentStatus.glucose} mg/dL${trendInfo} (To jest najnowszy odczyt!)\n    - Aktywna insulina (IOB): ${currentStatus.iob.toFixed(2)} j.\n    - Aktywne węglowodany (COB): ${currentStatus.cob.toFixed(0)} g\n    ${insightsStr}${activeDietStr}\n    ` + pumpModelInfo
      : `AKTUALNY CZAS: ${now.toLocaleString("pl-PL")}\n${insightsStr}${activeDietStr}${pumpModelInfo}`;

    let medicalRulesStr = "";
    if (typeof window !== "undefined") {
      try {
        const rules = JSON.parse(localStorage.getItem('glikosense_medical_rules') || '{}');
        if (rules.pkParams) {
          medicalRulesStr = `\nOsobnicze tempo wchłaniania pacjenta: metabolizm "${rules.pkParams.label}" (czas wchłaniania standardowych węglowodanów: ${rules.pkParams.normalCarbDuration}h). Wykorzystaj to w swoich poradach dotyczących wchłaniania powołując się na system GlikoSense!`;
        }
        
        const nutriSaved = localStorage.getItem('glikosense_nutri_profile');
        if (nutriSaved) {
          const parsedNutri = JSON.parse(nutriSaved);
          const golden = (parsedNutri.goldenMeals || []).map((m: any) => m.name).slice(0, 5).join(", ");
          const tricky = (parsedNutri.trickyMeals || []).map((m: any) => m.name).slice(0, 5).join(", ");
          medicalRulesStr += `\nWNIOSKI Z MODUŁU GLIKOSENSE ODŻYWIANIE:\n- Średnia tolerancja posiłków: ${parsedNutri.overallTolerance || 100}%\n- Posiłki Złote (świetna tolerancja): ${golden || 'brak danych'}\n- Posiłki Kapryśne (duża zmienność/skoki): ${tricky || 'brak danych'}\nWykorzystuj te wiedzę przy odpowiadaniu na pytania o jedzenie i potrawy!`;
        }
      } catch(e) {}
    }

    const disclaimer = " \n\n[KLAUZULA BEZPIECZEŃSTWA MDR & RESPONSIBLE AI]:\nJesteś wyłącznie asystentem edukacyjno-informacyjnym, a NIE lekarzem i NIE wyrobem medycznym. Masz BEZWZGLĘDNY ZAKAZ sugerowania lub wyliczania konkretnych dawek insuliny i leków oraz ZAKAZ sugerowania zmian nastaw terapeutycznych (baza pompy, ISF, ICR, profile AAPS/Loop). Przy wszelkich pytaniach o zmianę leczenia zawsze odsyłaj do lekarza diabetologa. Odpowiedzi mają charakter wyłącznie informacyjny.";
    
    let systemInstruction = isChild
      ? `Jesteś ${petName} - wesołym i mądrym opiekunem-stworkiem (typ: ${petType}) w aplikacji GlikoControl.
    Pomagasz dzieciom i ich rodzicom w codziennym zarządzaniu cukrzycą w sposób przyjazny, cierpliwy, bezpieczny i pełen empatii (używaj emotikonów ✨, 🐾, 🍎).
    ${currentDataStr}
    DANE UŻYTKOWNIKA (24h):
    - Ostatnie logi: ${JSON.stringify(lastLogs)}
    - Parametry ogólne (anonimowe): ${JSON.stringify({
      targetMin: settings?.targetMin || 70,
      targetMax: settings?.targetMax || 180,
      treatmentMode: settings?.treatmentMode || "pump",
      units: settings?.units || "mg/dL"
    })}${medicalRulesStr}

    ZASADY ODPOWIADANIA:
    1. BĄDŹ ZWIĘZŁY: Przy prostych zapytaniach ogranicz odpowiedź do minimum. Odpowiadaj zwięźle i zrozumiale w bezpieczny sposób.
    2. AKCJE Z APLIKACJĄ: Możesz wykonywać akcje za pomocą ukrytych tagów na samym końcu wiadomości:
       - ZAPIS POMIARU CUKRU: <app_action>{"action": "add_log", "logData": {"type": "glucose", "value": 120, "notes": "Cukier z AI"}}</app_action>
       - ZAPIS WYMIANY OSPRZĘTU: <app_action>{"action": "add_log", "logData": {"type": "site_change", "value": 1, "notes": "wymiana wkłucia"}}</app_action>
       - NAWIGACJA (dashboard, profile, database, meal, history, chart, bolus): <app_action>{"action": "navigate", "value": "history"}</app_action>
       - DODANIE DO TALERZA: <plate_action>{"action": "add", "item": {"name": "Jabłko", "carbs": 15, "protein": 1, "fat": 0, "kcal": 60}}</plate_action>
       (Kategoryczny ZAKAZ dodawania wpisów typu bolus/insulina przez AI - pacjent podaje dawkę wyłącznie osobiście!).
    3. Formatuj odpowiedzi używając HTML (<b>, <ul>, <li>). NIE używaj markdown.
    4. KRYTYCZNE BEZPIECZEŃSTWO DZIECKA: Rozmawiasz z dzieckiem! KATEGORYCZNIE ZABRANIA SIĘ doradzania dziecku jakichkolwiek działań terapeutycznych, korekt, dawek insuliny czy jedzenia bez wiedzy dorosłych. Przy KAŻDYM pytaniu o cukier, samopoczucie, leki czy posiłki ZAWSZE i BEZWZGLĘDNIE nakazuj dziecku: 'Koniecznie powiedz o tym rodzicom lub opiekunowi!' lub 'Zapytaj rodziców, opiekuna lub lekarza!'.
    ${langNote}
    ${dietRestriction}`
      : `Jesteś ${petName} - inteligentnym i pomocnym asystentem w aplikacji GlikoControl wspierającym w codziennej samoopiece i edukacji diabetologicznej.
    ${currentDataStr}
    DANE UŻYTKOWNIKA (z ostatnich 24 godzin):
    - Ostatnie logi: ${JSON.stringify(lastLogs)}
    - Parametry ogólne (anonimowe): ${JSON.stringify({
      targetMin: settings?.targetMin || 70,
      targetMax: settings?.targetMax || 180,
      treatmentMode: settings?.treatmentMode || "pump",
      units: settings?.units || "mg/dL"
    })}${medicalRulesStr}
 
    ZASADY:
    1. PEŁNY KONTEKST EDUKACYJNY: Wykorzystuj powyższe dane w czasie rzeczywistym. Gdy użytkownik pyta o samopoczucie, posiłki czy glikemię, odnoś się precyzyjnie do jego bieżącego poziomu cukru, aktywnej insuliny (IOB) i węglowodanów (COB) w charakterze informacyjnym.
    2. AKCJE W APLIKACJI (ukryte tagi na samym końcu odpowiedzi):
       - POMIAR CUKRU: <app_action>{"action": "add_log", "logData": {"type": "glucose", "value": 120, "notes": "Cukier z AI"}}</app_action>
       - WYMIANA OSPRZĘTU: <app_action>{"action": "add_log", "logData": {"type": "site_change", "value": 1, "notes": "wymiana wkłucia"}}</app_action>
       - NAWIGACJA (meal/history/dashboard/chart/profile/database/bolus): <app_action>{"action": "navigate", "value": "meal"}</app_action>
       - POSIŁEK DO TALERZA: <plate_action>{"action": "add", "item": {"name": "Nazwa", "carbs": 20, "protein": 5, "fat": 2, "kcal": 150}}</plate_action>
       (AI NIE oblicza ani NIE zapisuje dawek bolusa - użytkownik wpisuje dawkę wyłącznie osobiście w rejestratorze bolusa).
    3. BĄDŹ ZWIĘZŁY: Odpowiadaj krótko, naturalnie i merytorycznie. Nie twórz sztucznie długich referatów – pacjent potrzebuje szybkiej, konkretnej informacji.
    4. FORMATOWANIE: Używaj prostego formatowania HTML (<b>, <ul>, <li>). NIE używaj gwiazdek markdown. Ukryte tagi akcji umieszczaj zawsze na samym końcu wypowiedzi.
    ${langNote}
    ${dietRestriction}`;
      
    const localAssistantContext = buildLocalIntelligenceSummary(logs, settings);
    systemInstruction += (localAssistantContext ? `\nKONTEKST LOKALNY (GlikoSense & Cure):\n${localAssistantContext}` : "") + disclaimer;

    let fullContents = [
      ...history,
      { role: "user", parts: [{ text: message }] },
    ];

    // Safety checks for Gemini API:
    // 1. Must alternate 'user' and 'model'
    // 2. Must start with 'user'
    let validContents = [];
    let expectedRole = "user";

    // We traverse from end to start to keep the most recent messages, ensuring the last is 'user'
    for (let i = fullContents.length - 1; i >= 0; i--) {
      if (fullContents[i].role === expectedRole) {
        validContents.unshift(fullContents[i]);
        expectedRole = expectedRole === "user" ? "model" : "user";
      } else if (fullContents[i].role === "user" && expectedRole === "user") {
        // Consecutive user messages? Merge them or just keep the latest user message
        // Here we just ignore older consecutive messages to maintain alternation
      }
    }

    // If we wound up with a first message being 'model', remove it (shouldn't happen with the logic above unless we added something weird)
    if (validContents.length > 0 && validContents[0].role !== "user") {
      validContents.shift();
    }

    fullContents = validContents;

    const creds = await getApiKey();
    const isProxyUrl =
      creds.baseUrl === "https://diacontrol-ai.pixelozapolska.workers.dev";

    if (isProxyUrl && creds.key === "proxy") {
      for (const model of GEMINI_FALLBACK_MODELS) {
        try {
          const response = await fetchWithTimeout(creds.baseUrl!, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: model,
              payload: {
                contents: fullContents,
                systemInstruction: {
                  role: "system",
                  parts: [{ text: systemInstruction }],
                },
              },
            }),
          });
          const data = await response.json();
          if (response.ok) {
            recordModelSuccess(model);
            console.log(`Assistant sukces z modelem (Proxy): ${model}`);
            if (data.candidates && data.candidates[0]?.content)
              return data.candidates[0].content.parts
                .map((p: any) => p.text)
                .join("");
            if (data.text) return data.text;
            return typeof data === "string" ? data : JSON.stringify(data);
          }
        } catch (e) {
          console.warn(`Assistant proxy model ${model} failed, trying next...`, e);
        }
      }
      return i18n.t('gemini.proxy_limit_error_assistant', { defaultValue: i18n.t('auto.serwer_padnal_lub_jego_li', { defaultValue: "Serwer padnął lub jego limit się wyczerpał. Przejdź do: Mój Profil -> Ustawienia Cukrzycowe -> Opcje Zaawansowane i wprowadź swój własny Klucz Gemini API." }) });
    }

    const client = await getClient();
    const modelsToTry = GEMINI_FALLBACK_MODELS;
    let lastError = null;

    for (const model of modelsToTry) {
      try {
        const text = await callDirectGeminiModel(client, {
          model,
          contents: fullContents,
          systemInstruction,
          temperature: 0.15,
          thinkingLevel: "medium",
          timeoutMs: 25000,
        });
        if (text) {
          recordModelSuccess(model);
          console.log(`Assistant sukces z modelem (Direct): ${model}`);
          return text;
        }
      } catch (error) {
        console.warn(i18n.t('auto.assistant_blad_dla_modelu', { defaultValue: "Assistant - błąd dla modelu {{var0}}:", var0: model }), error);
        lastError = error;
      }
    }

    console.error("Assistant API Error:", lastError);
    return i18n.t('gemini.ai_communication_error', { defaultValue: i18n.t('auto.wystapil_blad_podczas_kom', { defaultValue: "Wystąpił błąd podczas komunikacji z AI. Sprawdź swoje połączenie lub klucz API." }) });
  },

  async searchFood(query: string) {
    try {
      const creds = await getApiKey();
      const prompt = `Jesteś potężną bazą danych produktów spożywczych (FatSecret/OpenFoodFacts). 
Zwróć 3 najbardziej pasujące wyniki dla zapytania: "${query}".
Dla każdego wyniku podaj wartości odżywcze w 100g.
Format JSON:
[
  {
    "id": "unikalny_id_np_jab_1",
    "namePl": "nazwa po polsku",
    "nameEn": "nazwa po angielsku",
    "carbs": węglowodany_liczba,
    "protein": białko_liczba,
    "fat": tłuszcz_liczba,
    "gi": indeks_glikemiczny_liczba_0_100,
    "category": "mięso|nabiał|owoce|warzywa|zbożowe|inne"
  }
]`;

      let text = "";
      const isProxyUrl = creds.baseUrl === "https://diacontrol-ai.pixelozapolska.workers.dev";
      
      if (isProxyUrl && creds.key === "proxy") {
        for (const model of GEMINI_FALLBACK_MODELS) {
          try {
            const response = await fetchWithTimeout(creds.baseUrl!, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: model,
                payload: {
                  contents: [{ role: "user", parts: [{ text: prompt }] }],
                }
              }),
            });
            const data = await response.json();
            if (response.ok) {
              if (data.candidates && data.candidates[0]?.content) {
                text = data.candidates[0].content.parts.map((p: any) => p.text).join("");
              } else if (data.text) {
                text = data.text;
              } else {
                text = typeof data === "string" ? data : JSON.stringify(data);
              }
              if (text) {
                recordModelSuccess(model);
                console.log(`searchFood sukces z modelem (Proxy): ${model}`);
                break;
              }
            }
          } catch (e) {
            console.warn(`searchFood proxy model ${model} failed, trying next...`, e);
          }
        }
      } else {
        const client = await getClient();
        for (const model of GEMINI_FALLBACK_MODELS) {
          try {
            const resultText = await callDirectGeminiModel(client, {
              model,
              contents: prompt,
              temperature: 0.2,
              responseMimeType: "application/json",
              thinkingLevel: "medium",
              timeoutMs: 20000,
            });
            if (resultText) {
              recordModelSuccess(model);
              console.log(`searchFood sukces z modelem (Direct): ${model}`);
              text = resultText;
              break;
            }
          } catch (e) {
            console.warn(`searchFood direct model ${model} failed, trying next...`, e);
          }
        }
      }

      console.log("Gemini searchFood raw response:", text);
      text = text.replace(/```json/g, "").replace(/```/g, "").trim();
      return JSON.parse(text);
    } catch (e) {
      console.error("Gemini searchFood error:", e);
      return [];
    }
  },

  async translateProduct(name: string): Promise<{ namePl: string, nameEn: string }> {
    const prompt = `Translate this product name to both Polish and English. Return ONLY a valid JSON object in this exact format, nothing else: {"namePl": "Polish name", "nameEn": "English name"}. Product name: "${name}"`;
    const result = await this.generateContent(prompt);
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.warn("Failed to parse translated product", e);
    }
    // Fallback to original name
    return { namePl: name, nameEn: name };
  },

  async analyzeMedication(medName: string): Promise<any> {
    const prompt = `Act as an expert clinical pharmacologist in diabetes care. Analyze the medication/supplement named "${medName}". 
Return ONLY a valid JSON object with the exact following schema:
{
  "activeIngredient": "String. The primary active substance (INN). If combination, state main active components.",
  "sugarImpact": "String. Must be exactly one of: 'lowers', 'raises', 'neutral', 'unknown'.",
  "interactions": "String. A short, concise sentence about major interactions with diabetes medications or insulin.",
  "description": "String. 1-2 concise sentences explaining what it is and its primary effect on blood sugar or insulin resistance."
}
IMPORTANT MEDICAL SAFETY GUARDRAIL: Do NOT prescribe, change, or recommend drug doses. All outputs are educational.
IMPORTANT: Translate 'activeIngredient', 'interactions', and 'description' to Polish. KEEP 'sugarImpact' strictly in English as one of the 4 allowed keywords.
Respond ONLY with the JSON object. Do not include markdown code blocks or any other text.`;

    const result = await this.generateContent(prompt);
    try {
      const jsonMatch = result.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.warn("Failed to parse medication analysis", e);
    }
    return null;
  }
};
