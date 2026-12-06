
/**
 * Chapa Ethiopia payment adapter (API v1).
 *
 * Initialize:
 *   POST /transaction/initialize
 *
 * Verify:
 *   GET /transaction/verify/:tx_ref
 */

const https = require('https');
const { URL } = require('url');
const { env } = require('../../config/env');

function chapaRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    let baseUrl;

    try {
      baseUrl = new URL(env.chapa.baseUrl);
    } catch {
      return reject(new Error('Invalid CHAPA_BASE_URL'));
    }

    if (baseUrl.protocol !== 'https:') {
      return reject(new Error('Chapa API must use HTTPS'));
    }

    if (!env.chapa.secretKey) {
      return reject(new Error('CHAPA_SECRET_KEY is not configured'));
    }

    const payload = body ? JSON.stringify(body) : undefined;

    const options = {
      hostname: baseUrl.hostname,
      port: baseUrl.port || 443,
      path: `${baseUrl.pathname.replace(/\/$/, '')}${path}`,
      method,
      headers: {
        Authorization: `Bearer ${env.chapa.secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(payload
          ? { 'Content-Length': Buffer.byteLength(payload) }
          : {}),
      },
    };

    const req = https.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        let json;

        try {
          json = JSON.parse(data);
        } catch {
          return reject(
            new Error(
              `Chapa returned invalid JSON (HTTP ${res.statusCode})`
            )
          );
        }

        resolve({
          status: res.statusCode,
          body: json,
        });
      });
    });

    req.setTimeout(15000, () => {
      req.destroy(new Error('Chapa request timed out'));
    });

    req.on('error', reject);

    if (payload) {
      req.write(payload);
    }

    req.end();
  });
}

module.exports = {
  name: 'chapa',

  async initiate({ booking, payment }) {
    if (!env.hasValidChapaKey) {
      throw new Error('Online payment via Chapa is not configured yet (CHAPA_SECRET_KEY missing). Please use Bank transfer.');
    }
    const txRef = payment.transactionRef;

    if (!txRef) {
      throw new Error('Payment transaction reference is missing');
    }

    const returnUrl =
      `${env.frontendUrl}/booking/${encodeURIComponent(booking.reference)}`;

    const callbackUrl =
      `${env.apiPublicUrl}/api/payments/chapa/callback`;

    const localPhone = String(booking.phone || '')
      .replace(/^\+?251/, '0');

    const nameParts = String(booking.fullName || 'Passenger')
      .trim()
      .split(/\s+/);

    const firstName = nameParts[0] || 'Passenger';
    const lastName = nameParts.slice(1).join(' ') || firstName;

    const requestBody = {
      amount: String(payment.amount),
      currency: payment.currency || 'ETB',
      email: booking.email || 'bookings@kidistmariam.org',
      tx_ref: txRef,
      return_url: returnUrl,
      callback_url: callbackUrl,
      first_name: firstName,
      last_name: lastName,
      phone_number: localPhone,
      customization: {
        title: 'Gibi Gubae Trip',
        description: `Spiritual Journey (${booking.passengers} pax)`,
      },
    };

    const response = await chapaRequest(
      'POST',
      '/transaction/initialize',
      requestBody
    );

    if (
      response.status !== 200 ||
      response.body?.status !== 'success'
    ) {
      const rawMsg = response.body?.message;
      const msg = typeof rawMsg === 'string' ? rawMsg : rawMsg ? JSON.stringify(rawMsg) : `HTTP ${response.status}`;
      throw new Error(`Chapa initiation failed: ${msg}`);
    }

    const checkoutUrl = response.body.data?.checkout_url;

    if (
      !checkoutUrl ||
      !checkoutUrl.startsWith('https://')
    ) {
      throw new Error('Chapa returned an invalid checkout URL');
    }

    return {
      paymentUrl: checkoutUrl,
      providerRef: txRef,
      providerData: {
        chapaResponse: response.body.data,
      },
    };
  },

  async verify(payment) {
    if (!payment.transactionRef) {
      throw new Error('Payment transaction reference is missing');
    }
    if (!env.hasValidChapaKey) {
      return { status: 'pending', raw: { message: 'CHAPA_SECRET_KEY not configured' } };
    }

    const response = await chapaRequest(
      'GET',
      `/transaction/verify/${encodeURIComponent(payment.transactionRef)}`
    );

    const raw = response.body;

    // While the passenger is still on the checkout page, Chapa returns 404 or status:'failed'
    if (response.status === 404 || (response.status === 200 && raw?.status === 'failed')) {
      return { status: 'pending', raw };
    }

    if (
      response.status !== 200 ||
      raw?.status !== 'success' ||
      !raw?.data
    ) {
      const rawMsg = raw?.message;
      const msg = typeof rawMsg === 'string' ? rawMsg : rawMsg ? JSON.stringify(rawMsg) : `HTTP ${response.status}`;
      throw new Error(`Chapa verification request failed: ${msg}`);
    }

    const data = raw.data;

    const txRef = data.tx_ref || data.trx_ref;

    // A missing or mismatched transaction reference is not acceptable.
    if (!txRef || txRef !== payment.transactionRef) {
      throw new Error('Chapa transaction reference missing or mismatched');
    }

    const transactionStatus = String(data.status || '').toLowerCase();

    const amount =
      data.amount !== undefined && data.amount !== null
        ? Number(data.amount)
        : undefined;

    const currency = data.currency
      ? String(data.currency).toUpperCase()
      : undefined;

    let status = 'pending';

    if (
      transactionStatus === 'success' ||
      transactionStatus === 'successful'
    ) {
      status = 'successful';
    } else if (
      transactionStatus === 'failed' ||
      transactionStatus === 'error'
    ) {
      status = 'failed';
    } else if (
      transactionStatus === 'cancelled' ||
      transactionStatus === 'canceled' ||
      transactionStatus === 'abandoned'
    ) {
      status = 'cancelled';
    }

    return {
      status,
      amount,
      currency,
      txRef,
      providerRef: data.reference,
      raw,
    };
  },
};
