import { describe, it, expect } from 'vitest';
import {
  makeBot,
  myChatMemberUpdate,
  chatCommandUpdate,
  chatCallbackUpdate,
  channelPostUpdate,
} from './helpers.js';
import { getChat, listEnabledChats } from '../src/db/index.js';

describe('чаты: членство и настройка', () => {
  it('добавление бота создаёт активный чат, удаление отключает', async () => {
    const { bot, db } = await makeBot();

    await bot.handleUpdate(myChatMemberUpdate('administrator', -100500, 'supergroup'));
    let cfg = await getChat(db, -100500);
    expect(cfg?.isEnabled).toBe(true);
    expect(cfg?.type).toBe('supergroup');
    expect(await listEnabledChats(db)).toHaveLength(1);

    await bot.handleUpdate(myChatMemberUpdate('kicked', -100500, 'supergroup'));
    cfg = await getChat(db, -100500);
    expect(cfg?.isEnabled).toBe(false);
    expect(await listEnabledChats(db)).toHaveLength(0);
  });

  it('/signs показывает клавиатуру, csign-тоггл меняет знаки (канонический порядок)', async () => {
    const { bot, db, sent } = await makeBot();
    await bot.handleUpdate(myChatMemberUpdate('member', -100600, 'group'));

    await bot.handleUpdate(chatCommandUpdate('/signs', -100600, 'group'));
    const buttons = sent.at(-1)?.reply_markup?.inline_keyboard?.flat() ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(12);

    await bot.handleUpdate(chatCallbackUpdate('csign:leo', -100600, 'group'));
    expect((await getChat(db, -100600))?.signs).toEqual(['leo']);

    await bot.handleUpdate(chatCallbackUpdate('csign:aries', -100600, 'group'));
    expect((await getChat(db, -100600))?.signs).toEqual(['aries', 'leo']);

    await bot.handleUpdate(chatCallbackUpdate('csign:leo', -100600, 'group'));
    expect((await getChat(db, -100600))?.signs).toEqual(['aries']);
  });

  it('/signs с аргументами задаёт знаки в группе', async () => {
    const { bot, db } = await makeBot();
    await bot.handleUpdate(myChatMemberUpdate('member', -100610, 'group'));
    await bot.handleUpdate(chatCommandUpdate('/signs овен, лев', -100610, 'group'));
    expect((await getChat(db, -100610))?.signs).toEqual(['aries', 'leo']);
  });

  it('channel_post /signs задаёт знаки канала (рус. названия)', async () => {
    const { bot, db } = await makeBot();
    await bot.handleUpdate(channelPostUpdate('/signs козерог, рыбы', -100620));
    const cfg = await getChat(db, -100620);
    expect(cfg?.type).toBe('channel');
    expect(cfg?.signs).toEqual(['capricorn', 'pisces']);
  });
});
