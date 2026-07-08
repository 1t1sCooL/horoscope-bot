import type { ZodiacSign } from '../parser/signs.js';
import type { HoroscopePeriod } from '../parser/types.js';

/** Подписчик в личке. */
export interface Subscriber {
  userId: number;
  sign: ZodiacSign;
  period: HoroscopePeriod;
  tz: string;
  /** Час утренней рассылки (0–23) в таймзоне подписчика. */
  notifyHour: number;
  isActive: boolean;
  /** Дата последней успешной рассылки (YYYY-MM-DD) или null. */
  lastNotifiedDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Тип чата, куда добавлен бот. */
export type ChatType = 'group' | 'supergroup' | 'channel';

/** Настройки чата (группа/канал). */
export interface ChatConfig {
  chatId: number;
  type: ChatType;
  /** Какие знаки публиковать в этом чате. */
  signs: ZodiacSign[];
  period: HoroscopePeriod;
  tz: string;
  notifyHour: number;
  isEnabled: boolean;
  /** Дата последней успешной публикации (YYYY-MM-DD) или null. */
  lastNotifiedDate: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Закэшированный гороскоп (одна запись на знак+период+дату). */
export interface CachedHoroscope {
  sign: ZodiacSign;
  period: HoroscopePeriod;
  /** Дата в формате YYYY-MM-DD. */
  date: string;
  title: string;
  text: string;
  sourceUrl: string;
  fetchedAt: string;
}
