import type { Bot, Context } from 'grammy';
import { createLogger } from '../core/logger.js';

const log = createLogger('bot:commands');

/** Команды бота для меню Telegram (setMyCommands). */
export const BOT_COMMANDS = [
  { command: 'start', description: 'Подписаться на гороскопы' },
  { command: 'me', description: 'Мой знак и статус' },
  { command: 'settings', description: 'Время и таймзона рассылки' },
  { command: 'unsubscribe', description: 'Отписаться' },
  { command: 'help', description: 'Что умеет бот' },
] as const;

const HELP_TEXT = [
  '🔮 Я присылаю утренние гороскопы.',
  '',
  'Команды:',
  '/start — подписаться и выбрать знак зодиака',
  '/me — показать мой знак и статус',
  '/settings — время и таймзона рассылки',
  '/unsubscribe — отписаться',
  '/help — эта справка',
  '',
  'Меня можно добавить в группу или канал — там я буду публиковать гороскопы по выбранным знакам.',
  'В группе знаки настраивает админ через /signs, в канале — командой /signs овен, лев.',
].join('\n');

/** Зарегистрировать общие команды (кроме подписки — она в отдельном модуле). */
export function registerCommands(bot: Bot<Context>): void {
  bot.command('help', async (ctx) => {
    log.debug({ from: ctx.from?.id }, '/help');
    await ctx.reply(HELP_TEXT);
  });
}
