import { pino, type Logger } from 'pino';

// Логгер намеренно НЕ зависит от валидированного config: логирование —
// базовая инфраструктура и не должно ломаться из-за отсутствия BOT_TOKEN.
// Читаем только свои две настройки напрямую из окружения.
const nodeEnv = process.env.NODE_ENV ?? 'development';
const isDev = nodeEnv === 'development';
const level = process.env.LOG_LEVEL ?? (nodeEnv === 'test' ? 'silent' : 'debug');

/**
 * Корневой логгер. В development — человекочитаемый вывод через pino-pretty,
 * в остальных окружениях — структурированный JSON.
 */
export const logger: Logger = pino({
  level,
  ...(isDev
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:HH:MM:ss',
            ignore: 'pid,hostname',
          },
        },
      }
    : {}),
});

/**
 * Дочерний логгер с меткой модуля: createLogger('parser').
 */
export function createLogger(scope: string): Logger {
  return logger.child({ module: scope });
}
