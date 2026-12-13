import { useEffect, useRef, useState } from 'react'
import { maximumPhotos, preparePhoto, saveVehicle } from '../../../fleetApi.js'
import { VehicleCard } from '../../../VehicleGrid.jsx'

function VehicleEditor({ initial, categories, onSaved, onClose }) {
  const [vehicle, setVehicle] = useState(initial)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const objectUrls = useRef(new Set())
  const activeCategories = categories.filter(({ active }) => active)
  const currentCategory = categories.find(({ id }) => id === vehicle.categoryId)

  useEffect(() => {
    const urls = objectUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  function change(event) {
    const { name, value, checked, type } = event.target
    setVehicle((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  function addPhotos(event) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    setError('')
    if (vehicle.photos.length + files.length > maximumPhotos) {
      setError(`You can add up to ${maximumPhotos} photos per vehicle.`)
      return
    }
    try {
      const photos = files.map((file) => preparePhoto(vehicle.id, file)).map((photo) => {
        const url = URL.createObjectURL(photo.file)
        objectUrls.current.add(url)
        return { ...photo, url }
      })
      setVehicle((current) => ({
        ...current,
        photos: [...current.photos, ...photos],
        primaryPhoto: current.primaryPhoto || photos[0]?.path || '',
      }))
    } catch (failure) {
      setError(failure.message)
    }
  }

  function removePhoto(photo) {
    if (objectUrls.current.delete(photo.url)) URL.revokeObjectURL(photo.url)
    setVehicle((current) => {
      const photos = current.photos.filter(({ path }) => path !== photo.path)
      return { ...current, photos, primaryPhoto: current.primaryPhoto === photo.path ? photos[0]?.path ?? '' : current.primaryPhoto }
    })
  }

  async function save(event) {
    event.preventDefault()
    setError('')
    const status = event.nativeEvent.submitter?.value === 'published' ? 'published' : vehicle.status
    if (status === 'published' && !currentCategory?.active) {
      setError('Choose an active category before publishing.')
      return
    }
    setBusy(true)
    try {
      await saveVehicle(vehicle, status)
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
      return
    }
    onSaved(status === 'published' ? 'Vehicle published.' : status === 'draft' ? 'Draft saved.' : 'Changes saved.')
  }

  return (
    <section className="manage-panel" aria-labelledby="vehicle-editor-heading">
      <h2 id="vehicle-editor-heading">{vehicle.updatedAt ? 'Edit vehicle' : 'Add vehicle'}</h2>
      <form onSubmit={save}>
        <fieldset className="manage-fields" disabled={busy}>
          <legend className="visually-hidden">Vehicle details</legend>
          <div className="manage-fields__grid">
            <label>Make<input name="make" value={vehicle.make} maxLength={80} onChange={change} /></label>
            <label>Model<input name="model" value={vehicle.model} maxLength={100} onChange={change} /></label>
            <label>Display name<input name="name" value={vehicle.name} maxLength={140} onChange={change} /></label>
            <label>
              Category
              <select name="categoryId" value={vehicle.categoryId} onChange={change}>
                <option value="">Choose a category</option>
                {currentCategory && !currentCategory.active && <option value={currentCategory.id} disabled>{currentCategory.name} (inactive)</option>}
                {activeCategories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          </div>

          <fieldset className="manage-options">
            <legend>Supported rental options</legend>
            <label><input type="checkbox" name="selfDrive" checked={vehicle.selfDrive} onChange={change} /> Self-drive</label>
            <label><input type="checkbox" name="withDriver" checked={vehicle.withDriver} onChange={change} /> With a driver</label>
          </fieldset>

          <fieldset className="manage-details">
            <legend>Optional vehicle information</legend>
            <div className="manage-fields__grid">
              <label>Seat count<input name="seatCount" type="number" min={1} max={32767} step={1} value={vehicle.seatCount ?? ''} onChange={change} /></label>
              <label>Transmission<input name="transmission" maxLength={60} value={vehicle.transmission ?? ''} onChange={change} /></label>
            </div>
            <label>Description<textarea name="description" rows={4} maxLength={2000} value={vehicle.description ?? ''} onChange={change} /></label>
          </fieldset>

          <fieldset className="manage-photos">
            <legend>Vehicle photos</legend>
            <label>
              Add photos
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos} aria-describedby="photo-requirements" />
            </label>
            <p id="photo-requirements">Add up to {maximumPhotos} JPEG, PNG, or WebP photos, 5 MB each. Photos upload when you save.</p>
            {vehicle.photos.length > 0 && (
              <ul className="manage-photos__grid" role="list">
                {vehicle.photos.map((photo, index) => (
                  <li key={photo.path}>
                    {photo.url && <img src={photo.url} alt={`Vehicle photo ${index + 1}`} />}
                    <label><input type="radio" name="primaryPhoto" value={photo.path} checked={vehicle.primaryPhoto === photo.path} onChange={change} /> Primary photo {index + 1}</label>
                    <button className="button button--outline" type="button" onClick={() => removePhoto(photo)} aria-label={`Remove photo ${index + 1}`}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          <div className="manage-actions">
            <button className="button button--outline" type="submit" value="save">{vehicle.status === 'draft' ? 'Save draft' : 'Save changes'}</button>
            {vehicle.status !== 'published' && <button className="button button--amber" type="submit" value="published">Publish</button>}
            <button className="button button--outline" type="button" aria-expanded={preview} onClick={() => setPreview((visible) => !visible)}>{preview ? 'Close preview' : 'Preview'}</button>
            <button className="button button--outline" type="button" onClick={onClose}>Cancel</button>
          </div>
        </fieldset>
        {busy && <p className="manage-message" role="status">Saving vehicle…</p>}
        {error && <p className="manage-message manage-message--error" role="alert">{error}</p>}
      </form>

      {preview && (
        <div className="manage-preview">
          <h3>Catalogue preview</h3>
          <VehicleCard vehicle={{ ...vehicle, category: currentCategory?.name, image: vehicle.photos.find(({ path }) => path === vehicle.primaryPhoto)?.url }}>
            <p>{[vehicle.selfDrive && 'Self-drive', vehicle.withDriver && 'With a driver'].filter(Boolean).join(' · ') || 'No rental option selected'}</p>
          </VehicleCard>
        </div>
      )}
    </section>
  )
}

export default VehicleEditor
