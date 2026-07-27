/**
 * Разовый мейнтенанс-скрипт: пересобрать сегодняшний кэш гороскопов начисто
 * (парсер теперь вырезает рекламные ссылки Рамблера) и переслать чистый текст
 * всем, кто уже получил сегодняшнюю рассылку с «грязным» текстом.
 *
 * Старые сообщения удалить нельзя — их message_id не сохранялись (до этого
 * фикса). Поэтому просто шлём корректную версию заново (молча, без приписок).
 * С этого запуска message_id новых сообщений сохраняются в sent_messages.
 *
 * Безопасность: по умолчанию dry-run (только логирует, кому бы отправил).
 * Реальная отправка — только с флагом --yes.
 *
 * Запуск в поде:
 *   kubectl -n default exec deploy/horoscope-bot -- node dist/tools/resend-clean.js        # dry-run
 *   kubectl -n default exec deploy/horoscope-bot -- node dist/tools/resend-clean.js --yes  # отправка
 */
import { Bot } from 'grammy';
import { config } from '../config/env.js';
import {
  getPool,
  closePool,
  listActiveSubscribers,
  listEnabledChats,
  saveCachedHoroscope,
  recordSentMessage,
} from '../db/index.js';
import { getHoroscope, signRu, type ZodiacSign } from '../parser/index.js';
import { formatHoroscope } from '../services/index.js';
import { todayInTz } from '../core/date.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('tool:resend-clean');

const DRY_RUN = !process.argv.includes('--yes');

interface Stats {
  sent: number;
  would: number;
  skipped: number;
  failed: number;
}

async function main(): Promise<void> {
  const now = new Date();
  const db = getPool();
  const bot = new Bot(config.BOT_TOKEN);
  const stats: Stats = { sent: 0, would: 0, skipped: 0, failed: 0 };

  // Мемо заново распарсенных (уже чистых) текстов: `${sign}:${date}` -> text|null.
  const cleanCache = new Map<string, string | null>();

  /** Свежий парс гороскопа (без ссылок) + перезапись кэша. null при сбое. */
  async function cleanText(sign: ZodiacSign, date: string): Promise<string | null> {
    const key = `${sign}:${date}`;
    const cached = cleanCache.get(key);
    if (cached !== undefined) return cached;
    try {
      const h = await getHoroscope(sign, 'today');
      await saveCachedHoroscope(db, {
        sign,
        period: 'today',
        date,
        title: h.title,
        text: h.text,
        sourceUrl: h.sourceUrl,
      });
      cleanCache.set(key, h.text);
      log.info({ sign, date }, 'кэш перечитан начисто');
      return h.text;
    } catch (error) {
      cleanCache.set(key, null);
      log.error({ sign, date, error }, 'не удалось перечитать гороскоп — знак пропущен');
      return null;
    }
  }

  /** Переслать чистый гороскоп одному адресату по знаку. */
  async function resend(targetId: number, sign: ZodiacSign, date: string): Promise<void> {
    const text = await cleanText(sign, date);
    if (text == null) {
      stats.skipped += 1;
      return;
    }
    const body = formatHoroscope(signRu(sign), text);
    if (DRY_RUN) {
      log.info({ targetId, sign, date, preview: body.slice(0, 70) }, '[dry-run] отправил бы');
      stats.would += 1;
      return;
    }
    const msg = await bot.api.sendMessage(targetId, body);
    await recordSentMessage(db, { targetId, date, sign, messageId: msg.message_id });
    stats.sent += 1;
  }

  // Подписчики в личке: только те, кто получил сегодняшнюю рассылку.
  const subs = await listActiveSubscribers(db);
  for (const sub of subs) {
    const date = todayInTz(sub.tz, now);
    if (sub.lastNotifiedDate !== date) continue;
    try {
      await resend(sub.userId, sub.sign, date);
    } catch (error) {
      stats.failed += 1;
      log.error({ userId: sub.userId, error }, 'подписчик: не отправлено');
    }
  }

  // Чаты/каналы: по каждому выбранному знаку.
  const chats = await listEnabledChats(db);
  for (const chat of chats) {
    const date = todayInTz(chat.tz, now);
    if (chat.lastNotifiedDate !== date) continue;
    for (const sign of chat.signs) {
      try {
        await resend(chat.chatId, sign, date);
      } catch (error) {
        stats.failed += 1;
        log.error({ chatId: chat.chatId, sign, error }, 'чат: не отправлено');
      }
    }
  }

  log.info({ dryRun: DRY_RUN, ...stats }, 'resend-clean: готово');
  if (DRY_RUN) {
    log.warn('это был DRY-RUN. Для реальной отправки перезапусти с флагом --yes');
  }
  await closePool();
  process.exit(0);
}

main().catch((error: unknown) => {
  log.error({ error }, 'resend-clean: фатальная ошибка');
  void closePool().finally(() => process.exit(1));
});
