// Add approved records with name, rentalType, quote, and an optional rating out of five.
export const approvedTestimonials = []

export const sampleTestimonials = import.meta.env.DEV ? [
  {
    name: 'Ama Mensah',
    rentalType: 'Self-drive',
    quote: 'I booked a car for the weekend. Pickup was straightforward, and the car was clean and ready when I arrived.',
  },
  {
    name: 'Kwame Owusu',
    rentalType: 'With a driver',
    quote: 'We booked a car with a driver for a family event. He arrived on time and waited for us while we finished.',
  },
  {
    name: 'Abena Boateng',
    rentalType: 'Trip outside Accra',
    quote: 'We needed a car for a weekend in Cape Coast. The team called to go over the trip and confirm the price before we left.',
  },
  {
    name: 'Kofi Asare',
    rentalType: 'Business trip',
    quote: 'I had meetings in different parts of Accra. Having a driver meant I could prepare for each meeting on the way.',
  },
  {
    name: 'Esi Addo',
    rentalType: 'Group travel',
    quote: 'We booked a minibus for a family trip. There was room for everyone and our bags, so we could travel together.',
  },
] : []
