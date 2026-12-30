-- The client area and studio, stage 1. Full plan: docs/client-portal.md.
-- The rule behind every line here: the DATABASE decides who sees what. The website reads as the signed-in person, never
-- with the all-powerful server key, so a mistake in a page cannot show one client another client's things.
--   staff   = Ben. Counts only when the second sign-in step has been passed (aal2).
--   owner   = everything for their own company.
--   member  = project, files and project messages for their own company. No billing.
--   finance = billing messages (and invoices, stage 2) for their own company. No project or files.

-- 1. Nothing is open by default --------------------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- 2. Tables -----------------------------------------------------------------------------------------------------------
create table public.cp_staff (user_id uuid primary key references auth.users(id) on delete cascade, name text not null);

create table public.cp_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  status text not null default 'setup' check (status in ('setup','active','paused','finished','closed')),
  created_at timestamptz not null default now()
);

create table public.cp_members (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.cp_clients(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  email text not null check (email = lower(email) and length(email) <= 200),
  name text not null check (length(name) between 1 and 80),
  role text not null check (role in ('owner','member','finance')),
  invited_at timestamptz not null default now(),
  last_seen_at timestamptz,
  removed_at timestamptz,
  unique (client_id, id)
);
create unique index cp_members_live_email on public.cp_members (client_id, email) where removed_at is null;
create index cp_members_user on public.cp_members (user_id) where removed_at is null;

create table public.cp_projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.cp_clients(id) on delete cascade,
  title text not null check (length(title) between 1 and 160),
  step smallint not null default 1 check (step between 1 and 3),
  focus text check (length(focus) <= 160),
  published_at timestamptz,
  unique (client_id, id)
);
-- Every row below carries its client, and the pair (client, project) must match: a row can never point across clients.
create table public.cp_milestones (
  id uuid primary key default gen_random_uuid(), client_id uuid not null, project_id uuid not null,
  step smallint not null check (step between 1 and 3), position int not null default 0,
  title text not null check (length(title) between 1 and 200), due date, moved_reason text check (length(moved_reason) <= 500),
  status text not null default 'next' check (status in ('done','now','next')),
  foreign key (client_id, project_id) references public.cp_projects(client_id, id) on delete cascade
);
create table public.cp_scores (
  id bigint generated always as identity primary key, client_id uuid not null, project_id uuid not null,
  area smallint not null check (area between 1 and 10), today smallint not null check (today between 0 and 10), target smallint not null check (target between 0 and 10),
  published_at timestamptz not null default now(),
  foreign key (client_id, project_id) references public.cp_projects(client_id, id) on delete cascade
);
create table public.cp_updates (
  id uuid primary key default gen_random_uuid(), client_id uuid not null, project_id uuid not null,
  done text not null default '' check (length(done) <= 4000), next text not null default '' check (length(next) <= 4000), risk text not null default '' check (length(risk) <= 4000),
  video_url text check (video_url ~ '^https://' and length(video_url) <= 500), published_at timestamptz not null default now(),
  foreign key (client_id, project_id) references public.cp_projects(client_id, id) on delete cascade
);
create table public.cp_needs (
  id uuid primary key default gen_random_uuid(), client_id uuid not null, project_id uuid not null,
  what text not null check (length(what) between 1 and 300), due date, published_at timestamptz, done_at timestamptz, done_by uuid references auth.users(id) on delete set null,
  foreign key (client_id, project_id) references public.cp_projects(client_id, id) on delete cascade
);
-- Two-way messages. A thread is about the project (owner, member) or billing (owner, finance).
create table public.cp_threads (
  id uuid primary key default gen_random_uuid(), client_id uuid not null references public.cp_clients(id) on delete cascade,
  topic text not null check (topic in ('project','billing')), subject text not null check (length(subject) between 1 and 160),
  status text not null default 'waiting_ben' check (status in ('waiting_ben','waiting_client','closed')),
  created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), last_at timestamptz not null default now(),
  unique (client_id, id)
);
create table public.cp_messages (
  id uuid primary key default gen_random_uuid(), client_id uuid not null, thread_id uuid not null,
  author_id uuid references auth.users(id) on delete set null, author_name text not null, from_staff boolean not null,
  body text not null check (length(body) between 1 and 8000), created_at timestamptz not null default now(),
  foreign key (client_id, thread_id) references public.cp_threads(client_id, id) on delete cascade
);
create index cp_messages_thread on public.cp_messages (thread_id, created_at);
create table public.cp_reads (
  user_id uuid not null references auth.users(id) on delete cascade, thread_id uuid not null references public.cp_threads(id) on delete cascade,
  read_at timestamptz not null default now(), primary key (user_id, thread_id)
);
create table public.cp_files (
  id uuid primary key default gen_random_uuid(), client_id uuid not null references public.cp_clients(id) on delete cascade, thread_id uuid,
  name text not null check (length(name) between 1 and 200), mime text not null, size_bytes bigint not null check (size_bytes between 1 and 52428800),
  path text not null unique, from_staff boolean not null, uploaded_by uuid references auth.users(id) on delete set null,
  state text not null default 'checking' check (state in ('checking','ready','blocked')), published_at timestamptz, created_at timestamptz not null default now(),
  check (path like client_id::text || '/%'),
  foreign key (client_id, thread_id) references public.cp_threads(client_id, id) on delete cascade
);
-- Staff only: unpublished work and private notes live in their own tables, so no page can send them out by accident.
create table public.cp_drafts (project_id uuid primary key references public.cp_projects(id) on delete cascade, data jsonb not null default '{}', updated_at timestamptz not null default now());
create table public.cp_private_notes (client_id uuid primary key references public.cp_clients(id) on delete cascade, body text not null default '', updated_at timestamptz not null default now());
-- Server only: the record of who did what, and sign-in tries.
create table public.cp_audit (
  id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid, client_id uuid,
  action text not null, item text, item_id text, detail jsonb not null default '{}'
);
create table public.cp_login_tries (id bigint generated always as identity primary key, email_hash text not null, ip_hash text not null, kind text not null check (kind in ('send','wrong')), at timestamptz not null default now());
create index cp_login_tries_email on public.cp_login_tries (email_hash, at desc);
create index cp_login_tries_ip on public.cp_login_tries (ip_hash, at desc);

