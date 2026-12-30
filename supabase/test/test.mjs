// Prófar gagnagrunninn í PGlite (Postgres í minni) – engin tenging við Supabase
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const dir = new URL('../migrations/', import.meta.url);
const db = new PGlite();
const q = (s, p) => db.query(s, p).then(r => r.rows);
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const as = async (authId) => db.exec(`select set_config('request.jwt.claim.sub', '${authId || ''}', false)`);
const expectErr = async (fn, txt, msg) => { try { await fn(); ok(false, msg + ' (engin villa)'); } catch (e) { ok(e.message.includes(txt), msg + ' → ' + e.message); } };

await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);
try { await db.exec(fs.readFileSync(new URL('001_init.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 001:', e.message, e.position); process.exit(1); }
await db.exec(fs.readFileSync(new URL('002_seed.sql', dir), 'utf8'));
try { await db.exec(fs.readFileSync(new URL('005_results.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 005:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('007_profile.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 007:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('008_mynd_dropin.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 008:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('009_adgangur.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 009:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('010_nafn_tima.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 010:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('011_fjarvist.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 011:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('012_innsyn.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 012:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('013_skilabod.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 013:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('014_samstarf.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 014:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('015_bidlisti.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 015:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('016_samstarf_fleiri.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 016:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('018_klippikort.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 018:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('019_einkathjalfun.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 019:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('020_myndbond.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 020:', e.message, e.position); process.exit(1); }
try { await db.exec(fs.readFileSync(new URL('021_tilkynningar_hlekkir.sql', dir), 'utf8')); } catch (e) { console.log('VILLA 021:', e.message, e.position); process.exit(1); }
console.log('Uppsetning tókst');

// Notendur
const U = { eythor: '00000000-0000-0000-0000-000000000001', alda: '00000000-0000-0000-0000-000000000002' };
const members = [];
await q(`insert into profiles (full_name, email, wodify_id) values ('Sigrún Wodify', 'sigrun@test.is', 42)`);
await q(`insert into auth.users (id, email) values ($1, 'eythor@test.is'), ($2, 'alda@test.is')`, [U.eythor, U.alda]);
await q(`update profiles set role = 'owner', full_name = 'Eyþór' where auth_id = $1`, [U.eythor]);
await q(`update profiles set role = 'coach', full_name = 'Alda' where auth_id = $1`, [U.alda]);
for (let i = 0; i < 6; i++) {
  const id = `10000000-0000-0000-0000-00000000000${i}`;
  await q(`insert into auth.users (id, email) values ($1, $2)`, [id, i === 0 ? 'SIGRUN@test.is' : `m${i}@test.is`]);
  members.push(id);
}
const linked = await q(`select full_name, auth_id from profiles where wodify_id = 42`);
ok(linked[0].auth_id === members[0], 'Nýr notandi tengist prófíl úr Wodify með sama netfangi (óháð há/lágstöfum)');
const pid = async (a) => (await q(`select id from profiles where auth_id = $1`, [a]))[0].id;

// Áskrift fyrir alla nema m5
for (let i = 0; i < 5; i++) await q(`insert into memberships (profile_id, plan) values ($1, '12 mánaða samningur')`, [await pid(members[i])]);

const n = (await q(`select count(*)::int c from classes`))[0].c;
ok(n > 150, `generate_classes bjó til ${n} tíma`);

// Tími á morgun kl. 16:30 sem er ekki of langt fram í tímann: búum til tíma eftir 10 klst. með hámarki 2
const [cls] = await q(`insert into classes (program_id, starts_at, ends_at, cap) select id, now() + interval '10 hours', now() + interval '11 hours', 2 from programs where name = 'Hreysti' returning id`);
const C = cls.id;

await as(members[0]); ok(await q(`select book_class($1) s`, [C]).then(r => r[0].s) === 'booked', 'm0 bókar → booked');
await as(members[1]); ok(await q(`select book_class($1) s`, [C]).then(r => r[0].s) === 'booked', 'm1 bókar → booked (fullt núna)');
await as(members[2]); ok(await q(`select book_class($1) s`, [C]).then(r => r[0].s) === 'waitlist', 'm2 → biðlisti');
await as(members[3]); ok(await q(`select book_class($1) s`, [C]).then(r => r[0].s) === 'waitlist', 'm3 → biðlisti');
{ const wl = await q(`select * from class_waitlist($1)`, [C]); ok(wl.length === 2 && wl[1].pos === 2 && wl[1].is_me, 'Biðlisti sýnilegur með númerum'); }
await as(members[5]); await expectErr(() => q(`select book_class($1)`, [C]), 'áskrift', 'm5 án áskriftar fær ekki að bóka');

await as(members[3]);
let list = await q(`select booked, waiting, my_status, my_position, cap from class_list(now(), now() + interval '1 day') where id = $1`, [C]);
ok(list[0].booked === 2 && list[0].waiting === 2 && list[0].my_position === 2, 'class_list: 2 skráðir, 2 á biðlista, m3 er nr. 2');

await as(members[0]); await q(`select cancel_booking($1)`, [C]);
const st = async (i) => (await q(`select status from bookings where class_id = $1 and profile_id = $2`, [C, await pid(members[i])]))[0]?.status;
ok(await st(0) === 'cancelled' && await st(2) === 'booked' && await st(3) === 'waitlist', 'm0 afbókar → m2 (fyrst á biðlista) fer sjálfkrafa inn');
const notif = await q(`select title from notifications where profile_id = $1`, [await pid(members[2])]);
ok(notif.length === 1 && notif[0].title.includes('fékkst pláss'), 'm2 fær tilkynningu: ' + notif[0]?.title);

await as(members[0]); ok(await q(`select book_class($1) s`, [C]).then(r => r[0].s) === 'waitlist', 'm0 bókar aftur → aftast á biðlista (á eftir m3)');

await as(members[4]); await expectErr(() => q(`select set_class_cap($1, 5)`, [C]), 'þjálfar', 'Iðkandi má ekki breyta hámarki');
await as(U.alda); const prom = await q(`select set_class_cap($1, 4) n`, [C]);
ok(prom[0].n === 2 && await st(3) === 'booked' && await st(0) === 'booked', 'Þjálfari hækkar hámark í 4 → 2 fara sjálfkrafa inn af biðlista');

await as(U.alda); await q(`select cancel_booking($1, $2)`, [C, await pid(members[1])]);
ok(await st(1) === 'cancelled', 'Þjálfari afskráir iðkanda');
await as(U.alda); ok(await q(`select book_class($1, $2) s`, [C, await pid(members[5])]).then(r => r[0].s) === 'booked', 'Þjálfari bætir við iðkanda án áskriftar (má)');

const roster = await q(`select full_name, status from class_roster($1)`, [C]);
ok(roster.length === 4, 'Nafnalisti sýnir 4 skráða');
await as(members[4]); ok((await q(`select * from class_roster($1)`, [C])).length === 0, 'Iðkandi sér ekki nafnalista');

// Afbókun of seint
const [late] = await q(`insert into classes (program_id, starts_at, ends_at) select id, now() + interval '10 minutes', now() + interval '1 hour' from programs where name = 'Hreysti' returning id`);
await as(U.alda); await q(`select book_class($1, $2)`, [late.id, await pid(members[4])]);
await as(members[4]); ok(await q(`select cancel_booking($1) s`, [late.id]).then(r => r[0].s) === 'late_cancel', 'Afbókun innan 30 mín. → late_cancel');

// Síðustu 30 mín.: laust pláss fer til þess sem bókar, þó aðrir bíði
await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1, $2, 'waitlist', now())`, [late.id, await pid(members[3])]);
await as(members[2]); ok(await q(`select book_class($1) s`, [late.id]).then(r => r[0].s) === 'booked', 'Innan 30 mín.: laust pláss bókast beint');

// Bókanir ekki opnar
const [far] = await q(`insert into classes (program_id, starts_at, ends_at) select id, now() + interval '3 days', now() + interval '3 days 1 hour' from programs where name = 'Hreysti' returning id`);
await as(members[4]); await expectErr(() => q(`select book_class($1)`, [far.id]), 'ekki opnar', 'Ekki hægt að bóka 3 dögum fyrir (opnar 1230 mín. fyrir)');

// Aflýsa tíma
await as(U.alda); await q(`select cancel_class($1, true, 'Veikindi')`, [C]);
const cn = await q(`select count(*)::int c from notifications where class_id = $1 and title like '%aflýst%'`, [C]);
ok(cn[0].c >= 4, `Aflýsing: ${cn[0].c} fengu tilkynningu`);
await as(members[4]); await expectErr(() => q(`select book_class($1)`, [C]), 'aflýst', 'Ekki hægt að bóka aflýstan tíma');

// Æfingar: birtast kl. 20 kvöldið áður
await as(U.eythor);
await q(`insert into workouts (program_id, day, components, status) select id, current_date + 1, '[]', 'published' from programs where name = 'Hreysti'`);
const w = await q(`select publish_at at time zone 'Atlantic/Reykjavik' t from workouts`);
ok(String(w[0].t).includes('20:00') || new Date(w[0].t).getUTCHours() === 20, 'Æfing birtist kl. 20:00 kvöldið áður: ' + w[0].t);

// Hlutverk
await as(members[4]); await q(`update profiles set role = 'owner' where auth_id = $1`, [members[4]]);
ok((await q(`select role from profiles where auth_id = $1`, [members[4]]))[0].role === 'member', 'Iðkandi getur ekki gert sig að eiganda');

await as(U.eythor); const ov = await q(`select * from member_overview()`); ok(ov.length >= 8, 'member_overview: ' + ov.length + ' prófílar');
await as(members[4]); ok((await q(`select * from member_overview()`)).length === 0, 'Iðkandi sér ekki iðkendalista');
// Bókanir opna á föstum tíma (kl. 12:00 daginn áður)
await as(U.eythor);
const [oa] = await q(`select booking_opens_at(c) t, (c.starts_at at time zone 'Atlantic/Reykjavik')::date d from classes c where id = $1`, [far.id]);
const exp = new Date(new Date(oa.d).getTime() - 86400000); exp.setUTCHours(12, 0, 0, 0);
ok(new Date(oa.t).getTime() === exp.getTime(), 'Opnar kl. 12:00 daginn áður: ' + new Date(oa.t).toISOString());
await q(`update settings set open_mode = 'relative', open_minutes = 60`);
const [ob] = await q(`select booking_opens_at(c) t, c.starts_at s from classes c where id = $1`, [far.id]);
ok(new Date(ob.s) - new Date(ob.t) === 3600000, 'Afstætt: 60 mín. fyrir tímann');
await q(`update settings set open_mode = 'fixed'`);

// Biðlisti færist sjálfkrafa inn þar til 10 mín. fyrir tímann
await as(U.eythor);
const [w20] = await q(`insert into classes (program_id, starts_at, ends_at, cap) select id, now() + interval '20 minutes', now() + interval '80 minutes', 1 from programs where name = 'Hreysti' returning id`);
await as(members[0]); await q(`select book_class($1)`, [w20.id]);
await as(members[1]); ok((await q(`select book_class($1) s`, [w20.id]))[0].s === 'waitlist', '20 mín. fyrir: fullt → biðlisti');
await as(members[0]); await q(`select cancel_booking($1)`, [w20.id]);
ok((await q(`select status from bookings where class_id = $1 and profile_id = $2`, [w20.id, await pid(members[1])]))[0].status === 'booked', 'Afbókun 20 mín. fyrir: fyrsti á biðlista fer sjálfkrafa inn');

// Fellur niður 2 klst. fyrir ef 3 eða færri eru skráðir
await as(U.eythor);
const mk = async (mins) => (await q(`insert into classes (program_id, starts_at, ends_at) select id, now() + make_interval(mins => $1), now() + make_interval(mins => $1 + 60) from programs where name = 'Hreysti' returning id`, [mins]))[0].id;
const few = await mk(115), many = await mk(116), early = await mk(200);
for (let i = 0; i < 3; i++) await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [few, await pid(members[i])]);
for (let i = 0; i < 4; i++) await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [many, await pid(members[i])]);
await q(`select auto_cancel_low()`);
const cs = async (id) => (await q(`select cancelled_at is not null c from classes where id = $1`, [id]))[0].c;
ok(await cs(few) === true, '3 skráðir, 2 klst. fyrir → tíminn fellur niður');
ok(await cs(many) === false, '4 skráðir → tíminn heldur');
ok(await cs(early) === false, '3+ klst. fyrir → ekki ákveðið enn');
ok((await q(`select count(*)::int n from notifications where class_id = $1`, [few]))[0].n >= 3, 'Þeir skráðu fá tilkynningu');
// Afbókun innan 2 klst. → 3 eftir → fellur niður; en síðustu 20 mín. heldur tíminn sér
await as(members[3]); await q(`select cancel_booking($1)`, [many]);
ok(await cs(many) === true, 'Afbókun 1 klst. 56 mín. fyrir → 3 eftir → tíminn fellur niður');
await as(U.eythor);
const late20 = await mk(15);
for (let i = 0; i < 3; i++) await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [late20, await pid(members[i])]);
await q(`select auto_cancel_low()`);
ok(await cs(late20) === false, '15 mín. í tímann → heldur sér þó 3 séu skráðir');

// Skráðir og innskráning iðkanda sjálfs
await as(members[2]);
ok((await q(`select * from class_attendees($1)`, [late.id])).length >= 1, 'Iðkandi sér hverjir eru skráðir');
await q(`select self_check_in($1)`, [late.id]);
ok((await q(`select checked_in from class_attendees($1) where is_me`, [late.id]))[0].checked_in === true, 'Iðkandi skráði sig sjálf(ur) inn');
await expectErr(() => q(`select self_check_in($1)`, [far.id]), '30 mín', 'Ekki hægt að skrá sig inn löngu fyrir tímann');

// Prófíll: hlutverk og staða
await as(U.eythor);
const p5 = await pid(members[5]);
await q(`update profiles set role = 'coach', address = 'Eyravegur 1', gender = 'kona' where id = $1`, [p5]);
ok((await q(`select role from profiles where id = $1`, [p5]))[0].role === 'coach', 'Eigandi gerir iðkanda að þjálfara');
await expectErr(() => q(`update profiles set role = 'member' where auth_id = $1`, [U.eythor]), 'eigandahlutverkið', 'Eigandi getur ekki tekið eigandahlutverk af sjálfum sér');
await q(`update profiles set status = 'suspended' where auth_id = $1`, [members[4]]);
await as(members[4]); await expectErr(() => q(`select book_class($1)`, [w20.id]), 'ekki virkur', 'Iðkandi í bið getur ekki bókað');
await q(`update profiles set status = 'active' where auth_id = $1`, [members[4]]);
ok((await q(`select status from profiles where auth_id = $1`, [members[4]]))[0].status === 'suspended', 'Iðkandi getur ekki virkjað sig sjálfur');
await as(U.eythor); await q(`update profiles set status = 'active' where auth_id = $1`, [members[4]]);

// Þjálfari: setja á biðlista og drop-in
await as(U.alda);
const [wl] = await q(`insert into classes (program_id, starts_at, ends_at) select id, now() + interval '1 day', now() + interval '1 day 1 hour' from programs where name = 'Hreysti' returning id`);
ok((await q(`select staff_add($1, $2, true) s`, [wl.id, await pid(members[0])]))[0].s === 'waitlist', 'Þjálfari setur iðkanda á biðlista (þó laust sé)');
const [di] = await q(`select create_dropin('Gestur Gestsson', null, '8881234') id`);
ok(!!di.id, 'Þjálfari stofnar drop-in gest án netfangs');
ok((await q(`select staff_add($1, $2, true) s`, [wl.id, di.id]))[0].s === 'waitlist', 'Drop-in fer á biðlista');
ok((await q(`select staff_add($1, $2, false) s`, [wl.id, await pid(members[1])]))[0].s === 'booked', 'Þjálfari bætir beint í tímann');
await as(members[2]); await expectErr(() => q(`select create_dropin('X')`), 'Aðeins þjálfarar', 'Iðkandi getur ekki stofnað drop-in');

// Aðgangur: án áskriftar sést ekkert
const noSub = '10000000-0000-0000-0000-000000000099';
await q(`insert into auth.users (id, email) values ($1, 'ny@test.is')`, [noSub]);
await as(noSub);
ok((await q(`select has_access() a`))[0].a === false, 'Án áskriftar: enginn aðgangur');
ok((await q(`select * from class_list(now() - interval '1 day', now() + interval '3 days')`)).length === 0, 'Án áskriftar: tímataflan er tóm');
ok((await q(`select * from class_attendees($1)`, [wl.id])).length === 0, 'Án áskriftar: sést ekki hverjir eru skráðir');
await as(members[1]);
ok((await q(`select has_access() a`))[0].a === true && (await q(`select * from class_list(now() - interval '1 day', now() + interval '3 days')`)).length > 0, 'Með áskrift: sér tímatöflu');

// Klippikort: 2 skipti
await as(U.eythor);
await q(`insert into memberships (profile_id, plan, punches) values ($1, '10 skipta kort', 2)`, [await pid(noSub)]);
const pc = await q(`insert into classes (program_id, starts_at, ends_at, cap) select id, now() + interval '10 hours' + (g || ' minutes')::interval, now() + interval '11 hours' + (g || ' minutes')::interval, 20 from programs, generate_series(1, 3) g where name = 'Hreysti' returning id`);
await as(noSub);
ok((await q(`select has_access() a`))[0].a === true, 'Klippikort: aðgangur meðan skipti eru eftir');
await q(`select book_class($1)`, [pc[0].id]); await q(`select book_class($1)`, [pc[1].id]);
await expectErr(() => q(`select book_class($1)`, [pc[2].id]), 'Engin gild áskrift', 'Klippikort: ekki hægt að bóka þegar skiptin eru búin');
ok((await q(`select * from my_punch_cards()`))[0].booked_ahead === 2, 'Klippikort: bókanir framundan sjást');
await q(`select cancel_booking($1)`, [pc[1].id]);
ok((await q(`select book_class($1) s`, [pc[2].id]))[0].s === 'booked', 'Klippikort: afbókun skilar skiptinu');
await as(U.eythor); await q(`update memberships set punches_before = 2 where profile_id = $1`, [await pid(noSub)]);
await as(noSub);
ok((await q(`select has_access() a`))[0].a === false, 'Klippikort: búið → enginn aðgangur þótt gildistími sé eftir');

// Einkaþjálfun
const ptp = await pid(members[2]);
await as(members[2]); ok((await q(`select has_pt() x`))[0].x === false, '1 on 1: ekki án einkaþjálfunar');
await expectErr(() => q(`select save_pt_workout($1, current_date, '[{"type":"metcon","body":"x"}]', 'published')`, [ptp]), 'Aðeins þjálfarar', '1 on 1: iðkandi getur ekki skrifað');
await as(U.eythor);
await q(`insert into memberships (profile_id, plan) values ($1, 'Einkaþjálfun')`, [await pid(members[2])]);
await q(`select save_pt_workout($1, current_date, '[{"type":"metcon","title":"Dagur 1","body":"5x5"}]', 'published')`, [await pid(members[2])]);
await as(members[2]);
ok((await q(`select has_pt() x`))[0].x === true, '1 on 1: með einkaþjálfun');
ok((await q(`select count(*)::int n from notifications where kind = 'pt'`))[0].n === 1, '1 on 1: tilkynning við birtingu');
const [vid] = await q(`insert into pt_videos (profile_id, day, path, note) values ($1::uuid, current_date, $1::text || '/a.mp4', 'Hvernig er formið?') returning id`, [ptp]);
await as(U.eythor);
ok((await q(`select count(*)::int n from notifications where kind = 'pt_video'`))[0].n >= 1, 'Myndband: eigandi fær tilkynningu');
ok((await q(`select link from notifications where kind = 'pt_video' order by id desc limit 1`))[0].link === '/stjorn/idkendur/' + ptp + '?t=pt', 'Myndband: tilkynning vísar á prófílinn');
await q(`select pt_video_feedback($1, 'Flott! Haltu bakinu beinu.')`, [vid.id]);
await as(members[2]);
ok((await q(`select count(*)::int n from notifications where kind = 'pt_feedback'`))[0].n === 1, 'Myndband: iðkandi fær endurgjöf');
await expectErr(() => q(`select pt_video_feedback($1, 'x')`, [vid.id]), 'Aðeins þjálfarar', 'Myndband: iðkandi gefur ekki endurgjöf');

// Eigið nafn á tíma
await as(U.eythor);
await q(`update classes set title = 'Hreysti: Jólaæfing' where id = $1`, [wl.id]);
await as(members[1]);
ok((await q(`select program from class_list(now(), now() + interval '2 days') where id = $1`, [wl.id]))[0]?.program === 'Hreysti: Jólaæfing', 'Tími með eigin nafni birtist undir því nafni');

// Fjarvist
await as(U.eythor);
const [ns] = await q(`insert into classes (program_id, starts_at, ends_at) select id, now() - interval '3 hours', now() - interval '2 hours' from programs where name = 'Hreysti' returning id`);
const [ns2] = await q(`insert into classes (program_id, starts_at, ends_at) select id, now() - interval '4 hours', now() - interval '3 hours' from programs where name = 'Hreysti' returning id`);
for (const i of [0, 1, 2]) await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [ns.id, await pid(members[i])]);
await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [ns2.id, await pid(members[0])]);
await q(`update bookings set checked_in_at = now() where class_id = $1 and profile_id = $2`, [ns.id, await pid(members[0])]);
ok(Number((await q(`select mark_no_shows() n`))[0].n) === 2, 'Tveir sem mættu ekki merktir fjarverandi');
ok((await q(`select status from bookings where class_id = $1 and profile_id = $2`, [ns2.id, await pid(members[0])]))[0].status === 'booked', 'Engin mæting skráð í tímanum → enginn merktur fjarverandi');
ok((await q(`select count(*)::int n from notifications where class_id = $1 and kind = 'no_show'`, [ns.id]))[0].n === 2, 'Þeir fá áminningu');
ok(Number((await q(`select mark_no_shows() n`))[0].n) === 0, 'Ekki tvítekið');
await as(U.alda); await q(`select check_in($1, $2, true)`, [ns.id, await pid(members[1])]);
ok((await q(`select status from bookings where class_id = $1 and profile_id = $2`, [ns.id, await pid(members[1])]))[0].status === 'booked', 'Þjálfari leiðréttir fjarvist');

// Skor
const [bs] = await q(`select id from movements where name = 'Back Squat'`);
const [wk] = await q(`select id from workouts limit 1`);
await as(members[1]);
const r1 = (await q(`select save_result($1) id`, [{ workout_id: wk.id, comp_key: 'a', movement_id: bs.id, sets: 1, reps: 5, weight: 80, kind: 'weight', score_num: 80, score_text: '1 x 5 @ 80' }]))[0].id;
const r1b = (await q(`select save_result($1) id`, [{ workout_id: wk.id, comp_key: 'a', movement_id: bs.id, sets: 1, reps: 5, weight: 85, kind: 'weight', score_num: 85 }]))[0].id;
ok(String(r1) === String(r1b), 'Sama hluta skráð aftur → skorið uppfærist (ekki tvítekið)');
await q(`select save_result($1)`, [{ movement_id: bs.id, sets: 1, reps: 1, weight: 110, day: '2026-01-10', kind: 'weight', score_num: 110 }]);
ok((await q(`select * from lift_history($1)`, [bs.id])).length === 2, 'Saga: 2 skráningar í Back Squat');
ok(Number((await q(`select * from my_lifts()`))[0].best_1rm) === 110, 'Besta 1RM = 110');
await as(members[2]);
await q(`select save_result($1)`, [{ workout_id: wk.id, comp_key: 'a', movement_id: bs.id, sets: 1, reps: 5, weight: 100, kind: 'weight', score_num: 100 }]);
ok((await q(`select * from component_leaderboard($1, 'a')`, [wk.id])).length === 2, 'Stigatafla sýnir alla sem skráðu');
ok((await q(`select * from lift_history($1, $2)`, [bs.id, await pid(members[1])])).length === 0, 'Iðkandi sér ekki sögu annarra');
await expectErr(() => q(`select save_result($1)`, [{ id: r1, weight: 1 }]), 'fannst ekki', 'Iðkandi getur ekki breytt skori annars');
await as(U.alda); ok((await q(`select * from lift_history($1, $2)`, [bs.id, await pid(members[1])])).length === 2, 'Þjálfari sér sögu iðkanda');

// Innsýn (aðeins eigandi)
await as(U.eythor);
const ins = await q(`select * from insights('2000-01-01', current_date)`);
ok(ins.some((r) => r.kind === 'noshow') && ins.some((r) => r.kind === 'attend'), 'Innsýn: listar yfir mætingu og fjarvistir');
ok((await q(`select * from insights_summary(current_date - 30, current_date)`)).length === 1, 'Innsýn: heildartölur');
await as(members[1]); ok((await q(`select * from insights('2000-01-01', current_date)`)).length === 0, 'Iðkandi sér ekki innsýn');
// Skilaboð: iðkandi sendir, eigandi fær tilkynningu og sér í innhólfi
await as(members[2]); await q(`select send_support_message('Áskrift', '8881234', 'Keypti í gær en kemst ekki inn')`);
ok((await q(`select my_support_pending() as t`))[0].t !== null, 'Skilaboð: iðkandi sér að þau eru send');
ok((await q(`select * from support_inbox()`)).length === 0, 'Skilaboð: iðkandi sér ekki innhólf');
await as(U.eythor);
const inbox = await q(`select * from support_inbox()`);
ok(inbox.length === 1 && inbox[0].what === 'Áskrift', 'Skilaboð: eigandi sér skilaboðin');
ok((await q(`select count(*)::int n from notifications where kind = 'support'`))[0].n >= 1, 'Skilaboð: eigandi fær tilkynningu');
await q(`select support_handled($1)`, [inbox[0].id]);
ok((await q(`select * from support_inbox()`)).length === 0, 'Skilaboð: afgreitt hverfur úr innhólfi');
// Samstarf: kynning aðeins fyrir Mömmuhreysti-áskrift
await as(U.eythor);
await q(`insert into promos (partner, title, code, audience_plan) values ('Yrja', '20% afsláttur', 'BOX800', 'Mömmuhreysti')`);
const reach0 = (await q(`select promo_reach('Mömmuhreysti') n`))[0].n;
await as(members[2]);
ok((await q(`select * from my_promos()`)).length === 0, 'Samstarf: sést ekki án Mömmuhreysti-áskriftar');
await as(U.eythor);
const pid2 = (await q(`select id from profiles where auth_id = $1`, [members[2]]))[0].id;
await q(`insert into memberships (profile_id, plan) values ($1, 'Mömmuhreysti 3 mánuðir')`, [pid2]);
ok((await q(`select promo_reach('Mömmuhreysti') n`))[0].n === reach0 + 1, 'Samstarf: fjöldi sem sér kynninguna');
await as(members[2]);
const pr = await q(`select * from my_promos()`);
ok(pr.length === 1 && pr[0].code === 'BOX800', 'Samstarf: sést með Mömmuhreysti-áskrift');
await q(`select promo_event($1, 'copy')`, [pr[0].id]);
await as(U.eythor);
ok((await q(`select copies from promos`))[0].copies === 1, 'Samstarf: afritun talin');
ok((await q(`select plan_matches('Mömmuhreysti 4 vikur', 'Konuhreysti 1 mánuður|Mömmuhreysti 4 vikur') x`))[0].x === true, 'Samstarf: fleiri en ein áskrift');
ok((await q(`select plan_matches('3 mánuðir', 'Konuhreysti 1 mánuður|Mömmuhreysti 4 vikur') x`))[0].x === false, 'Samstarf: önnur áskrift sér ekki');

// Póstur þegar iðkandi er gerður óvirkur (Resend og Vault eru hermd hér)
await db.exec(`
  create schema net; create schema vault;
  create table net._http_response (id bigint primary key, status_code int, content text);
  create table net.sent (id bigserial primary key, url text, headers jsonb, body jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language plpgsql as $f$
    declare i bigint; begin insert into net.sent (url, headers, body) values (url, headers, body) returning id into i;
    insert into net._http_response values (i, 200, '{"id":"x"}'); return i; end $f$;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
`);
try { await db.exec(fs.readFileSync(new URL('022_postur_ovirkur.sql', dir), 'utf8').replace(/create extension[^;]*;/, '')); } catch (e) { console.log('VILLA 022:', e.message, e.position); process.exit(1); }
const kona = (await q(`insert into profiles (full_name, email, gender) values ('Guðrún Jónsdóttir', 'gudrun@test.is', 'kona') returning id`))[0].id;
await as(members[1]);
await expectErr(() => q(`select deactivate_member($1::uuid, true)`, [kona]), 'Aðeins eigandi', 'Póstur: iðkandi getur ekki gert annan óvirkan');
await as(U.eythor);
ok((await q(`select deactivate_member($1::uuid, true) r`, [kona]))[0].r === 'no_key', 'Póstur: án Resend-lykils → no_key, en samt óvirk');
ok((await q(`select status from profiles where id = $1`, [kona]))[0].status === 'inactive', 'Póstur: staðan er óvirk');
await q(`update profiles set status = 'active' where id = $1`, [kona]);
await q(`insert into vault.decrypted_secrets values ('resend_api_key', 're_test')`);
ok((await q(`select deactivate_member($1::uuid, true) r`, [kona]))[0].r === 'sent', 'Póstur: sendur þegar lykill er til');
const sent = (await q(`select * from net.sent order by id desc limit 1`))[0];
ok(sent.body.to[0] === 'gudrun@test.is' && sent.body.subject.includes('runnið út') && sent.body.text.startsWith('Sæl Guðrún'), 'Póstur: rétt netfang, efni og kveðja („Sæl Guðrún“)');
ok(sent.body.text.includes('sportabler.com/shop/box800') && sent.body.text.includes('Alda og Eyþór'), 'Póstur: hlekkur og undirskrift');
ok(sent.headers.Authorization === 'Bearer re_test' && sent.body.from.includes('app@box800.is'), 'Póstur: lykill og sendandi');
const ml = await q(`select * from member_emails($1::uuid)`, [kona]);
ok(ml.length === 2 && ml[0].ok === true && ml[1].ok === false, 'Póstur: saga sýnir sendan póst og þann sem fór ekki');
ok((await q(`select deactivate_member($1::uuid, false) r`, [kona]))[0].r === 'off', 'Póstur: hægt að sleppa pósti');

// Þjálfari tekinn af tíma
await db.exec(fs.readFileSync(new URL('023_taka_thjalfara_ut.sql', dir), 'utf8'));
await as(U.eythor);
const tc = (await q(`select id from classes order by id limit 1`))[0].id;
const ey = (await q(`select id from profiles where auth_id = $1`, [U.eythor]))[0].id;
await q(`select set_class_coach($1, $2::uuid)`, [tc, ey]);
ok((await q(`select coach_id from classes where id = $1`, [tc]))[0].coach_id === ey, 'Þjálfari: settur á tíma');
await q(`select set_class_coach($1, null)`, [tc]);
ok((await q(`select coach_id from classes where id = $1`, [tc]))[0].coach_id === null, 'Þjálfari: tekinn af tíma aftur');

// ---- Yfirferð fyrir opnun (024) ----
await as('');
await db.exec(fs.readFileSync(new URL('024_yfirferd.sql', dir), 'utf8'));
await db.exec(`update settings set auto_cancel_on = false, open_mode = 'relative', open_minutes = 100000, cancel_minutes = 10`);
const yp = (await q(`select id from programs order by sort limit 1`))[0].id;
const yc = async (mins, cap) => (await q(`insert into classes (program_id, starts_at, ends_at, cap) values ($1, now() + make_interval(mins => $2), now() + make_interval(mins => $2 + 60), $3) returning id`, [yp, mins, cap]))[0].id;
const yu = [];
for (let i = 0; i < 4; i++) {
  const a = `20000000-0000-0000-0000-00000000000${i}`;
  await q(`insert into auth.users (id, email) values ($1, $2)`, [a, `yf${i}@test.is`]);
  const pid = (await q(`select id from profiles where auth_id = $1`, [a]))[0].id;
  await q(`insert into memberships (profile_id, plan, starts_on, punches) values ($1, 'Próf', current_date - 5, $2)`, [pid, i === 3 ? 1 : null]);
  yu.push({ a, pid });
}
const yst = async (c, u) => (await q(`select status from bookings where class_id = $1 and profile_id = $2`, [c, u.pid]))[0]?.status;
const y1 = await yc(300, 1);
for (const u of yu.slice(0, 3)) { await as(u.a); await q(`select book_class($1)`, [y1]); }
await as(''); await q(`update profiles set status = 'inactive' where id = $1`, [yu[1].pid]);
await as(yu[0].a); await q(`select cancel_booking($1)`, [y1]);
ok(await yst(y1, yu[2]) === 'booked' && await yst(y1, yu[1]) === 'waitlist', 'Yfirferð: óvirkur fremst á biðlista stoppar ekki afbókun, næsti fær plássið');
await as(yu[1].a); ok((await q(`select has_access() x`))[0].x === false, 'Yfirferð: óvirkur með gilda áskrift sér ekki tímatöflu');
await as(''); const y2 = await yc(-20, 5);
await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [y2, yu[0].pid]);
await as(yu[0].a); await expectErr(() => q(`select cancel_booking($1)`, [y2]), 'byrjaður', 'Yfirferð: ekki hægt að afbóka eftir á');
await as(''); const y3 = await yc(-100, 5); await q(`update classes set ends_at = now() - interval '20 min' where id = $1`, [y3]);
for (const u of [yu[0], yu[2]]) await q(`insert into bookings (class_id, profile_id, status) values ($1, $2, 'booked')`, [y3, u.pid]);
await as(yu[0].a); await q(`select self_check_in($1)`, [y3]);
await as(''); await q(`update classes set ends_at = now() - interval '70 min' where id = $1`, [y3]); await q(`select mark_no_shows()`);
ok(await yst(y3, yu[2]) === 'booked', 'Yfirferð: sjálf-innskráning eins merkir ekki hina fjarverandi');
await as(U.eythor); await q(`select check_in($1, $2, true)`, [y3, yu[0].pid]); await as(''); await q(`select mark_no_shows()`);
ok(await yst(y3, yu[2]) === 'no_show', 'Yfirferð: mæting frá þjálfara merkir fjarvist');
const y4 = await yc(400, 1), y5 = await yc(500, 1);
for (const c of [y4, y5]) for (const u of [yu[0], yu[3]]) { await as(u.a); await q(`select book_class($1)`, [c]); }
await as(yu[0].a); for (const c of [y4, y5]) await q(`select cancel_booking($1)`, [c]);
ok(await yst(y4, yu[3]) === 'booked' && await yst(y5, yu[3]) === 'waitlist', 'Yfirferð: klippikort fer ekki yfir skiptin af biðlista');
await as(yu[0].a); await q(`update profiles set email = 'x@x.is', status = 'active', guardian_id = $1, role = 'owner' where id = $2`, [yu[1].pid, yu[0].pid]);
const yp0 = (await q(`select email, guardian_id, role from profiles where id = $1`, [yu[0].pid]))[0];
ok(yp0.email === 'yf0@test.is' && yp0.guardian_id === null && yp0.role === 'member', 'Yfirferð: iðkandi breytir ekki netfangi, forráðamanni eða hlutverki');
await as(''); await q(`delete from profiles where id = $1`, [yu[2].pid]); await as(yu[2].a); await q(`select ensure_profile()`);
ok((await q(`select email from profiles where auth_id = $1`, [yu[2].a]))[0]?.email === 'yf2@test.is', 'Yfirferð: innskráð/ur án prófíls fær nýjan');

// Eigið markmið
await as(''); await db.exec(fs.readFileSync(new URL('025_markmid.sql', dir), 'utf8'));
await as(yu[0].a); await q(`update profiles set year_goal = 120 where id = $1`, [yu[0].pid]);
ok((await q(`select year_goal from profiles where id = $1`, [yu[0].pid]))[0].year_goal === 120, 'Markmið: iðkandi stillir sitt eigið');
await expectErr(() => q(`update profiles set year_goal = 0 where id = $1`, [yu[0].pid]), 'year_goal', 'Markmið: núll er ekki leyfilegt');

// Námskeið aðeins fyrir skráða
await as(''); for (let i = 0; i < 2; i++) await db.exec(fs.readFileSync(new URL('026_namskeid.sql', dir), 'utf8'));
const mkU = async (n, plan) => { const a = crypto.randomUUID(); await as(''); await q(`insert into auth.users (id, email) values ($1, $2)`, [a, n + '@nam.is']); const p = (await q(`select id from profiles where auth_id = $1`, [a]))[0].id; if (plan) await q(`insert into memberships (profile_id, plan) values ($1, $2)`, [p, plan]); return { a, pid: p }; };
const nA = await mkU('almennur', '1 mánuður'), nK = await mkU('karl', 'Karlahreysti 3 mánuðir'), nB = await mkU('barn', 'Unglingastyrkur (önn)'), nF = await mkU('foreldri', '1 mánuður');
await q(`update profiles set guardian_id = $1 where id = $2`, [nF.pid, nB.pid]);
await q(`delete from workouts where day = current_date`);
await q(`insert into workouts (program_id, day, components, status, publish_mode) select id, current_date, '[]', 'published', 'now' from programs`);
const seesN = async (u) => { await as(u.a); await db.exec('set role authenticated'); try { return (await q(`select p.name from workouts w join programs p on p.id = w.program_id where w.day = current_date order by p.sort`)).map((x) => x.name); } finally { await db.exec('reset role'); } };
await as(''); await db.exec('grant usage on schema public, auth to authenticated; grant select on workouts, programs to authenticated; grant execute on all functions in schema auth to authenticated');
const COURSE = ['Heldrihreysti', 'Karlahreysti', 'Konuhreysti', 'Mömmuhreysti', 'Mömmugrunnur', 'Unglingastyrkur'];
const sA = await seesN(nA);
ok(sA.includes('Hreysti') && !sA.some((n) => COURSE.includes(n)), 'Námskeið: almenn áskrift sér Hreysti en ekki námskeiðin (' + sA.join(', ') + ')');
const sK = await seesN(nK); ok(sK.includes('Karlahreysti') && !sK.includes('Konuhreysti'), 'Námskeið: karl sér Karlahreysti en ekki Konuhreysti');
ok((await seesN(nF)).includes('Unglingastyrkur'), 'Námskeið: foreldri sér æfingar barnsins');
ok((await seesN({ a: U.eythor })).length >= 9, 'Námskeið: eigandi sér allt');
await as(nA.a); ok(!(await q(`select name from my_programs()`)).some((x) => COURSE.includes(x.name)), 'Námskeið: vallistinn sýnir ekki námskeiðin');
await as(''); const kc = async (h) => (await q(`insert into classes (program_id, starts_at, ends_at, cap) select id, now() + make_interval(hours => $1), now() + make_interval(hours => $1 + 1), 10 from programs where name = 'Karlahreysti' returning id`, [h]))[0].id;
await q(`update settings set open_mode = 'relative', open_minutes = 100000`); const k2 = await kc(54);
await as(nA.a); await expectErr(() => q(`select book_class($1)`, [k2]), 'aðeins fyrir þau sem eru skráð', 'Námskeið: almenn áskrift bókar ekki námskeið');
await as(nK.a); ok((await q(`select book_class($1) r`, [k2]))[0].r === 'booked', 'Námskeið: skráður bókar');
await as(U.eythor); ok((await q(`select book_class($1, $2) r`, [k2, nA.pid]))[0].r === 'booked', 'Námskeið: þjálfari getur bætt við');

// Tilkynningar í símann
await as(''); await db.exec(`alter table net._http_response add column if not exists error_msg text`);
for (let i = 0; i < 2; i++) await db.exec(fs.readFileSync(new URL('027_simatilkynningar.sql', dir), 'utf8').replace(/create extension[^;]*;/g, ''));
const sentN = async () => (await q(`select count(*)::int n from net.sent`))[0].n;
const n0 = await sentN(); await q(`insert into notifications (profile_id, title) values ($1, 'x')`, [nA.pid]);
ok(await sentN() === n0, 'Sími: ekkert sent áður en eigandi kveikir');
const PURL = 'https://abc.supabase.co/functions/v1/push';
await as(nA.a); await expectErr(() => q(`select push_setup('P', '{}', $1)`, [PURL]), 'Aðeins eigandi', 'Sími: iðkandi getur ekki kveikt á kerfinu');
await as(U.eythor); await expectErr(() => q(`select push_setup('P', '{}', 'https://evil.is/push')`), 'Röng slóð', 'Sími: aðeins okkar eigin slóð');
await q(`select push_setup('PUB', '{"d":"x"}', $1)`, [PURL]); await q(`select push_setup('PUB2', '{"d":"y"}', $1)`, [PURL]);
await as(nA.a); ok((await q(`select push_key() k`))[0].k === 'PUB', 'Sími: lykillinn breytist ekki þótt kveikt sé aftur');
await q(`select save_push_sub('https://web.push.apple.com/a1', 'pk', 'au')`); await q(`select save_push_sub('https://web.push.apple.com/a2', 'pk', 'au')`);
await as(nK.a); await q(`select save_push_sub('https://web.push.apple.com/k1', 'pk', 'au')`);
await db.exec('set role authenticated'); await expectErr(() => q(`select vapid_private from push_config`), 'permission denied', 'Sími: lykillinn sést ekki úr appinu');
await expectErr(() => q(`select * from push_subs`), 'permission denied', 'Sími: tæki annarra sjást ekki'); await expectErr(() => q(`select push_send($1, 'a', 'b', '/')`, [nK.pid]), 'permission denied', 'Sími: iðkandi sendir ekki á aðra'); await db.exec('reset role');
await as(U.eythor); const n1 = await sentN(); await q(`select cancel_class($1, true, 'Prufa')`, [k2]);
const outs = await q(`select body from net.sent order by id desc limit $1`, [(await sentN()) - n1]);
const toA = outs.find((o) => o.body.subs.some((x) => x.endpoint.endsWith('/a1')));
ok(toA && toA.body.subs.length === 2 && /aflýst/.test(toA.body.message.title) && toA.body.message.link === '/timatafla', 'Sími: aflýsing fer í bæði tæki iðkandans');
ok(outs.some((o) => o.body.subs[0].endpoint.endsWith('/k1')) && outs.every((o) => new Set(o.body.subs.map((x) => x.endpoint.at(-2))).size === 1), 'Sími: hver fær bara sitt');
await as(''); await q(`update net._http_response set content = '{"sent":1,"gone":["https://web.push.apple.com/a2"],"failed":[{"status":403,"text":"x"}]}' where id in (select request_id from push_sent)`);
await as(U.eythor); const pst = (await q(`select * from push_status()`))[0];
ok(pst.ready && pst.devices === 2 && pst.people === 2 && /403/.test(pst.last_note), 'Sími: hætt tæki dettur út og villa sést í stöðunni');
await as(nK.a); await q(`select delete_push_sub('https://web.push.apple.com/a1')`); await q(`select save_push_sub('https://web.push.apple.com/a1', 'pk', 'au')`); await as('');
ok((await q(`select profile_id from push_subs where endpoint like '%/a1'`))[0].profile_id === nK.pid, 'Sími: tæki fylgir þeim sem er innskráður');
await db.exec('alter table net.sent rename to sent_x'); await q(`insert into notifications (profile_id, title) values ($1, 'bilun')`, [nK.pid]);
ok((await q(`select count(*)::int n from notifications where title = 'bilun'`))[0].n === 1, 'Sími: bilun í sendingu stoppar ekki tilkynninguna'); await db.exec('alter table net.sent_x rename to sent');

// Póstur af biðlista
for (let i = 0; i < 2; i++) await db.exec(fs.readFileSync(new URL('028_bidlisti_postur.sql', dir), 'utf8'));
{
  await as('');
  const pid = (await q(`select id from programs where name = 'Hreysti'`))[0].id;
  const mk = async (n, m, g) => (await q(`insert into profiles (full_name, email, gender) values ($1, $2, $3) returning id`, [n, m, g]))[0].id;
  const [A, B, C] = [await mk('Anna A', 'a@t.is', 'kona'), await mk('Birkir B', 'b@t.is', 'karl'), await mk('Cara C', null, null)];
  for (const x of [A, B, C]) await q(`insert into memberships (profile_id, plan) values ($1, 'Mánaðarkort')`, [x]);
  const cl = async () => (await q(`insert into classes (program_id, starts_at, ends_at, cap) values ($1, now() + interval '2 days', now() + interval '2 days 1 hour', 1) returning id`, [pid]))[0].id;
  const mails = async () => q(`select body from net.sent where url like '%resend%' order by id`);
  const k = await cl();
  await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1,$2,'booked',null),($1,$3,'waitlist',now()),($1,$4,'waitlist',now() + interval '1 second')`, [k, A, B, C]);
  await as(U.eythor); let n = (await mails()).length;
  await q(`select cancel_booking($1, $2)`, [k, A]);
  let m = await mails();
  ok(m.length === n + 1 && m.at(-1).body.to[0] === 'b@t.is' && /^Þú fékkst pláss: Hreysti/.test(m.at(-1).body.subject) && m.at(-1).body.text.startsWith('Sæll Birkir') && /skráður í tímann/.test(m.at(-1).body.text), 'Biðlistapóstur: sá fremsti fær póst þegar hann dettur inn');
  console.log('   ', m.at(-1).body.subject);
  fs.writeFileSync('/tmp/bidlisti.html', m.at(-1).body.html);
  n = m.length; await q(`select cancel_booking($1, $2)`, [k, B]);
  ok((await mails()).length === n && (await q(`select status from bookings where class_id = $1 and profile_id = $2`, [k, C]))[0].status === 'booked', 'Biðlistapóstur: enginn póstur ef netfang vantar, en plássið fæst');
  await q(`update settings set waitlist_mode = 'all'`); const k2b = await cl();
  await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1,$2,'booked',null),($1,$3,'waitlist',now())`, [k2b, C, B]);
  await q(`select cancel_booking($1, $2)`, [k2b, C]); m = await mails();
  ok(m.length === n + 1 && /^Laust pláss/.test(m.at(-1).body.subject), 'Biðlistapóstur: allir látnir vita ef stillt er á það');
  await q(`update settings set waitlist_mode = 'auto'`);
  // Þjálfari færir inn af biðlista: enginn póstur
  await as(''); const ks = await cl(); await q(`update classes set cap = 5 where id = $1`, [ks]);
  await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1,$2,'waitlist',now())`, [ks, A]);
  await as(U.eythor); n = (await mails()).length; await q(`select book_class($1, $2)`, [ks, A]);
  ok((await mails()).length === n && (await q(`select status from bookings where class_id = $1`, [ks]))[0].status === 'booked', 'Biðlistapóstur: enginn póstur þegar þjálfari færir inn');

  // 24 skráðir, 20 á biðlista, hámark hækkað í 32
  await as(''); const ppl = [];
  for (let i = 0; i < 44; i++) { const x = await mk('Röð ' + i, 'r' + i + '@t.is', null); ppl.push(x); await q(`insert into memberships (profile_id, plan) values ($1, 'Mánaðarkort')`, [x]); }
  const slot = (await q(`insert into class_slots (program_id, weekday, start_time, end_time, cap) select program_id, weekday, '03:33', '04:33', 24 from class_slots where program_id = $1 limit 1 returning id`, [pid]))[0].id;
  const fill = async (days) => { const id = (await q(`insert into classes (program_id, slot_id, starts_at, ends_at) values ($1, $2, now() + make_interval(days => $3), now() + make_interval(days => $3, hours => 1)) returning id`, [pid, slot, days]))[0].id;
    // sett inn í öfugri röð svo röðin ráðist af tímanum á biðlistanum en ekki númerinu
    for (let i = 43; i >= 0; i--) await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1, $2, $3, case when $3 = 'waitlist' then now() + make_interval(secs => $4) end)`, [id, ppl[i], i < 24 ? 'booked' : 'waitlist', i]); return id; };
  const order = async (id) => (await q(`select profile_id, status from bookings where class_id = $1 order by status, waitlist_at`, [id]));
  const right = async (id) => { const o = await order(id), inn = new Set(o.filter((r) => r.status === 'booked').map((r) => r.profile_id)), w = o.filter((r) => r.status === 'waitlist').map((r) => r.profile_id);
    return inn.size === 32 && ppl.slice(0, 32).every((x) => inn.has(x)) && w.length === 12 && w.every((x, i) => x === ppl[32 + i]); };
  const c1 = await fill(3), c2 = await fill(10);
  await as(U.eythor); n = (await mails()).length;
  ok((await q(`select set_class_cap($1, 32) r`, [c1]))[0].r === 8 && await right(c1), 'Hámark 24→32: næstu 8 fara inn í réttri röð og 12 halda sinni röð');
  ok((await mails()).length === n + 8 && (await order(c2)).filter((r) => r.status === 'booked').length === 24, 'Hámark: þeir 8 fá póst og aðrir tímar óbreyttir');
  ok((await q(`select set_class_cap($1, 32, 'all') r`, [c1]))[0].r === 8 && await right(c2), 'Hámark fyrir alla tímana: biðlistinn færist líka inn í hinum tímunum');
  await as(''); await q(`update class_slots set cap = null where id = $1`, [slot]); await q(`update programs set default_cap = 24 where id = $1`, [pid]); const c3 = await fill(17);
  await as(U.eythor); await q(`update programs set default_cap = 32 where id = $1`, [pid]);
  ok(await right(c3), 'Hámark námskeiðs hækkað: biðlistinn færist inn');
  // Biðlisti í tíma sem er ekki fullur (027 og eldri leyfðu það)
  await as(''); const st = async (id, who) => (await q(`select status from bookings where class_id = $1 and profile_id = $2`, [id, who]))[0]?.status;
  const stuck = async () => { const id = await cl(); await q(`update classes set cap = 24 where id = $1`, [id]); await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1,$2,'waitlist',now())`, [id, A]); return id; };
  const h0 = await stuck();
  for (let i = 0; i < 2; i++) await db.exec(fs.readFileSync(new URL('029_bidlisti_laust.sql', dir), 'utf8'));
  ok(await st(h0, A) === 'booked', 'Laust: uppfærslan hleypir þeim inn sem sátu fastir');
  const h1 = await stuck(); const eyId = (await q(`select id from profiles where auth_id = $1`, [U.eythor]))[0].id;
  await as(U.eythor); ok((await q(`select book_class($1) r`, [h1]))[0].r === 'booked' && await st(h1, A) === 'booked' && await st(h1, eyId) === 'booked', 'Laust: sá sem bókar fer inn og sá sem beið líka');
  await as(''); const h2 = await cl(); await q(`update classes set cap = 2 where id = $1`, [h2]); await as(U.eythor); n = (await mails()).length;
  ok((await q(`select staff_add($1, $2, true) r`, [h2, A]))[0].r === 'booked' && (await mails()).length === n, 'Laust: þjálfari velur biðlista en laust er → beint inn, enginn póstur');
  await q(`select staff_add($1, $2, true)`, [h2, B]);
  ok((await q(`select staff_add($1, $2, true) r`, [h2, C]))[0].r === 'waitlist', 'Fullt: þá fer viðkomandi á biðlista');
  await as(''); const h3 = await cl(); await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1,$2,'waitlist',now())`, [h3, A]);
  await as(U.eythor); ok((await q(`select book_class($1) r`, [h3]))[0].r === 'waitlist' && await st(h3, A) === 'booked', 'Eitt laust pláss: sá sem beið fær það, næsti fer á biðlista');
  await as(''); const k3 = await cl(); await db.exec('alter table net.sent rename to sent_x');
  await q(`insert into bookings (class_id, profile_id, status, waitlist_at) values ($1,$2,'booked',null),($1,$3,'waitlist',now())`, [k3, A, B]);
  await as(U.eythor); await q(`select cancel_booking($1, $2)`, [k3, A]);
  ok((await q(`select status from bookings where class_id = $1 and profile_id = $2`, [k3, B]))[0].status === 'booked', 'Biðlistapóstur: bilun í pósti stoppar ekki biðlistann');
  await db.exec('alter table net.sent_x rename to sent');
}

// Drop-in með kyni
for (let i = 0; i < 2; i++) await db.exec(fs.readFileSync(new URL('030_dropin_kyn.sql', dir), 'utf8'));
await as(U.eythor); { const g = (await q(`select create_dropin(p_name => 'Gestur G', p_gender => 'kona') r`))[0].r;
  ok((await q(`select gender, drop_in from profiles where id = $1`, [g]))[0].gender === 'kona', 'Drop-in: kyn vistast');
  ok(!!(await q(`select create_dropin(p_name => 'Gestur H', p_email => null, p_phone => null) r`))[0].r, 'Drop-in: virkar áfram án kyns'); }

console.log(fails ? `\n${fails} próf féllu` : '\nÖll próf stóðust');
process.exit(fails ? 1 : 0);
