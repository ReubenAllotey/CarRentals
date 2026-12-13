begin;

alter table public.booking_requests drop constraint booking_requests_status_check;
alter table public.booking_requests
  add constraint booking_requests_status_check check (status in ('pending_review', 'awaiting_payment', 'confirmed')),
  add column agreed_rate numeric(12,2) check (agreed_rate > 0),
  add column required_deposit numeric(12,2) check (required_deposit >= 0 and required_deposit <= agreed_rate),
  add column verified_amount numeric(12,2) check (verified_amount > 0 and verified_amount <= agreed_rate),
  add column payment_reference text check (char_length(payment_reference) <= 120),
  add column payment_verified_at timestamptz,
  add column payment_verified_by uuid references auth.users (id) on delete set null,
  add column workflow_version integer not null default 0,
  add check (status <> 'awaiting_payment' or (agreed_rate is not null and required_deposit is not null)),
  add check ((verified_amount is not null) = (payment_verified_at is not null));

create index booking_confirmed_schedule on public.booking_requests (vehicle_id, pickup_at, dropoff_at) where status = 'confirmed';

-- A write to this per-vehicle row serializes confirmations, including at repeatable-read isolation.
-- Existing confirmed requests stay intact and take part in all future conflict checks.
create table fleet_private.booking_schedule_locks (
  vehicle_id uuid primary key references public.fleet_vehicles (id) on delete cascade,
  touched_at timestamptz not null default clock_timestamp()
);
revoke all on fleet_private.booking_schedule_locks from public, anon, authenticated;

alter table fleet_private.contact_enquiries add column status text not null default 'new'
  check (status in ('new', 'in_progress', 'resolved'));
create index contact_enquiries_recent on fleet_private.contact_enquiries (created_at desc, id);

create function fleet_private.require_staff()
returns void language plpgsql stable set search_path = '' as $$
begin
  if not fleet_private.is_staff() then
    raise insufficient_privilege using message = 'Staff access is required.';
  end if;
end;
$$;
revoke all on function fleet_private.require_staff() from public, anon, authenticated;

create function fleet_private.booking_availability(request public.booking_requests)
returns text language sql stable set search_path = '' as $$
  select case
    when request.pickup_at <= statement_timestamp() then 'dates_passed'
    when not exists (
      select 1 from public.fleet_vehicles as vehicle where vehicle.id = request.vehicle_id and vehicle.status = 'published'
        and ((request.rental_mode = 'self-drive' and vehicle.self_drive) or (request.rental_mode = 'with-driver' and vehicle.with_driver))
    ) then 'vehicle_unavailable'
    when exists (
      select 1 from public.booking_requests as other where other.vehicle_id = request.vehicle_id
        and other.status = 'confirmed' and other.id <> request.id
        and other.pickup_at < request.dropoff_at and other.dropoff_at > request.pickup_at
    ) then 'conflict'
    else 'available'
  end;
$$;
revoke all on function fleet_private.booking_availability(public.booking_requests) from public, anon, authenticated;

