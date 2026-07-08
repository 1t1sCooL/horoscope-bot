import type { Bot, Context } from 'grammy';
import type { Executor } from '../../db/index.js';
import { upsertSubscriber, getSubscriber, unsubscribe } from '../../db/index.js';
import { isZodiacSign, signRu } from '../../parser/index.js';
import { getCachedOrFetch, formatHoroscope } from '../../services/horoscope-service.js';
import { todayInTz } from '../../core/date.js';
import { config } from '../../config/env.js';
import { createLogger } from '../../core/logger.js';
import { signKeyboard, SIGN_CALLBACK_PREFIX } from '../keyboards.js';

const log = createLogger('bot:subscription');

/** Хендлеры подписки в личке: /start (выбор знака), callback, /me, /unsubscribe. */
export function registerSubscriptionHandlers(bot: Bot<Context>, db: Executor): void {
  bot.command('start', async (ctx) => {
    if (ctx.chat?.type !== 'private') return;
    log.debug({ from: ctx.from?.id }, '/start');
    await ctx.reply(
      '👋 Привет! Я пришлю тебе гороскоп каждое утро.\nВыбери свой знак зодиака:',
      { reply_markup: signKeyboard() },
    );
  });

  bot.command('me', async (ctx) => {
    if (ctx.chat?.type !== 'private') return;
    const userId = ctx.from?.id;
    if (!userId) return;
    const sub = await getSubscriber(db, userId);
    if (sub?.isActive) {
      await ctx.reply(
        `Твой знак: ${signRu(sub.sign)}. Рассылка в ${sub.notifyHour}:00 (${sub.tz}).\n` +
          'Сменить знак — /start, отписаться — /unsubscribe.',
      );
    } else {
      await ctx.reply('Ты пока не подписан. Нажми /start, чтобы выбрать знак.');
    }
  });

  bot.command('unsubscribe', async (ctx) => {
    if (ctx.chat?.type !== 'private') return;
    const userId = ctx.from?.id;
    if (!userId) return;
    const changed = await unsubscribe(db, userId);
    log.info({ userId, changed }, '/unsubscribe');
    await ctx.reply(
      changed ? 'Готово, отписал. Вернуться — /start.' : 'Ты и так не подписан.',
    );
  });

  bot.callbackQuery(new RegExp(`^${SIGN_CALLBACK_PREFIX}(.+)$`), async (ctx) => {
    const slug = Array.isArray(ctx.match) ? ctx.match[1] : undefined;
    const userId = ctx.from?.id;

    if (!slug || !userId || !isZodiacSign(slug)) {
      await ctx.answerCallbackQuery('Неизвестный знак');
      return;
    }

    await upsertSubscriber(db, { userId, sign: slug });
    log.info({ userId, sign: slug }, 'подписка оформлена');

    await ctx.answerCallbackQuery(`Готово: ${signRu(slug)}`);
    await ctx.editMessageText(
      `✅ Подписка оформлена: ${signRu(slug)}.\n` +
        'Буду присылать гороскоп каждое утро. Управление — /me и /unsubscribe.',
    );

    // Сразу показать сегодняшний гороскоп (приятный UX + прогрев кэша).
    try {
      const date = todayInTz(config.TZ);
      const h = await getCachedOrFetch(db, slug, 'today', date);
      await ctx.reply(formatHoroscope(signRu(slug), h.text));
    } catch (error) {
      log.error({ error, sign: slug }, 'не удалось показать гороскоп при подписке');
      await ctx.reply('Гороскоп временно недоступен, пришлю утром 🌅');
    }
  });
}
