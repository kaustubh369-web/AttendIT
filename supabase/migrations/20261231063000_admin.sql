-- The admin page: totals, health counts, reports from students, and the few things on the site
-- that can be changed without a new version. It never returns one student's timetable or stamps.

-- Not reachable through the API. Only the functions below look in here.
create schema private;
revoke all on schema private from public;

-- Who may open the admin page. Filled in by hand in the database, because this repository is public.
create table private.admins (email text primary key check (email = lower(email)));

create table private.reports (
  id bigint generated always as identity primary key,
  -- Deleting an account also deletes its reports.
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('problem', 'idea')),
  message text not null check (length(message) between 3 and 1500),
  -- Only when the student asked for a reply.
  email text,
  device text not null default '' check (length(device) <= 400),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on private.reports (user_id, created_at);

-- How often things happened, by UTC day because Cloudflare's daily limit starts again at midnight UTC.
create table private.health (day date, kind text, n bigint not null, primary key (day, kind));

alter table private.admins enable row level security;
alter table private.reports enable row level security;
alter table private.health enable row level security;

-- What the admin page can change on the site: announcement, first page text, example rules. One row, public to read.
create table public.site (
  id boolean primary key default true check (id),
  body jsonb not null default '{}' check (jsonb_typeof(body) = 'object' and pg_column_size(body) < 8000)
);
insert into public.site default values;
alter table public.site enable row level security;
revoke all on public.site from anon, authenticated;
grant select on public.site to anon, authenticated;
create policy "Everyone reads the site's text" on public.site for select to anon, authenticated using (true);

-- Google has checked that the email belongs to this person. Other ways to sign in do not count.
create function private.require_admin() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.identities i join private.admins a on a.email = lower(i.email)
    where i.user_id = (select auth.uid()) and i.provider = 'google' and i.identity_data ->> 'email_verified' = 'true'
  ) then raise exception 'Not an admin' using errcode = '42501'; end if;
end $$;

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  answer jsonb;
begin
  perform private.require_admin();
  with people as (
    select (u.created_at at time zone 'Asia/Kolkata')::date as joined, r.user_id is not null as ready,
      -- An open app renews its session about once an hour, so this needs no tracking of its own.
      (greatest(u.created_at, u.last_sign_in_at, r.updated_at, s.seen) at time zone 'Asia/Kolkata')::date as seen
    from auth.users u
    left join public.registers r on r.user_id = u.id
    left join (select user_id, max(greatest(created_at, refreshed_at at time zone 'UTC')) as seen from auth.sessions group by user_id) s on s.user_id = u.id
  )
  select jsonb_build_object(
    'today', today,
    'students', (select jsonb_build_object(
      'total', count(*), 'ready', count(*) filter (where ready),
      'today', count(*) filter (where seen = today),
      'week', count(*) filter (where seen > today - 7),
      'month', count(*) filter (where seen > today - 30)) from people),
    'joined', (select jsonb_agg(jsonb_build_object('day', d::date, 'n', (select count(*) from people where joined = d::date)) order by d)
      from generate_series(today - 29, today, interval '1 day') d),
    'bytes', pg_database_size(current_database()),
    'utc_day', (now() at time zone 'UTC')::date,
    'health', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'n', n)), '[]') from private.health where day > (now() at time zone 'UTC')::date - 7),
    'open', (select count(*) from private.reports where not done),
    'reports', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
      select id, kind, message, email, device, done, created_at from private.reports order by done, created_at desc limit 200) x),
    'site', (select body from public.site)
  ) into answer;
  return answer;
end $$;

-- Changes only the parts that are sent. A null value removes that part.
create function public.admin_save_site(changes jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare answer jsonb;
begin
  perform private.require_admin();
  update public.site set body = jsonb_strip_nulls(body || changes) where id returning body into answer;
  return answer;
end $$;

create function public.admin_report(report bigint, action text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  if action = 'delete' then delete from private.reports where id = report;
  elsif action in ('done', 'open') then update private.reports set done = (action = 'done') where id = report;
  else raise exception 'Unknown action' using errcode = '22023';
  end if;
end $$;

create function public.send_report(kind text, message text, device text, reply boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  -- One at a time for each student, so that reports sent together are all counted.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  if (select count(*) from private.reports r where r.user_id = me and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many reports today' using errcode = '22023', hint = 'limit';
  end if;
  insert into private.reports (user_id, kind, message, device, email)
  values (me, send_report.kind, trim(send_report.message), left(coalesce(send_report.device, ''), 400),
    case when reply then (select u.email from auth.users u where u.id = me) end);
end $$;

-- Called by the site's own server (functions/api), which has no secret key. Someone could therefore
-- send false counts, but learns nothing and can spoil nothing except these numbers.
create function public.count_health(kind text, n int) returns void
language sql security definer set search_path = ''
as $$
  insert into private.health as h (day, kind, n)
  select (now() at time zone 'UTC')::date, count_health.kind, count_health.n
  where count_health.kind in ('calls', 'busy', 'down', 'signin_ok', 'signin_failed') and count_health.n between 1 and 100
  on conflict (day, kind) do update set n = h.n + excluded.n;
$$;

revoke execute on function private.require_admin() from public, anon, authenticated;
revoke execute on function public.admin_overview(), public.admin_save_site(jsonb), public.admin_report(bigint, text), public.send_report(text, text, text, boolean), public.count_health(text, int) from public, anon, authenticated;
grant execute on function public.admin_overview(), public.admin_save_site(jsonb), public.admin_report(bigint, text), public.send_report(text, text, text, boolean) to authenticated;
grant execute on function public.count_health(text, int) to anon;
