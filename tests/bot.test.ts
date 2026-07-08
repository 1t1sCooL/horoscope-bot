import { describe, it, expect } from 'vitest';
import { makeBot, commandUpdate } from './helpers.js';

describe('bot/core', () => {
  it('/help отвечает справкой с командами', async () => {
    const { bot, sent } = await makeBot();
    await bot.handleUpdate(commandUpdate('/help'));
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toMatch(/Команды/);
  });

  it('на неизвестную команду не отвечает', async () => {
    const { bot, sent } = await makeBot();
    await bot.handleUpdate(commandUpdate('/unknown'));
    expect(sent).toHaveLength(0);
  });
});
