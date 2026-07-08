import { GrammyError } from 'grammy';

/**
 * Постоянная ли это ошибка доставки (нет смысла повторять, адресата надо
 * деактивировать): бот заблокирован/удалён, чат не найден/деактивирован.
 */
export function isBlockedError(error: unknown): boolean {
  if (!(error instanceof GrammyError)) return false;
  if (error.error_code === 403) return true; // bot blocked / kicked / user deactivated
  if (
    error.error_code === 400 &&
    /chat not found|group chat was (deactivated|migrated)|user is deactivated/i.test(
      error.description,
    )
  ) {
    return true;
  }
  return false;
}
