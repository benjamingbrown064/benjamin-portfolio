-- The client area and studio, stage 1: what the website itself needs on top of 0017. Full plan: docs/client-portal.md.
-- TEST project first. Nothing here opens a table; every new action checks who is asking, as in 0017.

-- 1. A token is only good while its sign-in is. ------------------------------------------------------------------------
-- The database would otherwise accept a signed-out or "signed out everywhere" token until it runs out (up to an hour).
-- Every check below now also asks whether the sign-in it belongs to still exists.
create or replace function public.cp_session_live() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid and s.user_id = (select auth.uid())
    and (s.not_after is null or s.not_after > now()));
$$;
create or replace function public.cp_is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' and exists (select 1 from public.cp_staff s where s.user_id = (select auth.uid()))
    and public.cp_session_live();
$$;
create or replace function public.cp_role(p_client uuid) returns text language sql stable security definer set search_path = '' as $$
  select m.role from public.cp_members m join public.cp_clients c on c.id = m.client_id
  where m.client_id = p_client and m.user_id = (select auth.uid()) and m.removed_at is null and c.status not in ('setup','closed')
    and public.cp_session_live() limit 1;
$$;
-- "Not allowed" must be false, never NULL: a check written as "not allowed then refuse" must refuse (found by the
-- HTTP tests on 30 Dec: a NULL here let a client open an upload slot in another client's folder).
create or replace function public.cp_sees_topic(p_client uuid, p_topic text) returns boolean language sql stable set search_path = '' as $$
  select coalesce(case p_topic when 'project' then public.cp_role(p_client) in ('owner','member') when 'billing' then public.cp_role(p_client) in ('owner','finance') else false end, false);
$$;

-- 2. Who am I: the signed-in person's own access, for the pages to route by. Shows nothing about anyone else. -----------
create function public.cp_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not public.cp_session_live() then return jsonb_build_object('live', false); end if;
  return jsonb_build_object('live', true, 'user_id', uid, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'staff_user', exists (select 1 from public.cp_staff s where s.user_id = uid), 'staff', public.cp_is_staff(),
    'staff_name', (select s.name from public.cp_staff s where s.user_id = uid),
    'removed', exists (select 1 from public.cp_members m where m.user_id = uid and m.removed_at is not null),
    'members', coalesce((select jsonb_agg(jsonb_build_object('member_id', m.id, 'client_id', c.id, 'client', case when c.status in ('setup','closed') then null else c.name end,
        'status', c.status, 'role', m.role, 'name', m.name, 'email', m.email) order by m.invited_at)
      from public.cp_members m join public.cp_clients c on c.id = m.client_id where m.user_id = uid and m.removed_at is null), '[]'::jsonb));
end $$;

-- Last seen, for the studio's "gone quiet". At most once every five minutes.
create function public.cp_touch() returns void language sql security definer set search_path = '' as $$
  update public.cp_members set last_seen_at = now() where user_id = auth.uid() and removed_at is null and public.cp_session_live()
    and (last_seen_at is null or last_seen_at < now() - interval '5 minutes');
$$;

create function public.cp_reopen_thread(p_thread uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.cp_threads%rowtype; s record;
begin
  select * into t from public.cp_threads where id = p_thread;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into s from public.cp_sender(t.client_id, t.topic);
  update public.cp_threads set status = case when s.staff then 'waiting_client' else 'waiting_ben' end where id = t.id and status = 'closed';
end $$;

-- 3. Files. A person asks to send one; the database checks they may, and makes the row (hidden, "checking"). The server
-- checks what arrived and marks it ready or blocked. Client files and message attachments show once ready; Ben's own
-- loose files wait for him to publish.
create function public.cp_file_types() returns text[] language sql immutable set search_path = '' as $$
  select array['application/pdf','image/png','image/jpeg','image/webp','text/csv','text/plain','video/mp4','video/quicktime',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'];
$$;
create function public.cp_file_start(p_client uuid, p_thread uuid, p_name text, p_mime text, p_size bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare staff boolean := public.cp_is_staff(); t public.cp_threads%rowtype; f uuid; p text; n text;
begin
  if p_thread is not null then
    select * into t from public.cp_threads where id = p_thread and client_id = p_client;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if not staff and not coalesce(public.cp_sees_topic(p_client, t.topic), false) then raise exception 'not found' using errcode = 'P0002'; end if;
  elsif not staff and not coalesce(public.cp_sees_topic(p_client, 'project'), false) then raise exception 'not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.cp_clients c where c.id = p_client) then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_mime is null or not (p_mime = any (public.cp_file_types())) then raise exception 'type' using errcode = '22023'; end if;
  if p_size is null or p_size < 1 or p_size > 52428800 then raise exception 'size' using errcode = '22023'; end if;
  n := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]/\\]+', ' ', 'g'));
  if length(n) < 1 then raise exception 'name' using errcode = '22023'; end if;
  n := left(n, 200);
  -- five at a time, and no more than 60 an hour for a client
  if (select count(*) from public.cp_files where uploaded_by = auth.uid() and state = 'checking' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too many files' using errcode = 'P0001'; end if;
  if not staff and (select count(*) from public.cp_files where uploaded_by = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many files' using errcode = 'P0001'; end if;
  f := gen_random_uuid(); p := p_client::text || '/' || f::text;
  insert into public.cp_files (id, client_id, thread_id, name, mime, size_bytes, path, from_staff, uploaded_by, state)
    values (f, p_client, p_thread, n, p_mime, p_size, p, staff, auth.uid(), 'checking');
  return jsonb_build_object('id', f, 'path', p);
end $$;
-- The uploader's own file that is still being checked: the server asks this before it looks at what arrived.
create function public.cp_file_mine(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(x) from (select f.id, f.client_id, f.thread_id, f.name, f.mime, f.size_bytes, f.path, f.from_staff from public.cp_files f
    where f.id = p_id and f.uploaded_by = auth.uid() and f.state = 'checking' and public.cp_session_live()
      and (public.cp_is_staff() or public.cp_role(f.client_id) is not null)) x;
$$;
-- Server only: the result of the check.
create function public.cp_file_checked(p_id uuid, p_ok boolean) returns void language sql security definer set search_path = '' as $$
  update public.cp_files set state = case when p_ok then 'ready' else 'blocked' end,
    published_at = case when p_ok and (not from_staff or thread_id is not null) then now() else published_at end
  where id = p_id and state = 'checking';
$$;

-- 4. Publishing. Ben edits a draft (cp_drafts.data); one call puts all of it in front of the client, or none of it. ------
-- p_seen is the draft's updated_at as Ben last saw it, so a stale page cannot publish over newer work.
create function public.cp_publish(p_project uuid, p_seen timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare pr public.cp_projects%rowtype; d public.cp_drafts%rowtype; j jsonb; u jsonb; last public.cp_updates%rowtype; x jsonb; i int := 0;
  n_up int := 0; n_sc int := 0; n_ms int := 0; n_nd int := 0; n_fl int := 0; prev record;
begin
  if not public.cp_is_staff() then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into pr from public.cp_projects where id = p_project for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  select * into d from public.cp_drafts where project_id = p_project for update;
  if found and (p_seen is null or date_trunc('milliseconds', d.updated_at) <> date_trunc('milliseconds', p_seen)) then
    raise exception 'the draft has changed since this page was opened' using errcode = 'PT409'; end if;
  j := coalesce(d.data, '{}'::jsonb);

  -- the project itself
  if j ? 'project' then
    update public.cp_projects set title = coalesce(nullif(btrim(j #>> '{project,title}'), ''), title),
      step = coalesce((j #>> '{project,step}')::smallint, step), focus = nullif(btrim(coalesce(j #>> '{project,focus}', focus, '')), '')
    where id = p_project;
  end if;
  -- the weekly update: a new one only when it says something new
  u := j -> 'update';
  if u is not null and btrim(coalesce(u ->> 'done', '') || coalesce(u ->> 'next', '') || coalesce(u ->> 'risk', '')) <> '' then
    select * into last from public.cp_updates where project_id = p_project order by published_at desc limit 1;
    if last.id is null or last.done <> btrim(coalesce(u ->> 'done', '')) or last.next <> btrim(coalesce(u ->> 'next', '')) or last.risk <> btrim(coalesce(u ->> 'risk', ''))
       or coalesce(last.video_url, '') <> coalesce(nullif(btrim(u ->> 'video_url'), ''), '') then
      insert into public.cp_updates (client_id, project_id, done, next, risk, video_url)
        values (pr.client_id, p_project, btrim(coalesce(u ->> 'done', '')), btrim(coalesce(u ->> 'next', '')), btrim(coalesce(u ->> 'risk', '')), nullif(btrim(u ->> 'video_url'), ''));
      n_up := 1;
    end if;
  end if;
  -- scores: kept as history, a new line only for an area that moved
  if jsonb_typeof(j -> 'scores') = 'array' then
    for x in select * from jsonb_array_elements(j -> 'scores') loop
      select s.today, s.target into prev from public.cp_scores s where s.project_id = p_project and s.area = (x ->> 'area')::smallint order by s.published_at desc, s.id desc limit 1;
      if prev is null or prev.today <> (x ->> 'today')::smallint or prev.target <> (x ->> 'target')::smallint then
        insert into public.cp_scores (client_id, project_id, area, today, target) values (pr.client_id, p_project, (x ->> 'area')::smallint, (x ->> 'today')::smallint, (x ->> 'target')::smallint);
        n_sc := n_sc + 1;
      end if;
    end loop;
  end if;
  -- milestones: the draft list replaces the published one
  if jsonb_typeof(j -> 'milestones') = 'array' then
    if jsonb_array_length(j -> 'milestones') > 60 then raise exception 'too many milestones' using errcode = '22023'; end if;
    delete from public.cp_milestones where project_id = p_project;
    for x in select * from jsonb_array_elements(j -> 'milestones') loop
      if btrim(coalesce(x ->> 'title', '')) = '' then continue; end if;
      insert into public.cp_milestones (client_id, project_id, step, position, title, due, moved_reason, status)
        values (pr.client_id, p_project, (x ->> 'step')::smallint, i, btrim(x ->> 'title'), nullif(x ->> 'due', '')::date, nullif(btrim(coalesce(x ->> 'moved_reason', '')), ''), coalesce(x ->> 'status', 'next'));
      i := i + 1; n_ms := n_ms + 1;
    end loop;
  end if;
  -- what Ben has asked for, and his own files
  update public.cp_needs set published_at = now() where project_id = p_project and published_at is null;
  get diagnostics n_nd = row_count;
  update public.cp_files set published_at = now() where client_id = pr.client_id and from_staff and thread_id is null and state = 'ready' and published_at is null;
  get diagnostics n_fl = row_count;

  update public.cp_projects set published_at = now() where id = p_project;
  delete from public.cp_drafts where project_id = p_project;
  return jsonb_build_object('update', n_up, 'scores', n_sc, 'milestones', n_ms, 'needs', n_nd, 'files', n_fl);
end $$;

-- 5. A new client from the template: company, main contact, where the work starts. Nobody is told; the client stays in
-- "setup" (invisible to everyone but Ben) until he makes it live and sends the invitation.
create function public.cp_area_name(p smallint) returns text language sql immutable set search_path = '' as $$
  select (array['Business management and strategy','Financial','Operations','Data','Compliance and governance','Product development',
    'Marketing and brand','Sales','Customer support','Technical development'])[p];
$$;
create function public.cp_new_client(p_name text, p_contact text, p_email text, p_area smallint) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid; pj uuid; a text := public.cp_area_name(p_area);
begin
  if not public.cp_is_staff() then raise exception 'not found' using errcode = 'P0002'; end if;
  if a is null then raise exception 'area' using errcode = '22023'; end if;
  insert into public.cp_clients (name, status) values (btrim(p_name), 'setup') returning id into c;
  insert into public.cp_projects (client_id, title, step, focus) values (c, a, 1, lpad(p_area::text, 2, '0') || ' · ' || a) returning id into pj;
  insert into public.cp_members (client_id, email, name, role) values (c, lower(btrim(p_email)), btrim(p_contact), 'owner');
  insert into public.cp_needs (client_id, project_id, what) values
    (c, pj, 'Tell me who else on your team should have access'),
    (c, pj, 'Send anything already written down about ' || lower(a));
  insert into public.cp_drafts (project_id, data) values (pj, jsonb_build_object(
    'project', jsonb_build_object('title', a, 'step', 1, 'focus', lpad(p_area::text, 2, '0') || ' · ' || a),
    'milestones', jsonb_build_array(
      jsonb_build_object('step', 1, 'title', 'First read taken', 'status', 'now'), jsonb_build_object('step', 1, 'title', 'Scorecard agreed', 'status', 'next'),
      jsonb_build_object('step', 1, 'title', 'Discovery appraisal delivered', 'status', 'next'),
      jsonb_build_object('step', 2, 'title', 'Process mapped and written down', 'status', 'next'), jsonb_build_object('step', 2, 'title', 'Built and tested', 'status', 'next'),
      jsonb_build_object('step', 2, 'title', 'Live with your team', 'status', 'next'),
      jsonb_build_object('step', 3, 'title', 'Team training', 'status', 'next'), jsonb_build_object('step', 3, 'title', 'Operating playbook', 'status', 'next'),
      jsonb_build_object('step', 3, 'title', 'Handover', 'status', 'next')),
    'scores', (select jsonb_agg(jsonb_build_object('area', g, 'today', 5, 'target', 8) order by g) from generate_series(1, 10) g)));
  insert into public.cp_private_notes (client_id, body) values (c, '');
  return c;
end $$;

-- 6. Emails. Rows are queued by the database when something happens, so nothing can be missed or sent twice; the
-- server sends what is due. Several things of one kind within 10 minutes make one email. No row holds any text.
create table public.cp_mail_queue (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('message','file','done','update','need')), client_id uuid references public.cp_clients(id) on delete cascade,
  due_at timestamptz not null default now(), sent_at timestamptz, created_at timestamptz not null default now()
);
create index cp_mail_queue_due on public.cp_mail_queue (due_at) where sent_at is null;
create index cp_mail_queue_user on public.cp_mail_queue (user_id, kind, client_id, sent_at desc);
alter table public.cp_mail_queue enable row level security;

create function public.cp_mail_enqueue(p_user uuid, p_kind text, p_client uuid) returns void language plpgsql security definer set search_path = '' as $$
declare last timestamptz;
begin
  if p_user is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('cp_mail:' || p_user::text || ':' || p_kind || ':' || coalesce(p_client::text, ''), 0));
  if exists (select 1 from public.cp_mail_queue q where q.user_id = p_user and q.kind = p_kind and q.client_id is not distinct from p_client and q.sent_at is null) then return; end if;
  select max(q.sent_at) into last from public.cp_mail_queue q where q.user_id = p_user and q.kind = p_kind and q.client_id is not distinct from p_client;
  insert into public.cp_mail_queue (user_id, kind, client_id, due_at) values (p_user, p_kind, p_client, greatest(now(), coalesce(last + interval '10 minutes', now())));
end $$;
-- To Ben (every staff user: one email of a kind per 10 minutes across all clients, since it names none), or to the
-- client's people who may see the topic.
create function public.cp_mail_staff(p_kind text, p_client uuid) returns void language sql security definer set search_path = '' as $$
  select public.cp_mail_enqueue(s.user_id, p_kind, null) from public.cp_staff s;
$$;
create function public.cp_mail_client(p_kind text, p_client uuid, p_topic text) returns void language sql security definer set search_path = '' as $$
  select public.cp_mail_enqueue(m.user_id, p_kind, p_client) from public.cp_members m join public.cp_clients c on c.id = m.client_id
  where m.client_id = p_client and m.removed_at is null and m.user_id is not null and c.status in ('active','paused','finished')
    and (case p_topic when 'billing' then m.role in ('owner','finance') else m.role in ('owner','member') end);
$$;
create function public.cp_mail_trigger() returns trigger language plpgsql security definer set search_path = '' as $$
declare topic text;
begin
  if tg_table_name = 'cp_messages' then
    select t.topic into topic from public.cp_threads t where t.id = new.thread_id;
    if new.from_staff then perform public.cp_mail_client('message', new.client_id, topic); else perform public.cp_mail_staff('message', new.client_id); end if;
  elsif tg_table_name = 'cp_files' then
    if new.state = 'ready' and old.state <> 'ready' and not new.from_staff then perform public.cp_mail_staff('file', new.client_id); end if;
  elsif tg_table_name = 'cp_needs' then
    if new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null) and not exists (select 1 from public.cp_staff s where s.user_id = new.done_by) then
      perform public.cp_mail_staff('done', new.client_id); end if;
    if new.published_at is not null and new.done_at is null and (tg_op = 'INSERT' or old.published_at is null) then perform public.cp_mail_client('need', new.client_id, 'project'); end if;
  elsif tg_table_name = 'cp_updates' then
    perform public.cp_mail_client('update', new.client_id, 'project');
  end if;
  return null;
end $$;
create trigger cp_mail after insert on public.cp_messages for each row execute function public.cp_mail_trigger();
create trigger cp_mail after update of state on public.cp_files for each row execute function public.cp_mail_trigger();
create trigger cp_mail after insert or update of done_at, published_at on public.cp_needs for each row execute function public.cp_mail_trigger();
create trigger cp_mail after insert on public.cp_updates for each row execute function public.cp_mail_trigger();

-- Server only: take what is due (each row once, even with two servers asking at the same moment).
create function public.cp_mail_take() returns table (id bigint, kind text, client_id uuid, email text, staff boolean) language sql security definer set search_path = '' as $$
  with due as (select q.id from public.cp_mail_queue q where q.sent_at is null and q.due_at <= now() order by q.id limit 50 for update skip locked),
  done as (update public.cp_mail_queue q set sent_at = now() from due where q.id = due.id returning q.id, q.kind, q.client_id, q.user_id)
  select d.id, d.kind, d.client_id, u.email::text, exists (select 1 from public.cp_staff s where s.user_id = d.user_id) from done d join auth.users u on u.id = d.user_id;
$$;

-- 7. Signing in. Server only. --------------------------------------------------------------------------------------------
-- Whether a code may be sent: live staff, or a live member of a client that is not in setup or closed.
create function public.cp_login_allowed(p_email text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_staff s join auth.users u on u.id = s.user_id where lower(u.email) = lower(p_email))
      or exists (select 1 from public.cp_members m join public.cp_clients c on c.id = m.client_id
                 where m.email = lower(p_email) and m.removed_at is null and m.user_id is not null and c.status in ('active','paused','finished'));
$$;
create function public.cp_user_by_email(p_email text) returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u where lower(u.email) = lower(p_email) limit 1;
$$;
-- Whether a user still has any reason to sign in (used before removing their sign-in altogether).
create function public.cp_user_needed(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cp_staff s where s.user_id = p_user) or exists (select 1 from public.cp_members m where m.user_id = p_user and m.removed_at is null);
$$;

alter table public.cp_login_tries drop constraint cp_login_tries_kind_check;
alter table public.cp_login_tries add constraint cp_login_tries_kind_check check (kind in ('send','wrong','used'));
-- One decision at a time per address (an advisory lock), so a burst of requests cannot slip past a limit.
--   send:   3 codes an hour per address, 10 an hour per connection. Records the send.
--   verify: the latest code must be under 10 minutes old, not used, with fewer than 5 wrong tries; 30 tries an hour per
--           connection. Counts the try as wrong before it is checked; a right code then marks it used.
create function public.cp_login_try(p_email_hash text, p_ip_hash text, p_kind text) returns text language plpgsql security definer set search_path = '' as $$
declare last_send timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('cp_login:' || p_email_hash, 0));
  perform pg_advisory_xact_lock(hashtextextended('cp_login_ip:' || p_ip_hash, 0));
  if p_kind = 'send' then
    if (select count(*) from public.cp_login_tries where email_hash = p_email_hash and kind = 'send' and at > now() - interval '1 hour') >= 3
       or (select count(*) from public.cp_login_tries where ip_hash = p_ip_hash and kind = 'send' and at > now() - interval '1 hour') >= 10 then return 'limit'; end if;
    insert into public.cp_login_tries (email_hash, ip_hash, kind) values (p_email_hash, p_ip_hash, 'send');
    return 'ok';
  elsif p_kind = 'verify' then
    if (select count(*) from public.cp_login_tries where ip_hash = p_ip_hash and kind = 'wrong' and at > now() - interval '1 hour') >= 30 then return 'limit'; end if;
    select max(at) into last_send from public.cp_login_tries where email_hash = p_email_hash and kind = 'send';
    if last_send is null or last_send < now() - interval '10 minutes' then return 'expired'; end if;
    if exists (select 1 from public.cp_login_tries where email_hash = p_email_hash and kind = 'used' and at >= last_send) then return 'expired'; end if;
    if (select count(*) from public.cp_login_tries where email_hash = p_email_hash and kind = 'wrong' and at >= last_send) >= 5 then return 'locked'; end if;
    insert into public.cp_login_tries (email_hash, ip_hash, kind) values (p_email_hash, p_ip_hash, 'wrong');
    return 'ok';
  elsif p_kind = 'used' then
    insert into public.cp_login_tries (email_hash, ip_hash, kind) values (p_email_hash, p_ip_hash, 'used');
    return 'ok';
  end if;
  raise exception 'kind' using errcode = '22023';
end $$;

-- 8. Tidying, run with the nightly clean-up. Client data itself is never touched here. ---------------------------------
create function public.cp_cleanup() returns jsonb language plpgsql security definer set search_path = '' as $$
declare a int; b int;
begin
  delete from public.cp_login_tries where at < now() - interval '2 days'; get diagnostics a = row_count;
  delete from public.cp_mail_queue where sent_at < now() - interval '30 days'; get diagnostics b = row_count;
  return jsonb_build_object('login_tries', a, 'mail_queue', b);
end $$;

-- 9. Who may call what. Same rule as 0017: every cp_ function is closed, then the signed-in person gets only these. -----
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'cp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.cp_is_staff(), public.cp_role(uuid), public.cp_sees_topic(uuid, text), public.cp_start_thread(uuid, text, text, text),
  public.cp_reply(uuid, text), public.cp_close_thread(uuid), public.cp_mark_read(uuid), public.cp_need_done(uuid),
  public.cp_me(), public.cp_touch(), public.cp_reopen_thread(uuid), public.cp_file_start(uuid, uuid, text, text, bigint), public.cp_file_mine(uuid),
  public.cp_publish(uuid, timestamptz), public.cp_new_client(text, text, text, smallint) to authenticated;
-- cp_session_live is called inside the checks above, which run as their owner; nobody calls it directly.

notify pgrst, 'reload schema';
