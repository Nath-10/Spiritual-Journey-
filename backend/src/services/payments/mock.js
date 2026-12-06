const { env } = require('../../config/env');

// Local simulator. Never usable in production (blocked in config/env.js and again here).
module.exports = {
  name: 'mock',
  async initiate({ payment }) {
    if (env.isProd) throw new Error('Mock payments are disabled in production.');
    return {
      paymentUrl: `${env.apiPublicUrl}/api/payments/mock/${payment.transactionRef}`,
      providerRef: `MOCK-${payment.transactionRef}`,
      providerData: { mockOutcome: 'pending' },
    };
  },
  async verify(payment) {
    if (env.isProd) throw new Error('Mock payments are disabled in production.');
    const outcome = payment.providerData?.mockOutcome || 'pending';
    const map = { success: 'successful', fail: 'failed', cancel: 'cancelled', pending: 'pending' };
    return { status: map[outcome] || 'pending', providerRef: payment.providerRef, amount: payment.amount, raw: { mockOutcome: outcome } };
  },
};
