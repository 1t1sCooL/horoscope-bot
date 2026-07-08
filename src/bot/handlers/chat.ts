import type { Bot, Context } from 'grammy';
import type { Executor } from '../../db/index.js';
import { upsertChat, getChat, setChatSigns, disableChat } from '../../db/index.js';
import { isZodiacSign, signRu, resolveSign, ZODIAC_SLUGS } from '../../parser/index.js';
import type { ZodiacSign } from '../../parser/index.js';
import { createLogger } from '../../core/logger.js';
import { chatSignsKeyboard, CHAT_SIGN_PREFIX, CHAT_SIGNS_DONE } from '../keyboards.js';
import { isChatAdmin } from '../admin.js';

const log = createLogger('bot:chat');

/** Разобрать список знаков из текста (slug или рус. названия, через пробел/запятую). */
export function parseSignList(text: string): ZodiacSign[] {
  const found = new Set<ZodiacSign>();
  for (const token of text.split(/[\s,]+/)) {
    const sign = resolveSign(token);
    if (sign) found.add(sign);
  }
  return ZODIAC_SLUGS.filter((s) => found.has(s));
}

/** Хендлеры групп/каналов: добавление/удаление бота и настройка знаков. */
export function registerChatHandlers(bot: Bot<Context>, db: Executor): void {
  // Бота добавили/удалили из чата.
  bot.on('my_chat_member', async (ctx) => {
    const chat = ctx.chat;
    if (chat.type === 'private') return;
    const status = ctx.myChatMember.new_chat_member.status;

    if (status === 'member' || status === 'administrator') {
      await upsertChat(db, { chatId: chat.id, type: chat.type });
      log.info({ chatId: chat.id, type: chat.type, status }, 'бот добавлен в чат');
    } else if (status === 'left' || status === 'kicked') {
      await disableChat(db, chat.id);
      log.info({ chatId: chat.id, status }, 'бот удалён из чата');
    }
  });

  // Настройка знаков чата (только группы/супергруппы, только админ).
  bot.command('signs', async (ctx) => {
    const chat = ctx.chat;
    if (!chat || (chat.type !== 'group' && chat.type !== 'supergroup')) {
      await ctx.reply('Команда доступна только в группах (в канале — /signs овен, лев).');
      return;
    }
    if (!(await isChatAdmin(ctx))) {
      await ctx.reply('Настраивать знаки может только администратор.');
      return;
    }
    const cfg =
      (await getChat(db, chat.id)) ?? (await upsertChat(db, { chatId: chat.id, type: chat.type }));

    // Текстовая форма: /signs овен, лев — задаёт знаки без клавиатуры.
    const args = typeof ctx.match === 'string' ? ctx.match.trim() : '';
    if (args) {
      const signs = parseSignList(args);
      await setChatSigns(db, chat.id, signs);
      await ctx.reply(
        signs.length > 0
          ? `Готово. Публикую: ${signs.map(signRu).join(', ')}.`
          : 'Не распознал ни одного знака. Пример: /signs овен, лев.',
      );
      return;
    }

    await ctx.reply('Выбери знаки для публикации в этом чате:', {
      reply_markup: chatSignsKeyboard(cfg.signs),
    });
  });

  // Канал: команд с клавиатурой нет, поэтому знаки задаются текстом в посте канала.
  bot.on('channel_post', async (ctx) => {
    const text = ctx.msg?.text;
    if (!text || ctx.chat.type !== 'channel') return;
    const m = /^\/signs(?:@\S+)?(?:\s+([\s\S]+))?$/i.exec(text.trim());
    if (!m) return;

    const cfg =
      (await getChat(db, ctx.chat.id)) ??
      (await upsertChat(db, { chatId: ctx.chat.id, type: 'channel' }));
    const args = (m[1] ?? '').trim();

    if (!args) {
      const current = cfg.signs.length > 0 ? cfg.signs.map(signRu).join(', ') : '—';
      await ctx.reply(`Знаки канала: ${current}.\nЗадать: /signs овен, лев, рыбы.`);
      return;
    }

    const signs = parseSignList(args);
    await setChatSigns(db, ctx.chat.id, signs);
    log.info({ chatId: ctx.chat.id, signs }, 'канал: знаки заданы через channel_post');
    await ctx.reply(
      signs.length > 0
        ? `Готово. Публикую: ${signs.map(signRu).join(', ')}.`
        : 'Не распознал знаки. Пример: /signs овен, лев.',
    );
  });

  // Тоггл знака в чате.
  bot.callbackQuery(new RegExp(`^${CHAT_SIGN_PREFIX}(.+)$`), async (ctx) => {
    const slug = Array.isArray(ctx.match) ? ctx.match[1] : undefined;
    const chatId = ctx.chat?.id;
    if (!slug || !chatId || !isZodiacSign(slug)) {
      await ctx.answerCallbackQuery('Неизвестный знак');
      return;
    }
    if (!(await isChatAdmin(ctx))) {
      await ctx.answerCallbackQuery('Только для администраторов');
      return;
    }

    const cfg = await getChat(db, chatId);
    if (!cfg) {
      await ctx.answerCallbackQuery('Чат не настроен');
      return;
    }

    const set = new Set(cfg.signs);
    const added = !set.has(slug);
    if (added) set.add(slug);
    else set.delete(slug);
    const next = ZODIAC_SLUGS.filter((s) => set.has(s)); // сохраняем канонический порядок

    await setChatSigns(db, chatId, next);
    log.debug({ chatId, sign: slug, added }, 'csign toggle');
    await ctx.answerCallbackQuery(`${added ? '+' : '−'} ${signRu(slug)}`);
    await ctx.editMessageReplyMarkup({ reply_markup: chatSignsKeyboard(next) });
  });

  // Завершить настройку.
  bot.callbackQuery(CHAT_SIGNS_DONE, async (ctx) => {
    const chatId = ctx.chat?.id;
    if (!chatId) return;
    const cfg = await getChat(db, chatId);
    const names = cfg && cfg.signs.length > 0 ? cfg.signs.map(signRu).join(', ') : '—';
    await ctx.answerCallbackQuery('Сохранено');
    await ctx.editMessageText(`Готово. В этом чате публикую: ${names}.`);
  });
}
