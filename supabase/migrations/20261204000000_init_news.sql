-- =============================================================================
-- Real Estate News: initial schema
-- Run this whole file in the Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe to run more than once (idempotent).
-- =============================================================================

-- 1. Table ---------------------------------------------------------------------
create table if not exists public.news (
  id          uuid        primary key default gen_random_uuid(),
  region      text        not null check (region in ('tamilnadu', 'india', 'world')),
  category    text        check (category is null or char_length(category) between 1 and 40),
  title       text        not null check (char_length(title)   between 1 and 300),
  summary     text        not null check (char_length(summary) between 1 and 5000),
  image_url   text        not null,                 -- public Supabase Storage URL
  image_path  text        not null,                 -- object path inside the news-images bucket
  link        text        not null check (link ~* '^https?://'),
  news_date   date        not null default ((now() at time zone 'Asia/Kolkata')::date), -- IST day it arrived
  created_at  timestamptz not null default now(),
  constraint news_region_link_key unique (region, link) -- same story never twice in one tab
);

comment on table  public.news           is 'Real estate stories sent daily by the ChatGPT agent via the MCP tool send_realestate_news.';
comment on column public.news.news_date is 'IST calendar date the story was received. Feed groups by this, newest first.';

-- Feed query: where region = $1 order by created_at desc, id desc
create index if not exists news_region_created_idx
  on public.news (region, created_at desc, id desc);

-- Daily cap count: where region = $1 and news_date = $2
create index if not exists news_region_date_idx
  on public.news (region, news_date);

-- 2. Hard cap: at most 10 stories per region per IST day --------------------------
-- The MCP endpoint has no auth, so this is the last line of defence against spam.
create or replace function public.enforce_news_daily_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  existing integer;
begin
  -- Serialize concurrent inserts for the same region + day.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('news:' || new.region || ':' || new.news_date::text)
  );

  select count(*) into existing
  from public.news
  where region = new.region and news_date = new.news_date;

  if existing >= 10 then
    raise exception 'daily_limit_reached'
      using errcode = 'P0001',
            detail  = format('Region %s already has %s stories for %s.', new.region, existing, new.news_date);
  end if;

  return new;
end;
$$;

drop trigger if exists news_daily_limit on public.news;
create trigger news_daily_limit
  before insert on public.news
  for each row execute function public.enforce_news_daily_limit();

-- 3. Security: public can READ, nobody but the server (secret key) can WRITE -----
alter table public.news enable row level security;

drop policy if exists "news_public_read" on public.news;
create policy "news_public_read"
  on public.news
  for select
  to anon, authenticated
  using (true);

-- Explicit grants (newer Supabase projects no longer grant these by default).
grant usage  on schema public to anon, authenticated, service_role;
grant select on public.news   to anon, authenticated;
revoke insert, update, delete, truncate on public.news from anon, authenticated;
grant all    on public.news   to service_role;

-- 4. Realtime: stream inserts to open browser tabs ------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'news'
  ) then
    alter publication supabase_realtime add table public.news;
  end if;
end;
$$;

-- 5. Storage bucket for images (public read, 10 MB max, images only) -----------
-- Uploads happen only from the server with the secret key, which bypasses
-- storage RLS, so no storage.objects policies are added on purpose.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'news-images',
  'news-images',
  true,
  10485760,
  array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 6. Quick check (optional): should return 0 rows and no error
-- select * from public.news order by created_at desc limit 5;
