
const Payment = require('../models/Payment');
const Booking = require('../models/Booking');
const { providerForExisting } = require('./payments');
const { reserveSeats, releaseBooking } = require('./seatService');
const { ensureTickets } = require('./ticketService');

const logEvent = (paymentId, type, note, data) =>
  Payment.updateOne(
    { _id: paymentId },
    {
      $push: {
        events: {
          $each: [{ at: new Date(), type, note, data }],
          $slice: -50,
        },
      },
    }
  );

/**
 * Apply a result obtained from server-to-server provider verification.
 * Never trust browser payment status.
 */
async function applyVerifiedResult(paymentId, result, source) {
  let payment = await Payment.findById(paymentId);

  if (!payment) return null;

  const alreadySuccessful = payment.status === 'successful';

  await logEvent(
    payment._id,
    source,
    `Provider status: ${result.status}`,
    result.raw
  );

  if (result.status === 'successful') {
    // Strict Chapa validation.
    if (payment.provider === 'chapa') {
      if (
        !result.txRef ||
        result.txRef !== payment.transactionRef
      ) {
        throw new Error('Chapa transaction reference mismatch or missing');
      }

      const expectedAmount = Number(payment.amount);
      const receivedAmount = Number(result.amount);

      const amountValid =
        result.amount !== undefined &&
        result.amount !== null &&
        Number.isFinite(receivedAmount) &&
        Number.isFinite(expectedAmount) &&
        Math.abs(receivedAmount - expectedAmount) <= 0.001;

      const currencyValid =
        String(result.currency || '').toUpperCase() === 'ETB' &&
        String(payment.currency || '').toUpperCase() === 'ETB';

      if (!amountValid || !currencyValid) {
        const reason = !amountValid
          ? `Chapa amount mismatch (expected ${expectedAmount}, received ${result.amount})`
          : `Chapa currency mismatch (expected ETB, received ${result.currency})`;

        if (!alreadySuccessful) {
          await Payment.updateOne(
            {
              _id: payment._id,
              status: { $ne: 'successful' },
            },
            {
              $set: {
                status: 'failed',
                failureReason: reason,
                requiresRefund: true,
                verifiedAt: new Date(),
              },
            }
          );

          // Do not overwrite the status of a booking
          // that has already been confirmed.
          await Booking.updateOne(
            {
              _id: payment.booking,
              status: 'pending',
            },
            {
              $set: { paymentStatus: 'failed' },
            }
          );

          await releaseBooking(
            payment.booking,
            'failed',
            {},
            ['pending']
          );
        }

        await logEvent(
          payment._id,
          'system',
          `${reason}. Manual refund review required.`
        );

        return Payment.findById(payment._id);
      }
    } else {
      // Preserve existing amount validation for other providers.
      if (
        result.amount !== undefined &&
        Math.abs(Number(result.amount) - Number(payment.amount)) > 0.001
      ) {
        if (!alreadySuccessful) {
          await Payment.updateOne(
            {
              _id: payment._id,
              status: { $ne: 'successful' },
            },
            {
              $set: {
                status: 'failed',
                failureReason: `Amount mismatch (expected ${payment.amount}, provider ${result.amount})`,
                requiresRefund: true,
              },
            }
          );

          await Booking.updateOne(
            {
              _id: payment.booking,
              status: 'pending',
            },
            {
              $set: { paymentStatus: 'failed' },
            }
          );

          await releaseBooking(
            payment.booking,
            'failed',
            {},
            ['pending']
          );
        }

        return Payment.findById(payment._id);
      }
    }

    // A previous amount mismatch requires manual refund review.
    // Never automatically confirm such a payment.
    if (payment.requiresRefund && !alreadySuccessful) {
      return payment;
    }

    // Claim the payment exactly once.
    // Failed/cancelled payments can be recovered if the provider
    // subsequently confirms that the money was actually collected.
    let claimed = payment;

    if (!alreadySuccessful) {
      claimed = await Payment.findOneAndUpdate(
        {
          _id: payment._id,
          status: {
            $in: ['initiated', 'pending', 'failed', 'cancelled'],
          },
          requiresRefund: { $ne: true },
        },
        {
          $set: {
            status: 'successful',
            paidAt: new Date(),
            verifiedAt: new Date(),
            failureReason: null,
            ...(result.providerRef
              ? { providerRef: result.providerRef }
              : {}),
          },
        },
        { new: true }
      );

      // Another callback may have claimed it first.
      if (!claimed) {
        claimed = await Payment.findById(payment._id);

        if (!claimed || claimed.status !== 'successful') {
          return claimed;
        }
      }
    }

    // First try confirming a booking whose seats are still held.
    const confirmed = await Booking.findOneAndUpdate(
      {
        _id: payment.booking,
        status: 'pending',
        seatsHeld: true,
      },
      {
        $set: {
          status: 'confirmed',
          confirmedAt: new Date(),
          paymentStatus: 'successful',
          latestPayment: payment._id,
        },
      },
      { new: true }
    );

    if (confirmed) {
      await ensureTickets(confirmed._id).catch((e) =>
        console.error('Ticket numbering failed:', e.message)
      );

      return claimed;
    }

    // Check whether this booking was already confirmed by this payment.
    let booking = await Booking.findById(payment.booking);

    if (
      booking &&
      booking.status === 'confirmed' &&
      String(booking.latestPayment) === String(payment._id)
    ) {
      await ensureTickets(booking._id).catch((e) =>
        console.error('Ticket numbering failed:', e.message)
      );

      return claimed;
    }

    // Payment arrived after the seat hold expired.
    // Try to reserve the seats again.
    let recovered = false;

    if (
      booking &&
      ['expired', 'failed'].includes(booking.status) &&
      !booking.seatsHeld
    ) {
      const ok = await reserveSeats(
        booking.journey,
        booking.passengers
      );

      if (ok) {
        const upd = await Booking.updateOne(
          {
            _id: booking._id,
            seatsHeld: false,
            status: { $in: ['expired', 'failed'] },
          },
          {
            $set: {
              status: 'confirmed',
              seatsHeld: true,
              confirmedAt: new Date(),
              paymentStatus: 'successful',
              latestPayment: payment._id,
            },
          }
        );

        recovered = upd.modifiedCount === 1;

        if (recovered) {
          await ensureTickets(booking._id).catch((e) =>
            console.error('Ticket numbering failed:', e.message)
          );
        } else {
          // Another request changed the booking first.
          await require('./seatService').giveBackSeats(
            booking.journey,
            booking.passengers
          );
        }
      }
    }

    if (!recovered) {
      // The money was collected, but the booking could not be honoured.
      await Payment.updateOne(
        { _id: payment._id },
        {
          $set: {
            requiresRefund: true,
            failureReason:
              'Payment received but booking could not be confirmed. Manual refund review required.',
          },
        }
      );

      // Do not overwrite an already-confirmed booking.
      await Booking.updateOne(
        {
          _id: payment.booking,
          status: { $ne: 'confirmed' },
        },
        {
          $set: { paymentStatus: 'successful' },
        }
      );

      await logEvent(
        payment._id,
        'system',
        'Payment received but booking could not be honoured. Manual refund required.'
      );
    }

    return Payment.findById(payment._id);
  }

  // Provider reports failed or cancelled.
  if (
    result.status === 'failed' ||
    result.status === 'cancelled'
  ) {
    // Never downgrade an already successful payment.
    if (alreadySuccessful) {
      return payment;
    }

    const updated = await Payment.findOneAndUpdate(
      {
        _id: payment._id,
        status: { $in: ['initiated', 'pending'] },
      },
      {
        $set: {
          status: result.status,
          failureReason:
            result.status === 'failed'
              ? 'Payment failed at provider'
              : 'Payment cancelled',
        },
      },
      { new: true }
    );

    if (updated) {
      await Booking.updateOne(
        {
          _id: payment.booking,
          status: 'pending',
        },
        {
          $set: { paymentStatus: result.status },
        }
      );

      await releaseBooking(
        payment.booking,
        result.status === 'cancelled' ? 'cancelled' : 'failed',
        result.status === 'cancelled'
          ? {
              cancelledAt: new Date(),
              cancelReason: 'Payment cancelled by passenger',
            }
          : {},
        ['pending']
      );
    }

    return Payment.findById(payment._id);
  }

  // Provider still reports pending.
  await Payment.updateOne(
    {
      _id: payment._id,
      status: 'initiated',
    },
    {
      $set: { status: 'pending' },
    }
  );

  await Booking.updateOne(
    {
      _id: payment.booking,
      paymentStatus: 'initiated',
      status: 'pending',
    },
    {
      $set: { paymentStatus: 'pending' },
    }
  );

  return Payment.findById(payment._id);
}

