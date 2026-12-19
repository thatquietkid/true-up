-- Privacy consent. A client agrees to a notice before their first upload and can withdraw at any time.
-- Error code TU403: the client has not agreed, or has withdrawn.

-- The firm must be able to prove what was shown and who agreed, so rows are added and never changed.
create table public.tu_consents (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.tu_clients(id) on delete cascade,
  engagement_id uuid not null references public.tu_engagements(id) on delete cascade,
  action text not null check (action in ('given','withdrawn')),
  person text not null,
  notice_version text not null,
  notice jsonb not null,
  created_at timestamptz not null default now()
);
create index tu_consents_client_id_idx on public.tu_consents(client_id, id desc);
create index tu_consents_engagement_id_idx on public.tu_consents(engagement_id);

alter table public.tu_consents enable row level security;
revoke all on public.tu_consents from anon, authenticated;
grant select, insert on public.tu_consents to anon;
create policy tu_consents_read on public.tu_consents for select to anon using (public.tu_check());
create policy tu_consents_add on public.tu_consents for insert to anon with check (public.tu_check());

-- Consent belongs to the client, so it covers all of their files. The newest row is the one that counts.
create function public.tu_latest_consent(p_client_id uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('action', action, 'person', person, 'notice_version', notice_version, 'at', created_at)
  from tu_consents where client_id = p_client_id order by id desc limit 1;
$$;

-- Used from the client's link. Pressing the button twice records one answer.
create function public.tu_give_consent(p_token text, p_person text, p_notice jsonb) returns void
language plpgsql set search_path = public as $$
declare e tu_engagements; v_last jsonb;
begin
  select * into e from tu_engagements where token = p_token;
  if not found then raise exception 'Link not found' using errcode = 'TU404'; end if;
  perform 1 from tu_clients where id = e.client_id for update;
  v_last := tu_latest_consent(e.client_id);
  if v_last->>'action' = 'given' and v_last->>'notice_version' = p_notice->>'version' then return; end if;
  insert into tu_consents (client_id, engagement_id, action, person, notice_version, notice)
  values (e.client_id, e.id, 'given', p_person, p_notice->>'version', p_notice);
  insert into tu_events (engagement_id, actor, kind, message)
  values (e.id, p_person, 'consent_given', 'Agreed to the privacy notice (version ' || (p_notice->>'version') || ')');
end $$;

create function public.tu_withdraw_consent(p_token text) returns void
language plpgsql set search_path = public as $$
declare e tu_engagements; v_last tu_consents;
begin
  select * into e from tu_engagements where token = p_token;
  if not found then raise exception 'Link not found' using errcode = 'TU404'; end if;
  perform 1 from tu_clients where id = e.client_id for update;
  select * into v_last from tu_consents where client_id = e.client_id order by id desc limit 1;
  if v_last.action is distinct from 'given' then return; end if;
  insert into tu_consents (client_id, engagement_id, action, person, notice_version, notice)
  values (e.client_id, e.id, 'withdrawn', v_last.person, v_last.notice_version, v_last.notice);
  insert into tu_events (engagement_id, actor, kind, message)
  values (e.id, v_last.person, 'consent_withdrawn', 'Withdrew consent. Stop using their documents, and delete any you are not required by law to keep');
end $$;

-- The same functions as before, now aware of consent.

create or replace function public.tu_get_engagement(p_id uuid default null, p_token text default null) returns jsonb
language sql stable set search_path = public as $$
  select to_jsonb(e) || jsonb_build_object(
    'client', to_jsonb(c),
    'consent', tu_latest_consent(c.id),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.sort), '[]') from tu_items i where i.engagement_id = e.id),
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.status <> 'open', array_position(array['high','medium','low'], x.severity), x.amount desc nulls last, x.id), '[]')
                   from tu_exceptions x where x.engagement_id = e.id),
    'events', (select coalesce(jsonb_agg(to_jsonb(v) order by v.id desc), '[]') from tu_events v where v.engagement_id = e.id))
  from tu_engagements e join tu_clients c on c.id = e.client_id
  where e.id = p_id or e.token = p_token;
