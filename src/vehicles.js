import { fleetSeed } from './fleetSeed.js'

const photos = import.meta.glob('./assets/images/*.jpg', { eager: true, query: '?url', import: 'default' })

export const vehicles = fleetSeed.map((vehicle) => ({
  ...vehicle,
  name: `${vehicle.make} ${vehicle.model}`,
  categoryId: vehicle.categoryKey,
  image: photos[`./assets/images/${vehicle.file}`],
  selfDrive: true,
  withDriver: true,
}))
