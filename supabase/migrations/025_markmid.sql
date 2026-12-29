-- =====================================================================
-- BOX800 – eigið markmið: hversu margar æfingar iðkandi stefnir á yfir árið.
-- null = appið velur næsta áfanga sjálft. Keyrt á eftir 024. Má keyra aftur án skaða.
-- =====================================================================
alter table profiles add column if not exists year_goal int check (year_goal is null or year_goal between 1 and 730);
notify pgrst, 'reload schema';
