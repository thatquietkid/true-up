-- Workflow side: engagement, review and activity log.
-- Every change runs in one function, so a status change and its log entry are saved together or not at all.
-- Functions are SECURITY INVOKER: row level security (tu_check) still applies to each of them.
-- Error codes read by the server: TU404 not found, TU409 not allowed in this state, TU422 bad input.

-- Security ---------------------------------------------------------------

revoke all on public.tu_secret from anon, authenticated;
revoke all on public.tu_clients, public.tu_engagements, public.tu_items, public.tu_exceptions, public.tu_events from authenticated;
revoke truncate, references, trigger on public.tu_clients, public.tu_engagements, public.tu_items, public.tu_exceptions from anon;

-- The activity log can be added to and read, never edited.
revoke all on public.tu_events from anon;
grant select, insert on public.tu_events to anon;
drop policy tu_events_server on public.tu_events;
create policy tu_events_read on public.tu_events for select to anon using (public.tu_check());
create policy tu_events_add on public.tu_events for insert to anon with check (public.tu_check());

-- Uploaded files are never overwritten: each upload gets its own path.
drop policy tu_docs_update on storage.objects;
update storage.buckets set file_size_limit = 4194304 where id = 'true-up-docs';

-- Schema -----------------------------------------------------------------

alter table public.tu_engagements
  add column prepared_by text,
  add column recon_state text not null default 'none' check (recon_state in ('none','pending','done'));

-- review: the document came with a warning, and staff must confirm it.
alter table public.tu_items drop constraint tu_items_status_check;
alter table public.tu_items add constraint tu_items_status_check check (status in ('missing','issue','review','ok'));

create unique index tu_engagements_one_per_period on public.tu_engagements (client_id, template, period_start);

-- Helpers ----------------------------------------------------------------

create function public.tu_lock_engagement(p_id uuid) returns public.tu_engagements
language plpgsql set search_path = public as $$
declare e public.tu_engagements;
begin
  select * into e from tu_engagements where id = p_id for update;
  if not found then raise exception 'File not found' using errcode = 'TU404'; end if;
  return e;
end $$;

-- Waiting <-> Ready. A file is ready only when nothing is outstanding and no reconciliation is owed.
-- Outstanding: a required document that is not ok, or an optional one that needs fixing or confirming.
create function public.tu_refresh_status(p_id uuid) returns text
language plpgsql set search_path = public as $$
declare e tu_engagements; v_new text;
begin
  e := tu_lock_engagement(p_id);
  if e.status not in ('waiting','ready') then return e.status; end if;
  v_new := case when e.recon_state <> 'pending'
                 and not exists (select 1 from tu_items where engagement_id = p_id and (status in ('issue','review') or (required and status <> 'ok')))
                then 'ready' else 'waiting' end;
  if v_new <> e.status then
    update tu_engagements set status = v_new where id = p_id;
    insert into tu_events (engagement_id, actor, kind, message) values (p_id, 'True-up', 'status',
      case v_new when 'ready' then 'All documents are in and checked. Ready to start' else 'Waiting on client again' end);
  end if;
  return v_new;
end $$;

-- Call after a purchase register or GSTR-2B changes: a match is owed once both are ok.
create function public.tu_reset_recon(p_engagement_id uuid) returns void
language sql set search_path = public as $$
  update tu_engagements set recon_state =
    case when (select count(distinct kind) from tu_items where engagement_id = p_engagement_id
               and kind in ('purchase_register','gstr2b') and status = 'ok') = 2 then 'pending' else 'none' end
  where id = p_engagement_id;
$$;

-- Engagement -------------------------------------------------------------

create function public.tu_create_client(p_name text, p_gstin text, p_contact_name text, p_whatsapp text) returns jsonb
language sql set search_path = public as $$
  insert into tu_clients (name, gstin, contact_name, whatsapp)
  values (p_name, p_gstin, p_contact_name, p_whatsapp)
  returning to_jsonb(tu_clients);
$$;

create function public.tu_list_clients() returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.name), '[]') from tu_clients c;
$$;

create function public.tu_get_engagement(p_id uuid default null, p_token text default null) returns jsonb
language sql stable set search_path = public as $$
  select to_jsonb(e) || jsonb_build_object(
    'client', to_jsonb(c),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.sort), '[]') from tu_items i where i.engagement_id = e.id),
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.status <> 'open', array_position(array['high','medium','low'], x.severity), x.amount desc nulls last, x.id), '[]')
                   from tu_exceptions x where x.engagement_id = e.id),
    'events', (select coalesce(jsonb_agg(to_jsonb(v) order by v.id desc), '[]') from tu_events v where v.engagement_id = e.id))
  from tu_engagements e join tu_clients c on c.id = e.client_id
  where e.id = p_id or e.token = p_token;
$$;

