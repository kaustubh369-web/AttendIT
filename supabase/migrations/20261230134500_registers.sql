-- One row per student: their semester, rules, weekly classes and stamps.
create table public.registers (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  semester jsonb not null check (jsonb_typeof(semester) = 'object' and pg_column_size(semester) < 500),
  rules jsonb not null check (jsonb_typeof(rules) = 'object' and pg_column_size(rules) < 500),
  slots jsonb not null check (jsonb_typeof(slots) = 'array' and jsonb_array_length(slots) <= 400 and pg_column_size(slots) < 100000),
  marks jsonb not null default '{}' check (jsonb_typeof(marks) = 'object' and pg_column_size(marks) < 200000),
  updated_at timestamptz not null default now()
);

alter table public.registers enable row level security;

revoke all on public.registers from anon, authenticated;
grant select, insert, update, delete on public.registers to authenticated;

-- (select auth.uid()) is evaluated once per query rather than once per row.
create policy "Students read their own register" on public.registers
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Students create their own register" on public.registers
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Students change their own register" on public.registers
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Students delete their own register" on public.registers
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Merge stamps into the saved ones in a single step, so two devices cannot undo each other.
-- A null value removes a stamp. Runs as the caller, so the policies above still apply.
create function public.set_marks(changes jsonb) returns void
language sql security invoker set search_path = ''
as $$
  update public.registers
  set marks = jsonb_strip_nulls(marks || changes), updated_at = now()
  where user_id = (select auth.uid());
$$;

-- Lets a signed-in student delete their own account, and with it their register.
-- Needs the owner's rights because students cannot touch auth.users; it only ever uses the caller's id.
create function public.delete_my_account() returns void
language sql security definer set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.set_marks(jsonb), public.delete_my_account() from public, anon;
grant execute on function public.set_marks(jsonb), public.delete_my_account() to authenticated;
