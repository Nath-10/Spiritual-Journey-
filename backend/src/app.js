const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { env } = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');
const { globalLimiter } = require('./middleware/rateLimit');

const app = express();
app.disable('x-powered-by');
if (env.isProd) app.set('trust proxy', 1); // behind a reverse proxy / load balancer

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", ...env.corsOrigins],
        formAction: ["'self'", 'https://checkout.chapa.co', 'https://api.chapa.co'],
      },
    },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server / curl (no Origin header) and configured frontend origins
      if (!origin || env.corsOrigins.includes(origin.replace(/\/$/, ''))) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  })
);

app.use(globalLimiter);
// Keep the raw body: Chapa / CBE Birr webhook signatures are verified over the exact bytes received.
app.use(express.json({ limit: '50kb', verify: (req, res, buf) => { req.rawBody = buf; } }));

app.get('/api/health', (req, res) => res.json({ ok: true, mode: env.paymentMode, onlinePaymentEnabled: env.onlinePaymentEnabled }));
app.use('/api', routes);

// Serve built React frontend in production (or whenever frontend/dist exists) for single-service deployment
const distDir = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: env.isProd ? '1d' : 0 }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
