// Значения окружения для тестов. Выполняется до импорта тестируемых модулей,
// поэтому config-валидация (zod) проходит без реальных секретов.
process.env.NODE_ENV ??= 'test';
process.env.LOG_LEVEL ??= 'silent';
process.env.BOT_TOKEN ??= 'test-token';
process.env.DATABASE_URL ??= 'postgres://user:pass@localhost:5432/db';
