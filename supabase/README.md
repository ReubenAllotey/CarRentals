# Fleet and guest booking setup

The public catalogue uses the existing bundled photos when Supabase has no browser configuration. Once configured, the homepage and `/fleet` use the published database records. Manage Fleet lives at `/admin/fleet`. Serve the Vite build with an SPA rewrite to `index.html` for direct visits to these routes.

## Preview locally

Run `npm run dev` with the two values in [`.env.example`](../.env.example) unset. The homepage, catalogue, vehicle details, and four booking steps use the bundled fleet. The last step shows the document requirements with photo attachment and submission disabled. Both staff pages show the required setup.

Run `npm run test:booking` from the project root to exercise the booking handler and migrations against an isolated PostgreSQL fixture. It uses synthetic photos and checks readiness, cleanup after a partial upload, duplicate requests, recovery after a lost response, and staff-only document access. The test starts its own in-memory database and needs no Supabase credentials or running services.

## Use the local Supabase stack

1. From the project root, run `supabase start` to start the local services and apply the migrations. Use `supabase status` to get the local API URL, publishable or anon key, and server credentials. For an existing local stack, use `supabase migration up --local` to apply pending migrations. [Supabase local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows)
2. Copy [`.env.example`](../.env.example) to `.env.local` and set the two `VITE_` values from the local stack. Seed the fleet with local credentials and add a local staff user using the steps below.
3. Put a local `BOOKING_RATE_LIMIT_SECRET` of at least 32 characters and `BOOKING_ALLOWED_ORIGINS=http://localhost:5173` in an ignored file such as `supabase/functions/.env.local`. For a custom Vite port or `127.0.0.1`, use the exact browser origin. Serve the function and start Vite in separate terminals. [Supabase Edge Function environment variables](https://supabase.com/docs/guides/functions/secrets)

   ```sh
   supabase functions serve submit-booking --env-file supabase/functions/.env.local
   npm run dev
   ```

4. Use synthetic identity photos for the local booking test. The readiness check calls `GET /functions/v1/submit-booking` without customer data. The form checks readiness again before sending a multipart submission. If the function, database, or private bucket cannot be reached, the form stays in preview mode and retains entered details for retry.

## Configure fleet and staff access

1. Apply the migrations in order through the SQL Editor or with the Supabase CLI. The [fleet migration](migrations/20261120000000_manage_fleet.sql) installs the tables, private `fleet-photos` bucket, category seed, and access policies. Apply the [vehicle details migration](migrations/20261124000000_vehicle_details.sql) before deploying the details page and updated staff editor. Existing vehicles keep their IDs and photos, with optional details left blank.
2. Copy [`.env.example`](../.env.example) to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the project URL and publishable key. The legacy anon key also works. Keep secret and service-role keys out of all `VITE_` variables.
3. In Supabase Authentication, create an email/password account for each staff member. Copy the Auth user UUID and run the following as the database owner. Remove a staff row to revoke catalogue administration for that account.

   ```sql
   insert into fleet_private.staff (user_id)
   values ('00000000-0000-0000-0000-000000000000')
   on conflict do nothing;
   ```

4. On a trusted machine, populate a separate `.env.seed.local` with `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY` for a legacy key). Import the five vehicles once the migration is applied.

   ```sh
   node --env-file=.env.seed.local scripts/seed-fleet.mjs
   ```

   Stable IDs and photo paths make this safe to rerun. It skips existing vehicles, including edits and hidden statuses. The starter records enable both rental modes initially. Staff can review and change them in Manage Fleet.

5. Start Vite with `npm run dev` or build with `npm run build`. Sign in at `/admin/login` with an allowlisted staff account.

## Behaviour and verification

- Save incomplete records as drafts. Publish requires a make, model, display name, active category, at least one rental option, and a primary photo uploaded to Storage. Staff can rename or add categories in the same screen.
- Staff can add a description, seat count, and transmission in Manage Fleet. Published vehicles have a details page at `/fleet/:vehicleId` with the primary photo first and thumbnails for additional photos. Confirm the host's SPA rewrite also covers this nested route.
- The public catalogue refreshes on navigation, on window focus, and every 15 seconds while visible. It filters on published records even when a staff user is signed in. Anonymous visitors can obtain short-lived signed URLs only for photos attached to published vehicles. Previously issued photo URLs can remain valid for up to five minutes.
- Hide removes the car from browsing while retaining its vehicle ID, metadata, and existing booking references. The submission endpoint rechecks publication and rental mode in the transaction that saves a new request.
- To verify the complete hosted workflow, sign in as staff, save a draft with a photo, and publish it. Open `/fleet` in a separate signed-out browser to check the card, category, result count, and guest selection. Hide the vehicle and confirm it disappears and a previously selected copy cannot proceed. A signed-in account outside the allowlist should be refused fleet management and all catalogue writes.

## Deploy guest booking

