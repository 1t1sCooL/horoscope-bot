import type { Executor } from '../db/index.js';
import { getCachedHoroscope, saveCachedHoroscope, type CachedHoroscope } from '../db/index.js';
import { getHoroscope } from '../parser/index.js';
import type { ZodiacSign, HoroscopePeriod } from '../parser/index.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('svc:horoscope');

/** Оформление текста гороскопа для отправки в Telegram. */
export function formatHoroscope(signRuName: string, text: string): string {
  return `🔮 ${signRuName} — гороскоп на сегодня\n\n${text}`;
}

/**
 * Получить гороскоп с кэшированием (cache-through): при промахе кэша тянет из
 * Рамблера и сохраняет. Используется и подпиской, и утренней рассылкой,
 * чтобы не парсить один и тот же знак много раз в день.
 */
export async function getCachedOrFetch(
  db: Executor,
  sign: ZodiacSign,
  period: HoroscopePeriod,
  date: string,
): Promise<CachedHoroscope> {
  const cached = await getCachedHoroscope(db, sign, period, date);
  if (cached) {
    log.debug({ sign, period, date }, 'кэш: попадание');
    return cached;
  }

  log.debug({ sign, period, date }, 'кэш: промах → тяну из Рамблера');
  const h = await getHoroscope(sign, period);
  return saveCachedHoroscope(db, {
    sign,
    period,
    date,
    title: h.title,
    text: h.text,
    sourceUrl: h.sourceUrl,
  });
}
