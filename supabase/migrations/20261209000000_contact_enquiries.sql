begin;

create table fleet_private.contact_enquiries (
  id uuid primary key,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  email text not null check (char_length(email) between 1 and 254),
  phone text check (char_length(phone) between 1 and 32),
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  message text not null check (char_length(btrim(message)) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table fleet_private.contact_rate_limits (
  source_key text not null,
  period timestamptz not null,
  hits integer not null,
  primary key (period, source_key)
);

alter table fleet_private.contact_enquiries enable row level security;
alter table fleet_private.contact_rate_limits enable row level security;
revoke all on fleet_private.contact_enquiries, fleet_private.contact_rate_limits from public, anon, authenticated, service_role;

create function public.save_contact_enquiry(
  request_id uuid, source text, full_name text, email text, phone text, subject text, message text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  period_start timestamptz := date_bin('15 minutes', now(), '2000-01-01 00:00:00+00');
  saved fleet_private.contact_enquiries%rowtype;
  hit_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(request_id::text, 4972));
  select * into saved from fleet_private.contact_enquiries where id = request_id;
  if found then
    if row(saved.full_name, saved.email, saved.phone, saved.subject, saved.message)
      is not distinct from row(full_name, email, phone, subject, message) then return 'replayed'; end if;
    return 'conflict';
  end if;

  delete from fleet_private.contact_rate_limits where period < period_start - interval '1 day';
  insert into fleet_private.contact_rate_limits as limits (source_key, period, hits)
  values (source, period_start, 1)
  on conflict (period, source_key) do update set hits = limits.hits + 1 where limits.hits < 5
  returning hits into hit_count;
  if hit_count is null then return 'limited'; end if;

  insert into fleet_private.contact_rate_limits as limits (source_key, period, hits)
  values ('global', period_start, 1)
  on conflict (period, source_key) do update set hits = limits.hits + 1 where limits.hits < 100
  returning hits into hit_count;
  if hit_count is null then return 'limited'; end if;

  insert into fleet_private.contact_enquiries (id, full_name, email, phone, subject, message)
  values (request_id, full_name, email, phone, subject, message);
  return 'saved';
end;
$$;

revoke all on function public.save_contact_enquiry(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_contact_enquiry(uuid, text, text, text, text, text, text) to service_role;

commit;
