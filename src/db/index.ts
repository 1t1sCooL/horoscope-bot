export { getPool, closePool, type Executor } from './pool.js';
export { runMigrations } from './migrate.js';
export type { Subscriber, ChatConfig, ChatType, CachedHoroscope } from './types.js';

export {
  upsertSubscriber,
  getSubscriber,
  unsubscribe,
  listActiveSubscribers,
  markSubscriberNotified,
  updateSubscriberSchedule,
  type UpsertSubscriberInput,
  type ScheduleUpdate,
} from './repositories/subscribers.js';

export {
  upsertChat,
  getChat,
  setChatSigns,
  disableChat,
  listEnabledChats,
  markChatNotified,
  updateChatSchedule,
  type UpsertChatInput,
  type ChatScheduleUpdate,
} from './repositories/chats.js';

export {
  getCachedHoroscope,
  saveCachedHoroscope,
  type SaveCachedInput,
} from './repositories/cache.js';

export {
  recordSentMessage,
  listSentMessagesForDate,
  type SentMessage,
} from './repositories/sent-messages.js';
