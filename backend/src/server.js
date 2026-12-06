const { env, validateEnv } = require('./config/env');
validateEnv();
const connectDB = require('./config/db');
const app = require('./app');
const { startSweeper } = require('./services/paymentService');
const { ensureInitialData } = require('./services/bootstrapService');

(async () => {
  await connectDB();
  await ensureInitialData();
  startSweeper();
  app.listen(env.port, () => {
    console.log(`API listening on :${env.port}  (mode: ${env.nodeEnv}, payments: ${env.paymentMode}, online: ${env.onlinePaymentEnabled})`);
  });
})();

process.on('unhandledRejection', (e) => console.error('Unhandled rejection:', e));