-- What the client's upload link may show. No ids, staff names, exceptions or log.
create function public.tu_client_view(p_token text) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'client_name', c.name, 'service', e.service, 'period_label', e.period_label, 'due_date', e.due_date,
    'uploads_open', e.status in ('waiting','ready'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'key', i.key, 'label', i.label, 'hint', i.hint, 'required', i.required, 'status', i.status,
        'note', i.note, 'file_name', i.file_name, 'uploaded_at', i.uploaded_at) order by i.sort), '[]')
      from tu_items i where i.engagement_id = e.id and i.who = 'client'))
  from tu_engagements e join tu_clients c on c.id = e.client_id
  where e.token = p_token;
$$;

create function public.tu_today_board(p_today date) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'token', e.token, 'client_name', c.name, 'whatsapp', c.whatsapp, 'service', e.service,
      'period_label', e.period_label, 'due_date', e.due_date, 'days_left', e.due_date - p_today,
      'status', e.status, 'assignee', e.assignee, 'reviewer', e.reviewer, 'recon_state', e.recon_state,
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

create function public.tu_open_engagement(
  p_client_id uuid, p_service text, p_template text, p_period_label text, p_period_start date, p_period_end date,
  p_due_date date, p_assignee text, p_reviewer text, p_items jsonb, p_actor text) returns jsonb
language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  if not exists (select 1 from tu_clients where id = p_client_id) then
    raise exception 'Client not found' using errcode = 'TU404';
  end if;
  begin
    insert into tu_engagements (client_id, service, template, period_label, period_start, period_end, due_date, assignee, reviewer)
    values (p_client_id, p_service, p_template, p_period_label, p_period_start, p_period_end, p_due_date, p_assignee, p_reviewer)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'This client already has a file for this service and period' using errcode = 'TU409';
  end;
  insert into tu_items (engagement_id, key, label, hint, kind, required, who, sort)
  select v_id, t.i->>'key', t.i->>'label', t.i->>'hint', t.i->>'kind', (t.i->>'required')::boolean, t.i->>'who', t.ord::int
  from jsonb_array_elements(p_items) with ordinality as t(i, ord);
  insert into tu_events (engagement_id, actor, kind, message)
  values (v_id, p_actor, 'opened', 'Opened ' || p_service || ' for ' || p_period_label);
  return tu_get_engagement(v_id);
end $$;

