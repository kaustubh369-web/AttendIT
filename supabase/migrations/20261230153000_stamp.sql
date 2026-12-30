-- Like set_marks, but also says when the register was last changed before and after this change.
-- If "before" is what the device already knew, its copy is still complete and need not be fetched again.
create function public.stamp(changes jsonb) returns table (before timestamptz, after timestamptz)
language sql security invoker set search_path = ''
as $$
  with old as (
    select user_id, updated_at from public.registers where user_id = (select auth.uid()) for update
  )
  update public.registers r
  set marks = jsonb_strip_nulls(r.marks || changes), updated_at = clock_timestamp()
  from old where r.user_id = old.user_id
  returning old.updated_at, r.updated_at;
$$;

revoke execute on function public.stamp(jsonb) from public, anon;
grant execute on function public.stamp(jsonb) to authenticated;
