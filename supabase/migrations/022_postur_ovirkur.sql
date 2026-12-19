-- =====================================================================
-- BOX800 – tölvupóstur þegar iðkandi er gerður óvirkur („Kortið þitt er runnið út“).
-- Póstur fer í gegnum Resend (sama þjónusta og innskráningarpóstarnir).
-- Resend-lykillinn er geymdur í Supabase Vault undir nafninu resend_api_key,
-- aldrei í kóðanum. Keyrt á eftir 021. Má keyra aftur án skaða.
-- =====================================================================

create extension if not exists pg_net;

create table if not exists email_log (
  id          bigserial primary key,
  profile_id  uuid references profiles(id) on delete cascade,
  kind        text not null,
  to_email    text not null,
  request_id  bigint,
  note        text,
  sent_by     uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists email_log_profile_idx on email_log (profile_id, created_at desc);
alter table email_log enable row level security;
drop policy if exists p_email_log_owner on email_log;
create policy p_email_log_owner on email_log for select to authenticated using (is_owner());

-- Senda einn póst með Resend. Skilar númeri beiðninnar, eða null ef lykil vantar.
-- Aðeins kallað innan úr öðrum föllum (ekki beint úr appinu).
create or replace function send_email(p_to text, p_subject text, p_html text, p_text text) returns bigint
language plpgsql security definer set search_path = public as $$
declare k text; rid bigint;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if coalesce(k, '') = '' then return null; end if;
  select net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'BOX800 <app@box800.is>',
      'to', jsonb_build_array(p_to),
      'reply_to', 'info@box800.is',
      'subject', p_subject,
      'html', p_html,
      'text', p_text),
    timeout_milliseconds := 8000
  ) into rid;
  return rid;
end $$;
revoke execute on function send_email(text, text, text, text) from public, anon, authenticated;

create or replace function html_esc(t text) returns text language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
$$;

-- Gera iðkanda óvirkan og (ef p_send) senda honum póst.
-- Skilar: 'sent', 'no_email' (ekkert netfang), 'no_key' (Resend-lykil vantar í Vault) eða 'off' (ekki sent).
create or replace function deactivate_member(p_profile uuid, p_send boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare pr record; fn text; hi text; shop text := 'https://www.sportabler.com/shop/box800'; html text; txt text; rid bigint;
begin
  if not is_owner() then raise exception 'Aðeins eigandi'; end if;
  if p_profile = me() then raise exception 'Þú getur ekki gert sjálfa/n þig óvirka/n'; end if;
  select id, full_name, email, gender into pr from profiles where id = p_profile;
  if pr.id is null then raise exception 'Iðkandi fannst ekki'; end if;

  update profiles set status = 'inactive' where id = p_profile;

  if not p_send then return 'off'; end if;
  if coalesce(trim(pr.email), '') = '' then return 'no_email'; end if;

  fn := nullif(split_part(trim(coalesce(pr.full_name, '')), ' ', 1), '');
  hi := case pr.gender when 'kona' then 'Sæl' when 'karl' then 'Sæll' else 'Sæl/l' end || coalesce(' ' || fn, '');

  txt := hi || E'\n\n'
      || E'Kortið þitt í Box800 er runnið út.\n'
      || E'Við hvetjum þig til þess að endurnýja áskrift þína og vera hluti af samfélaginu okkar 😊\n'
      || E'Endilega hafðu samband ef þú hefur einhverjar spurningar.\n\n'
      || shop || E'\n\n'
      || E'Kveðja,\nAlda og Eyþór';

  html := '<div style="background:#090b0d;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#e8ebef">'
    || '<div style="max-width:480px;margin:0 auto;background:#14181c;border:1px solid #262b31;border-radius:12px;padding:32px 28px">'
    || '<img src="https://app.box800.is/myndir/logo-white.png" alt="BOX800" width="110" style="display:block;margin:0 0 24px">'
    || '<h1 style="font-size:22px;margin:0 0 16px;color:#ffffff">' || html_esc(hi) || '</h1>'
    || '<p style="font-size:16px;line-height:1.55;margin:0 0 12px;color:#c9ced6">Kortið þitt í Box800 er runnið út.</p>'
    || '<p style="font-size:16px;line-height:1.55;margin:0 0 12px;color:#c9ced6">Við hvetjum þig til þess að endurnýja áskrift þína og vera hluti af samfélaginu okkar 😊</p>'
    || '<p style="font-size:16px;line-height:1.55;margin:0 0 24px;color:#c9ced6">Endilega hafðu samband ef þú hefur einhverjar spurningar.</p>'
    || '<a href="' || shop || '" style="display:inline-block;background:#c6ccd6;color:#101215;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:8px;letter-spacing:.04em">ENDURNÝJA ÁSKRIFT</a>'
    || '<p style="font-size:13px;line-height:1.5;margin:14px 0 0;color:#8a929c"><a href="' || shop || '" style="color:#8a929c">' || shop || '</a></p>'
    || '<p style="font-size:16px;line-height:1.55;margin:28px 0 0;color:#c9ced6">Kveðja,<br>Alda og Eyþór</p>'
    || '</div>'
    || '<p style="max-width:480px;margin:16px auto 0;font-size:12px;color:#6b737d;text-align:center">BOX800 · Eyravegur 57, Selfossi · box800.is</p>'
    || '</div>';

  rid := send_email(trim(pr.email), 'Kortið þitt í BOX800 er runnið út', html, txt);
  insert into email_log (profile_id, kind, to_email, request_id, note, sent_by)
  values (p_profile, 'ovirkur', trim(pr.email), rid, case when rid is null then 'Resend-lykil vantar' end, me());
  return case when rid is null then 'no_key' else 'sent' end;
end $$;
revoke execute on function deactivate_member(uuid, boolean) from public, anon;
grant execute on function deactivate_member(uuid, boolean) to authenticated;

-- Póstar sem hafa farið til iðkanda (fyrir prófílinn í stjórnborðinu).
-- ok: true = Resend tók við, false = villa, null = bíður / óþekkt.
create or replace function member_emails(p_profile uuid) returns table (kind text, to_email text, created_at timestamptz, ok boolean, note text)
language sql stable security definer set search_path = public as $$
  select l.kind, l.to_email, l.created_at,
         case when l.request_id is null then false
              when r.id is null then null
              else coalesce(r.status_code between 200 and 299, false) end,
         coalesce(l.note, case when r.status_code is not null and r.status_code not between 200 and 299 then left(r.content, 200) end)
  from email_log l left join net._http_response r on r.id = l.request_id
  where l.profile_id = p_profile and is_owner()
  order by l.created_at desc limit 10
$$;
revoke execute on function member_emails(uuid) from public, anon;
grant execute on function member_emails(uuid) to authenticated;