create function public.tu_record_upload(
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

-- The hashes name the two files that were compared. If either was replaced meanwhile, the result is stale and ignored.
-- A difference that was already settled, and is still there, keeps its resolution.
create function public.tu_save_exceptions(
  p_engagement_id uuid, p_register_hash text, p_gstr2b_hash text, p_exceptions jsonb) returns jsonb
language plpgsql set search_path = public as $$
declare e tu_engagements; v_open int;
begin
  e := tu_lock_engagement(p_engagement_id);
  if e.recon_state <> 'pending'
     or not exists (select 1 from tu_items where engagement_id = e.id and kind = 'purchase_register' and status = 'ok' and file_hash = p_register_hash)
     or not exists (select 1 from tu_items where engagement_id = e.id and kind = 'gstr2b' and status = 'ok' and file_hash = p_gstr2b_hash) then
    return tu_get_engagement(e.id);
  end if;

  delete from tu_exceptions x where x.engagement_id = e.id and not exists (
    select 1 from jsonb_array_elements(p_exceptions) n
    where n->>'source' = x.source and n->>'title' = x.title and (n->>'amount')::numeric is not distinct from x.amount);
  insert into tu_exceptions (engagement_id, source, severity, title, amount, status)
  select e.id, n->>'source', n->>'severity', n->>'title', (n->>'amount')::numeric, 'open'
  from jsonb_array_elements(p_exceptions) n
  where not exists (
    select 1 from tu_exceptions x where x.engagement_id = e.id
      and x.source = n->>'source' and x.title = n->>'title' and x.amount is not distinct from (n->>'amount')::numeric);

  select count(*) into v_open from tu_exceptions where engagement_id = e.id and status = 'open';
  update tu_engagements set recon_state = 'done' where id = e.id;
  insert into tu_events (engagement_id, actor, kind, message)
  values (e.id, 'True-up', 'reconciled', 'Matched purchase register with GSTR-2B: ' || v_open || ' to review');
  perform tu_refresh_status(e.id);
  return tu_get_engagement(e.id);
end $$;

-- Staff ask for a document again. The file goes back to Waiting and the client sees the note.
create function public.tu_request_document(p_engagement_id uuid, p_key text, p_note text, p_actor text) returns jsonb
language plpgsql set search_path = public as $$
declare e tu_engagements; v_item tu_items;
begin
  e := tu_lock_engagement(p_engagement_id);
  if e.status not in ('waiting','ready','in_prep') then
    raise exception 'Send the file back to prep before asking for documents' using errcode = 'TU409';
  end if;
  update tu_items set status = 'issue', note = p_note where engagement_id = e.id and key = p_key returning * into v_item;
  if not found then raise exception 'This document is not on the checklist' using errcode = 'TU404'; end if;
  update tu_engagements set
    status = 'waiting',
    recon_state = case when v_item.kind in ('purchase_register','gstr2b') then 'none' else recon_state end
  where id = e.id;
  insert into tu_events (engagement_id, actor, kind, message)
  values (e.id, p_actor, 'requested', 'Asked again for ' || v_item.label || ': ' || p_note);
  return tu_get_engagement(e.id);
end $$;

-- Staff accept a document that came with a warning. A failed or missing one cannot be waved through.
create function public.tu_confirm_document(p_engagement_id uuid, p_key text, p_note text, p_actor text) returns jsonb
language plpgsql set search_path = public as $$
declare e tu_engagements; v_item tu_items;
begin
  e := tu_lock_engagement(p_engagement_id);
  select * into v_item from tu_items where engagement_id = e.id and key = p_key;
  if not found then raise exception 'This document is not on the checklist' using errcode = 'TU404'; end if;
  if v_item.status <> 'review' then
    raise exception 'Only a document with a warning can be confirmed' using errcode = 'TU409';
  end if;
  update tu_items set status = 'ok' where id = v_item.id;
  if v_item.kind in ('purchase_register','gstr2b') then perform tu_reset_recon(e.id); end if;
  insert into tu_events (engagement_id, actor, kind, message)
  values (e.id, p_actor, 'confirmed', 'Confirmed ' || v_item.label || ': ' || p_note);
  perform tu_refresh_status(e.id);
  return tu_get_engagement(e.id);
end $$;

-- Review -----------------------------------------------------------------

create function public.tu_move(p_engagement_id uuid, p_action text, p_actor text, p_note text default null) returns jsonb
language plpgsql set search_path = public as $$
declare e tu_engagements; v_from text; v_to text; v_msg text; v_open int;
begin
  e := tu_lock_engagement(p_engagement_id);
  select m.f, m.t, m.msg into v_from, v_to, v_msg from (values
    ('start',     'ready',     'in_prep',   'Started prep'),
    ('submit',    'in_prep',   'in_review', 'Sent for review'),
    ('send_back', 'in_review', 'in_prep',   'Sent back to prep'),
    ('approve',   'in_review', 'approved',  'Approved')) as m(a, f, t, msg) where m.a = p_action;
  if not found then raise exception 'Unknown action' using errcode = 'TU422'; end if;
  if e.status <> v_from then
    raise exception 'This file is %, so it cannot do that now', replace(e.status, '_', ' ') using errcode = 'TU409';
  end if;
  if p_action in ('submit','approve') then
    select count(*) into v_open from tu_exceptions where engagement_id = e.id and status = 'open';
    if v_open > 0 then
      raise exception 'Settle the % open exception(s) first', v_open using errcode = 'TU409';
    end if;
  end if;
  if p_action = 'send_back' and coalesce(trim(p_note), '') = '' then
    raise exception 'Say what needs to change' using errcode = 'TU422';
  end if;
  if p_action = 'approve' and lower(trim(p_actor)) = lower(trim(e.prepared_by)) then
    raise exception 'The person who prepared this file cannot approve it' using errcode = 'TU409';
  end if;

  update tu_engagements set status = v_to,
    prepared_by = case when p_action = 'submit' then p_actor else prepared_by end,
    approved_by = case when p_action = 'approve' then p_actor end,
    approved_at = case when p_action = 'approve' then now() end
  where id = e.id;
  insert into tu_events (engagement_id, actor, kind, message)
  values (e.id, p_actor, p_action, v_msg || coalesce(': ' || nullif(trim(p_note), ''), ''));
  return tu_get_engagement(e.id);
end $$;

create function public.tu_settle_exception(p_exception_id uuid, p_status text, p_note text, p_actor text) returns jsonb
language plpgsql set search_path = public as $$
declare e tu_engagements; x tu_exceptions;
begin
  select * into x from tu_exceptions where id = p_exception_id;
  if not found then raise exception 'Exception not found' using errcode = 'TU404'; end if;
  e := tu_lock_engagement(x.engagement_id);
  if e.status <> 'in_prep' then
    raise exception 'Exceptions can only be changed while the file is in prep' using errcode = 'TU409';
  end if;
  if p_status not in ('resolved','accepted','open') or coalesce(trim(p_note), '') = '' then
    raise exception 'A decision and a note are needed' using errcode = 'TU422';
  end if;
  update tu_exceptions set status = p_status,
    resolution_note = case when p_status <> 'open' then p_note end,
    resolved_by = case when p_status <> 'open' then p_actor end,
    resolved_at = case when p_status <> 'open' then now() end
  where id = x.id;
  insert into tu_events (engagement_id, actor, kind, message) values (e.id, p_actor, 'exception_' || p_status,
    case p_status when 'resolved' then 'Resolved' when 'accepted' then 'Accepted' else 'Reopened' end || ' "' || x.title || '": ' || p_note);
  return tu_get_engagement(e.id);
end $$;

-- Only the server's role may call these.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('tu_lock_engagement','tu_refresh_status','tu_create_client','tu_list_clients','tu_get_engagement','tu_client_view',
      'tu_today_board','tu_open_engagement','tu_record_upload','tu_save_exceptions','tu_request_document','tu_confirm_document','tu_reset_recon','tu_move','tu_settle_exception')
  loop
    execute format('revoke execute on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;
