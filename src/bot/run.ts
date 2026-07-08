import type { Bot, Context } from 'grammy';
import { createLogger } from '../core/logger.js';
import { BOT_COMMANDS } from './commands.js';

const log = createLogger('bot:run');

/**
 * Запустить бота в режиме long polling. Промис резолвится, когда бот остановлен
 * (через stopBot). Перед стартом регистрирует команды в меню Telegram.
 */
export async function runBot(bot: Bot<Context>): Promise<void> {
  await bot.api.setMyCommands([...BOT_COMMANDS]);
  log.info('запуск long polling');
  await bot.start({
    onStart: (info) => log.info({ username: info.username }, 'бот запущен'),
  });
}

/** Корректно остановить бота. */
export async function stopBot(bot: Bot<Context>): Promise<void> {
  log.info('остановка бота');
  await bot.stop();
}
