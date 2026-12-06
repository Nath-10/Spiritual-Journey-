const Booking = require('../models/Booking');
const Counter = require('../models/Counter');

/**
 * Make sure a CONFIRMED booking has one ticket number per passenger.
 * Numbers come from an atomic counter. The conditional push means two concurrent callers
 * cannot both attach numbers (a lost caller only leaves a harmless gap in the sequence).
 */
async function ensureTickets(bookingId) {
  const b = await Booking.findById(bookingId);
  if (!b || b.status !== 'confirmed') return b;
  const have = b.ticketNumbers.length;
  const need = b.passengers - have;
  if (need <= 0) return b;
  const c = await Counter.findOneAndUpdate({ _id: `ticket:${b.journey}` }, { $inc: { seq: need } }, { new: true, upsert: true });
  const nums = Array.from({ length: need }, (_, i) => c.seq - need + 1 + i);
  await Booking.updateOne({ _id: b._id, ticketNumbers: { $size: have } }, { $push: { ticketNumbers: { $each: nums } } });
  return Booking.findById(b._id);
}

module.exports = { ensureTickets };
