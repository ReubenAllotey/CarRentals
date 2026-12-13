begin;

alter table public.fleet_vehicles
  add column description text check (char_length(description) <= 2000),
  add column seat_count smallint check (seat_count > 0),
  add column transmission text check (char_length(transmission) <= 60);

commit;
