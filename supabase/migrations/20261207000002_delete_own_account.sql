-- Lets a signed-in user permanently delete their own account. workout_sessions,
-- workout_sets and measurements reference auth.users with on delete cascade, so
-- all of the user's records go with it. Only ever touches auth.uid()'s own row.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
