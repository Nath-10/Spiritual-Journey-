// Creates (or resets) the sample journey. Usage: npm run seed
require('dotenv').config();
const mongoose = require('mongoose');
const { env } = require('../src/config/env');
const Journey = require('../src/models/Journey');

(async () => {
  await mongoose.connect(env.mongoUri);
  // ASSUMPTION: Tahsas 12 of the coming Ethiopian year = 21 December 2026. Departure "ጠዋት 12:30" (Ethiopian clock) = 06:30 local.
  // Change these values to match your real event, then run "npm run seed" again.
  const departure = new Date('2026-12-21T06:30:00+03:00');
  const ret = new Date('2026-12-21T19:30:00+03:00'); // "ማታ 1:30" Ethiopian clock = 19:30
  const data = {
    slug: 'main',
    title: 'Gara Menagesha Medhanealem Trip',
    subtitle: 'ቅድስተ ማርያም ግቢ ጉባኤ  ·  A one-day pilgrimage',
    description:
      'A one-day organised pilgrimage by the Kidist Mariam Gibi Gubae to Gara Menagesha Medhanealem church. Shared transport leaves in the early morning and returns the same evening.',
    destination: 'Gara Menagesha Medhanealem',
    destinationDetails: 'Join the fellowship for a day of prayer and worship at Gara Menagesha Medhanealem church.',
    departureDate: departure,
    returnDate: ret,
    meetingLocation: 'ፈደታ ቤተክርስቲያን',
    meetingTime: 'ጠዋት 12:30 (6:30 AM)',
    pricePerSeat: 550,
    currency: 'ETB',
    totalSeats: 50, // set your real bus capacity
    seatsBooked: 0,
    itinerary: [
      { day: 'Morning', title: 'Departure', details: 'Gather at the meeting place and depart at ጠዋት 12:30.' },
      { day: 'Day', title: 'Worship at the church', details: 'Prayer and fellowship at Gara Menagesha Medhanealem.' },
      { day: 'Evening', title: 'Return', details: 'Return to the meeting place at about ማታ 1:30.' },
    ],
    includes: ['Return transport'],
    notes: ['Bring your printed ticket or the booking reference.', 'Please arrive before departure time.'],
    contactPhone: '',
    ticket: {
      orgLine1: 'ቅድስተ ማርያም',
      orgLine2: 'ግቢ ጉባኤ',
      title: 'የመናገሻ አምባ ማርያም እና ጋራው መድኃኔዓለም',
      subtitle: 'አንድነት ገዳም',
      departurePlace: 'ማኅደረ ሰብሐት ቅድስት ልደታ ለማርያም ቤ/ን',
      departureTime: 'ጠዋት 12:30',
      returnTime: 'ማታ 12:00',
      travelDate: 'ታህሳስ 11',
      priceText: '600 ብር ብቻ',
      contactPhones: '0965957550\n0991873298\n0994042716',
    },
    bookingOpen: true,
  };
  const existing = await Journey.findOne({ slug: 'main' });
  if (existing) {
    // Preserve live seat count when re-seeding
    data.seatsBooked = existing.seatsBooked;
    await Journey.updateOne({ _id: existing._id }, { $set: data });
    console.log('Journey updated (seat count preserved).');
  } else {
    await Journey.create(data);
    console.log('Sample journey created.');
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
