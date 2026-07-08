import { Bot, GrammyError, HttpError, type BotConfig, type Context } from 'grammy';
import { config } from '../config/env.js';
import { createLogger } from '../core/logger.js';
import type { Executor } from '../db/index.js';
import { registerCommands } from './commands.js';
import { registerSubscriptionHandlers } from './handlers/subscription.js';
import { registerChatHandlers } from './handlers/chat.js';
import { registerSettingsHandlers } from './handlers/settings.js';

const log = createLogger('bot');

/** Зависимости бота. */
export interface BotDeps {
  db: Executor;
}

/**
 * Создать и сконфигурировать бота: логирующее middleware, роутинг команд и
 * хендлеры подписки, обработчик ошибок. botConfig позволяет прокинуть botInfo
 * (например, в тестах, чтобы не ходить в getMe).
 */
export function createBot(deps: BotDeps, botConfig?: BotConfig<Context>): Bot<Context> {
  const bot = new Bot<Context>(config.BOT_TOKEN, botConfig);

  // Логирование каждого апдейта + длительность обработки.
  bot.use(async (ctx, next) => {
    const startedAt = Date.now();
    log.debug(
      {
        updateId: ctx.update.update_id,
        from: ctx.from?.id,
        chat: ctx.chat?.id,
        text: ctx.msg?.text,
      },
      'апдейт получен',
    );
    await next();
    log.debug({ updateId: ctx.update.update_id, ms: Date.now() - startedAt }, 'апдейт обработан');
  });

  registerCommands(bot);
  registerSubscriptionHandlers(bot, deps.db);
  registerSettingsHandlers(bot, deps.db);
  registerChatHandlers(bot, deps.db);

  bot.catch((err) => {
    const e = err.error;
    if (e instanceof GrammyError) {
      log.error({ description: e.description, method: e.method }, 'Ошибка Telegram API');
    } else if (e instanceof HttpError) {
      log.error({ error: String(e) }, 'Сетевая ошибка при обращении к Telegram');
    } else {
      log.error({ error: e }, 'Необработанная ошибка в обработчике бота');
    }
  });

  return bot;
}
