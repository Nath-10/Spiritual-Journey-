const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Journey = require('../models/Journey');
const { asyncHandler, AppError } = require('../utils/http');
const { validateBookingInput } = require('../middleware/validate');
const { bookingReference, transactionReference } = require('../utils/refs');
const { reserveSeats, giveBackSeats, releaseBooking } = require('../services/seatService');
const { providerForNewPayment } = require('../services/payments');
const { verifyPayment, applyVerifiedResult } = require('../services/paymentService');
const { env } = require('../config/env');

const maskPhone = (p) => (p ? `${p.slice(0, 5)}****${p.slice(-2)}` : '');

// Lazy-load qrcode so server still starts if package not yet installed
let qrcode;
try { qrcode = require('qrcode'); } catch { qrcode = null; }

async function qrDataUrl(text) {
  if (!qrcode) return null;
  try { return await qrcode.toDataURL(text, { width: 200, margin: 1 }); } catch { return null; }
}

exports.createBooking = asyncHandler(async (req, res) => {
  const input = validateBookingInput(req.body);
  if (input.paymentMethod !== 'manual' && !env.onlinePaymentEnabled) {
    throw new AppError(400, 'Online payment is currently unavailable. Please choose Bank transfer.');
  }

  const journey = await Journey.findOne({ slug: 'main' });
  if (!journey) throw new AppError(404, 'No journey is available.');
  if (!journey.bookingOpen) throw new AppError(409, 'Booking for this journey is closed.');
  if (journey.departureDate <= new Date()) throw new AppError(409, 'This journey has already departed.');

  // 1) Atomic seat hold. Fails cleanly if capacity would be exceeded.
  const held = await reserveSeats(journey._id, input.passengers);
  if (!held) {
    const fresh = await Journey.findById(journey._id);
    const left = Math.max(0, fresh.totalSeats - fresh.seatsBooked);
    throw new AppError(409, left === 0 ? 'Sorry, all seats are taken.' : `Only ${left} seat${left === 1 ? '' : 's'} left. Reduce the number of passengers.`);
  }

  let booking;
  try {
    for (let attempt = 0; attempt < 3 && !booking; attempt++) {
      try {
        booking = await Booking.create({
          reference: bookingReference(),
          journey: journey._id,
          fullName: input.fullName,
          phone: input.phone,
          email: input.email || undefined,
          department: input.department,
          batch: input.batch,
          passengers: input.passengers,
          unitPrice: journey.pricePerSeat,
          totalAmount: journey.pricePerSeat * input.passengers,
          currency: journey.currency,
          paymentMethod: input.paymentMethod,
          holdExpiresAt: new Date(
            Date.now() + (input.paymentMethod === 'manual' ? Math.max(env.pendingHoldMinutes, 120) : env.pendingHoldMinutes) * 60 * 1000
          ),
        });
      } catch (e) {
        if (e.code !== 11000 || attempt === 2) throw e;
      }
    }
  } catch (e) {
    await giveBackSeats(journey._id, input.passengers);
    throw e;
  }

  // 2) Payment record + provider initiation
  const isManual = input.paymentMethod === 'manual';

  if (isManual) {
    // Manual bank transfer: no payment record, just show bank details
    const payment = await Payment.create({
      transactionRef: transactionReference(),
      booking: booking._id,
      provider: 'manual',
      method: 'manual',
      amount: booking.totalAmount,
      currency: booking.currency,
      status: 'pending',
    });
    booking.latestPayment = payment._id;
    booking.paymentStatus = 'manual_pending';
    await booking.save();
    return res.status(201).json({
      reference: booking.reference,
      paymentUrl: null,
      manual: true,
      bankDetails: {
        bankName: env.manual.bankName,
        accountNumber: env.manual.bankAccount,
        accountHolder: env.manual.bankHolder,
        telebirr: env.manual.telebirr,
        amount: booking.totalAmount,
        currency: booking.currency,
        note: `Please include your name and reference ${booking.reference} in the transfer note.`,
      },
    });
  }

  const provider = providerForNewPayment(input.paymentMethod);
  const payment = await Payment.create({
    transactionRef: transactionReference(),
    booking: booking._id,
    provider: provider.name,
    method: input.paymentMethod,
    amount: booking.totalAmount,
    currency: booking.currency,
  });
  booking.latestPayment = payment._id;
  await booking.save();

  try {
    const out = await provider.initiate({ booking, payment });
    payment.paymentUrl = out.paymentUrl;
    payment.providerRef = out.providerRef;
    payment.providerData = out.providerData;
    payment.events.push({ type: 'initiate', note: 'Payment initiated' });
    await payment.save();
    res.status(201).json({ reference: booking.reference, paymentUrl: out.paymentUrl });
  } catch (err) {
    console.error(`Payment initiation failed for ${booking.reference}:`, err.message);
    payment.status = 'failed';
    payment.failureReason = 'Could not start payment';
    payment.events.push({ type: 'initiate', note: `Initiation error: ${err.message}` });
    await payment.save();
    await Booking.updateOne({ _id: booking._id }, { $set: { paymentStatus: 'failed' } });
    await releaseBooking(booking._id, 'failed', { cancelReason: 'Could not start payment' }, ['pending']);
    throw new AppError(502, 'We could not start the payment. No money was taken. Please try again or choose the other payment method.');
  }
});

