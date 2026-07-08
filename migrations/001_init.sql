-- Подписчики в личке
create table if not exists subscribers (
  user_id     bigint primary key,
  sign        text not null,
  period      text not null default 'today',
  tz          text not null default 'Europe/Moscow',
  notify_hour smallint not null default 9,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Чаты (группы/каналы), куда добавлен бот
create table if not exists chats (
  chat_id     bigint primary key,
  type        text not null,
  signs       jsonb not null default '[]'::jsonb,
  period      text not null default 'today',
  tz          text not null default 'Europe/Moscow',
  notify_hour smallint not null default 9,
  is_enabled  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Кэш гороскопов: одна запись на знак+период+дату
create table if not exists horoscope_cache (
  sign       text not null,
  period     text not null,
  date       date not null,
  title      text not null default '',
  text       text not null,
  source_url text not null,
  fetched_at timestamptz not null default now(),
  primary key (sign, period, date)
);

create index if not exists idx_subscribers_active on subscribers (is_active);
create index if not exists idx_chats_enabled on chats (is_enabled);
