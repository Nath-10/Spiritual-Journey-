require('dotenv').config();

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));
const list = (v, d = []) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : d);

const renderUrl = process.env.RENDER_EXTERNAL_URL ? process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '') : '';
const railwayUrl = process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN.replace(/\/$/, '')}` : '';
const inferredPublicUrl = renderUrl || railwayUrl || '';

const isPlaceholderKey = (k) => !k || k.includes('xxxxxxxx') || k.endsWith('_here');

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  apiPublicUrl: (process.env.API_PUBLIC_URL || inferredPublicUrl || 'http://localhost:5000').replace(/\/$/, ''),
  frontendUrl: (process.env.FRONTEND_URL || inferredPublicUrl || 'http://localhost:5173').replace(/\/$/, ''),
  corsOrigins: list(process.env.FRONTEND_URL, [inferredPublicUrl || 'http://localhost:5173']).map((u) => u.replace(/\/$/, '')),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/spiritual_journey',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  pendingHoldMinutes: Number(process.env.PENDING_HOLD_MINUTES || 30),
  maxPassengersPerBooking: Number(process.env.MAX_PASSENGERS_PER_BOOKING || 10),
  paymentMode: (process.env.PAYMENT_MODE || 'mock').toLowerCase(),
  chapa: {
    secretKey: process.env.CHAPA_SECRET_KEY || '',
    baseUrl: (process.env.CHAPA_BASE_URL || 'https://api.chapa.co/v1').replace(/\/$/, ''),
    webhookSecret: process.env.CHAPA_WEBHOOK_SECRET || '',
  },
  manual: {
    bankName: process.env.MANUAL_BANK_NAME || 'Commercial Bank of Ethiopia',
    bankAccount: process.env.MANUAL_BANK_ACCOUNT || '',
    bankHolder: process.env.MANUAL_BANK_HOLDER || 'ቅድስተ ማርያም ግቢ ጉባኤ',
    telebirr: process.env.MANUAL_TELEBIRR || '',
  },
  telebirr: {
    baseUrl: (process.env.TELEBIRR_BASE_URL || '').replace(/\/$/, ''),
    webCheckoutUrl: process.env.TELEBIRR_WEB_CHECKOUT_URL || '',
    fabricAppId: process.env.TELEBIRR_FABRIC_APP_ID || '',
    fabricAppSecret: process.env.TELEBIRR_FABRIC_APP_SECRET || '',
    merchantAppId: process.env.TELEBIRR_MERCHANT_APP_ID || '',
    merchantCode: process.env.TELEBIRR_MERCHANT_CODE || '',
    privateKey: process.env.TELEBIRR_PRIVATE_KEY || '',
    publicKey: process.env.TELEBIRR_PUBLIC_KEY || '',
    privateKeyFile: process.env.TELEBIRR_PRIVATE_KEY_FILE || '',
    publicKeyFile: process.env.TELEBIRR_PUBLIC_KEY_FILE || '',
    tokenPath: process.env.TELEBIRR_TOKEN_PATH || '/payment/v1/token',
    preOrderPath: process.env.TELEBIRR_PREORDER_PATH || '/payment/v1/merchant/preOrder',
    queryPath: process.env.TELEBIRR_QUERY_PATH || '/payment/v1/merchant/queryOrder',
  },
  cbebirr: {
    initiateUrl: process.env.CBEBIRR_INITIATE_URL || '',
    verifyUrl: process.env.CBEBIRR_VERIFY_URL || '',
    merchantId: process.env.CBEBIRR_MERCHANT_ID || '',
    apiKey: process.env.CBEBIRR_API_KEY || '',
    secret: process.env.CBEBIRR_SECRET || '',
    signatureHeader: (process.env.CBEBIRR_SIGNATURE_HEADER || 'x-signature').toLowerCase(),
    successValues: list(process.env.CBEBIRR_SUCCESS_VALUES, ['SUCCESS', 'COMPLETED', 'PAID']).map((s) => s.toUpperCase()),
    failedValues: list(process.env.CBEBIRR_FAILED_VALUES, ['FAILED', 'DECLINED', 'ERROR']).map((s) => s.toUpperCase()),
    cancelledValues: list(process.env.CBEBIRR_CANCELLED_VALUES, ['CANCELLED', 'CANCELED']).map((s) => s.toUpperCase()),
  },
  autoSeed: bool(process.env.AUTO_SEED, true),
  bootstrapAdmin: {
    name: (process.env.ADMIN_NAME || 'Fellowship Admin').trim(),
    email: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || '',
  },
  bool,
};

env.isProd = env.nodeEnv === 'production';
env.hasValidChapaKey = env.chapa.secretKey.startsWith('CHASECK') && !isPlaceholderKey(env.chapa.secretKey);
env.onlinePaymentEnabled = env.paymentMode === 'mock' || (['chapa', 'sandbox', 'production'].includes(env.paymentMode) && env.hasValidChapaKey);

function validateEnv() {
  const problems = [];
  if (!env.jwtSecret || env.jwtSecret.length < 32 || env.jwtSecret.startsWith('replace_with')) {
    problems.push('JWT_SECRET must be set to a random string of at least 32 characters.');
  }
  if (!['mock', 'manual', 'chapa', 'sandbox', 'production'].includes(env.paymentMode)) {
    problems.push('PAYMENT_MODE must be one of: mock, manual, chapa, sandbox, production.');
  }
  if (env.isProd && env.paymentMode === 'mock') {
    problems.push('PAYMENT_MODE=mock is not allowed when NODE_ENV=production.');
  }
  if (env.isProd && !env.apiPublicUrl.startsWith('https://')) {
    problems.push('API_PUBLIC_URL must be https:// in production.');
  }
  if (['chapa', 'sandbox', 'production'].includes(env.paymentMode) && !env.hasValidChapaKey) {
    console.warn('Warning: CHAPA_SECRET_KEY is missing or still a placeholder. Online Chapa checkout is disabled until a real key is set; manual bank transfer remains active.');
  }
  if (problems.length) {
    console.error('\nConfiguration errors:\n - ' + problems.join('\n - ') + '\n');
    process.exit(1);
  }
}

module.exports = { env, validateEnv };
