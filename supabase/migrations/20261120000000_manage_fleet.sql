begin;

create schema if not exists fleet_private;
revoke all on schema fleet_private from public;
grant usage on schema fleet_private to anon, authenticated;

create table fleet_private.staff (
  user_id uuid primary key references auth.users (id) on delete cascade
);
revoke all on fleet_private.staff from public, anon, authenticated;

create function fleet_private.is_staff()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from fleet_private.staff where user_id = (select auth.uid())) $$;
revoke all on function fleet_private.is_staff() from public;
grant execute on function fleet_private.is_staff() to anon, authenticated;

create function public.is_fleet_staff()
returns boolean language sql stable security invoker set search_path = ''
as $$ select fleet_private.is_staff() $$;
revoke all on function public.is_fleet_staff() from public;
grant execute on function public.is_fleet_staff() to authenticated;

create table public.fleet_categories (
  id uuid primary key default gen_random_uuid(),
  seed_key text unique,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  active boolean not null default true
);
create unique index fleet_categories_name_idx on public.fleet_categories (lower(btrim(name)));

insert into public.fleet_categories (seed_key, name) values
  ('suvs', 'SUVs'), ('sedans', 'Sedans'), ('hatchbacks', 'Hatchbacks'),
  ('crossovers', 'Crossovers'), ('pickups', 'Pickups'), ('luxury-cars', 'Luxury Cars'),
  ('vans', 'Vans'), ('minibuses', 'Minibuses'), ('buses', 'Buses')
on conflict (seed_key) do nothing;

create table public.fleet_vehicles (
  id uuid primary key default gen_random_uuid(),
  make text not null default '' check (char_length(make) <= 80),
  model text not null default '' check (char_length(model) <= 100),
  display_name text not null default '' check (char_length(display_name) <= 140),
  category_id uuid references public.fleet_categories (id) on delete restrict,
  self_drive boolean not null default false,
  with_driver boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 8),
  primary_photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (primary_photo_path is null or primary_photo_path = any(photo_paths)),
  constraint fleet_published_details_required check (status <> 'published' or (
    btrim(make) <> '' and btrim(model) <> '' and btrim(display_name) <> ''
    and category_id is not null and (self_drive or with_driver) and primary_photo_path is not null
  ))
);
create index fleet_vehicles_category_idx on public.fleet_vehicles (category_id);
create index fleet_published_order_idx on public.fleet_vehicles (created_at, id) where status = 'published';
create index fleet_published_photos_idx on public.fleet_vehicles using gin (photo_paths) where status = 'published';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fleet-photos', 'fleet-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create function fleet_private.validate_vehicle()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id then
      raise exception 'The vehicle ID cannot be changed.';
    end if;
    new.updated_at := clock_timestamp();
  end if;

  if new.status = 'published' and not exists (
    select 1 from public.fleet_categories where id = new.category_id and active
  ) then
    raise exception 'Choose an active category before publishing.';
  end if;

  if (tg_op = 'INSERT' or new.status = 'published' or new.photo_paths is distinct from old.photo_paths) and exists (
    select 1 from unnest(new.photo_paths) as photo(path)
    where path is null or path !~ ('^' || new.id::text || '/[a-zA-Z0-9_-]+\.(jpg|png|webp)$')
      or not exists (select 1 from storage.objects where bucket_id = 'fleet-photos' and name = photo.path)
  ) then
    raise exception 'Every photo must be uploaded to this vehicle’s folder before saving.';
  end if;

  return new;
end;
$$;
revoke all on function fleet_private.validate_vehicle() from public, anon, authenticated;
create trigger fleet_validate_vehicle before insert or update on public.fleet_vehicles
for each row execute function fleet_private.validate_vehicle();

alter table public.fleet_categories enable row level security;
alter table public.fleet_vehicles enable row level security;
revoke all on public.fleet_categories, public.fleet_vehicles from public, anon, authenticated;
grant select on public.fleet_categories, public.fleet_vehicles to anon, authenticated;
grant insert, update on public.fleet_categories, public.fleet_vehicles to authenticated;
grant select, insert, update on public.fleet_categories, public.fleet_vehicles to service_role;

create policy fleet_vehicle_read on public.fleet_vehicles for select to anon, authenticated
using (status = 'published' or (select fleet_private.is_staff()));
create policy fleet_vehicle_create on public.fleet_vehicles for insert to authenticated
with check ((select fleet_private.is_staff()));
create policy fleet_vehicle_edit on public.fleet_vehicles for update to authenticated
using ((select fleet_private.is_staff())) with check ((select fleet_private.is_staff()));

create policy fleet_category_read on public.fleet_categories for select to anon, authenticated
using ((select fleet_private.is_staff()) or exists (
  select 1 from public.fleet_vehicles where category_id = fleet_categories.id and status = 'published'
));
create policy fleet_category_create on public.fleet_categories for insert to authenticated
with check ((select fleet_private.is_staff()));
create policy fleet_category_edit on public.fleet_categories for update to authenticated
using ((select fleet_private.is_staff())) with check ((select fleet_private.is_staff()));

create policy fleet_photo_read on storage.objects for select to anon, authenticated
using (bucket_id = 'fleet-photos' and ((select fleet_private.is_staff()) or exists (
  select 1 from public.fleet_vehicles where status = 'published' and photo_paths @> array[storage.objects.name]
)));
create policy fleet_photo_upload on storage.objects for insert to authenticated
with check (bucket_id = 'fleet-photos' and (select fleet_private.is_staff())
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-zA-Z0-9_-]+\.(jpg|png|webp)$');

commit;
