-- Starting tables, storage bucket and the server-key check.
-- The server key is NOT in this file. On a new database, set it once by hand:
--   insert into public.tu_secret (secret) values ('<long random value>');

create extension if not exists pgcrypto with schema extensions;

create table public.tu_secret (
  id int primary key default 1,
  secret text not null
);

create table public.tu_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gstin text,
  contact_name text,
  whatsapp text,
  created_at timestamptz not null default now()
);

create table public.tu_engagements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.tu_clients(id) on delete cascade,
  service text not null,
  template text not null,
  period_label text not null,
  period_start date,
  period_end date,
  due_date date not null,
  status text not null default 'waiting' check (status in ('waiting','ready','in_prep','in_review','approved')),
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  assignee text default 'Riya (Article)',
  reviewer text default 'Amit (Senior)',
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index tu_engagements_client_id_idx on public.tu_engagements(client_id);

create table public.tu_items (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.tu_engagements(id) on delete cascade,
  key text not null,
  label text not null,
  hint text,
  kind text not null,
  required boolean not null default true,
  who text not null default 'client' check (who in ('client','firm')),
  status text not null default 'missing' check (status in ('missing','issue','ok')),
  note text,
  file_name text,
  file_path text,
  file_size int,
  file_hash text,
  meta jsonb,
  uploaded_at timestamptz,
  sort int not null default 0,
  unique (engagement_id, key)
);
create index tu_items_engagement_id_idx on public.tu_items(engagement_id);

create table public.tu_exceptions (
  id uuid primary key default gen_random_uuid(),
  engagement_id uuid not null references public.tu_engagements(id) on delete cascade,
  source text not null,
  severity text not null check (severity in ('high','medium','low')),
  title text not null,
  detail text,
  amount numeric,
  status text not null default 'open' check (status in ('open','resolved','accepted')),
  resolution_note text,
  resolved_by text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index tu_exceptions_engagement_id_idx on public.tu_exceptions(engagement_id);

create table public.tu_events (
  id bigint generated always as identity primary key,
  engagement_id uuid references public.tu_engagements(id) on delete cascade,
  actor text not null,
  kind text not null,
  message text not null,
  created_at timestamptz not null default now()
);
create index tu_events_engagement_id_idx on public.tu_events(engagement_id);

create function public.tu_check() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((current_setting('request.headers', true)::json ->> 'x-true-up-key') = (select secret from public.tu_secret where id = 1), false)
$$;
revoke execute on function public.tu_check() from public;
grant execute on function public.tu_check() to anon, authenticated, service_role;

alter table public.tu_secret enable row level security;
alter table public.tu_clients enable row level security;
alter table public.tu_engagements enable row level security;
alter table public.tu_items enable row level security;
alter table public.tu_exceptions enable row level security;
alter table public.tu_events enable row level security;

create policy tu_clients_server on public.tu_clients for all to anon using (public.tu_check()) with check (public.tu_check());
create policy tu_eng_server on public.tu_engagements for all to anon using (public.tu_check()) with check (public.tu_check());
create policy tu_items_server on public.tu_items for all to anon using (public.tu_check()) with check (public.tu_check());
create policy tu_exc_server on public.tu_exceptions for all to anon using (public.tu_check()) with check (public.tu_check());
create policy tu_events_server on public.tu_events for all to anon using (public.tu_check()) with check (public.tu_check());

grant select, insert, update, delete on public.tu_clients, public.tu_engagements, public.tu_items, public.tu_exceptions, public.tu_events to anon;

insert into storage.buckets (id, name, public) values ('true-up-docs', 'true-up-docs', false) on conflict (id) do nothing;
create policy tu_docs_select on storage.objects for select to anon using (bucket_id = 'true-up-docs' and public.tu_check());
create policy tu_docs_insert on storage.objects for insert to anon with check (bucket_id = 'true-up-docs' and public.tu_check());
create policy tu_docs_update on storage.objects for update to anon using (bucket_id = 'true-up-docs' and public.tu_check());
