-- Дата последней успешной рассылки подписчику (для идемпотентности за день)
alter table subscribers add column last_notified_date date;
