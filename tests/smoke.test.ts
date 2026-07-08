import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

describe('каркас проекта', () => {
  beforeAll(() => {
    vi.stubEnv('BOT_TOKEN', 'test-token');
    vi.stubEnv('DATABASE_URL', 'postgres://u:p@localhost:5432/db');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('LOG_LEVEL', 'silent');
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('конфиг загружается при валидном окружении', async () => {
    const { config } = await import('../src/config/env.js');
    expect(config.BOT_TOKEN).toBe('test-token');
    expect(config.NODE_ENV).toBe('test');
  });

  it('логгер импортируется без ошибок', async () => {
    const { logger, createLogger } = await import('../src/core/logger.js');
    expect(logger).toBeDefined();
    expect(typeof createLogger('test').info).toBe('function');
  });
});
