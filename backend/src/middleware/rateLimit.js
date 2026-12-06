const rateLimit = require('express-rate-limit');

const make = (windowMs, limit, message) =>
  rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, message: { message } });

module.exports = {
  globalLimiter: make(15 * 60 * 1000, 600, 'Too many requests. Please try again later.'),
  bookingLimiter: make(60 * 60 * 1000, 20, 'Too many booking attempts. Please try again in an hour.'),
  statusLimiter: make(5 * 60 * 1000, 120, 'Too many status checks. Please slow down.'),
  loginLimiter: make(15 * 60 * 1000, 10, 'Too many login attempts. Please try again in 15 minutes.'),
  callbackLimiter: make(60 * 1000, 120, 'Too many callbacks.'),
};
