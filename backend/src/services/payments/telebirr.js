/**
 * TELEBIRR ADAPTER (Ethio telecom) -- web checkout flow
 *
 * Flow implemented:
 *   1. Apply for a fabric token           POST {BASE}{TOKEN_PATH}      (X-APP-Key + appSecret)
 *   2. Create the pre-order               POST {BASE}{PREORDER_PATH}   (signed, Authorization: token)
 *   3. Build the signed checkout URL      {WEB_CHECKOUT_URL}?appid=...&prepay_id=...&sign=...
 *   4. Verify order status server-side    POST {BASE}{QUERY_PATH}      (signed)
 *   5. Validate the signature on Telebirr's asynchronous notification
 *
 * !!! MERCHANT DOCUMENTATION REQUIRED !!!
 * The request/response field names and signing rules below follow the Telebirr web-payment
 * integration as commonly documented, but Ethio telecom issues the authoritative specification,
 * base URLs, keys and test accounts ONLY after merchant approval. Before going live, check each
 * item marked [CONFIRM] against YOUR merchant pack:
 *   [CONFIRM] endpoint paths and base URL for sandbox and production
 *   [CONFIRM] biz_content field names/values (business_type, trade_type, payee_* fields)
 *   [CONFIRM] signing algorithm and the field set included in the signature string
 *   [CONFIRM] order_status / trade_status values returned by the query and notify APIs
 *   [CONFIRM] the response body Telebirr expects when you acknowledge a notification
 * Nothing here is trusted from the browser: final status always comes from the query API.
 */
const crypto = require('crypto');
const fs = require('fs');
const { env } = require('../../config/env');
const { fetchJson } = require('../../utils/http');

const cfg = env.telebirr;
const SIGN_TYPE = 'SHA256WithRSA';

function readKey(inline, file) {
  if (inline) return inline.replace(/\\n/g, '\n');
  if (file) return fs.readFileSync(file, 'utf8');
  return '';
}
const privateKey = () => readKey(cfg.privateKey, cfg.privateKeyFile);
const publicKey = () => readKey(cfg.publicKey, cfg.publicKeyFile);

function assertConfigured() {
  const missing = [];
  if (!cfg.baseUrl) missing.push('TELEBIRR_BASE_URL');
  if (!cfg.webCheckoutUrl) missing.push('TELEBIRR_WEB_CHECKOUT_URL');
  if (!cfg.fabricAppId) missing.push('TELEBIRR_FABRIC_APP_ID');
  if (!cfg.fabricAppSecret) missing.push('TELEBIRR_FABRIC_APP_SECRET');
  if (!cfg.merchantAppId) missing.push('TELEBIRR_MERCHANT_APP_ID');
  if (!cfg.merchantCode) missing.push('TELEBIRR_MERCHANT_CODE');
  if (!privateKey()) missing.push('TELEBIRR_PRIVATE_KEY(_FILE)');
  if (!publicKey()) missing.push('TELEBIRR_PUBLIC_KEY(_FILE)');
  if (missing.length) throw new Error(`Telebirr is not configured. Missing: ${missing.join(', ')}`);
}

/** Canonical string: all scalar fields (biz_content flattened), minus sign fields, sorted by key, joined k=v with & */
function canonical(fields) {
  const flat = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k === 'sign' || k === 'sign_type') continue;
    if (k === 'biz_content' && v && typeof v === 'object') {
      for (const [bk, bv] of Object.entries(v)) flat[bk] = bv;
    } else {
      flat[k] = v;
    }
  }
  return Object.keys(flat)
    .filter((k) => flat[k] !== undefined && flat[k] !== null && flat[k] !== '' && typeof flat[k] !== 'object')
    .sort()
    .map((k) => `${k}=${flat[k]}`)
    .join('&');
}

const PSS = { padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST };

function sign(fields) {
  return crypto.sign('sha256', Buffer.from(canonical(fields)), { key: privateKey(), ...PSS }).toString('base64');
}

