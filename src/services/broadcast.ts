import type { Executor } from '../db/index.js';
import {
  listActiveSubscribers,
  markSubscriberNotified,
  unsubscribe,
  listEnabledChats,
  markChatNotified,
  disableChat,
  recordSentMessage,
} from '../db/index.js';
import { signRu } from '../parser/index.js';
import type { CachedHoroscope } from '../db/index.js';
import type { ZodiacSign } from '../parser/index.js';
import { getCachedOrFetch, formatHoroscope } from './horoscope-service.js';
import { todayInTz, hourInTz } from '../core/date.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('svc:broadcast');

/**
 * Функция отправки сообщения (обычно bot.api.sendMessage).
 * Возвращает message_id — сохраняем его, чтобы будущие правки можно было
 * удалять/редактировать.
 */
export type SendFn = (chatId: number, text: string) => Promise<number>;

export interface BroadcastDeps {
  db: Executor;
  send: SendFn;
  /** Постоянная ли ошибка доставки (адресата надо деактивировать). */
  isPermanentFailure?: (error: unknown) => boolean;
  /** Отправить алерт админу (о сбоях). */
  alert?: (text: string) => Promise<void>;
}

export interface BroadcastResult {
  sent: number;
  skipped: number;
  failed: number;
}

/** Провайдер дневного гороскопа с мемоизацией на прогон (знак парсится 1 раз). */
type Provider = (sign: ZodiacSign, date: string) => Promise<CachedHoroscope>;

function makeProvider(db: Executor): Provider {
  const memo = new Map<string, CachedHoroscope>();
  return async (sign, date) => {
    const key = `${sign}:${date}`;
    let h = memo.get(key);
    if (!h) {
      h = await getCachedOrFetch(db, sign, 'today', date);
      memo.set(key, h);
    }
    return h;
  };
}

/** Рассылка подписчикам в личке. */
export async function broadcastSubscribers(
  deps: BroadcastDeps,
  now: Date,
  provider: Provider,
): Promise<BroadcastResult> {
  const { db, send } = deps;
  const subs = await listActiveSubscribers(db);
  const result: BroadcastResult = { sent: 0, skipped: 0, failed: 0 };

  for (const sub of subs) {
    const localDate = todayInTz(sub.tz, now);
    const due = hourInTz(sub.tz, now) === sub.notifyHour && sub.lastNotifiedDate !== localDate;
    if (!due) {
      result.skipped += 1;
      continue;
    }
    try {
      const h = await provider(sub.sign, localDate);
      const messageId = await send(sub.userId, formatHoroscope(signRu(sub.sign), h.text));
      await markSubscriberNotified(db, sub.userId, localDate);
      await recordSentMessage(db, {
        targetId: sub.userId,
        date: localDate,
        sign: sub.sign,
        messageId,
      });
      result.sent += 1;
    } catch (error) {
      result.failed += 1;
      if (deps.isPermanentFailure?.(error)) {
        await unsubscribe(db, sub.userId);
        log.warn({ userId: sub.userId }, 'подписчик деактивирован (недоставляемо)');
      } else {
        log.error({ userId: sub.userId, sign: sub.sign, error }, 'подписчик: не отправлено');
      }
    }
  }
  return result;
}

/** Публикация в группы/каналы (по каждому выбранному знаку — отдельное сообщение). */
export async function broadcastChats(
  deps: BroadcastDeps,
  now: Date,
  provider: Provider,
): Promise<BroadcastResult> {
  const { db, send } = deps;
  const chats = await listEnabledChats(db);
  const result: BroadcastResult = { sent: 0, skipped: 0, failed: 0 };

  for (const chat of chats) {
    const localDate = todayInTz(chat.tz, now);
    const due =
      hourInTz(chat.tz, now) === chat.notifyHour &&
      chat.lastNotifiedDate !== localDate &&
      chat.signs.length > 0;
    if (!due) {
      result.skipped += 1;
      continue;
    }

    let anySent = false;
    let disabled = false;
    for (const sign of chat.signs) {
      try {
        const h = await provider(sign, localDate);
        const messageId = await send(chat.chatId, formatHoroscope(signRu(sign), h.text));
        await recordSentMessage(db, {
          targetId: chat.chatId,
          date: localDate,
          sign,
          messageId,
        });
        result.sent += 1;
        anySent = true;
      } catch (error) {
        result.failed += 1;
        if (deps.isPermanentFailure?.(error)) {
          await disableChat(db, chat.chatId);
          disabled = true;
          log.warn({ chatId: chat.chatId }, 'чат отключён (недоступен)');
          break; // остальные знаки слать смысла нет
        }
        log.error({ chatId: chat.chatId, sign, error }, 'чат: не отправлено');
      }
    }
    if (anySent && !disabled) await markChatNotified(db, chat.chatId, localDate);
  }
  return result;
}

/**
 * Один прогон утренней рассылки (подписчики + чаты). Вызывается планировщиком
 * раз в час. Кому слать — определяется по локальному часу/tz и last_notified
 * (идемпотентность за день). Гороскоп на знак парсится один раз за прогон.
 */
export async function runMorningBroadcast(
  deps: BroadcastDeps,
  now: Date = new Date(),
): Promise<BroadcastResult> {
  const provider = makeProvider(deps.db);
  const subs = await broadcastSubscribers(deps, now, provider);
  const chats = await broadcastChats(deps, now, provider);

  const result: BroadcastResult = {
    sent: subs.sent + chats.sent,
    skipped: subs.skipped + chats.skipped,
    failed: subs.failed + chats.failed,
  };
  log.info(result, 'runMorningBroadcast: завершён');

  if (result.failed > 0 && deps.alert) {
    try {
      await deps.alert(`⚠️ Рассылка: отправлено ${result.sent}, ошибок ${result.failed}.`);
    } catch (error) {
      log.error({ error }, 'не удалось отправить алерт админу');
    }
  }

  return result;
}
