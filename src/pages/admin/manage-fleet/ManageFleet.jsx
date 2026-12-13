import { useEffect, useState } from 'react'
import { hideVehicle, loadManageFleet, saveCategory } from '../../../fleetApi.js'
import { AdminFilters } from '../AdminListTools.jsx'
import VehicleEditor from './VehicleEditor.jsx'
import './ManageFleet.css'

function CategoryEditor({ categories, onSaved }) {
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await saveCategory(name, id)
      onSaved(id ? 'Category renamed.' : 'Category added.')
      setId('')
      setName('')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="manage-panel" aria-labelledby="manage-categories-heading">
      <h2 id="manage-categories-heading">Categories</h2>
      <form onSubmit={save}>
        <fieldset className="manage-fields manage-fields__grid" disabled={busy}>
          <legend className="visually-hidden">Add or rename a category</legend>
          <label>
            Category to edit
            <select value={id} onChange={(event) => {
              setId(event.target.value)
              setName(categories.find((category) => category.id === event.target.value)?.name ?? '')
            }}>
              <option value="">Add a category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>Category name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required /></label>
          <button className="button button--amber" type="submit">{id ? 'Rename category' : 'Add category'}</button>
        </fieldset>
        {error && <p className="manage-message manage-message--error" role="alert">{error}</p>}
      </form>
    </section>
  )
}

function blankVehicle() {
  return { id: crypto.randomUUID(), name: '', make: '', model: '', categoryId: '', selfDrive: false, withDriver: false, status: 'draft', primaryPhoto: '', photos: [] }
}

const vehicleStatuses = { draft: 'Draft', published: 'Published', hidden: 'Hidden' }

function FleetManager({ query, navigate }) {
  const [data, setData] = useState(null)
  const [editor, setEditor] = useState(null)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const requested = new URLSearchParams(query).get('status')
  const status = Object.hasOwn(vehicleStatuses, requested) ? requested : ''
  const terms = search.toLowerCase().trim().split(/\s+/)
  const results = data?.vehicles.filter((vehicle) => {
    const description = `${vehicle.name} ${vehicle.make} ${vehicle.model} ${vehicle.category}`.toLowerCase()
    return (!status || vehicle.status === status) && terms.every((term) => description.includes(term))
  })

  useEffect(() => {
    let mounted = true
    loadManageFleet().then((next) => {
      if (mounted) setData(next)
    }).catch(() => {
      if (mounted) setError('Manage Fleet could not load. Check your connection and staff access, then try again.')
    })
    return () => { mounted = false }
  }, [revision])

  function reload(status = '') {
    setData(null)
    setError('')
    setMessage(status)
    setRevision((current) => current + 1)
  }

  async function hide(vehicle) {
    setBusy(true)
    setError('')
    try {
      await hideVehicle(vehicle)
      reload('Vehicle hidden from the public fleet.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {message && <p className="manage-message" role="status">{message}</p>}
      {error && <p className="manage-message manage-message--error" role="alert">{error}</p>}
      <div className="manage-actions manage-toolbar">
        <button className="button button--amber" type="button" disabled={!data || busy || Boolean(editor)} onClick={() => setEditor(blankVehicle())}>Add vehicle</button>
        <button className="button button--outline" type="button" disabled={busy || Boolean(editor)} onClick={() => reload()}>Reload fleet</button>
      </div>
      {!data && !error && <p role="status">Loading fleet…</p>}
      {data && editor && (
        <VehicleEditor key={editor.id} initial={editor} categories={data.categories} onClose={() => setEditor(null)} onSaved={(status) => {
          setEditor(null)
          reload(status)
        }} />
      )}
      {data && !editor && (
        <>
          <section className="manage-panel" aria-labelledby="manage-vehicles-heading">
            <h2 id="manage-vehicles-heading">Vehicles</h2>
            <AdminFilters search={search} setSearch={setSearch} searchLabel="Search vehicles" status={status}
              statuses={vehicleStatuses} onStatusChange={(value) => navigate(value ? `/admin/fleet?status=${value}` : '/admin/fleet')} />
            {!results.length && <p className="manage-empty">{data.vehicles.length ? 'No vehicles match your filters.' : 'No vehicles yet. Add a vehicle to get started.'}</p>}
            <ul className="manage-list" role="list">
              {results.map((vehicle) => (
                <li key={vehicle.id}>
                  <div>
                    <h3>{vehicle.name || [vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Untitled vehicle'}</h3>
                    <p>{[vehicle.category, vehicle.status].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="manage-actions">
                    <button className="button button--outline" type="button" disabled={busy} onClick={() => setEditor(vehicle)}>Edit or preview</button>
                    {vehicle.status === 'published' && <button className="button button--outline" type="button" disabled={busy} onClick={() => hide(vehicle)}>Hide</button>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <CategoryEditor categories={data.categories} onSaved={reload} />
        </>
      )}
    </>
  )
}

function ManageFleet({ query, navigate }) {
  return (
    <section className="admin-page" aria-labelledby="manage-fleet-heading">
      <h1 id="manage-fleet-heading" className="page-title" tabIndex={-1}>Manage Fleet</h1>
      <FleetManager query={query} navigate={navigate} />
    </section>
  )
}

export default ManageFleet
