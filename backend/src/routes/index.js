
const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const rl = require('../middleware/rateLimit');
const journey = require('../controllers/journeyController');
const booking = require('../controllers/bookingController');
const payment = require('../controllers/paymentController');
const admin = require('../controllers/adminController');

const router = express.Router();

// ---- Public ----
router.get('/journey', journey.getJourney);
router.post('/bookings', rl.bookingLimiter, booking.createBooking);
router.get('/bookings/:reference/status', rl.statusLimiter, booking.getBookingStatus);
router.post('/bookings/:reference/receipt', rl.bookingLimiter, booking.submitReceipt);

// ---- Payment provider callbacks ----
router.post('/payments/telebirr/notify', rl.callbackLimiter, payment.telebirrNotify);
router.post('/payments/cbebirr/callback', rl.callbackLimiter, payment.cbebirrCallback);

// Chapa redirects the customer here after checkout (GET).
router.get('/payments/chapa/callback', rl.callbackLimiter, payment.chapaCallback);

// Chapa sends server-to-server notifications here (POST).
router.post('/payments/chapa/webhook', rl.callbackLimiter, payment.chapaWebhook);

// ---- Local payment simulator (404 unless PAYMENT_MODE=mock and not production) ----
router.get('/payments/mock/:txRef', payment.guardMock, payment.mockPage);
router.post('/payments/mock/:txRef/complete', payment.guardMock, express.urlencoded({ extended: false }), payment.mockComplete);

// ---- Admin ----
router.post('/admin/login', rl.loginLimiter, admin.login);
router.use('/admin', requireAdmin);
router.post('/admin/logout', admin.logout);
router.get('/admin/me', admin.me);
router.get('/admin/stats', admin.stats);
router.get('/admin/bookings', admin.listBookings);
router.get('/admin/bookings/export/excel', admin.exportExcel);
router.get('/admin/bookings/:id', admin.getBooking);
router.patch('/admin/bookings/:id', admin.updateBooking);
router.post('/admin/bookings/:id/cancel', admin.cancelBooking);
router.post('/admin/bookings/:id/confirm-receipt', admin.confirmReceipt);
router.post('/admin/bookings/:id/reject-receipt', admin.rejectReceipt);
router.get('/admin/payments/:id', admin.getPayment);
router.post('/admin/payments/:id/verify', admin.reverifyPayment);

// Journey management
router.get('/admin/journey', admin.getAdminJourney);
router.patch('/admin/journey/:id', admin.updateJourney);
router.post('/admin/journey', admin.createJourney);

module.exports = router;
