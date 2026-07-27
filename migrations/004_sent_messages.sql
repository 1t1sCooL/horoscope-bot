-- Идентификаторы отправленных сообщений — чтобы будущие правки можно было
-- удалять/редактировать (Telegram Bot API требует chat_id + message_id).
-- Ключ (target_id, date, sign): подписчику 1 сообщение на знак/день,
-- чату — по одному на каждый выбранный знак.
create table if not exists sent_messages (
  target_id  bigint not null, -- user_id (личка) или chat_id (группа/канал)
  date       date   not null,
  sign       text   not null,
  message_id bigint not null,
  created_at timestamptz not null default now(),
  primary key (target_id, date, sign)
);

create index if not exists idx_sent_messages_date on sent_messages (date);
