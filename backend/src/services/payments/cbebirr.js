/**
 * CBE BIRR ADAPTER (Commercial Bank of Ethiopia)
 *
 * !!! MERCHANT DOCUMENTATION REQUIRED !!!
 * CBE Birr merchant API specifications are provided only to approved merchants and are not
 * public. This adapter therefore does NOT claim to reproduce CBE's real endpoints or field names.
 * It is a complete, working HTTPS + HMAC-SHA256 integration layer in which EVERY provider-specific
 * detail is isolated in the "FIELD MAPPING" block below and in environment variables:
 *   - CBEBIRR_INITIATE_URL / CBEBIRR_VERIFY_URL      (from your integration document)
 *   - CBEBIRR_MERCHANT_ID / API_KEY / SECRET         (issued on approval)
 *   - CBEBIRR_SIGNATURE_HEADER and status value lists (from your document)
 * If CBE's real signing scheme or payload shape differs (e.g. RSA, different field names, form
 * encoding), change ONLY the FIELD MAPPING functions. The rest of the system (seat holds, duplicate
 * protection, verification-before-confirmation) does not depend on provider details.
 */
const crypto = require('crypto');
const { env } = require('../../config/env');
const { fetchJson } = require('../../utils/http');

const cfg = env.cbebirr;

function assertConfigured() {
  const missing = [];
  if (!cfg.initiateUrl) missing.push('CBEBIRR_INITIATE_URL');
  if (!cfg.verifyUrl) missing.push('CBEBIRR_VERIFY_URL');
  if (!cfg.merchantId) missing.push('CBEBIRR_MERCHANT_ID');
  if (!cfg.apiKey) missing.push('CBEBIRR_API_KEY');
  if (!cfg.secret) missing.push('CBEBIRR_SECRET');
  if (missing.length) throw new Error(`CBE Birr is not configured. Missing: ${missing.join(', ')}`);
}

// ===================== FIELD MAPPING (edit to match the CBE Birr document) =====================
const buildInitiatePayload = ({ booking, payment }) => ({
  merchantId: cfg.merchantId,
  merchantOrderId: payment.transactionRef,
  amount: payment.amount.toFixed(2),
  currency: payment.currency,
  description: `Spiritual Journey ${booking.reference}`,
  customerPhone: booking.phone,
  callbackUrl: `${env.apiPublicUrl}/api/payments/cbebirr/callback`,
  returnUrl: `${env.frontendUrl}/booking/${booking.reference}`,
});
const readInitiateResponse = (json) => ({
  paymentUrl: json.paymentUrl || json.data?.paymentUrl || json.checkoutUrl || json.data?.checkoutUrl,
  providerRef: json.transactionId || json.data?.transactionId || json.reference || json.data?.reference,
});
const buildVerifyPayload = (payment) => ({ merchantId: cfg.merchantId, merchantOrderId: payment.transactionRef });
const readVerifyResponse = (json) => {
  const d = json.data || json;
  return {
    rawStatus: d.status || d.paymentStatus || d.transactionStatus,
    orderId: d.merchantOrderId || d.orderId,
    providerRef: d.transactionId || d.reference,
    amount: d.amount !== undefined ? Number(d.amount) : undefined,
  };
};
const readCallbackOrderId = (body) => body.merchantOrderId || body.orderId || body.data?.merchantOrderId;
// ===============================================================================================

const hmac = (payload) => crypto.createHmac('sha256', cfg.secret).update(payload).digest('hex');
const headersFor = (bodyString) => ({
  'Content-Type': 'application/json',
  'x-api-key': cfg.apiKey,
  [cfg.signatureHeader]: hmac(bodyString),
});

async function post(url, payload) {
  const body = JSON.stringify(payload);
  return fetchJson(url, { method: 'POST', headers: headersFor(body), body });
}

async function initiate({ booking, payment }) {
  assertConfigured();
  const r = await post(cfg.initiateUrl, buildInitiatePayload({ booking, payment }));
  if (!r.ok) throw new Error(`CBE Birr initiate failed (HTTP ${r.status}).`);
  const out = readInitiateResponse(r.json);
  if (!out.paymentUrl) throw new Error('CBE Birr response did not contain a payment URL. Check FIELD MAPPING in cbebirr.js.');
  return { paymentUrl: out.paymentUrl, providerRef: out.providerRef, providerData: {} };
}

function mapStatus(raw) {
  const v = String(raw || '').toUpperCase();
  if (cfg.successValues.includes(v)) return 'successful';
  if (cfg.failedValues.includes(v)) return 'failed';
  if (cfg.cancelledValues.includes(v)) return 'cancelled';
  return 'pending';
}

async function verify(payment) {
  assertConfigured();
  const r = await post(cfg.verifyUrl, buildVerifyPayload(payment));
  if (!r.ok) throw new Error(`CBE Birr verify failed (HTTP ${r.status}).`);
  const out = readVerifyResponse(r.json);
  if (out.orderId && out.orderId !== payment.transactionRef) throw new Error('CBE Birr returned a different order id.');
  return { status: mapStatus(out.rawStatus), providerRef: out.providerRef || payment.providerRef, amount: out.amount, raw: { status: out.rawStatus } };
}

/** Validate HMAC of the raw callback body (timing-safe). Returns the merchant order id when valid. */
function readNotification(req) {
  if (!cfg.secret || !req.rawBody) return null;
  const given = String(req.headers[cfg.signatureHeader] || '');
  const expected = hmac(req.rawBody);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const id = readCallbackOrderId(req.body || {});
  return id ? String(id) : null;
}

const ackBody = { status: 'received' };

module.exports = { name: 'cbebirr', initiate, verify, readNotification, ackBody };
