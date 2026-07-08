import { describe, it, expect } from 'vitest';
import { withRetry } from '../src/core/retry.js';

describe('withRetry', () => {
  it('возвращает результат после нескольких сбоев', async () => {
    let calls = 0;
    const r = await withRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw new Error('fail');
        return 'ok';
      },
      { attempts: 3, baseDelayMs: 0 },
    );
    expect(r).toBe('ok');
    expect(calls).toBe(3);
  });

  it('бросает последнюю ошибку, исчерпав попытки', async () => {
    let calls = 0;
    const fn = async (): Promise<never> => {
      calls += 1;
      throw new Error(`err${calls}`);
    };
    await expect(withRetry(fn, { attempts: 3, baseDelayMs: 0 })).rejects.toThrow('err3');
    expect(calls).toBe(3);
  });

  it('не повторяет, если shouldRetry вернул false', async () => {
    let calls = 0;
    const fn = async (): Promise<never> => {
      calls += 1;
      throw new Error('nope');
    };
    await expect(
      withRetry(fn, { attempts: 5, baseDelayMs: 0, shouldRetry: () => false }),
    ).rejects.toThrow('nope');
    expect(calls).toBe(1);
  });
});
