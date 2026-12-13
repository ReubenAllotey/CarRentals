import { readdir, readFile } from 'node:fs/promises'

const migrations = new URL('../supabase/migrations/', import.meta.url)

export async function setupDatabase(db) {
  // Provide the Auth and Storage schemas expected by the migrations. No Supabase services are contacted.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      bucket_id text references storage.buckets(id), name text, bytes bytea,
      primary key (bucket_id, name)
    );
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to anon, authenticated, service_role;
    grant select on storage.objects to anon, authenticated, service_role;
    grant select on storage.buckets to service_role;
    grant insert on storage.objects to authenticated;
    grant insert, delete on storage.objects to service_role;
  `)
  const files = (await readdir(migrations)).filter((name) => name.endsWith('.sql')).sort()
  for (const name of files) await db.exec(await readFile(new URL(name, migrations), 'utf8'))
}

export function queryAs(db, role, user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`)
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ''])
    return (await tx.query(sql, params)).rows
  })
}
