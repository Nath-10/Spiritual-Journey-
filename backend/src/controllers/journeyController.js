const Journey = require('../models/Journey');
const { asyncHandler, AppError } = require('../utils/http');
const { env } = require('../config/env');

exports.getJourney = asyncHandler(async (req, res) => {
  const j = await Journey.findOne({ slug: 'main' });
  if (!j) throw new AppError(404, 'No journey has been set up yet.');
  const o = j.toJSON();
  delete o.seatsBooked; // public site only needs availability
  res.json({
    ...o,
    maxPassengersPerBooking: env.maxPassengersPerBooking,
    holdMinutes: env.pendingHoldMinutes,
    paymentMode: env.paymentMode,
    onlinePaymentEnabled: env.onlinePaymentEnabled,
  });
});
