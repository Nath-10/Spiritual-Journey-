const Journey = require('../models/Journey');
const Admin = require('../models/Admin');
const { env } = require('../config/env');

const DEFAULT_JOURNEY = {
  slug: 'main',
  title: 'Gara Menagesha Medhanealem Trip',
  subtitle: 'ቅድስተ ማርያም ግቢ ጉባኤ  ·  A one-day pilgrimage',
  description:
    'A one-day organised pilgrimage by the Kidist Mariam Gibi Gubae to Gara Menagesha Medhanealem church. Shared transport leaves in the early morning and returns the same evening.',
  destination: 'Gara Menagesha Medhanealem',
  destinationDetails: 'Join the fellowship for a day of prayer and worship at Gara Menagesha Medhanealem church.',
  departureDate: new Date('2026-12-21T06:30:00+03:00'),
  returnDate: new Date('2026-12-21T19:30:00+03:00'),
  meetingLocation: 'ፈደታ ቤተክርስቲያን',
  meetingTime: 'ጠዋት 12:30 (6:30 AM)',
  pricePerSeat: 550,
  currency: 'ETB',
  totalSeats: 50,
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

/**
 * Safely seeds initial Journey (if DB has none) and optional bootstrap Admin from env vars
 * on first cloud deployment where interactive CLI scripts cannot be run.
 */
async function ensureInitialData() {
  if (env.autoSeed) {
    const count = await Journey.countDocuments();
    if (count === 0) {
      await Journey.create(DEFAULT_JOURNEY);
      console.log('Initial default journey created automatically.');
    }
  }

  const { name, email, password } = env.bootstrapAdmin;
  if (email && password) {
    const exists = await Admin.findOne({ email });
    if (!exists) {
      if (password.length < 12) {
        console.warn('ADMIN_PASSWORD skipped: must be at least 12 characters.');
      } else {
        await Admin.create({
          name: name || 'Fellowship Admin',
          email,
          passwordHash: await Admin.hashPassword(password),
        });
        console.log(`Bootstrap admin created for ${email}.`);
      }
    }
  }
}

module.exports = { ensureInitialData, DEFAULT_JOURNEY };
