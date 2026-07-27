import type { Bot, Context } from 'grammy';
import type { ScheduledTask } from 'node-cron';
import { config } from './config/env.js';
import { logger } from './core/logger.js';
import { getPool, closePool, runMigrations } from './db/index.js';
import { createBot, runBot, stopBot } from './bot/index.js';
import { isBlockedError } from './bot/errors.js';
import { startScheduler, stopScheduler } from './scheduler/index.js';

let bot: Bot<Context> | undefined;
let schedulerTask: ScheduledTask | undefined;

async function bootstrap(): Promise<void> {
  logger.info(
    { NODE_ENV: config.NODE_ENV, LOG_LEVEL: config.LOG_LEVEL, TZ: config.TZ },
    'Запуск horoscope-bot',
  );

  logger.debug('bootstrap: применяю миграции БД');
  const pool = getPool();
  await runMigrations(pool);

  logger.debug('bootstrap: создаю бота и планировщик');
  bot = createBot({ db: pool });
  const adminChatId = config.ADMIN_CHAT_ID;
  schedulerTask = startScheduler({
    db: pool,
    send: (chatId, text) => bot!.api.sendMessage(chatId, text).then((m) => m.message_id),
    isPermanentFailure: isBlockedError,
    alert: adminChatId
      ? (text) => bot!.api.sendMessage(adminChatId, text).then(() => undefined)
      : undefined,
  });

  // runBot резолвится только когда бот остановлен — процесс живёт на long polling.
  await runBot(bot);
}

function registerShutdown(): void {
  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Получен сигнал завершения — останавливаемся');
    void (async () => {
      try {
        if (schedulerTask) await stopScheduler(schedulerTask);
        if (bot) await stopBot(bot);
        await closePool();
      } catch (error) {
        logger.error({ error }, 'Ошибка при остановке');
      } finally {
        process.exit(0);
      }
    })();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

registerShutdown();

bootstrap().catch((error: unknown) => {
  logger.error({ error }, 'Фатальная ошибка при запуске');
  void closePool().finally(() => process.exit(1));
});