// Public: returns limited information. Never trusts anything the browser says about payment.
exports.getBookingStatus = asyncHandler(async (req, res) => {
  const reference = String(req.params.reference || '').toUpperCase();
  let booking = await Booking.findOne({ reference }).populate('journey', 'title departureDate meetingLocation meetingTime contactPhone ticket');
  if (!booking) throw new AppError(404, 'Booking not found. Check the reference.');

  let payment = booking.latestPayment ? await Payment.findById(booking.latestPayment) : null;
  const waiting = payment && payment.provider !== 'manual' && ['initiated', 'pending'].includes(payment.status);
  if (waiting && Date.now() - new Date(payment.updatedAt).getTime() > 2000) {
    try {
      payment = await verifyPayment(payment, 'status-poll');
      booking = await Booking.findOne({ reference }).populate('journey', 'title departureDate meetingLocation meetingTime contactPhone ticket');
    } catch (e) {
      console.warn(`Verify on poll failed for ${reference}: ${e.message}`);
    }
  }

  res.json({
    reference: booking.reference,
    status: booking.status,
    fullName: booking.fullName,
    phone: booking.status === 'confirmed' ? booking.phone : maskPhone(booking.phone),
    department: booking.department,
    batch: booking.batch,
    ticketNumbers: booking.status === 'confirmed' ? booking.ticketNumbers : [],
    passengers: booking.passengers,
    totalAmount: booking.totalAmount,
    currency: booking.currency,
    paymentMethod: booking.paymentMethod,
    paymentStatus: payment ? payment.status : booking.paymentStatus,
    holdExpiresAt: booking.holdExpiresAt,
    paymentUrl: booking.status === 'pending' && payment ? payment.paymentUrl : undefined,
    journey: booking.journey,
    qrCode: booking.status === 'confirmed' ? await qrDataUrl(booking.reference) : null,
    receiptRef: booking.receiptRef,
    receiptNote: booking.receiptNote,
    bankDetails: booking.paymentMethod === 'manual' && booking.status === 'pending' ? {
      bankName: env.manual.bankName,
      accountNumber: env.manual.bankAccount,
      accountHolder: env.manual.bankHolder,
      telebirr: env.manual.telebirr,
      amount: booking.totalAmount,
      currency: booking.currency,
    } : undefined,
  });
});

// Public: submit manual receipt reference after bank transfer
exports.submitReceipt = asyncHandler(async (req, res) => {
  const reference = String(req.params.reference || '').toUpperCase();
  const booking = await Booking.findOne({ reference });
  if (!booking) throw new AppError(404, 'Booking not found.');
  if (booking.paymentMethod !== 'manual') throw new AppError(400, 'This booking uses an automated payment method.');
  if (booking.status === 'confirmed') throw new AppError(409, 'This booking is already confirmed.');
  if (!['pending', 'failed'].includes(booking.status)) throw new AppError(409, 'This booking cannot receive a receipt.');

  const receiptRef = String(req.body.receiptRef || '').trim().slice(0, 100);
  const receiptNote = String(req.body.receiptNote || '').trim().slice(0, 300);
  if (!receiptRef) throw new AppError(400, 'Please provide your bank transaction reference number.');

  await Booking.updateOne(
    { _id: booking._id },
    { $set: { receiptRef, receiptNote, paymentStatus: 'manual_pending' } }
  );
  res.json({ message: 'Receipt submitted. An admin will verify and confirm your booking shortly.' });
});
