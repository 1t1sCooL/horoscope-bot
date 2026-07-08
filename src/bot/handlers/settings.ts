import type { Bot, Context } from 'grammy';
import type { Executor, Subscriber, ChatConfig } from '../../db/index.js';
import {
  getSubscriber,
  updateSubscriberSchedule,
  getChat,
  upsertChat,
  updateChatSchedule,
} from '../../db/index.js';
import { signRu } from '../../parser/index.js';
import { createLogger } from '../../core/logger.js';
import { settingsKeyboard, TIMEZONES } from '../keyboards.js';
import { isChatAdmin } from '../admin.js';

const log = createLogger('bot:settings');
const TZ_BY_ID = new Map(TIMEZONES.map((z) => [z.id, z.tz]));

function subSummary(sub: Subscriber): string {
  return `⚙️ Твои настройки\nЗнак: ${signRu(sub.sign)}\nВремя: ${sub.notifyHour}:00\nТаймзона: ${sub.tz}`;
}

function chatSummary(chat: ChatConfig): string {
  const signs = chat.signs.length > 0 ? chat.signs.map(signRu).join(', ') : '—';
  return `⚙️ Настройки чата\nЗнаки: ${signs}\nВремя: ${chat.notifyHour}:00\nТаймзона: ${chat.tz}`;
}

/** Хендлеры /settings: расписание рассылки для подписчика и для чата. */
export function registerSettingsHandlers(bot: Bot<Context>, db: Executor): void {
  bot.command('settings', async (ctx) => {
    const chat = ctx.chat;

    if (chat?.type === 'private') {
      const userId = ctx.from?.id;
      if (!userId) return;
      const sub = await getSubscriber(db, userId);
      if (!sub?.isActive) {
        await ctx.reply('Сначала подпишись — /start.');
        return;
      }
      await ctx.reply(subSummary(sub), {
        reply_markup: settingsKeyboard('sub', sub.notifyHour, sub.tz),
      });
      return;
    }

    if (chat && (chat.type === 'group' || chat.type === 'supergroup')) {
      if (!(await isChatAdmin(ctx))) {
        await ctx.reply('Настройки чата доступны только администратору.');
        return;
      }
      const cfg =
        (await getChat(db, chat.id)) ?? (await upsertChat(db, { chatId: chat.id, type: chat.type }));
      await ctx.reply(chatSummary(cfg), {
        reply_markup: settingsKeyboard('chat', cfg.notifyHour, cfg.tz),
      });
    }
  });

  bot.callbackQuery(/^set:(sub|chat):(h|tz):(.+)$/, async (ctx) => {
    const scope = Array.isArray(ctx.match) ? ctx.match[1] : undefined;
    const kind = Array.isArray(ctx.match) ? ctx.match[2] : undefined;
    const value = Array.isArray(ctx.match) ? ctx.match[3] : undefined;
    if (!scope || !kind || !value) return;

    const upd: { notifyHour?: number; tz?: string } =
      kind === 'h' ? { notifyHour: Number(value) } : { tz: TZ_BY_ID.get(value) };
    if (kind === 'tz' && !upd.tz) {
      await ctx.answerCallbackQuery('Неизвестная таймзона');
      return;
    }

    if (scope === 'sub') {
      const userId = ctx.from?.id;
      if (!userId) return;
      const sub = await updateSubscriberSchedule(db, userId, upd);
      if (!sub) {
        await ctx.answerCallbackQuery('Подписка не найдена');
        return;
      }
      log.debug({ userId, upd }, 'settings sub обновлены');
      await ctx.answerCallbackQuery('Сохранено');
      await ctx.editMessageText(subSummary(sub), {
        reply_markup: settingsKeyboard('sub', sub.notifyHour, sub.tz),
      });
    } else {
      const chatId = ctx.chat?.id;
      if (!chatId) return;
      if (!(await isChatAdmin(ctx))) {
        await ctx.answerCallbackQuery('Только для администраторов');
        return;
      }
      const cfg = await updateChatSchedule(db, chatId, upd);
      if (!cfg) {
        await ctx.answerCallbackQuery('Чат не найден');
        return;
      }
      log.debug({ chatId, upd }, 'settings chat обновлены');
      await ctx.answerCallbackQuery('Сохранено');
      await ctx.editMessageText(chatSummary(cfg), {
        reply_markup: settingsKeyboard('chat', cfg.notifyHour, cfg.tz),
      });
    }
  });
}
