-- Дата последней успешной публикации в чат (идемпотентность за день)
alter table chats add column last_notified_date date;
