const mock = require('./mock');
const telebirr = require('./telebirr');
const cbebirr = require('./cbebirr');
const chapa = require('./chapa');
const { env } = require('../../config/env');

const real = { telebirr, cbebirr, chapa };

const CHAPA_MODES = ['chapa', 'sandbox', 'production'];

/** Provider used to START a payment for the chosen method, according to PAYMENT_MODE */
function providerForNewPayment(method) {
  if (env.paymentMode === 'mock') return mock;
  // In chapa/sandbox/production mode, every payment goes through Chapa
  if (CHAPA_MODES.includes(env.paymentMode)) return chapa;
  const p = real[method];
  if (!p) throw new Error(`Unsupported payment method: ${method}`);
  return p;
}

/** Provider that must be used to VERIFY an existing payment (the one that created it) */
function providerForExisting(payment) {
  if (payment.provider === 'mock') return mock;
  if (payment.provider === 'chapa') return chapa;
  if (payment.provider === 'manual') return null; // manual payments have no auto-verify
  return real[payment.provider];
}

module.exports = { providerForNewPayment, providerForExisting, real };
