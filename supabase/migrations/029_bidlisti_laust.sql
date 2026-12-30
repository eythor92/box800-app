-- =====================================================================
-- BOX800 – enginn á biðlista í tíma sem er ekki fullur. Áður gat þjálfari sett
-- einhvern á biðlista þótt laust væri, og þá lentu allir sem bókuðu á eftir þar líka.
-- Keyrt á eftir 028. Má keyra aftur án skaða.
-- =====================================================================

create or replace function book_class(p_class bigint, p_profile uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  who uuid := coalesce(p_profile, me());
  staff boolean := is_staff();
  c classes; s settings; b bookings; cap int; booked int; waiting int; new_status text;
begin
  if who is null then raise exception 'Ekki innskráð(ur)'; end if;
  if not can_act_for(who) then raise exception 'Þú mátt ekki bóka fyrir þennan iðkanda'; end if;

  select * into c from classes where id = p_class for update;   -- læsir tímanum
  if not found then raise exception 'Tíminn fannst ekki'; end if;
  select * into s from settings where id = 1;

  if c.cancelled_at is not null then raise exception 'Tímanum hefur verið aflýst'; end if;
  if not staff then
    if now() < booking_opens_at(c) then
      raise exception 'Bókanir eru ekki opnar enn'; end if;
    if now() > c.starts_at - make_interval(mins => s.close_minutes) then
      raise exception 'Bókunum er lokað fyrir þennan tíma'; end if;
    if not has_membership(who, c.program_id, (c.starts_at at time zone 'Atlantic/Reykjavik')::date) then
      raise exception 'Engin gild áskrift fyrir þetta námskeið'; end if;
  end if;

  -- Ef laust er í tímanum fá þau sem bíða plássin sín fyrst, svo enginn lendi á biðlista í tíma sem er ekki fullur
  if s.waitlist_mode = 'auto' then perform promote_waitlist(p_class); end if;

  select * into b from bookings where class_id = p_class and profile_id = who;
  if found and b.status = 'booked' then return 'booked'; end if;

  cap := class_cap(c);
  booked := (select count(*) from bookings where class_id = p_class and status = 'booked');

  if booked < cap and not exists (
        -- ef aðrir bíða og þú ert ekki á biðlista, fara þeir á undan
        select 1 from bookings w where w.class_id = p_class and w.status = 'waitlist'
          and waitlist_ready(w, c)
          and (b.id is null or b.status <> 'waitlist' or w.waitlist_at < b.waitlist_at)
          and s.waitlist_mode = 'auto'
          -- síðustu 30 mín. fyrir tíma fær hver sem er laust pláss
          and now() <= c.starts_at - make_interval(mins => s.cancel_minutes)) then
    new_status := 'booked';
  elsif staff and p_profile is not null and booked < cap then
    new_status := 'booked';
  else
    if not s.waitlist_on then raise exception 'Tíminn er fullur'; end if;
    if found and b.status = 'waitlist' then return 'waitlist'; end if;
    waiting := (select count(*) from bookings where class_id = p_class and status = 'waitlist');
    if s.waitlist_limit > 0 and waiting >= s.waitlist_limit then raise exception 'Biðlistinn er fullur'; end if;
    new_status := 'waitlist';
  end if;

  insert into bookings (class_id, profile_id, status, waitlist_at)
  values (p_class, who, new_status, case when new_status = 'waitlist' then now() end)
  on conflict (class_id, profile_id) do update
    set status = excluded.status,
        waitlist_at = case when excluded.status = 'waitlist' then coalesce(bookings.waitlist_at, now()) end,
        checked_in_at = null, updated_at = now();

  if staff and p_profile is not null and p_profile <> me() then
    insert into audit_log (actor_id, action, class_id, detail) values (me(), 'add_person', p_class, jsonb_build_object('profile', who, 'status', new_status));
  end if;
  return new_status;
end $$;

create or replace function staff_add(p_class bigint, p_profile uuid, p_waitlist boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare c classes; b bookings;
begin
  if not is_staff() then raise exception 'Aðeins þjálfarar'; end if;
  if not p_waitlist then return book_class(p_class, p_profile); end if;
  select * into c from classes where id = p_class for update;
  if not found then raise exception 'Tíminn fannst ekki'; end if;
  if c.cancelled_at is not null then raise exception 'Tímanum hefur verið aflýst'; end if;
  select * into b from bookings where class_id = p_class and profile_id = p_profile;
  if found and b.status in ('booked', 'waitlist') then return b.status; end if;
  -- Laust í tímanum: fer beint inn, biðlisti á aðeins við þegar tíminn er fullur
  if (select count(*) from bookings where class_id = p_class and status = 'booked') < class_cap(c) then return book_class(p_class, p_profile); end if;
  insert into bookings (class_id, profile_id, status, waitlist_at)
  values (p_class, p_profile, 'waitlist', now())
  on conflict (class_id, profile_id) do update set status = 'waitlist', waitlist_at = now(), checked_in_at = null, updated_at = now();
  insert into audit_log (actor_id, action, class_id, detail) values (me(), 'add_waitlist', p_class, jsonb_build_object('profile', p_profile));
  return 'waitlist';
end $$;

-- Laga tíma sem eru nú þegar með biðlista þótt laust sé
do $$ declare x record; begin
  if (select waitlist_mode from settings where id = 1) = 'auto' then
    for x in select k.id from classes k where k.starts_at > now() and k.cancelled_at is null
             and exists (select 1 from bookings b where b.class_id = k.id and b.status = 'waitlist') loop
      perform promote_waitlist(x.id);
    end loop;
  end if;
end $$;
notify pgrst, 'reload schema';