1. Apply the [guest booking migration](migrations/20261125000000_guest_booking.sql) and the [readiness migration](migrations/20261126000000_booking_readiness.sql) after the fleet and vehicle details migrations. They create the private `booking-identity` bucket, the requests table, staff access policies, and the submission, readiness, and cleanup functions. Keep the identity bucket private.
2. Configure the Edge Function secrets. Generate separate random values of at least 32 characters for `BOOKING_RATE_LIMIT_SECRET` and `BOOKING_CLEANUP_SECRET`. Set `BOOKING_ALLOWED_ORIGINS` to a comma-separated list of frontend origins, such as `https://rentals.example.com`. Supabase supplies `SUPABASE_URL` and the legacy `SUPABASE_SERVICE_ROLE_KEY` to hosted functions. If deploying with a newer secret API key, set `BOOKING_SUPABASE_SECRET_KEY` in the function environment. Keep these credentials server-side. The existing two `VITE_` variables are sufficient for the frontend.
3. Deploy `submit-booking` from this directory’s parent. The function is configured for guest access in [config.toml](config.toml).

   ```sh
   supabase functions deploy submit-booking --no-verify-jwt
   ```

4. In Supabase Cron or a trusted scheduler, schedule an HTTP `POST` to `/functions/v1/submit-booking` on the project URL every 10 minutes. Supply `x-booking-cleanup-key` from your scheduler’s secret store with the same value as `BOOKING_CLEANUP_SECRET`. This retries cleanup for interrupted uploads and removes expired rate-limit counters. A successful run returns only a count. Leave customer data and document identifiers out of diagnostics and log exports. Storage infrastructure may record opaque object identifiers in its internal access logs. Keep those logs restricted.
5. Deploy the Vite build with SPA rewrites for `/fleet`, `/fleet/:vehicleId`, `/booking`, `/admin/fleet`, and `/admin/bookings`. If submission is unavailable, the public form retains the draft in memory and disables uploads and submission until a readiness check succeeds.

## Review and verify bookings

- Allowlisted staff can open **Bookings** from the admin sidebar. New requests show **Pending review**. The payment and confirmation workflow is described below.
- In a signed-out browser, use a published vehicle to submit a request with test images, then check that the reference appears and the request is listed for staff. Test Ghana Card and Voter ID with two images and Passport with one. The maximum is 5 MiB per JPEG, PNG, or WebP image. Verify that a non-staff account cannot access either requests or documents.
- The endpoint limits each source to 12 calls and the project to 200 calls per 15-minute window. On hosted Supabase it uses the gateway-provided client IP and stores only an HMAC of that address. Test retries with the same request and unchanged details to confirm that they return the original reference. Failed uploads are removed immediately when possible and retried by the cleanup job.

## Contact enquiries

Apply the [contact enquiries migration](migrations/20261209000000_contact_enquiries.sql) after the fleet migration. The general Contact form writes to the private `fleet_private.contact_enquiries` table through `submit-enquiry`. A successful response means the message has been saved in the database. Allowlisted staff can read and track messages in **Enquiries** after the staff admin migration is applied. **Reply by email** opens a draft in the staff member’s mail app.

For local testing, add `CONTACT_RATE_LIMIT_SECRET` (at least 32 random characters) and `CONTACT_ALLOWED_ORIGINS` (the exact origin or a comma-separated allowlist) to `supabase/functions/.env.local`. The function uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` or the optional `CONTACT_SUPABASE_SECRET_KEY` override. Keep those keys in the function environment. Use the existing frontend Supabase URL and publishable key. Run this command to serve the local function.

```sh
supabase functions serve submit-enquiry --env-file supabase/functions/.env.local
```

The function accepts the text fields only and limits new saved messages to five per source and 100 project-wide in each 15-minute window. Retrying the same request with the same details returns success without saving a second message. Without a working endpoint or browser configuration, use the email and phone links on `/contact`.

`npm run test:enquiry` exercises validation, private persistence, retry handling, and rate limits against an isolated PostgreSQL fixture.

## Staff administration

Apply the [staff admin migration](migrations/20261210000000_staff_admin.sql) after the existing booking, readiness, and contact migrations. The staff area uses the same Auth accounts and `fleet_private.staff` allowlist as Manage Fleet. Configure the existing Vite Supabase variables and serve all `/admin` routes through the SPA rewrite.

From `/admin/bookings`, open a request, review the trip and ID, and check the requested dates. Agree the GHS rate and deposit with the customer, then mark **Awaiting payment**. When the deposit is zero, the agreed rate is due. Record the payment received directly by the authorized admin, then confirm. Confirmation serializes changes per vehicle and rejects a conflicting confirmed rental. A pickup at the exact previous drop-off time is allowed. Existing confirmed requests and vehicle references are retained.

From `/admin/enquiries`, open a Contact message and mark it **New**, **In progress**, or **Resolved**. The Overview links to filtered lists and recent requests and enquiries. Booking and enquiry fixture tests cover the new workflows and staff access.
