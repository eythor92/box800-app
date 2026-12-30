-- =====================================================================
-- BOX800 – kyn á drop-in gestum (skráð á stöðvarskjánum). Keyrt á eftir 029. Má keyra aftur án skaða.
-- =====================================================================

drop function if exists create_dropin(text, text, text);
create or replace function create_dropin(p_name text, p_email text default null, p_phone text default null, p_gender text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; e text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if not is_staff() then raise exception 'Aðeins þjálfarar'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Nafn vantar'; end if;
  if e is not null then
    select id into pid from profiles where lower(email) = e and not is_dependent;
    if found then return pid; end if;
  end if;
  insert into profiles (full_name, email, phone, gender, drop_in, note)
  values (trim(p_name), e, nullif(trim(coalesce(p_phone, '')), ''), case when p_gender in ('kona', 'karl') then p_gender end, true, 'Drop-in')
  returning id into pid;
  return pid;
end $$;
revoke execute on function create_dropin(text, text, text, text) from public, anon;
grant execute on function create_dropin(text, text, text, text) to authenticated;
notify pgrst, 'reload schema';
