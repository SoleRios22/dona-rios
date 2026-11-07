-- Only for an EMPTY, DISPOSABLE LOCAL PostgreSQL database.
-- Not a migration. Never run this fixture against Supabase or production.
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
create table public.profiles (id uuid primary key, role text not null);
insert into public.profiles values
  ('00000000-0000-0000-0000-000000000001', 'admin'),
  ('00000000-0000-0000-0000-000000000002', 'customer');
-- Same implementation as the project's existing schema.
create function public.is_admin() returns boolean language sql security definer stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

\ir ../supabase/migrations/20261107_site_settings.sql

-- An anonymous visitor can read but cannot write.
set role anon;
do $$
begin
  if (select count(*) from public.site_settings) <> 1 then raise exception 'Missing singleton'; end if;
  begin
    update public.site_settings set banner_enabled = true where id = 1;
    raise exception 'Anonymous update permitted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- Authenticated customers have UPDATE privileges, but RLS filters every row.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
set role authenticated;
do $$
declare changed integer;
begin
  update public.site_settings set banner_text = 'Not allowed' where id = 1;
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Customer updated configuration'; end if;
end;
$$;
reset role;

update public.site_settings set updated_at = '2000-01-01';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
set role authenticated;
do $$
declare changed integer;
begin
  update public.site_settings set banner_enabled = true, banner_text = repeat('a', 160) where id = 1;
  get diagnostics changed = row_count;
  if changed <> 1 then raise exception 'Admin could not update'; end if;
  if (select updated_at from public.site_settings where id = 1) <= '2000-01-01' then raise exception 'Timestamp not updated'; end if;
  update public.site_settings set banner_enabled = false where id = 1;
  if (select banner_text from public.site_settings where id = 1) <> repeat('a', 160) then raise exception 'Disabling erased text'; end if;
  begin
    update public.site_settings set banner_text = repeat('a', 161) where id = 1;
    raise exception 'Text longer than 160 permitted';
  exception when check_violation then null;
  end;
  begin
    insert into public.site_settings (id) values (1);
    raise exception 'Admin insert permitted';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.site_settings where id = 1;
    raise exception 'Admin delete permitted';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.site_settings set id = 2 where id = 1;
    raise exception 'Admin changed singleton ID';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- The singleton CHECK also prevents a second row even for the table owner.
do $$
begin
  begin
    insert into public.site_settings (id) values (2);
    raise exception 'Second settings row permitted';
  exception when check_violation then null;
  end;
end;
$$;
select 'PASS: singleton, length, timestamp, text retention and RLS' as result;
