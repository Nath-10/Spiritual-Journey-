const mongoose = require('mongoose');

const BOOKING_STATUS = ['pending', 'confirmed', 'failed', 'cancelled', 'expired'];

const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true, index: true },
    journey: { type: mongoose.Schema.Types.ObjectId, ref: 'Journey', required: true, index: true },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    department: { type: String, trim: true, maxlength: 80 },
    batch: { type: String, trim: true, maxlength: 40 },
    // One serial number per seat, assigned only after verified payment
    ticketNumbers: { type: [Number], default: [] },
    passengers: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'ETB' },
    paymentMethod: { type: String, enum: ['telebirr', 'cbebirr', 'chapa', 'manual'], required: true },
    // Manual bank transfer fields
    receiptRef: { type: String, trim: true, maxlength: 100 },      // bank transaction ref entered by user
    receiptNote: { type: String, trim: true, maxlength: 300 },     // optional note from user
    status: { type: String, enum: BOOKING_STATUS, default: 'pending', index: true },
    // true while this booking is counted inside journey.seatsBooked. Flipped atomically to guarantee single release.
    seatsHeld: { type: Boolean, default: true },
    holdExpiresAt: { type: Date, index: true },
    // Denormalised from the latest Payment for fast dashboard filtering. Payment is the source of truth.
    paymentStatus: { type: String, enum: ['initiated', 'pending', 'successful', 'failed', 'cancelled', 'manual_pending', 'manual_rejected'], default: 'initiated', index: true },
    latestPayment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    adminNotes: { type: String, trim: true, maxlength: 1000 },
    cancelledAt: Date,
    cancelReason: { type: String, trim: true, maxlength: 300 },
    confirmedAt: Date,
  },
  { timestamps: true }
);

bookingSchema.index({ fullName: 'text', phone: 'text' });

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.BOOKING_STATUS = BOOKING_STATUS;
