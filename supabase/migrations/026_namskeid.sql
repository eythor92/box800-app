-- =====================================================================
-- BOX800 – námskeið sem aðeins skráðir sjá (Karla-, Konu-, Mömmuhreysti, Mömmugrunnur, Unglingastyrkur, Heldrihreysti).
-- Almenn áskrift sér tímana á tímatöflunni en getur ekki bókað þá og sér ekki æfingarnar. Áskrift telst á námskeiðið ef nafn hennar
-- inniheldur nafn námskeiðsins („Karlahreysti 3 mánuðir“) eða það er valið í program_ids.
-- Eigandi stillir hvaða námskeið þetta eru í Bókunarstillingum.
-- Keyrt á eftir 025. Má keyra aftur án skaða.
-- =====================================================================
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'programs' and column_name = 'members_only') then
    alter table programs add column members_only boolean not null default false;
    update programs set members_only = true
    where name in ('Karlahreysti', 'Konuhreysti', 'Mömmuhreysti', 'Mömmugrunnur', 'Unglingastyrkur', 'Heldrihreysti');
  end if;
end $$;

-- Er iðkandi með virka áskrift á þetta námskeið á þessum degi?
create or replace function on_course(p uuid, prog int, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m join programs g on g.id = prog
    where m.profile_id = p and m.status = 'active' and m.starts_on <= d and (m.ends_on is null or m.ends_on >= d)
      and (prog = any (m.program_ids) or (m.program_ids is null and position(lower(g.name) in lower(m.plan)) > 0))
  )
$$;
revoke execute on function on_course(uuid, int, date) from public, anon, authenticated;

-- Sér innskráður notandi æfingar þessa námskeiðs? Líka foreldri skráðs barns, og sá sem er bókaður í tíma þann dag.
create or replace function sees_program(prog int, d date default null) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff()
    or exists (select 1 from programs where id = prog and not members_only)
    or exists (select 1 from profiles p where (p.id = me() or p.guardian_id = me()) and p.status <> 'inactive'
               and on_course(p.id, prog, (now() at time zone 'Atlantic/Reykjavik')::date))
    or (d is not null and exists (
      select 1 from bookings b join classes c on c.id = b.class_id join profiles p on p.id = b.profile_id
      where (p.id = me() or p.guardian_id = me()) and b.status = 'booked' and c.program_id = prog and c.cancelled_at is null
        and (c.starts_at at time zone 'Atlantic/Reykjavik')::date = d))
$$;
revoke execute on function sees_program(int, date) from public, anon;
grant execute on function sees_program(int, date) to authenticated;

drop policy if exists p_workouts_read on workouts;
create policy p_workouts_read on workouts for select to authenticated
  using (is_staff() or (status = 'published' and publish_at <= now() and has_access() and sees_program(program_id, day)));

-- Námskeiðin sem birtast í vallistanum undir „Æfing“
create or replace function my_programs() returns setof programs
language sql stable security definer set search_path = public as $$
  select g.* from programs g where g.active and sees_program(g.id) order by g.sort
$$;
revoke execute on function my_programs() from public, anon;
grant execute on function my_programs() to authenticated;

-- Stigatafla fylgir sömu reglu
create or replace function component_leaderboard(p_workout bigint, p_key text)
returns table (profile_id uuid, full_name text, avatar_url text, kind text, score_num numeric, score_text text,
               sets int, reps int, weight numeric, rx text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select r.profile_id, pr.full_name, pr.avatar_url, r.kind, r.score_num, r.score_text, r.sets, r.reps, r.weight, r.rx,
         r.profile_id = me()
  from results r join profiles pr on pr.id = r.profile_id join workouts w on w.id = r.workout_id
  where r.workout_id = p_workout and r.comp_key = p_key and has_access()
    and (w.program_id is null or sees_program(w.program_id, w.day))
$$;

-- Bókun: tímarnir sjást á tímatöflunni en aðeins skráðir geta bókað. Þjálfari getur alltaf bætt við.
create or replace function bookings_course_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare c classes;
begin
  if auth.uid() is null or is_staff() or new.status not in ('booked', 'waitlist') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('booked', 'waitlist') then return new; end if;
  if new.profile_id <> me() and not exists (select 1 from profiles where id = new.profile_id and guardian_id = me()) then return new; end if;
  select * into c from classes where id = new.class_id;
  if exists (select 1 from programs where id = c.program_id and members_only)
     and not on_course(new.profile_id, c.program_id, (c.starts_at at time zone 'Atlantic/Reykjavik')::date) then
    raise exception 'Þessi tími er aðeins fyrir þau sem eru skráð á námskeiðið';
  end if;
  return new;
end $$;
drop trigger if exists bookings_course_lock on bookings;
create trigger bookings_course_lock before insert or update of status on bookings
for each row execute function bookings_course_lock();

notify pgrst, 'reload schema';
