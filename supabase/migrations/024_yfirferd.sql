-- =====================================================================
-- BOX800 – yfirferð fyrir opnun (29. des. 2026): öryggi og bókunarreglur.
-- Keyrt á eftir 023. Má keyra aftur án skaða.
-- =====================================================================

-- 1) Persónuupplýsingar þjálfara og eigenda (kennitala, sími, heimilisfang) voru
--    sýnilegar öllum innskráðum. Nú sér hver aðeins sig og börnin sín; þjálfarar sjá alla.
drop policy if exists p_profiles_read on profiles;
create policy p_profiles_read on profiles for select to authenticated
  using (auth_id = auth.uid() or guardian_id = me() or is_staff());

-- 2) Iðkandi getur aðeins breytt nafni, síma, kyni, mynd og neyðartengilið hjá sér
create or replace function profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() and auth.uid() is not null and coalesce(current_setting('box800.link', true), '') <> '1' then
    new.role := old.role; new.auth_id := old.auth_id; new.wodify_id := old.wodify_id; new.status := old.status;
    new.email := old.email; new.kennitala := old.kennitala; new.note := old.note;
    new.guardian_id := old.guardian_id; new.is_dependent := old.is_dependent; new.drop_in := old.drop_in;
    new.member_since := old.member_since; new.created_at := old.created_at;
  end if;
  if old.role = 'owner' and new.role <> 'owner' and old.auth_id = auth.uid() then
    raise exception 'Þú getur ekki tekið eigandahlutverkið af sjálfum þér';
  end if;
  return new;
end $$;

-- 3) Óvirkur iðkandi sér ekki tímatöflu, nöfn eða æfingar þótt áskrift sé enn skráð
create or replace function has_access() returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or (
    exists (select 1 from profiles where id = me() and status <> 'inactive')
    and exists (
      select 1 from memberships m join profiles p on p.id = m.profile_id
      where (p.id = me() or p.guardian_id = me())
        and m.status = 'active' and m.starts_on <= current_date and (m.ends_on is null or m.ends_on >= current_date)
        and (m.punches is null or punches_used(m, true) < m.punches)))
$$;
revoke execute on function has_access() from public, anon;
grant execute on function has_access() to authenticated;

-- 4) Biðlisti: sleppa þeim sem geta ekki fengið pláss (óvirkir, í bið, eða skiptin búin á korti).
--    Áður gat einn óvirkur fremst á biðlista komið í veg fyrir að aðrir gætu afbókað.
create or replace function waitlist_ready(b bookings, c classes) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = b.profile_id and status = 'active')
    and (has_membership(b.profile_id, c.program_id, (c.starts_at at time zone 'Atlantic/Reykjavik')::date)
         or not exists (select 1 from memberships m where m.profile_id = b.profile_id and m.status = 'active' and m.punches is not null))
$$;

create or replace function promote_waitlist(p_class bigint) returns int
language plpgsql security definer set search_path = public as $$
declare
  c classes; s settings; n int := 0; free int; w record;
begin
  select * into c from classes where id = p_class for update;
  select * into s from settings where id = 1;
  if c.cancelled_at is not null or not s.waitlist_on then return 0; end if;
  -- Sjálfvirkt bara þar til afbókunarfrestur hefst (t.d. 30 mín. fyrir tíma)
  if now() > c.starts_at - make_interval(mins => s.cancel_minutes) then return 0; end if;

  free := class_cap(c) - (select count(*) from bookings where class_id = p_class and status = 'booked');
  if free <= 0 then return 0; end if;

  if s.waitlist_mode = 'all' then
    for w in select profile_id from bookings where class_id = p_class and status = 'waitlist' loop
      perform notify(w.profile_id, 'Pláss laust í ' || class_label(c), 'Fyrstur kemur, fyrstur fær – bókaðu í appinu.', p_class);
    end loop;
    return 0;
  end if;

  for w in
    select b.id, b.profile_id from bookings b
    where b.class_id = p_class and b.status = 'waitlist' and waitlist_ready(b, c)
    order by b.waitlist_at, b.id
    limit free
    for update skip locked
  loop
    update bookings set status = 'booked', updated_at = now() where id = w.id;
    perform notify(w.profile_id, 'Þú fékkst pláss í ' || class_label(c) || '!', 'Þú varst fyrst(ur) á biðlista. Sjáumst!', p_class);
    n := n + 1;
  end loop;
  return n;
end $$;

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

