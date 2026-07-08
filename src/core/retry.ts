export interface RetryOptions {
  /** Максимум попыток (включая первую). По умолчанию 3. */
  attempts?: number;
  /** Базовая задержка в мс (экспоненциальный рост base*2^n). По умолчанию 300. */
  baseDelayMs?: number;
  /** Стоит ли повторять при этой ошибке. По умолчанию — всегда. */
  shouldRetry?: (error: unknown) => boolean;
  /** Колбэк перед повтором. */
  onRetry?: (attempt: number, error: unknown) => void;
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Выполнить fn с повторами и экспоненциальным бэкоффом.
 * Бросает последнюю ошибку, если все попытки исчерпаны или shouldRetry вернул false.
 */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const attempts = options.attempts ?? 3;
  const base = options.baseDelayMs ?? 300;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const retriable = options.shouldRetry ? options.shouldRetry(error) : true;
      if (attempt >= attempts || !retriable) break;
      options.onRetry?.(attempt, error);
      await delay(base * 2 ** (attempt - 1));
    }
  }

  throw lastError;
}
