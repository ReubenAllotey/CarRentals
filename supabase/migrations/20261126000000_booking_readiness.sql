begin;

create function public.booking_submission_ready()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from storage.buckets
    where id = 'booking-identity' and not public
      and (file_size_limit is null or file_size_limit >= 5242880)
      and (allowed_mime_types is null or allowed_mime_types @> array['image/jpeg', 'image/png', 'image/webp'])
  );
$$;

revoke all on function public.booking_submission_ready() from public, anon, authenticated;
grant execute on function public.booking_submission_ready() to service_role;

commit;