-- 5) Ekki hægt að afbóka eftir að tíminn er byrjaður (skilaði áður skipti á klippikort)
create or replace function cancel_booking(p_class bigint, p_profile uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  who uuid := coalesce(p_profile, me());
  staff boolean := is_staff();
  c classes; s settings; b bookings; new_status text;
begin
  if not can_act_for(who) then raise exception 'Þú mátt ekki afbóka fyrir þennan iðkanda'; end if;
  select * into c from classes where id = p_class for update;
  select * into s from settings where id = 1;
  select * into b from bookings where class_id = p_class and profile_id = who for update;
  if not found or b.status not in ('booked', 'waitlist') then return 'none'; end if;

  if not staff and now() >= c.starts_at then raise exception 'Tíminn er byrjaður og ekki er hægt að afbóka lengur'; end if;

  if b.status = 'booked' and not staff and now() > c.starts_at - make_interval(mins => s.cancel_minutes) then
    new_status := 'late_cancel';
  else
    new_status := 'cancelled';
  end if;
  update bookings set status = new_status, updated_at = now() where id = b.id;

  if staff and who <> me() then
    insert into audit_log (actor_id, action, class_id, detail) values (me(), 'remove_person', p_class, jsonb_build_object('profile', who));
  end if;
  if b.status = 'booked' then perform promote_waitlist(p_class); perform auto_cancel_low(); end if;
  return new_status;
end $$;

-- 6) Fjarvist er aðeins skráð ef þjálfari (eða stöðvarskjár) skráði mætingu.
--    Áður dugði að einn iðkandi skráði sig sjálfur inn, þá fengu allir hinir „Við söknuðum þín“.
alter table bookings add column if not exists checked_in_by uuid references profiles(id) on delete set null;

create or replace function check_in(p_class bigint, p_profile uuid, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Aðeins þjálfarar'; end if;
  update bookings set checked_in_at = case when p_on then now() end, checked_in_by = case when p_on then me() end,
         status = case when p_on and status = 'no_show' then 'booked' else status end, updated_at = now()
  where class_id = p_class and profile_id = p_profile and status in ('booked', 'no_show');
end $$;

create or replace function kiosk_sign_in(p_class bigint, p_profile uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c classes;
begin
  if not is_staff() then raise exception 'Aðeins þjálfarar'; end if;
  select * into c from classes where id = p_class for update;
  if not found then raise exception 'Tíminn fannst ekki'; end if;
  if c.cancelled_at is not null then raise exception 'Tímanum hefur verið aflýst'; end if;
  insert into bookings (class_id, profile_id, status, checked_in_at, checked_in_by)
  values (p_class, p_profile, 'booked', now(), me())
  on conflict (class_id, profile_id) do update
    set status = 'booked', waitlist_at = null, updated_at = now(),
        checked_in_at = coalesce(bookings.checked_in_at, now()), checked_in_by = me();
end $$;

create or replace function mark_no_shows() returns int
language plpgsql security definer set search_path = public as $$
declare s settings; r record; n int := 0;
begin
  select * into s from settings where id = 1;
  if not s.no_show_on then return 0; end if;
  for r in
    select b.id, b.profile_id, c as cl, pr.gender
    from bookings b join classes c on c.id = b.class_id join profiles pr on pr.id = b.profile_id
    where b.status = 'booked' and b.checked_in_at is null
      and c.cancelled_at is null
      and c.ends_at < now() - interval '60 minutes'
      and c.ends_at > now() - interval '3 days'
      and exists (select 1 from bookings x where x.class_id = c.id and x.checked_in_by is not null)
  loop
    update bookings set status = 'no_show', updated_at = now() where id = r.id;
    insert into notifications (profile_id, title, body, class_id, kind)
    values (r.profile_id, 'Við söknuðum þín í ' || class_label(r.cl),
            'Þú varst ' || case r.gender when 'kona' then 'skráð' when 'karl' then 'skráður' else 'skráð/ur' end || ' en komst ekki. Ekkert mál! Mundu bara að afbóka ef þú kemst ekki.',
            (r.cl).id, 'no_show');
    n := n + 1;
  end loop;
  return n;
end $$;

-- 7) Innskráður notandi án prófíls (t.d. ef prófílnum var eytt) fær nýjan í stað þess að festast á innskráningu
create or replace function ensure_profile() returns void
language plpgsql security definer set search_path = public as $$
declare e text; n text;
begin
  if auth.uid() is null or me() is not null then return; end if;
  select email, coalesce(raw_user_meta_data->>'full_name', '') into e, n from auth.users where id = auth.uid();
  if e is null then return; end if;
  perform set_config('box800.link', '1', true);
  update profiles set auth_id = auth.uid() where lower(email) = lower(e) and auth_id is null and not is_dependent;
  if not found then insert into profiles (auth_id, email, full_name) values (auth.uid(), e, n) on conflict do nothing; end if;
  perform set_config('box800.link', '', true);
end $$;

-- 8) Föll sem óinnskráðir eiga ekki að geta kallað á, og innri hjálparföll
revoke execute on function my_punch_cards(), punch_usage(uuid), my_support_pending(), pt_video_seen(bigint), ensure_profile() from public, anon;
grant execute on function my_punch_cards(), punch_usage(uuid), my_support_pending(), pt_video_seen(bigint), ensure_profile() to authenticated;
revoke execute on function punches_used(memberships, boolean), waitlist_ready(bookings, classes), has_membership(uuid, int, date),
  promote_waitlist(bigint), mark_no_shows() from public, anon, authenticated;

-- 9) Myndir: áfram sýnilegar í appinu, en ekki hægt að sækja lista yfir allar myndir
do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  execute 'drop policy if exists "avatars lesa" on storage.objects';
  execute 'create policy "avatars lesa" on storage.objects for select to authenticated
           using (bucket_id = ''avatars'' and ((storage.foldername(name))[1] = public.me()::text or public.is_owner()))';
end $$;
