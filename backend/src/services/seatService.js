const Journey = require('../models/Journey');
const Booking = require('../models/Booking');
const { AppError } = require('../utils/http');

/**
 * Atomically reserve `n` seats. The capacity check and the increment happen in ONE
 * MongoDB document update, so two simultaneous requests can never oversell.
 */
async function reserveSeats(journeyId, n) {
  const journey = await Journey.findOneAndUpdate(
    { _id: journeyId, bookingOpen: true, $expr: { $lte: [{ $add: ['$seatsBooked', n] }, '$totalSeats'] } },
    { $inc: { seatsBooked: n } },
    { new: true }
  );
  return journey; // null when not enough seats / booking closed
}

async function giveBackSeats(journeyId, n) {
  await Journey.updateOne({ _id: journeyId, seatsBooked: { $gte: n } }, { $inc: { seatsBooked: -n } });
}

/**
 * Move a booking to a terminal status and release its seats exactly once.
 * The `seatsHeld: true` filter makes the release idempotent even if called concurrently.
 * Returns the updated booking, or null if the booking had already released its seats.
 */
async function releaseBooking(bookingId, newStatus, extra = {}, allowedFrom = ['pending', 'confirmed']) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, seatsHeld: true, status: { $in: allowedFrom } },
    { $set: { status: newStatus, seatsHeld: false, ...extra } },
    { new: true }
  );
  if (booking) await giveBackSeats(booking.journey, booking.passengers);
  return booking;
}

async function changePassengerCount(booking, newCount) {
  if (booking.status !== 'confirmed' || !booking.seatsHeld) {
    throw new AppError(409, 'Passenger count can only be changed on confirmed bookings.');
  }
  const delta = newCount - booking.passengers;
  if (delta === 0) return booking;
  if (delta > 0) {
    const ok = await reserveSeats(booking.journey, delta);
    if (!ok) throw new AppError(409, 'Not enough seats available for that change.');
  } else {
    await giveBackSeats(booking.journey, -delta);
  }
  booking.passengers = newCount;
  booking.totalAmount = booking.unitPrice * newCount;
  await booking.save();
  return booking;
}

module.exports = { reserveSeats, giveBackSeats, releaseBooking, changePassengerCount };
