const mongoose = require('mongoose');

const PAYMENT_STATUS = ['initiated', 'pending', 'successful', 'failed', 'cancelled'];

const paymentSchema = new mongoose.Schema(
  {
    // Our unique transaction reference sent to the provider as the merchant order id
    transactionRef: { type: String, required: true, unique: true, index: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    provider: { type: String, enum: ['telebirr', 'cbebirr', 'chapa', 'manual', 'mock'], required: true },
    method: { type: String, enum: ['telebirr', 'cbebirr', 'chapa', 'manual'], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'ETB' },
    status: { type: String, enum: PAYMENT_STATUS, default: 'initiated', index: true },
    // Provider-side identifiers (prepay id, provider transaction id, etc.)
    providerRef: { type: String, index: true, sparse: true },
    paymentUrl: String,
    failureReason: String,
    paidAt: Date,
    verifiedAt: Date,
    // Successful payment arrived after seats were released and could not be re-reserved. Needs manual refund.
    requiresRefund: { type: Boolean, default: false },
    callbackCount: { type: Number, default: 0 },
    // Raw, non-secret provider payloads kept for audit
    events: [
      new mongoose.Schema(
        {
          at: { type: Date, default: Date.now },
          type: { type: String }, // initiate | callback | verify | admin
          note: String,
          data: mongoose.Schema.Types.Mixed,
        },
        { _id: false }
      ),
    ],
    providerData: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
module.exports.PAYMENT_STATUS = PAYMENT_STATUS;
