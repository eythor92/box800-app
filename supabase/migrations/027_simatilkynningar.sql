-- =====================================================================
-- BOX800 – tilkynningar í símann þótt appið sé lokað (Web Push).
-- Hver ný lína í notifications fer líka í þau tæki sem viðkomandi hefur kveikt á.
-- Sendingin sjálf er í Edge Function sem heitir „push“ (supabase/functions/push/index.ts).
-- Keyrt á eftir 026. Má keyra aftur án skaða.
-- =====================================================================
create extension if not exists pg_net;

-- Lykill og slóð. Enginn les þessa töflu úr appinu; aðeins föllin hér fyrir neðan.
create table if not exists push_config (
  id            int primary key default 1 check (id = 1),
  vapid_public  text not null,
  vapid_private jsonb not null,
  url           text not null,
  last_status   int,
  last_note     text,
  last_at       timestamptz
);
alter table push_config enable row level security;
revoke all on push_config from anon, authenticated;

create table if not exists push_subs (
  endpoint    text primary key,
  profile_id  uuid not null references profiles(id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now(),
  seen_at     timestamptz not null default now()
);
create index if not exists push_subs_profile_idx on push_subs (profile_id);
alter table push_subs enable row level security;
revoke all on push_subs from anon, authenticated;

create table if not exists push_sent (request_id bigint primary key, created_at timestamptz not null default now());
alter table push_sent enable row level security;
revoke all on push_sent from anon, authenticated;

-- Opinberi lykillinn, eða null ef eigandi hefur ekki kveikt á þessu
create or replace function push_key() returns text
language sql stable security definer set search_path = public as $$ select vapid_public from push_config where id = 1 $$;

create or replace function push_setup(p_public text, p_private jsonb, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Aðeins eigandi'; end if;
  if p_url !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/push$' then raise exception 'Röng slóð'; end if;
  -- Lykillinn er búinn til einu sinni; annars þyrftu allir að kveikja aftur
  insert into push_config (id, vapid_public, vapid_private, url) values (1, p_public, p_private, p_url)
  on conflict (id) do update set url = excluded.url;
end $$;

create or replace function save_push_sub(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if me() is null then raise exception 'Ekki innskráð(ur)'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then raise exception 'Ógilt tæki'; end if;
  insert into push_subs (endpoint, profile_id, p256dh, auth) values (p_endpoint, me(), p_p256dh, p_auth)
  on conflict (endpoint) do update set profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = now();
  -- Mest 8 tæki á mann: elstu detta út
  delete from push_subs where profile_id = me() and endpoint not in
    (select endpoint from push_subs where profile_id = me() order by seen_at desc limit 8);
end $$;

create or replace function delete_push_sub(p_endpoint text) returns void
language sql security definer set search_path = public as $$ delete from push_subs where endpoint = p_endpoint and profile_id = me() $$;

-- Lesa svör við fyrri sendingum: taka út tæki sem eru hætt og muna síðustu villu
create or replace function push_sweep() returns void
language plpgsql security definer set search_path = public as $$
declare r record; j jsonb;
begin
  for r in execute 'select s.request_id, h.status_code, h.content, h.error_msg from push_sent s join net._http_response h on h.id = s.request_id order by s.request_id limit 200' loop
    j := null;
    begin j := r.content::jsonb; exception when others then null; end;
    if j ? 'gone' then delete from push_subs where endpoint in (select jsonb_array_elements_text(j -> 'gone')); end if;
    update push_config set last_status = coalesce(r.status_code, 0), last_at = now(),
      last_note = case when r.status_code = 200 then nullif(j -> 'failed' ->> 0, '') else left(coalesce(r.error_msg, r.content), 200) end where id = 1;
    delete from push_sent where request_id = r.request_id;
  end loop;
  delete from push_sent where created_at < now() - interval '1 day';
end $$;

-- Senda skilaboð í tæki eins aðila (eða bara eitt tæki). Bilun hér má aldrei stoppa bókun eða aflýsingu.
create or replace function push_send(p_profile uuid, p_title text, p_body text, p_link text, p_endpoint text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare cfg push_config; subs jsonb; rid bigint;
begin
  select * into cfg from push_config where id = 1;
  if cfg.id is null then return false; end if;
  select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) into subs
  from push_subs where profile_id = p_profile and (p_endpoint is null or endpoint = p_endpoint);
  if subs is null then return false; end if;
  select net.http_post(
    url := cfg.url,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('subs', subs,
      'message', jsonb_build_object('title', p_title, 'body', coalesce(p_body, ''), 'link', coalesce(p_link, '/')),
      'vapid', jsonb_build_object('public', cfg.vapid_public, 'private', cfg.vapid_private, 'sub', 'mailto:info@box800.is')),
    timeout_milliseconds := 10000) into rid;
  insert into push_sent (request_id) values (rid) on conflict do nothing;
  return true;
exception when others then
  raise warning 'push_send: %', sqlerrm;
  return false;
end $$;

create or replace function notifications_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform push_sweep(); exception when others then null; end;
  perform push_send(new.profile_id, new.title, new.body,
    coalesce(new.link, case when new.kind = 'support' then '/stjorn/idkendur' when new.class_id is not null then '/timatafla' else '/' end));
  return new;
exception when others then return new;
end $$;
drop trigger if exists notifications_push on notifications;
create trigger notifications_push after insert on notifications for each row execute function notifications_push();

-- Prufa í tækið sem var verið að kveikja á
create or replace function push_test(p_endpoint text) returns boolean
language sql security definer set search_path = public as $$
  select push_send(me(), 'Tilkynningar eru komnar á 🎉', 'Við látum þig vita ef tíma er aflýst eða þú færð pláss af biðlista.', '/', p_endpoint)
$$;

-- Staðan fyrir eiganda
create or replace function push_status() returns table (ready boolean, people int, devices int, last_status int, last_note text, last_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Aðeins eigandi'; end if;
  begin perform push_sweep(); exception when others then null; end;
  return query select exists (select 1 from push_config), (select count(distinct profile_id)::int from push_subs), (select count(*)::int from push_subs),
    c.last_status, c.last_note, c.last_at from (select 1) o left join push_config c on c.id = 1;
end $$;

revoke execute on function push_sweep(), push_send(uuid, text, text, text, text), notifications_push() from public, anon, authenticated;
revoke execute on function push_key(), push_setup(text, jsonb, text), save_push_sub(text, text, text), delete_push_sub(text), push_test(text), push_status() from public, anon;
grant execute on function push_key(), push_setup(text, jsonb, text), save_push_sub(text, text, text), delete_push_sub(text), push_test(text), push_status() to authenticated;
notify pgrst, 'reload schema';
