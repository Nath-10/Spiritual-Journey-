const crypto = require('crypto');
const Payment = require('../models/Payment');
const { asyncHandler, AppError } = require('../utils/http');
const { real } = require('../services/payments');
const { verifyPayment, logEvent } = require('../services/paymentService');
const { env } = require('../config/env');

/**
 * Telebirr and CBE Birr signed callback handler.
 * The callback only triggers server-to-server verification.
 */
function callbackHandler(provider) {
  return asyncHandler(async (req, res) => {
    const orderId = provider.readNotification(req);

    if (!orderId) {
      throw new AppError(401, 'Invalid signature');
    }

    const payment = await Payment.findOne({ transactionRef: orderId });

    if (!payment) {
      return res.status(200).json(provider.ackBody);
    }

    await Payment.updateOne({ _id: payment._id }, { $inc: { callbackCount: 1 } });
    await logEvent(payment._id, 'callback', 'Signed callback received');

    try {
      await verifyPayment(payment, 'callback-verify');
    } catch (error) {
      console.error(`Callback verification failed for ${orderId}:`, error.message);
      return res.status(500).json({ message: 'Verification failed, please retry' });
    }

    return res.status(200).json(provider.ackBody);
  });
}

exports.telebirrNotify = callbackHandler(real.telebirr);
exports.cbebirrCallback = callbackHandler(real.cbebirr);

// ---------------- Chapa callback (GET) and webhook (POST) ----------------

function safeSignatureMatch(received, expected) {
  if (typeof received !== 'string' || !/^[a-f0-9]{64}$/i.test(received)) {
    return false;
  }
  const receivedBuffer = Buffer.from(received, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  return receivedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

function verifyChapaWebhook(req) {
  const secret = env.chapa.webhookSecret;
  if (!secret) {
    console.error('CHAPA_WEBHOOK_SECRET is not configured.');
    return false;
  }
  if (!Buffer.isBuffer(req.rawBody)) {
    console.error('Raw webhook request body is unavailable.');
    return false;
  }

  const chapaSignature = req.headers['chapa-signature'];
  const xChapaSignature = req.headers['x-chapa-signature'];

  const expectedChapaSignature = crypto.createHmac('sha256', secret).update(secret).digest('hex');
  const expectedPayloadSignature = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');

  return (
    safeSignatureMatch(chapaSignature, expectedChapaSignature) ||
    safeSignatureMatch(xChapaSignature, expectedPayloadSignature)
  );
}

/**
 * Chapa GET callback (server-to-server ping on callback_url).
 * Never trusts query params — always triggers server-to-server Chapa verify.
 */
exports.chapaCallback = asyncHandler(async (req, res) => {
  const txRef = String(req.query?.trx_ref || req.query?.tx_ref || '').trim();
  if (!txRef) return res.status(200).json({ received: true });

  const payment = await Payment.findOne({ transactionRef: txRef, provider: 'chapa' });
  if (!payment) return res.status(200).json({ received: true });

  await Payment.updateOne({ _id: payment._id }, { $inc: { callbackCount: 1 } });
  await logEvent(payment._id, 'chapa-callback', 'Chapa GET callback received');

  try {
    await verifyPayment(payment, 'chapa-callback-verify');
  } catch (error) {
    console.error(`Chapa callback verification failed for ${txRef}:`, error.message);
    return res.status(500).json({ message: 'Verification failed. Please retry.' });
  }

  return res.status(200).json({ received: true });
});

exports.chapaWebhook = asyncHandler(async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  if (!verifyChapaWebhook(req)) {
    return res.status(401).json({ message: 'Invalid webhook signature' });
  }

  const txRef = req.body?.tx_ref || req.body?.trx_ref;
  if (!txRef) {
    return res.status(200).json({ received: true });
  }

  const payment = await Payment.findOne({ transactionRef: txRef, provider: 'chapa' });
  if (!payment) {
    return res.status(200).json({ received: true });
  }

  await Payment.updateOne({ _id: payment._id }, { $inc: { callbackCount: 1 } });
  await logEvent(payment._id, 'chapa-webhook', 'Authenticated Chapa webhook received');

  try {
    await verifyPayment(payment, 'chapa-webhook-verify');
  } catch (error) {
    console.error(`Chapa webhook verification failed for ${txRef}:`, error.message);
    return res.status(500).json({ message: 'Verification failed. Please retry.' });
  }

  return res.status(200).json({ received: true });
});

// ---------------- Local simulator (development only) ----------------
const guardMock = (req, res, next) => {
  if (env.isProd || env.paymentMode !== 'mock') return res.status(404).send('Not found');
  next();
};
exports.guardMock = guardMock;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

exports.mockPage = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ transactionRef: req.params.txRef }).populate('booking');
  if (!payment || payment.provider !== 'mock') return res.status(404).send('Not found');
  const label = payment.method === 'chapa' ? 'Chapa (simulator)' : payment.method === 'telebirr' ? 'Telebirr' : 'CBE Birr';
  res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'");
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${label}</title><style>
body{font-family:system-ui,sans-serif;background:#f4f6fb;margin:0;display:grid;place-items:center;min-height:100vh;color:#0b2a5b}
main{background:#fff;max-width:380px;width:92%;padding:28px;border-radius:10px;border-top:5px solid #c9a227;box-shadow:0 8px 30px rgba(11,42,91,.12)}
h1{font-size:20px;margin:0 0 4px}p{margin:6px 0;color:#445}.amt{font-size:30px;font-weight:700;margin:14px 0}
button{width:100%;padding:12px;margin-top:10px;border:0;border-radius:6px;font-size:16px;cursor:pointer;font-weight:600}
.ok{background:#0b2a5b;color:#fff}.no{background:#fff;color:#0b2a5b;border:1px solid #0b2a5b}.warn{background:#fff;color:#8a1c1c;border:1px solid #8a1c1c}
small{display:block;margin-top:14px;color:#778}</style></head><body><main>
<h1>${label}</h1><p>Booking ${esc(payment.booking.reference)}</p>
<div class="amt">${esc(payment.amount.toLocaleString('en-US'))} ${esc(payment.currency)}</div>
<form method="post" action="/api/payments/mock/${esc(payment.transactionRef)}/complete">
<button class="ok" name="outcome" value="success">Simulate successful payment</button>
<button class="warn" name="outcome" value="fail">Simulate failed payment</button>
<button class="no" name="outcome" value="cancel">Cancel</button></form>
<small>Development simulator. No real money moves. Disabled in production.</small></main></body></html>`);
});

exports.mockComplete = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ transactionRef: req.params.txRef }).populate('booking');
  if (!payment || payment.provider !== 'mock') return res.status(404).send('Not found');
  const outcome = ['success', 'fail', 'cancel'].includes(req.body.outcome) ? req.body.outcome : 'cancel';
  await Payment.updateOne({ _id: payment._id }, { $set: { 'providerData.mockOutcome': outcome } });
  await verifyPayment(payment._id, 'mock-complete');
  res.redirect(303, `${env.frontendUrl}/booking/${payment.booking.reference}`);
});