create function public.staff_booking_availability(booking_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  request public.booking_requests%rowtype;
begin
  perform fleet_private.require_staff();
  select * into request from public.booking_requests where id = booking_id;
  if not found then return 'not_found'; end if;
  return fleet_private.booking_availability(request);
end;
$$;

-- Replace the old direct confirmation so every confirmation requires verified payment.
drop function public.confirm_booking_request(uuid);
create function public.staff_update_booking(
  booking_id uuid, expected_version integer, action text, rate numeric default null, deposit numeric default null,
  paid_amount numeric default null, receipt_reference text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  request public.booking_requests%rowtype;
  availability text;
  reference_text text := nullif(btrim(receipt_reference), '');
begin
  perform fleet_private.require_staff();
  select * into request from public.booking_requests where id = booking_id for update;
  if not found then raise exception 'The booking request could not be found.'; end if;
  if expected_version is distinct from request.workflow_version then
    raise serialization_failure using message = 'This request changed. Reload it before trying again.';
  end if;

  if action = 'set_terms' then
    if request.status not in ('pending_review', 'awaiting_payment') or request.payment_verified_at is not null then
      raise exception 'Rental amounts can only be recorded before payment is verified.';
    end if;
    if rate is null or not (rate > 0 and rate <= 9999999999.99 and rate = round(rate, 2))
      or deposit is null or not (deposit >= 0 and deposit <= rate and deposit = round(deposit, 2)) then
      raise exception 'Enter a valid GHS rental rate and a deposit no greater than the rate.';
    end if;
  elsif action = 'verify_payment' then
    if request.status <> 'awaiting_payment' or request.payment_verified_at is not null then
      raise exception 'Only a booking awaiting payment can have its payment verified.';
    end if;
    if paid_amount is null or not (paid_amount >= coalesce(nullif(request.required_deposit, 0), request.agreed_rate)
      and paid_amount <= request.agreed_rate and paid_amount = round(paid_amount, 2)) then
      raise exception 'The amount received must cover the required payment and stay within the agreed rate.';
    end if;
    if char_length(reference_text) > 120 then raise exception 'Use up to 120 characters for the payment reference.'; end if;
  elsif action = 'confirm' then
    if request.status <> 'awaiting_payment' or request.payment_verified_at is null then
      raise exception 'Verify the required payment before confirming this booking.';
    end if;
    insert into fleet_private.booking_schedule_locks (vehicle_id) values (request.vehicle_id)
      on conflict (vehicle_id) do update set touched_at = clock_timestamp();
    perform 1 from public.fleet_vehicles where id = request.vehicle_id for share;
  else
    raise exception 'This booking action is unavailable.';
  end if;

  if action in ('set_terms', 'confirm') then
    availability := fleet_private.booking_availability(request);
    if availability = 'conflict' then
      raise exclusion_violation using message = 'This vehicle already has a confirmed rental that overlaps the requested dates.';
    elsif availability = 'vehicle_unavailable' then
      raise exception 'This vehicle is hidden or no longer supports the requested rental type.';
    elsif availability = 'dates_passed' then
      raise exception 'The pickup time has already passed.';
    end if;
  end if;

  if action = 'set_terms' then
    update public.booking_requests set status = 'awaiting_payment', agreed_rate = rate, required_deposit = deposit,
      workflow_version = workflow_version + 1 where id = booking_id returning * into request;
  elsif action = 'verify_payment' then
    update public.booking_requests set verified_amount = paid_amount, payment_reference = reference_text,
      payment_verified_at = clock_timestamp(), payment_verified_by = auth.uid(), workflow_version = workflow_version + 1
      where id = booking_id returning * into request;
  else
    update public.booking_requests set status = 'confirmed', confirmed_at = clock_timestamp(), confirmed_by = auth.uid(),
      workflow_version = workflow_version + 1 where id = booking_id returning * into request;
  end if;
  return to_jsonb(request);
end;
$$;

create function public.staff_list_bookings(search_query text, status_filter text, page_offset integer)
returns table (id uuid, reference text, full_name text, vehicle_name text, pickup_at timestamptz, rental_mode text, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform fleet_private.require_staff();
  return query select b.id, b.reference, b.full_name, b.vehicle_name, b.pickup_at, b.rental_mode, b.status
    from public.booking_requests b
    where (status_filter = '' or b.status = status_filter)
      and position(lower(left(btrim(search_query), 120)) in lower(concat_ws(' ', b.reference, b.full_name, b.vehicle_name))) > 0
    order by b.created_at desc, b.id limit 26 offset greatest(page_offset, 0);
end;
$$;

create function public.staff_list_enquiries(search_query text, status_filter text, page_offset integer)
returns table (id uuid, full_name text, email text, subject text, created_at timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform fleet_private.require_staff();
  return query select e.id, e.full_name, e.email, e.subject, e.created_at, e.status
    from fleet_private.contact_enquiries e
    where (status_filter = '' or e.status = status_filter)
      and position(lower(left(btrim(search_query), 120)) in lower(concat_ws(' ', e.full_name, e.email, e.subject, e.message))) > 0
    order by e.created_at desc, e.id limit 26 offset greatest(page_offset, 0);
end;
$$;

create function public.staff_get_enquiry(enquiry_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform fleet_private.require_staff();
  return (select to_jsonb(e) from fleet_private.contact_enquiries e where e.id = enquiry_id);
end;
$$;

create function public.staff_update_enquiry(enquiry_id uuid, new_status text, expected_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  enquiry fleet_private.contact_enquiries%rowtype;
begin
  perform fleet_private.require_staff();
  if new_status is null or new_status not in ('new', 'in_progress', 'resolved') then raise exception 'Choose a valid enquiry status.'; end if;
  update fleet_private.contact_enquiries set status = new_status where id = enquiry_id and status = expected_status returning * into enquiry;
  if not found then raise serialization_failure using message = 'This enquiry changed. Reload it before trying again.'; end if;
  return to_jsonb(enquiry);
end;
$$;

create function public.staff_admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform fleet_private.require_staff();
  return jsonb_build_object(
    'counts', (select jsonb_build_object(
      'pending_review', count(*) filter (where status = 'pending_review'),
      'awaiting_payment', count(*) filter (where status = 'awaiting_payment'),
      'confirmed', count(*) filter (where status = 'confirmed'),
      'published', (select count(*) from public.fleet_vehicles where status = 'published'),
      'new_enquiries', (select count(*) from fleet_private.contact_enquiries where status = 'new')
    ) from public.booking_requests),
    'bookings', (select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc, id), '[]'::jsonb) from (
      select id, reference, full_name, vehicle_name, status, created_at from public.booking_requests order by created_at desc, id limit 5
    ) recent),
    'enquiries', (select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc, id), '[]'::jsonb) from (
      select id, full_name, subject, status, created_at from fleet_private.contact_enquiries order by created_at desc, id limit 5
    ) recent)
  );
end;
$$;

revoke all on function public.staff_booking_availability(uuid), public.staff_update_booking(uuid, integer, text, numeric, numeric, numeric, text),
  public.staff_list_bookings(text, text, integer), public.staff_list_enquiries(text, text, integer), public.staff_get_enquiry(uuid),
  public.staff_update_enquiry(uuid, text, text), public.staff_admin_overview() from public, anon, authenticated;
grant execute on function public.staff_booking_availability(uuid), public.staff_update_booking(uuid, integer, text, numeric, numeric, numeric, text),
  public.staff_list_bookings(text, text, integer), public.staff_list_enquiries(text, text, integer), public.staff_get_enquiry(uuid),
  public.staff_update_enquiry(uuid, text, text), public.staff_admin_overview() to authenticated;

commit;
