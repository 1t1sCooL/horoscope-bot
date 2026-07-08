import type { ZodiacSign } from './signs.js';

/** Период гороскопа. */
export type HoroscopePeriod = 'today' | 'tomorrow';

/** Разобранный гороскоп для одного знака. */
export interface Horoscope {
  /** Слаг знака (aries, taurus, ...). */
  sign: ZodiacSign;
  /** Русское название знака (Овен, Телец, ...). */
  signRu: string;
  /** Период (today/tomorrow). */
  period: HoroscopePeriod;
  /** Дата гороскопа в ISO (из Рамблера, например 2026-07-08T00:00:00+03:00). */
  date: string;
  /** Заголовок страницы гороскопа. */
  title: string;
  /** Текст гороскопа. */
  text: string;
  /** URL-источник. */
  sourceUrl: string;
  /** Момент получения (ISO). */
  fetchedAt: string;
}
