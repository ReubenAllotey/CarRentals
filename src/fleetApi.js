import { fleetSeed } from './fleetSeed.js'
import { supabase } from './supabaseClient.js'
import { vehicles } from './vehicles.js'

export const maximumPhotos = 8
const maximumPhotoBytes = 5 * 1024 * 1024
const imageFormats = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const seedById = new Map(fleetSeed.map((vehicle) => [vehicle.id, vehicle]))
const publicPhotoCache = new Map()
const fields = 'id,make,model,display_name,category_id,self_drive,with_driver,status,photo_paths,primary_photo_path,updated_at,fleet_categories(name)'
const detailFields = `${fields},description,seat_count,transmission`

function photoBucket() {
  return supabase.storage.from('fleet-photos')
}

function unwrap({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

async function vehicleRows(publishedOnly) {
  const rows = []
  const pageSize = 200

  for (let start = 0; ; start += pageSize) {
    let query = supabase.from('fleet_vehicles').select(publishedOnly ? fields : detailFields)
    if (publishedOnly) query = query.eq('status', 'published')
    const page = unwrap(await query.order('created_at').order('id').range(start, start + pageSize - 1))
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

async function signedPhotos(paths, cache) {
  const urls = new Map()
  const unique = new Set(paths.filter(Boolean))
  const now = Date.now()

  for (const [path, photo] of cache ?? []) {
    if (!unique.has(path) || photo.refreshAt <= now) cache.delete(path)
    else urls.set(path, photo.url)
  }

  const missing = [...unique].filter((path) => !urls.has(path))
  for (let start = 0; start < missing.length; start += 100) {
    const batch = unwrap(await photoBucket().createSignedUrls(missing.slice(start, start + 100), 300))
    for (const photo of batch) {
      if (!photo.signedUrl) continue
      urls.set(photo.path, photo.signedUrl)
      cache?.set(photo.path, { url: photo.signedUrl, refreshAt: now + 240000 })
    }
  }

  return urls
}

function readVehicle(row, urls, includeGallery) {
  return {
    ...seedById.get(row.id),
    id: row.id,
    make: row.make,
    model: row.model,
    name: row.display_name,
    categoryId: row.category_id ?? '',
    category: row.fleet_categories?.name ?? '',
    selfDrive: row.self_drive,
    withDriver: row.with_driver,
    status: row.status,
    updatedAt: row.updated_at,
    description: row.description,
    seatCount: row.seat_count,
    transmission: row.transmission,
    primaryPhoto: row.primary_photo_path,
    image: urls.get(row.primary_photo_path),
    photos: includeGallery ? row.photo_paths.map((path) => ({ path, url: urls.get(path) })) : [],
  }
}

export async function loadPublishedFleet() {
  if (!supabase) return vehicles
  const rows = await vehicleRows(true)
  const urls = await signedPhotos(rows.map((row) => row.primary_photo_path), publicPhotoCache)
  return rows.map((row) => readVehicle(row, urls, false))
}

export async function loadPublishedVehicle(id, photoCache) {
  if (!supabase) {
    const vehicle = vehicles.find((entry) => entry.id === id)
    return vehicle ? { ...vehicle, primaryPhoto: id, photos: [{ path: id, url: vehicle.image }] } : null
  }

  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null
  const row = unwrap(await supabase.from('fleet_vehicles').select(detailFields)
    .eq('status', 'published').eq('id', id).maybeSingle())
  if (!row) return null

  const urls = await signedPhotos(row.photo_paths, photoCache)
  return readVehicle(row, urls, true)
}

export async function findBookableVehicle(id) {
  if (!supabase) return vehicles.find((vehicle) => vehicle.id === id) ?? null
  const row = unwrap(await supabase.from('fleet_vehicles').select('id,display_name,self_drive,with_driver')
    .eq('status', 'published').eq('id', id).maybeSingle())
  return row ? { id: row.id, name: row.display_name, selfDrive: row.self_drive, withDriver: row.with_driver } : null
}

export async function loadManageFleet() {
  const [rows, categoryResult] = await Promise.all([
    vehicleRows(false), supabase.from('fleet_categories').select('id,name,active').order('name'),
  ])
  const categories = unwrap(categoryResult)
  const urls = await signedPhotos(rows.flatMap((row) => row.photo_paths))
  return { categories, vehicles: rows.map((row) => readVehicle(row, urls, true)) }
}

export function preparePhoto(vehicleId, file) {
  const extension = imageFormats[file.type]
  if (!extension || file.size === 0 || file.size > maximumPhotoBytes) {
    throw new Error('Choose a JPEG, PNG, or WebP photo up to 5 MB.')
  }
  return { file, path: `${vehicleId}/${crypto.randomUUID()}.${extension}` }
}

async function uploadPhoto(photo) {
  if (!photo.file) return
  const bucket = photoBucket()
  const result = await bucket.upload(photo.path, photo.file, { contentType: photo.file.type, upsert: false })
  if (!result.error) return

  // A previous attempt can finish uploading even if the record save fails.
  const existing = await bucket.info(photo.path)
  if (existing.error) unwrap(result)
}

export async function saveVehicle(vehicle, status) {
  const seats = String(vehicle.seatCount ?? '').trim()
  const seatCount = seats ? Number(seats) : null
  if (seatCount !== null && (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 32767)) {
    throw new Error('Enter a whole seat count between 1 and 32767, or leave it blank.')
  }

  const payload = {
    make: vehicle.make.trim(),
    model: vehicle.model.trim(),
    display_name: vehicle.name.trim(),
    category_id: vehicle.categoryId || null,
    self_drive: vehicle.selfDrive,
    with_driver: vehicle.withDriver,
    description: vehicle.description?.trim() || null,
    seat_count: seatCount,
    transmission: vehicle.transmission?.trim() || null,
    photo_paths: vehicle.photos.map(({ path }) => path),
    primary_photo_path: vehicle.primaryPhoto || null,
    status,
  }

  if (status === 'published') {
    if (!payload.make || !payload.model || !payload.display_name || !payload.category_id) {
      throw new Error('Enter a make, model, display name, and category before publishing.')
    }
    if (!payload.self_drive && !payload.with_driver) throw new Error('Select at least one rental option before publishing.')
    if (!payload.primary_photo_path) throw new Error('Add a photo and select a primary photo before publishing.')
  }

  for (const photo of vehicle.photos) await uploadPhoto(photo)

  const table = supabase.from('fleet_vehicles')
  if (vehicle.updatedAt) {
    const updated = unwrap(await table.update(payload).eq('id', vehicle.id).eq('updated_at', vehicle.updatedAt).select('id').maybeSingle())
    if (!updated) throw new Error('This vehicle changed while you were editing. Reload the fleet before saving again.')
  } else {
    unwrap(await table.insert({ ...payload, id: vehicle.id }))
  }
}

export async function hideVehicle(vehicle) {
  const row = unwrap(await supabase.from('fleet_vehicles').update({ status: 'hidden' })
    .eq('id', vehicle.id).eq('updated_at', vehicle.updatedAt).select('id').maybeSingle())
  if (!row) throw new Error('This vehicle changed. Reload the fleet and try again.')
}

export async function saveCategory(name, id) {
  const value = name.trim()
  if (!value) throw new Error('Enter a category name.')
  const table = supabase.from('fleet_categories')
  const result = id ? await table.update({ name: value }).eq('id', id).select('id').single() : await table.insert({ name: value })
  unwrap(result)
}
