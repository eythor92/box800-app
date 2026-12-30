-- =====================================================================
-- BOX800 – tölvupóstur af biðlista: þegar iðkandi fær pláss í tíma, og þegar
-- pláss losnar ef stillt er á „allir fá að vita“. Sent með Resend eins og í 022.
-- Keyrt á eftir 027. Má keyra aftur án skaða.
-- =====================================================================

-- p_kind: 'bidlisti_inn' (komin/n í tímann) eða 'bidlisti_laust' (pláss losnaði, fyrstur kemur fyrstur fær).
-- Bilun í pósti má aldrei stoppa bókun eða afbókun.
create or replace function waitlist_email(p_profile uuid, p_class bigint, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  pr record; c classes; mail text; nafn text; tm text; dagur text; hi text; subj text; l1 text; l2 text; btn text; html text; rid bigint;
  url text := 'https://app.box800.is/#/timatafla';
begin
  select * into c from classes where id = p_class;
  if c.id is null or c.cancelled_at is not null or c.starts_at <= now() then return; end if;
  select p.full_name, p.gender, coalesce(nullif(trim(p.email), ''), nullif(trim(g.email), '')) as email into pr
  from profiles p left join profiles g on g.id = p.guardian_id where p.id = p_profile;
  mail := pr.email;
  if mail is null then return; end if;

  select coalesce(nullif(trim(c.title), ''), name) into nafn from programs where id = c.program_id;
  tm := to_char(c.starts_at at time zone 'Atlantic/Reykjavik', 'FMHH24:MI');
  dagur := (array['mánudaginn','þriðjudaginn','miðvikudaginn','fimmtudaginn','föstudaginn','laugardaginn','sunnudaginn'])[extract(isodow from c.starts_at at time zone 'Atlantic/Reykjavik')::int]
    || ' ' || extract(day from c.starts_at at time zone 'Atlantic/Reykjavik')::int || '. '
    || (array['janúar','febrúar','mars','apríl','maí','júní','júlí','ágúst','september','október','nóvember','desember'])[extract(month from c.starts_at at time zone 'Atlantic/Reykjavik')::int];
  hi := case pr.gender when 'kona' then 'Sæl' when 'karl' then 'Sæll' else 'Sæl/l' end
     || coalesce(' ' || nullif(split_part(trim(coalesce(pr.full_name, '')), ' ', 1), ''), '');

  if p_kind = 'bidlisti_inn' then
    subj := 'Þú fékkst pláss: ' || nafn || ' ' || dagur || ' kl. ' || tm;
    l1 := 'Það losnaði pláss og þú ert nú ' || case pr.gender when 'kona' then 'skráð' when 'karl' then 'skráður' else 'skráð/ur' end || ' í tímann.';
    l2 := 'Ef þú kemst ekki skaltu afbóka í appinu svo næsti á biðlistanum komist að.';
    btn := 'Skoða tímann';
  else
    subj := 'Laust pláss: ' || nafn || ' ' || dagur || ' kl. ' || tm;
    l1 := 'Það losnaði pláss í tímanum sem þú ert á biðlista í.';
    l2 := 'Fyrstur kemur, fyrstur fær. Þú bókar plássið í appinu.';
    btn := 'Bóka plássið';
  end if;

  html := '<div style="background:#090b0d;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#e8ebef">'
    || '<div style="max-width:480px;margin:0 auto;background:#14181c;border-radius:22px;padding:32px 28px">'
    || '<img src="https://app.box800.is/myndir/logo-white.png" alt="BOX800" width="110" style="display:block;margin:0 0 24px">'
    || '<h1 style="font-size:22px;margin:0 0 16px;color:#ffffff">' || html_esc(hi) || '</h1>'
    || '<p style="font-size:16px;line-height:1.55;margin:0 0 20px;color:#c9ced6">' || l1 || '</p>'
    || '<div style="background:#20262c;border-radius:16px;padding:18px 20px;margin:0 0 20px"><div style="font-size:20px;font-weight:700;color:#ffffff">' || html_esc(nafn) || '</div>'
    || '<div style="font-size:16px;margin-top:4px;color:#c9ced6">' || dagur || ' kl. ' || tm || '</div></div>'
    || '<p style="font-size:16px;line-height:1.55;margin:0 0 24px;color:#c9ced6">' || l2 || '</p>'
    || '<a href="' || url || '" style="display:inline-block;background:#c6ccd6;color:#101215;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:99px">' || btn || '</a>'
    || '</div><p style="max-width:480px;margin:16px auto 0;font-size:12px;color:#6b737d;text-align:center">BOX800 · Eyravegur 57, Selfossi · box800.is</p></div>';

  rid := send_email(mail, subj, html, hi || E'\n\n' || l1 || E'\n\n' || nafn || E'\n' || dagur || ' kl. ' || tm || E'\n\n' || l2 || E'\n' || url || E'\n\nBOX800');
  insert into email_log (profile_id, kind, to_email, request_id, note)
  values (p_profile, p_kind, mail, rid, case when rid is null then 'Resend-lykil vantar' end);
exception when others then
  raise warning 'waitlist_email: %', sqlerrm;
end $$;

-- Færist af biðlista í tímann, sjálfkrafa eða af þjálfara. Ekki þegar hann bókar sjálfur eða skráir sig inn á stöðinni.
create or replace function bookings_waitlist_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.checked_in_at is null and new.profile_id is distinct from me() then
    perform waitlist_email(new.profile_id, new.class_id, 'bidlisti_inn');
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists bookings_waitlist_email on bookings;
create trigger bookings_waitlist_email after update of status on bookings
  for each row when (old.status = 'waitlist' and new.status = 'booked') execute function bookings_waitlist_email();

-- Sama og áður, nema póstur fylgir þegar allir á biðlista fá að vita af plássinu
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
      perform waitlist_email(w.profile_id, p_class, 'bidlisti_laust');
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

revoke execute on function waitlist_email(uuid, bigint, text), bookings_waitlist_email(), promote_waitlist(bigint) from public, anon, authenticated;
notify pgrst, 'reload schema';