/**
 * Ask the provider for the real status, then apply it.
 * Safe to call repeatedly.
 */
async function verifyPayment(paymentOrId, source = 'verify') {
  const payment =
    paymentOrId && paymentOrId.status !== undefined
      ? paymentOrId
      : await Payment.findById(paymentOrId);

  if (!payment) return null;

  // Repair an interrupted booking confirmation using the
  // previously verified payment result.
  if (payment.status === 'successful') {
    return applyVerifiedResult(
      payment._id,
      {
        status: 'successful',
        amount: payment.amount,
        currency: payment.currency,
        txRef: payment.transactionRef,
        providerRef: payment.providerRef,
      },
      source
    );
  }

  const provider = providerForExisting(payment);

  if (!provider) return payment;

  const result = await provider.verify(payment);

  return applyVerifiedResult(payment._id, result, source);
}

/**
 * Expire stale unpaid bookings.
 * Check with the provider one last time before releasing seats.
 */
async function sweepExpiredBookings() {
  const stale = await Booking.find({
    status: 'pending',
    seatsHeld: true,
    holdExpiresAt: { $lt: new Date() },
  }).limit(50);

  for (const b of stale) {
    try {
      // Do not expire manual bookings when a receipt is awaiting review.
      if (b.paymentMethod === 'manual' && b.receiptRef) {
        continue;
      }

      const payment = b.latestPayment
        ? await Payment.findById(b.latestPayment)
        : null;

      if (payment && payment.provider !== 'manual') {
        try {
          await verifyPayment(payment, 'expiry-check');
        } catch (e) {
          console.warn(
            `Expiry verify failed for ${b.reference}: ${e.message}`
          );
        }
      }

      const fresh = await Booking.findById(b._id);

      if (fresh && fresh.status === 'pending') {
        await releaseBooking(
          b._id,
          'expired',
          { cancelReason: 'Payment not completed in time' },
          ['pending']
        );

        if (payment) {
          await Payment.updateOne(
            {
              _id: payment._id,
              status: { $in: ['initiated', 'pending'] },
            },
            {
              $set: {
                status: 'failed',
                failureReason: 'Hold expired before payment',
              },
            }
          );
        }

        await Booking.updateOne(
          {
            _id: b._id,
            paymentStatus: { $in: ['initiated', 'pending'] },
          },
          {
            $set: { paymentStatus: 'failed' },
          }
        );
      }
    } catch (e) {
      console.error(
        `Sweep error for ${b.reference}:`,
        e.message
      );
    }
  }
}

function startSweeper() {
  const t = setInterval(
    () =>
      sweepExpiredBookings().catch((e) =>
        console.error('Sweep failed:', e.message)
      ),
    60 * 1000
  );

  t.unref();
  return t;
}

module.exports = {
  applyVerifiedResult,
  verifyPayment,
  sweepExpiredBookings,
  startSweeper,
  logEvent,
};
