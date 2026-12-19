import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEqualJitterBackoffMs,
  executeModelsWithBackoff,
  extractHttpStatusFromError,
} from '../src/lib/aiFallback';

test('computeEqualJitterBackoffMs liczy przedział 50%-100% wykładniczego opóźnienia', () => {
  assert.equal(computeEqualJitterBackoffMs(0, 600, 3500, () => 0), 300);
  assert.equal(computeEqualJitterBackoffMs(0, 600, 3500, () => 1), 600);
  assert.equal(computeEqualJitterBackoffMs(2, 600, 3500, () => 0), 1200);
  assert.equal(computeEqualJitterBackoffMs(4, 600, 3500, () => 1), 3500);
});

test('extractHttpStatusFromError odczytuje kody HTTP z obiektu lub komunikatu Google SDK', () => {
  assert.equal(extractHttpStatusFromError({ status: 503 }), 503);
  assert.equal(extractHttpStatusFromError(new Error('{"error":{"code":400,"status":"INVALID_ARGUMENT"}}')), 400);
  assert.equal(extractHttpStatusFromError(new Error('Timeout_AI')), null);
});

test('executeModelsWithBackoff ponawia raz błąd 503 i nie ponawia błędu 400', async () => {
  const calls: string[] = [];

  const res = await executeModelsWithBackoff(
    ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-2.5-flash'],
    async (model) => {
      calls.push(model);
      if (model === 'gemini-4-hydrogen') {
        const err: any = new Error('503 high demand');
        err.status = 503;
        throw err;
      }
      if (model === 'gemini-3.8-flash') {
        const err: any = new Error('{"error":{"code":400,"status":"INVALID_ARGUMENT"}}');
        err.status = 400;
        throw err;
      }
      return 'OK_25';
    },
    { maxRetriesPerModel: 1, baseDelayMs: 5, maxDelayMs: 10, totalBudgetMs: 5000, minCallWindowMs: 50 }
  );

  assert.equal(res.model, 'gemini-2.5-flash');
  assert.equal(res.result, 'OK_25');
  assert.deepEqual(calls, [
    'gemini-4-hydrogen',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-2.5-flash',
  ]);
  assert.equal(res.failures[0].code, 503);
  assert.equal(res.failures[2].code, 400);
});

test('executeModelsWithBackoff pilnuje wspólnego budżetu czasu i oznacza TIMEOUT', async () => {
  let caught: any = null;
  try {
    await executeModelsWithBackoff(
      ['gemini-4-hydrogen', 'gemini-3.8-flash'],
      async () => {
        await new Promise((r) => setTimeout(r, 40));
        throw new Error('Timeout_AI');
      },
      {
        maxRetriesPerModel: 0,
        perAttemptTimeoutMs: 50,
        totalBudgetMs: 55,
        minCallWindowMs: 30,
      }
    );
  } catch (err) {
    caught = err;
  }

  assert.ok(caught);
  assert.equal(caught.failures[0].code, 'TIMEOUT');
  assert.equal(caught.failures[1].code, 'BUDGET_EXHAUSTED');
});
