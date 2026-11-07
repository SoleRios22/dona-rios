begin;

create table public.site_settings (
  id smallint primary key default 1 check (id = 1),
  banner_enabled boolean not null default false,
  banner_text text not null default '' check (char_length(banner_text) <= 160),
  updated_at timestamptz not null default now()
);

-- The only row is provisioned here; clients cannot insert or delete it.
insert into public.site_settings (id) values (1);

alter table public.site_settings enable row level security;

revoke all on table public.site_settings from anon, authenticated;
grant select on table public.site_settings to anon, authenticated;
grant update (banner_enabled, banner_text) on public.site_settings to authenticated;

create policy "site_settings_public_read"
  on public.site_settings for select
  to anon, authenticated using (true);

create policy "site_settings_admin_update"
  on public.site_settings for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create function public.site_settings_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.site_settings_set_updated_at();

commit;
