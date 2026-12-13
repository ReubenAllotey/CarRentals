import { readFile } from 'node:fs/promises'
import process from 'node:process'
import { createClient } from '@supabase/supabase-js'
import { fleetSeed } from '../src/fleetSeed.js'

function unwrap({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

async function seed() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the server-only seed environment.')

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const bucket = client.storage.from('fleet-photos')
  const ids = fleetSeed.map(({ id }) => id)
  const categories = unwrap(await client.from('fleet_categories').select('id,seed_key,active'))
  const byKey = new Map(categories.map((category) => [category.seed_key, category]))
  const existing = new Set(unwrap(await client.from('fleet_vehicles').select('id').in('id', ids)).map(({ id }) => id))

  for (const vehicle of fleetSeed) {
    if (existing.has(vehicle.id)) {
      console.log(`Skipped existing ${vehicle.make} ${vehicle.model}.`)
      continue
    }
    const category = byKey.get(vehicle.categoryKey)
    if (!category?.active) throw new Error(`Run the migration or enable the ${vehicle.categoryKey} seed category before importing.`)

    const path = `${vehicle.id}/original.jpg`
    const bytes = await readFile(new URL(`../src/assets/images/${vehicle.file}`, import.meta.url))
    const upload = await bucket.upload(path, bytes, { contentType: 'image/jpeg', upsert: false })
    if (upload.error && (await bucket.info(path)).error) unwrap(upload)

    unwrap(await client.from('fleet_vehicles').upsert({
      id: vehicle.id,
      make: vehicle.make,
      model: vehicle.model,
      display_name: `${vehicle.make} ${vehicle.model}`,
      category_id: category.id,
      self_drive: true,
      with_driver: true,
      photo_paths: [path],
      primary_photo_path: path,
      status: 'published',
    }, { onConflict: 'id', ignoreDuplicates: true }))
    console.log(`Imported ${vehicle.make} ${vehicle.model}.`)
  }
}

try {
  await seed()
} catch (error) {
  console.error(`Fleet import failed. ${error.message}`)
  process.exitCode = 1
}
