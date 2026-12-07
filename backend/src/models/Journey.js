const mongoose = require('mongoose');

const journeySchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, default: 'main' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    subtitle: { type: String, trim: true, maxlength: 300 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    destination: { type: String, required: true, trim: true },
    destinationDetails: { type: String, trim: true, maxlength: 4000 },
    departureDate: { type: Date, required: true },
    returnDate: { type: Date },
    meetingLocation: { type: String, required: true, trim: true },
    meetingTime: { type: String, trim: true },
    pricePerSeat: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'ETB' },
    totalSeats: { type: Number, required: true, min: 1 },
    // Seats currently held (pending payment) or sold (confirmed). Only changed with atomic $inc.
    seatsBooked: { type: Number, default: 0, min: 0 },
    itinerary: [{ day: String, title: String, details: String }],
    includes: [String],
    notes: [String],
    contactPhone: { type: String, trim: true },
    // Text printed on the physical/printable ticket (Amharic, Ethiopian calendar and time written by the organiser)
    ticket: {
      orgLine1: { type: String, trim: true },
      orgLine2: { type: String, trim: true },
      title: { type: String, trim: true },
      subtitle: { type: String, trim: true },
      departurePlace: { type: String, trim: true },
      departureTime: { type: String, trim: true },
      returnTime: { type: String, trim: true },
      travelDate: { type: String, trim: true },
      priceText: { type: String, trim: true },
      contactPhones: { type: String, trim: true }, // one phone number per line (or comma separated)
    },
    bookingOpen: { type: Boolean, default: true },
  },
  { timestamps: true }
);

journeySchema.virtual('seatsAvailable').get(function () {
  return Math.max(0, this.totalSeats - this.seatsBooked);
});
journeySchema.set('toJSON', { virtuals: true });
journeySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Journey', journeySchema);
