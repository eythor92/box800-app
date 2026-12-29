-- =====================================================================
-- BOX800 – hægt að taka þjálfara af tíma aftur („Ekki ákveðið“).
-- set_class_coach tekur nú við null. Keyrt á eftir 022. Má keyra aftur án skaða.
-- =====================================================================

create or replace function set_class_coach(p_class bigint, p_coach uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Aðeins þjálfarar'; end if;
  if p_coach is not null and not exists (select 1 from profiles where id = p_coach and role in ('coach', 'owner')) then
    raise exception 'Ekki þjálfari';
  end if;
  update classes set coach_id = p_coach where id = p_class;
  insert into audit_log (actor_id, action, class_id, detail)
  values (me(), case when p_coach is null then 'unset_coach' else 'set_coach' end, p_class, jsonb_build_object('coach', p_coach));
end $$;