function verifySignature(fields, signature) {
  if (!signature) return false;
  try {
    return crypto.verify('sha256', Buffer.from(canonical(fields)), { key: publicKey(), ...PSS }, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
}

const nonce = () => crypto.randomBytes(16).toString('hex');
const timestamp = () => String(Math.floor(Date.now() / 1000));

async function fabricToken() {
  const r = await fetchJson(`${cfg.baseUrl}${cfg.tokenPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-APP-Key': cfg.fabricAppId },
    body: JSON.stringify({ appSecret: cfg.fabricAppSecret }),
  });
  if (!r.ok || !r.json.token) throw new Error(`Telebirr token request failed (HTTP ${r.status}).`);
  return r.json.token;
}

function signedRequest(method, bizContent) {
  const body = { timestamp: timestamp(), nonce_str: nonce(), method, version: '1.0', biz_content: bizContent };
  body.sign = sign(body);
  body.sign_type = SIGN_TYPE;
  return body;
}

async function initiate({ booking, payment }) {
  assertConfigured();
  const token = await fabricToken();
  const body = signedRequest('payment.preorder', {
    notify_url: `${env.apiPublicUrl}/api/payments/telebirr/notify`,
    redirect_url: `${env.frontendUrl}/booking/${booking.reference}`,
    appid: cfg.merchantAppId,
    merch_code: cfg.merchantCode,
    merch_order_id: payment.transactionRef,
    business_type: 'BuyGoods', // [CONFIRM]
    trade_type: 'Checkout', // [CONFIRM]
    trans_currency: payment.currency,
    total_amount: payment.amount.toFixed(2),
    timeout_express: `${env.pendingHoldMinutes}m`,
    title: `Spiritual Journey ${booking.reference}`,
    payee_identifier: cfg.merchantCode, // [CONFIRM]
    payee_identifier_type: '04', // [CONFIRM]
    payee_type: '5000', // [CONFIRM]
  });
  const r = await fetchJson(`${cfg.baseUrl}${cfg.preOrderPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-APP-Key': cfg.fabricAppId, Authorization: token },
    body: JSON.stringify(body),
  });
  const prepayId = r.json?.biz_content?.prepay_id;
  if (!r.ok || !prepayId) throw new Error(`Telebirr pre-order failed (HTTP ${r.status}): ${r.json?.msg || r.json?.errorMsg || 'no prepay_id'}`);

  const checkout = {
    appid: cfg.merchantAppId,
    merch_code: cfg.merchantCode,
    nonce_str: nonce(),
    prepay_id: prepayId,
    timestamp: timestamp(),
  };
  const q = new URLSearchParams({ ...checkout, sign: sign(checkout), sign_type: SIGN_TYPE, version: '1.0', trade_type: 'Checkout' });
  return { paymentUrl: `${cfg.webCheckoutUrl}?${q.toString()}`, providerRef: prepayId, providerData: { prepayId } };
}

function mapStatus(s) {
  const v = String(s || '').toUpperCase();
  if (['PAY_SUCCESS', 'COMPLETED', 'SUCCESS'].includes(v)) return 'successful'; // [CONFIRM]
  if (['PAY_FAILED', 'FAILURE', 'FAILED'].includes(v)) return 'failed'; // [CONFIRM]
  if (['ORDER_CLOSED', 'EXPIRED', 'CANCELLED', 'CANCELED'].includes(v)) return 'cancelled'; // [CONFIRM]
  return 'pending';
}

async function verify(payment) {
  assertConfigured();
  const token = await fabricToken();
  const body = signedRequest('payment.queryorder', {
    appid: cfg.merchantAppId,
    merch_code: cfg.merchantCode,
    merch_order_id: payment.transactionRef,
  });
  const r = await fetchJson(`${cfg.baseUrl}${cfg.queryPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-APP-Key': cfg.fabricAppId, Authorization: token },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Telebirr query failed (HTTP ${r.status}).`);
  const biz = r.json.biz_content || {};
  if (biz.merch_order_id && biz.merch_order_id !== payment.transactionRef) throw new Error('Telebirr returned a different order id.');
  return {
    status: mapStatus(biz.order_status || biz.trade_status),
    providerRef: biz.payment_order_id || payment.providerRef,
    amount: biz.total_amount !== undefined ? Number(biz.total_amount) : undefined,
    raw: { order_status: biz.order_status, trade_status: biz.trade_status, payment_order_id: biz.payment_order_id, total_amount: biz.total_amount },
  };
}

/** Validate an incoming notify request. Returns the merchant order id when the signature is valid. */
function readNotification(req) {
  const body = req.body || {};
  if (!verifySignature(body, body.sign)) return null;
  const orderId = body.merch_order_id || body.biz_content?.merch_order_id;
  return orderId ? String(orderId) : null;
}

const ackBody = { code: 0, msg: 'success' }; // [CONFIRM] acknowledgement format expected by Telebirr

module.exports = { name: 'telebirr', initiate, verify, readNotification, ackBody, _internals: { canonical, sign, verifySignature } };