-- 3. Who is asking ---------------------------------------------------------------------------------------------------
create function public.cp_is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' and exists (select 1 from public.cp_staff s where s.user_id = (select auth.uid()));
$$;
-- Looked up on every request, so taking someone's access away works at once, even while they are signed in.
create function public.cp_role(p_client uuid) returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.cp_members m join public.cp_clients c on c.id = m.client_id
  where m.client_id = p_client and m.user_id = (select auth.uid()) and m.removed_at is null and c.status not in ('setup','closed') limit 1;
$$;
create function public.cp_sees_topic(p_client uuid, p_topic text) returns boolean language sql stable set search_path = '' as $$
  select case p_topic when 'project' then public.cp_role(p_client) in ('owner','member') when 'billing' then public.cp_role(p_client) in ('owner','finance') else false end;
$$;

-- 4. The locks -------------------------------------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['cp_staff','cp_clients','cp_members','cp_projects','cp_milestones','cp_scores','cp_updates','cp_needs','cp_threads','cp_messages','cp_reads','cp_files','cp_drafts','cp_private_notes','cp_audit','cp_login_tries'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  -- Staff manage these directly. Messages, scores and updates are never edited once sent; the audit log is never written by hand.
  foreach t in array array['cp_clients','cp_members','cp_projects','cp_milestones','cp_needs','cp_files','cp_drafts','cp_private_notes'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy staff_all on public.%I for all to authenticated using ((select public.cp_is_staff())) with check ((select public.cp_is_staff()))', t);
  end loop;
  foreach t in array array['cp_scores','cp_updates','cp_threads','cp_messages','cp_audit'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select public.cp_is_staff()))', t);
  end loop;
end $$;
grant select on public.cp_reads to authenticated;

create policy client_read on public.cp_clients for select to authenticated using (public.cp_role(id) is not null);
create policy client_read on public.cp_members for select to authenticated using (removed_at is null and (user_id = (select auth.uid()) or public.cp_role(client_id) = 'owner'));
create policy client_read on public.cp_projects for select to authenticated using (published_at is not null and public.cp_sees_topic(client_id, 'project'));
create policy client_read on public.cp_milestones for select to authenticated using (public.cp_sees_topic(client_id, 'project') and exists (select 1 from public.cp_projects p where p.id = project_id and p.published_at is not null));
create policy client_read on public.cp_scores for select to authenticated using (public.cp_sees_topic(client_id, 'project'));
create policy client_read on public.cp_updates for select to authenticated using (public.cp_sees_topic(client_id, 'project'));
create policy client_read on public.cp_needs for select to authenticated using (published_at is not null and public.cp_sees_topic(client_id, 'project'));
create policy client_read on public.cp_threads for select to authenticated using (public.cp_sees_topic(client_id, topic));
create policy client_read on public.cp_messages for select to authenticated using (exists (select 1 from public.cp_threads t where t.id = thread_id and t.client_id = cp_messages.client_id and public.cp_sees_topic(t.client_id, t.topic)));
create policy client_read on public.cp_files for select to authenticated using (
  state = 'ready' and published_at is not null and (
    (thread_id is null and public.cp_sees_topic(client_id, 'project'))
    or exists (select 1 from public.cp_threads t where t.id = thread_id and public.cp_sees_topic(t.client_id, t.topic))));
create policy own_read on public.cp_reads for select to authenticated using (user_id = (select auth.uid()));

-- 5. What people can do. Clients never write to a table; they call these, and each one checks who is asking. ----------
create function public.cp_sender(p_client uuid, p_topic text, out staff boolean, out name text) language plpgsql stable security definer set search_path = '' as $$
begin
  staff := public.cp_is_staff();
  if staff then select s.name into name from public.cp_staff s where s.user_id = auth.uid();
  elsif public.cp_sees_topic(p_client, p_topic) then select m.name into name from public.cp_members m where m.client_id = p_client and m.user_id = auth.uid() and m.removed_at is null;
  end if;
  if name is null then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;

create function public.cp_start_thread(p_client uuid, p_topic text, p_subject text, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s record; t uuid;
begin
  select * into s from public.cp_sender(p_client, p_topic);
  if not s.staff and (select count(*) from public.cp_messages where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 60 then raise exception 'too many messages' using errcode = 'P0001'; end if;
  insert into public.cp_threads (client_id, topic, subject, status, created_by) values (p_client, p_topic, btrim(p_subject), case when s.staff then 'waiting_client' else 'waiting_ben' end, auth.uid()) returning id into t;
  insert into public.cp_messages (client_id, thread_id, author_id, author_name, from_staff, body) values (p_client, t, auth.uid(), s.name, s.staff, btrim(p_body));
  return t;
end $$;

create function public.cp_reply(p_thread uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s record; t public.cp_threads%rowtype; m uuid;
begin
  select * into t from public.cp_threads where id = p_thread;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into s from public.cp_sender(t.client_id, t.topic);
  if not s.staff and (select count(*) from public.cp_messages where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 60 then raise exception 'too many messages' using errcode = 'P0001'; end if;
  insert into public.cp_messages (client_id, thread_id, author_id, author_name, from_staff, body) values (t.client_id, t.id, auth.uid(), s.name, s.staff, btrim(p_body)) returning id into m;
  update public.cp_threads set last_at = now(), status = case when s.staff then 'waiting_client' else 'waiting_ben' end where id = t.id;
  return m;
end $$;

create function public.cp_close_thread(p_thread uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.cp_threads%rowtype;
begin
  select * into t from public.cp_threads where id = p_thread;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  perform public.cp_sender(t.client_id, t.topic);
  update public.cp_threads set status = 'closed' where id = t.id;
end $$;

create function public.cp_mark_read(p_thread uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.cp_threads%rowtype;
begin
  select * into t from public.cp_threads where id = p_thread;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  perform public.cp_sender(t.client_id, t.topic);
  insert into public.cp_reads (user_id, thread_id) values (auth.uid(), p_thread) on conflict (user_id, thread_id) do update set read_at = now();
end $$;

create function public.cp_need_done(p_need uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.cp_needs n set done_at = now(), done_by = auth.uid() where n.id = p_need and n.done_at is null
    and (public.cp_is_staff() or (n.published_at is not null and public.cp_sees_topic(n.client_id, 'project')));
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;

-- 6. The record. Written by the database itself, and nobody can change or delete a line. -------------------------------
create function public.cp_log() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.cp_audit (actor, client_id, action, item, item_id, detail) values (auth.uid(),
    case when tg_table_name = 'cp_clients' then (r ->> 'id')::uuid else (r ->> 'client_id')::uuid end, lower(tg_op), tg_table_name, r ->> 'id',
    -- facts about the change, never message or note text
    jsonb_strip_nulls(jsonb_build_object('role', r -> 'role', 'status', r -> 'status', 'state', r -> 'state', 'published_at', r -> 'published_at', 'removed_at', r -> 'removed_at')));
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['cp_clients','cp_members','cp_projects','cp_milestones','cp_updates','cp_needs','cp_threads','cp_messages','cp_files'] loop
    execute format('create trigger cp_log after insert or update or delete on public.%I for each row execute function public.cp_log()', t);
  end loop;
end $$;
create function public.cp_audit_fixed() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'the record cannot be changed'; end $$;
create trigger cp_audit_fixed before update or delete on public.cp_audit for each row execute function public.cp_audit_fixed();
create trigger cp_audit_kept before truncate on public.cp_audit for each statement execute function public.cp_audit_fixed();

-- 7. Exactly which functions a signed-in person may call ---------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.cp_is_staff(), public.cp_role(uuid), public.cp_sees_topic(uuid, text), public.cp_start_thread(uuid, text, text, text),
  public.cp_reply(uuid, text), public.cp_close_thread(uuid), public.cp_mark_read(uuid), public.cp_need_done(uuid) to authenticated;

-- 8. Files: private, 50 MB, a short list of types, and no direct access for anyone. The server checks the row above
-- as the signed-in person, then hands out a link that lasts one minute.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('client-files', 'client-files', false, 52428800, array[
  'application/pdf','image/png','image/jpeg','image/webp','text/csv','text/plain','video/mp4','video/quicktime',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;

notify pgrst, 'reload schema';
