export interface ModelAttemptFailure {
  model: string;
  attempt: number;
  code: number | 'TIMEOUT' | 'NETWORK_ERROR' | 'EMPTY_RESPONSE' | 'BUDGET_EXHAUSTED';
  elapsedMs: number;
  message: string;
}

export interface BackoffFallbackOptions {
  maxRetriesPerModel?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  perAttemptTimeoutMs?: number;
  totalBudgetMs?: number;
  minCallWindowMs?: number;
  stopOnError?: (err: unknown) => boolean;
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);

export function extractHttpStatusFromError(err: unknown): number | null {
  if (!err || typeof err !== 'object') {
    const str = String(err || '');
    const m = str.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    return m ? Number(m[1]) : null;
  }
  const anyErr = err as Record<string, any>;
  if (typeof anyErr.status === 'number') return anyErr.status;
  if (typeof anyErr.code === 'number') return anyErr.code;
  const msg = String(anyErr.message || anyErr || '');
  const jsonCode = msg.match(/"code"\s*:\s*(\d{3})/);
  if (jsonCode) return Number(jsonCode[1]);
  const plainCode = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return plainCode ? Number(plainCode[1]) : null;
}

export function computeEqualJitterBackoffMs(
  attempt: number,
  baseDelayMs: number = 600,
  maxDelayMs: number = 3500,
  randomFn: () => number = Math.random
): number {
  const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
  return Math.round(expDelay * 0.5 + randomFn() * expDelay * 0.5);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function executeModelsWithBackoff<T>(
  models: string[],
  runModel: (model: string, timeoutMs: number) => Promise<T>,
  options: BackoffFallbackOptions = {}
): Promise<{ model: string; result: T; failures: ModelAttemptFailure[] }> {
  const {
    maxRetriesPerModel = 1,
    baseDelayMs = 600,
    maxDelayMs = 3500,
    perAttemptTimeoutMs = 15000,
    totalBudgetMs = 35000,
    minCallWindowMs = 1500,
    stopOnError,
  } = options;

  const deadline = Date.now() + totalBudgetMs;
  const failures: ModelAttemptFailure[] = [];
  let lastError: unknown = null;

  for (const rawModel of models) {
    const model = rawModel.trim();
    if (!model) continue;

    for (let attempt = 0; attempt <= maxRetriesPerModel; attempt++) {
      const remainingMs = deadline - Date.now();
      if (remainingMs < minCallWindowMs) {
        failures.push({
          model,
          attempt,
          code: 'BUDGET_EXHAUSTED',
          elapsedMs: 0,
          message: 'Wyczerpano wspólny budżet czasu',
        });
        const budgetErr: any = lastError instanceof Error ? lastError : new Error('Wyczerpano budżet czasu AI');
        budgetErr.failures = failures;
        throw budgetErr;
      }

      const timeoutMs = Math.min(perAttemptTimeoutMs, remainingMs);
      const startedAt = Date.now();

      try {
        const result = await runModel(model, timeoutMs);
        if (result === null || result === undefined || result === '') {
          failures.push({
            model,
            attempt,
            code: 'EMPTY_RESPONSE',
            elapsedMs: Date.now() - startedAt,
            message: 'pusta odpowiedź',
          });
          break;
        }
        return { model, result, failures };
      } catch (err: any) {
        lastError = err;
        const elapsedMs = Date.now() - startedAt;
        const rawMsg = String(err?.message || err || 'nieznany błąd').replace(/\s+/g, ' ').trim();
        const isTimeout = rawMsg === 'Timeout_AI' || err?.name === 'LocalTimeoutError';
        const httpStatus = isTimeout ? null : extractHttpStatusFromError(err);

        failures.push({
          model,
          attempt,
          code: isTimeout ? 'TIMEOUT' : httpStatus ?? 'NETWORK_ERROR',
          elapsedMs,
          message: rawMsg.length > 140 ? `${rawMsg.slice(0, 137)}...` : rawMsg,
        });

        if (stopOnError?.(err)) {
          (err as any).failures = failures;
          throw err;
        }

        const isRetryable = httpStatus !== null && RETRYABLE_HTTP_STATUSES.has(httpStatus);
        if (!isRetryable || attempt === maxRetriesPerModel) {
          break;
        }

        const waitMs = computeEqualJitterBackoffMs(attempt, baseDelayMs, maxDelayMs);
        if (waitMs + minCallWindowMs > deadline - Date.now()) {
          break;
        }
        await sleep(waitMs);
      }
    }
  }

  const finalErr: any = lastError instanceof Error ? lastError : new Error('Żaden model AI nie odpowiedział');
  finalErr.failures = failures;
  throw finalErr;
}
