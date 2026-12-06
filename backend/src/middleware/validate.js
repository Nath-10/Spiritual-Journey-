const { AppError } = require('../utils/http');
const { env } = require('../config/env');

const isStr = (v) => typeof v === 'string';

// Ethiopian mobile numbers: 09XXXXXXXX, 07XXXXXXXX, +2519XXXXXXXX, +2517XXXXXXXX, 2519XXXXXXXX
function normalizeEthiopianPhone(input) {
  if (!isStr(input)) return null;
  const digits = input.replace(/[\s\-()]/g, '');
  const m = digits.match(/^(?:\+?251|0)([79]\d{8})$/);
  return m ? `+251${m[1]}` : null;
}

function validateBookingInput(body) {
  const errors = [];
  const fullName = isStr(body.fullName) ? body.fullName.trim().replace(/\s+/g, ' ') : '';
  if (fullName.length < 2 || fullName.length > 120) errors.push('Enter the full name (2 to 120 characters).');
  const phone = normalizeEthiopianPhone(body.phone);
  if (!phone) errors.push('Enter a valid Ethiopian mobile number, for example 0911234567.');
  const passengers = Number(body.passengers);
  if (!Number.isInteger(passengers) || passengers < 1 || passengers > env.maxPassengersPerBooking) {
    errors.push(`Passengers must be a whole number from 1 to ${env.maxPassengersPerBooking}.`);
  }
  const paymentMethod = body.paymentMethod;
  if (!['chapa', 'manual', 'telebirr', 'cbebirr'].includes(paymentMethod)) {
    errors.push('Choose a valid payment method (online or bank transfer).');
  }
  const clean = (v, max) => (isStr(v) ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
  const email = clean(body.email, 120).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email address or leave it blank.');
  const department = clean(body.department, 80);
  const batch = clean(body.batch, 40);
  if (errors.length) throw new AppError(400, errors[0], errors);
  return { fullName, phone, email, passengers, paymentMethod, department, batch };
}

function validateLoginInput(body) {
  if (!isStr(body.email) || !isStr(body.password) || !body.email || !body.password) {
    throw new AppError(400, 'Email and password are required.');
  }
  return { email: body.email.trim().toLowerCase(), password: body.password };
}

module.exports = { validateBookingInput, validateLoginInput, normalizeEthiopianPhone };
