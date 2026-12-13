begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('booking-identity', 'booking-identity', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table fleet_private.booking_attempts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  fingerprint text not null,
  started_at timestamptz not null default now(),
  abandoned_at timestamptz,
  saved boolean not null default false
);
create unique index booking_attempt_active on fleet_private.booking_attempts (request_id) where abandoned_at is null;
create index booking_attempt_cleanup on fleet_private.booking_attempts (started_at) where not saved;

create table fleet_private.booking_rate_limits (
  source_key text not null,
  period timestamptz not null,
  hits integer not null,
  primary key (source_key, period)
);

create table public.booking_requests (
  id uuid primary key references fleet_private.booking_attempts (id) on delete restrict,
  reference text not null unique default ('JC-' || upper(replace(gen_random_uuid()::text, '-', ''))),
  vehicle_id uuid not null references public.fleet_vehicles (id) on delete restrict,
  vehicle_name text not null,
  rental_mode text not null check (rental_mode in ('self-drive', 'with-driver')),
  area text not null check (area in ('accra', 'outside-accra')),
  destination_town text check (char_length(destination_town) between 1 and 120),
  pickup_location text not null check (char_length(pickup_location) between 1 and 240),
  dropoff_location text not null check (char_length(dropoff_location) between 1 and 240),
  pickup_at timestamptz not null,
  dropoff_at timestamptz not null check (dropoff_at > pickup_at),
  full_name text not null check (char_length(full_name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 32),
  email text check (char_length(email) between 1 and 254),
  contact_preference text not null check (contact_preference in ('call', 'whatsapp')),
  document_type text not null check (document_type in ('ghana-card', 'passport', 'voter-id')),
  status text not null default 'pending_review' check (status in ('pending_review', 'confirmed')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  check ((area = 'outside-accra') = (destination_town is not null)),
  check ((status = 'confirmed') = (confirmed_at is not null))
);
create index booking_requests_recent on public.booking_requests (created_at desc, id);
create index booking_requests_vehicle on public.booking_requests (vehicle_id);

alter table fleet_private.booking_attempts enable row level security;
alter table fleet_private.booking_rate_limits enable row level security;
alter table public.booking_requests enable row level security;
revoke all on fleet_private.booking_attempts, fleet_private.booking_rate_limits, public.booking_requests from public, anon, authenticated;
grant select on public.booking_requests to authenticated;
create policy booking_staff_read on public.booking_requests for select to authenticated
  using ((select fleet_private.is_staff()));

create policy booking_staff_read_documents on storage.objects for select to authenticated
  using (bucket_id = 'booking-identity' and (select fleet_private.is_staff()) and exists (
    select 1 from public.booking_requests as booking
    where booking.id::text = split_part(storage.objects.name, '/', 1)
      and (storage.objects.name = booking.id::text || '/front'
        or (booking.document_type <> 'passport' and storage.objects.name = booking.id::text || '/back'))
  ));

create function public.booking_rate_hit(source text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  bucket timestamptz := date_bin('15 minutes', now(), '2000-01-01 00:00:00+00');
  count integer;
begin
  insert into fleet_private.booking_rate_limits as rates (source_key, period, hits)
  values (source, bucket, 1)
  on conflict (source_key, period) do update set hits = rates.hits + 1 where rates.hits < 12
  returning hits into count;
  if count is null then return false; end if;

  insert into fleet_private.booking_rate_limits as rates (source_key, period, hits)
  values ('global', bucket, 1)
  on conflict (source_key, period) do update set hits = rates.hits + 1 where rates.hits < 200
  returning hits into count;
  return count is not null;
end;
$$;

create function public.booking_begin(request_key uuid, payload_hash text, vehicle uuid, mode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  attempt fleet_private.booking_attempts%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(request_key::text, 8335));
  select * into attempt from fleet_private.booking_attempts
    where request_id = request_key and abandoned_at is null for update;
  if found then
    if attempt.fingerprint <> payload_hash then return jsonb_build_object('code', 'conflict'); end if;
    if attempt.saved then
      return (select jsonb_build_object('reference', reference) from public.booking_requests where id = attempt.id);
    end if;
    if attempt.started_at > now() - interval '15 minutes' then return jsonb_build_object('code', 'processing'); end if;
    update fleet_private.booking_attempts set abandoned_at = now() where id = attempt.id;
  end if;

  if not exists (select 1 from public.fleet_vehicles where id = vehicle and status = 'published'
    and ((mode = 'self-drive' and self_drive) or (mode = 'with-driver' and with_driver))) then
    return jsonb_build_object('code', 'vehicle');
  end if;
  if not exists (select 1 from storage.buckets where id = 'booking-identity' and not public) then
    return jsonb_build_object('code', 'upload');
  end if;
  insert into fleet_private.booking_attempts (request_id, fingerprint) values (request_key, payload_hash) returning * into attempt;
  return jsonb_build_object('attemptId', attempt.id);
end;
$$;

create function public.booking_finish(attempt_id uuid, details jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  attempt fleet_private.booking_attempts%rowtype;
  vehicle public.fleet_vehicles%rowtype;
  pickup_time timestamptz := (details->>'pickupAt')::timestamptz;
  dropoff_time timestamptz := (details->>'dropoffAt')::timestamptz;
  booking_reference text;
begin
  select * into attempt from fleet_private.booking_attempts where id = attempt_id for update;
  if not found or attempt.abandoned_at is not null then return jsonb_build_object('code', 'unavailable'); end if;
  if attempt.saved then
    return (select jsonb_build_object('reference', reference) from public.booking_requests where id = attempt.id);
  end if;

  -- Serialize publication changes with the final booking write.
  select * into vehicle from public.fleet_vehicles where id = (details->>'vehicleId')::uuid
    and status = 'published' and ((details->>'rentalMode' = 'self-drive' and self_drive)
      or (details->>'rentalMode' = 'with-driver' and with_driver)) for share;
  if not found then return jsonb_build_object('code', 'vehicle'); end if;
  if pickup_time <= clock_timestamp() or dropoff_time <= pickup_time then return jsonb_build_object('code', 'dates'); end if;

  if not exists (select 1 from storage.buckets where id = 'booking-identity' and not public)
    or not exists (select 1 from storage.objects where bucket_id = 'booking-identity' and name = attempt.id::text || '/front')
    or (details->>'documentType' <> 'passport' and not exists (
      select 1 from storage.objects where bucket_id = 'booking-identity' and name = attempt.id::text || '/back'
    )) then return jsonb_build_object('code', 'upload'); end if;

  insert into public.booking_requests (id, vehicle_id, vehicle_name, rental_mode, area, destination_town,
    pickup_location, dropoff_location, pickup_at, dropoff_at, full_name, phone, email, contact_preference, document_type)
  values (attempt.id, vehicle.id, vehicle.display_name, details->>'rentalMode', details->>'area', details->>'destinationTown',
    details->>'pickupLocation', details->>'dropoffLocation', pickup_time, dropoff_time,
    details->>'fullName', details->>'phone', details->>'email', details->>'contactPreference', details->>'documentType')
  returning reference into booking_reference;
  update fleet_private.booking_attempts set saved = true where id = attempt.id;
  return jsonb_build_object('reference', booking_reference);
end;
$$;

create function public.booking_abandon(attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  attempt fleet_private.booking_attempts%rowtype;
begin
  select * into attempt from fleet_private.booking_attempts where id = attempt_id for update;
  if not found then return jsonb_build_object('remove', false); end if;
  if attempt.saved then
    return (select jsonb_build_object('reference', reference) from public.booking_requests where id = attempt.id);
  end if;
  update fleet_private.booking_attempts set abandoned_at = coalesce(abandoned_at, now()) where id = attempt.id;
  return jsonb_build_object('remove', true);
end;
$$;

create function public.booking_cleanup_candidates()
returns setof uuid language plpgsql security definer set search_path = '' as $$
begin
  delete from fleet_private.booking_rate_limits where period < now() - interval '1 day';
  return query
    with stale as (
      select id from fleet_private.booking_attempts
      where not saved and started_at < now() - interval '15 minutes'
      order by started_at limit 25 for update skip locked
    )
    update fleet_private.booking_attempts as attempts set abandoned_at = coalesce(abandoned_at, now())
      from stale where attempts.id = stale.id returning attempts.id;
end;
$$;

create function public.booking_finish_cleanup(attempt_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from fleet_private.booking_attempts where id = attempt_id and not saved and abandoned_at is not null;
$$;

create function public.confirm_booking_request(booking_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not fleet_private.is_staff() then return false; end if;
  update public.booking_requests set status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid()
    where id = booking_id and status = 'pending_review';
  return found;
end;
$$;

revoke all on function public.booking_rate_hit(text), public.booking_begin(uuid, text, uuid, text),
  public.booking_finish(uuid, jsonb), public.booking_abandon(uuid), public.booking_cleanup_candidates(),
  public.booking_finish_cleanup(uuid), public.confirm_booking_request(uuid) from public, anon, authenticated;
grant execute on function public.booking_rate_hit(text), public.booking_begin(uuid, text, uuid, text),
  public.booking_finish(uuid, jsonb), public.booking_abandon(uuid), public.booking_cleanup_candidates(),
  public.booking_finish_cleanup(uuid) to service_role;
grant execute on function public.confirm_booking_request(uuid) to authenticated;

commit;
