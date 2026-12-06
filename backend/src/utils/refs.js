const crypto = require('crypto');

// Unambiguous alphabet (no 0/O/1/I)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(len) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

const bookingReference = () => `SJ-${randomCode(8)}`;
// Provider-facing merchant order id: alphanumeric only, unique and unguessable
const transactionReference = () => `TX${Date.now().toString(36).toUpperCase()}${randomCode(8)}`;

module.exports = { bookingReference, transactionReference };
