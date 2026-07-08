import 'dotenv/config';
import { z } from 'zod';

/**
 * Схема переменных окружения. Валидируется один раз при старте.
 */
const envSchema = z.object({
  BOT_TOKEN: z.string().min(1, 'BOT_TOKEN обязателен (получить у @BotFather)'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL обязателен (postgres://user:pass@host:5432/db)'),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('debug'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  TZ: z.string().default('Europe/Moscow'),
  // Чат для алертов о сбоях (опционально). Пустая строка = не задан.
  ADMIN_CHAT_ID: z.preprocess(
    (v) => (v === '' || v == null ? undefined : v),
    z.coerce.number().int().optional(),
  ),
});

export type Config = z.infer<typeof envSchema>;

function loadConfig(): Config {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    // Логгер ещё не инициализирован (зависит от config) — пишем в stderr напрямую.
    console.error(`✖ Ошибка конфигурации окружения:\n${issues}`);
    process.exit(1);
  }

  return parsed.data;
}

export const config: Config = loadConfig();

// verbose: подтверждаем загрузку, маскируя секрет.
if (config.NODE_ENV !== 'test') {
  const masked = config.BOT_TOKEN ? `${config.BOT_TOKEN.slice(0, 4)}…` : '(пусто)';
  console.debug(
    `[config] загружен: NODE_ENV=${config.NODE_ENV} LOG_LEVEL=${config.LOG_LEVEL} TZ=${config.TZ} BOT_TOKEN=${masked}`,
  );
}
