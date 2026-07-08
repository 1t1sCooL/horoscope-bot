import cron, { type ScheduledTask } from 'node-cron';
import { runMorningBroadcast, type BroadcastDeps } from '../services/index.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('scheduler');

// Каждый час в :00. Таймзону учитываем внутри рассылки по каждому подписчику,
// поэтому сам крон может быть в любой TZ — важно лишь срабатывать ежечасно.
const HOURLY = '0 * * * *';

/** Запустить ежечасный планировщик утренней рассылки. */
export function startScheduler(deps: BroadcastDeps): ScheduledTask {
  log.info({ cron: HOURLY }, 'планировщик запущен');
  return cron.schedule(HOURLY, () => {
    runMorningBroadcast(deps).catch((error) => log.error({ error }, 'ошибка прогона рассылки'));
  });
}

/** Остановить планировщик. */
export async function stopScheduler(task: ScheduledTask): Promise<void> {
  await task.stop();
  log.info('планировщик остановлен');
}