$$;

create or replace function public.tu_client_view(p_token text) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'client_name', c.name, 'service', e.service, 'period_label', e.period_label, 'due_date', e.due_date,
    'consent', tu_latest_consent(c.id),
    'uploads_open', e.status in ('waiting','ready'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'key', i.key, 'label', i.label, 'hint', i.hint, 'required', i.required, 'status', i.status,
        'note', i.note, 'file_name', i.file_name, 'uploaded_at', i.uploaded_at) order by i.sort), '[]')
      from tu_items i where i.engagement_id = e.id and i.who = 'client'))
  from tu_engagements e join tu_clients c on c.id = e.client_id
  where e.token = p_token;
$$;

create or replace function public.tu_today_board(p_today date) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'token', e.token, 'client_name', c.name, 'whatsapp', c.whatsapp, 'service', e.service,
      'period_label', e.period_label, 'due_date', e.due_date, 'days_left', e.due_date - p_today,
      'status', e.status, 'assignee', e.assignee, 'reviewer', e.reviewer, 'recon_state', e.recon_state,
      'consent', coalesce(tu_latest_consent(c.id)->>'action', 'none'),
      'items_total', i.total, 'items_ok', i.ok, 'outstanding', i.outstanding,
      'open_exceptions', x.n, 'open_amount', x.amount) order by e.due_date, c.name), '[]')
  from tu_engagements e
  join tu_clients c on c.id = e.client_id
  cross join lateral (
    select count(*) filter (where required) as total,
           count(*) filter (where required and status = 'ok') as ok,
           coalesce(jsonb_agg(jsonb_build_object('key', key, 'label', label, 'who', who, 'status', status, 'note', note) order by sort)
                    filter (where status in ('issue','review') or (required and status <> 'ok')), '[]') as outstanding
    from tu_items where engagement_id = e.id) i
  cross join lateral (
    select count(*) as n, coalesce(sum(amount), 0) as amount
    from tu_exceptions where engagement_id = e.id and status = 'open') x;
$$;

create or replace function public.tu_record_upload(
  p_engagement_id uuid, p_key text, p_by text, p_status text, p_note text, p_file_name text, p_file_path text,
  p_file_size int, p_file_hash text, p_meta jsonb, p_actor text) returns jsonb
language plpgsql set search_path = public as $$
declare e tu_engagements; v_item tu_items;
begin
  e := tu_lock_engagement(p_engagement_id);
  if e.status not in ('waiting','ready') then
    raise exception 'Work has started on this file, so uploads are closed' using errcode = 'TU409';
  end if;
  select * into v_item from tu_items where engagement_id = p_engagement_id and key = p_key;
  if not found or (p_by = 'client' and v_item.who <> 'client') then
    raise exception 'This document is not on the checklist' using errcode = 'TU404';
  end if;
  if p_by = 'client' and tu_latest_consent(e.client_id)->>'action' is distinct from 'given' then
    raise exception 'Please read and accept the privacy notice first' using errcode = 'TU403';
  end if;
  if p_status not in ('ok','review','issue') then raise exception 'Invalid item status' using errcode = 'TU422'; end if;

  update tu_items set status = p_status, note = p_note, file_name = p_file_name, file_path = p_file_path,
    file_size = p_file_size, file_hash = p_file_hash, meta = p_meta, uploaded_at = now()
  where id = v_item.id;

  if v_item.kind in ('purchase_register','gstr2b') then perform tu_reset_recon(p_engagement_id); end if;

  insert into tu_events (engagement_id, actor, kind, message) values (p_engagement_id, p_actor, 'upload',
    v_item.label || ': ' || p_file_name || case p_status when 'ok' then ' passed its checks' when 'review' then ' needs a look. ' || coalesce(p_note, '') else ' needs fixing. ' || coalesce(p_note, '') end);
  perform tu_refresh_status(p_engagement_id);
  return tu_get_engagement(p_engagement_id);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('tu_latest_consent','tu_give_consent','tu_withdraw_consent')
  loop
    execute format('revoke execute on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;
