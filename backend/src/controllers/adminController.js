const Admin = require('../models/Admin');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Journey = require('../models/Journey');
const { asyncHandler, AppError } = require('../utils/http');
const { signToken } = require('../middleware/auth');
const { validateLoginInput, normalizeEthiopianPhone } = require('../middleware/validate');
const { releaseBooking, changePassengerCount } = require('../services/seatService');
const { verifyPayment, logEvent } = require('../services/paymentService');
const { ensureTickets } = require('../services/ticketService');

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = validateLoginInput(req.body);
  const admin = await Admin.findOne({ email }).select('+passwordHash');
  const generic = new AppError(401, 'Incorrect email or password.');
  if (!admin || !admin.active) throw generic;
  if (admin.lockUntil && admin.lockUntil > new Date()) throw new AppError(423, 'Account temporarily locked. Try again later.');
  const ok = await admin.checkPassword(password);
  if (!ok) {
    admin.failedLogins += 1;
    if (admin.failedLogins >= MAX_FAILS) { admin.lockUntil = new Date(Date.now() + LOCK_MS); admin.failedLogins = 0; }
    await admin.save();
    throw generic;
  }
  admin.failedLogins = 0; admin.lockUntil = undefined; admin.lastLoginAt = new Date();
  await admin.save();
  res.json({ token: signToken(admin), admin: { id: admin._id, name: admin.name, email: admin.email } });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ admin: { id: req.admin._id, name: req.admin.name, email: req.admin.email } });
});

// Logout: tokens are stateless; the client discards its token. Endpoint exists for auditing / symmetry.
exports.logout = asyncHandler(async (req, res) => res.json({ message: 'Signed out' }));

exports.stats = asyncHandler(async (req, res) => {
  const journey = await Journey.findOne({ slug: 'main' });
  const [byStatus, byPay, refunds] = await Promise.all([
    Booking.aggregate([{ $group: { _id: '$status', bookings: { $sum: 1 }, passengers: { $sum: '$passengers' }, amount: { $sum: '$totalAmount' } } }]),
    Payment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Payment.countDocuments({ requiresRefund: true }),
  ]);
  const b = (s) => byStatus.find((x) => x._id === s) || { bookings: 0, passengers: 0, amount: 0 };
  const p = (s) => byPay.find((x) => x._id === s)?.count || 0;
  res.json({
    totalBookings: byStatus.reduce((a, x) => a + x.bookings, 0),
    totalPassengers: b('confirmed').passengers,
    paidBookings: b('confirmed').bookings,
    pendingPayments: b('pending').bookings,
    failedPayments: p('failed'),
    cancelledBookings: b('cancelled').bookings,
    expiredBookings: b('expired').bookings,
    revenue: b('confirmed').amount,
    paymentsNeedingRefund: refunds,
    seats: journey ? { total: journey.totalSeats, booked: journey.seatsBooked, available: journey.seatsAvailable } : null,
    currency: journey?.currency || 'ETB',
  });
});

exports.listBookings = asyncHandler(async (req, res) => {
  const { q, paymentStatus, status } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const filter = {};
  if (typeof paymentStatus === 'string' && ['initiated', 'pending', 'successful', 'failed', 'cancelled', 'manual_pending', 'manual_rejected'].includes(paymentStatus)) filter.paymentStatus = paymentStatus;
  if (typeof status === 'string' && ['pending', 'confirmed', 'failed', 'cancelled', 'expired'].includes(status)) filter.status = status;
  if (typeof q === 'string' && q.trim()) {
    const term = q.trim().slice(0, 60);
    const ors = [{ fullName: { $regex: escapeRegex(term), $options: 'i' } }, { reference: { $regex: escapeRegex(term.toUpperCase()) } }];
    const digits = term.replace(/\D/g, '');
    if (digits.length >= 3) ors.push({ phone: { $regex: escapeRegex(digits.replace(/^0|^251/, '')) } });
    filter.$or = ors;
  }
  const [items, total] = await Promise.all([
    Booking.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Booking.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

exports.getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('journey', 'title departureDate pricePerSeat ticket');
  if (!booking) throw new AppError(404, 'Booking not found');
  const payments = await Payment.find({ booking: booking._id }).sort({ createdAt: -1 });
  res.json({ booking, payments });
});

exports.updateBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'Booking not found');
  const { fullName, phone, adminNotes, passengers, department, batch } = req.body;
  if (department !== undefined) booking.department = String(department).trim().slice(0, 80);
  if (batch !== undefined) booking.batch = String(batch).trim().slice(0, 40);
  if (fullName !== undefined) {
    if (typeof fullName !== 'string' || fullName.trim().length < 2) throw new AppError(400, 'Enter a valid name.');
    booking.fullName = fullName.trim();
  }
  if (phone !== undefined) {
    const n = normalizeEthiopianPhone(phone);
    if (!n) throw new AppError(400, 'Enter a valid Ethiopian mobile number.');
    booking.phone = n;
  }
  if (adminNotes !== undefined) booking.adminNotes = String(adminNotes).slice(0, 1000);
  let priceNote;
  if (passengers !== undefined && Number(passengers) !== booking.passengers) {
    const n = Number(passengers);
    if (!Number.isInteger(n) || n < 1 || n > 50) throw new AppError(400, 'Invalid passenger count.');
    const paid = await Payment.findOne({ booking: booking._id, status: 'successful' });
    await booking.save();
    await changePassengerCount(booking, n);
    await ensureTickets(booking._id);
    if (paid && paid.amount !== booking.totalAmount) {
      priceNote = `Passenger count changed. Paid ${paid.amount}, new total ${booking.totalAmount}. Settle the difference or refund outside this system.`;
      await Payment.updateOne({ _id: paid._id }, { $push: { events: { type: 'admin', note: priceNote } } });
    }
  } else {
    await booking.save();
  }
  res.json({ booking: await Booking.findById(booking._id), note: priceNote });
});

exports.cancelBooking = asyncHandler(async (req, res) => {
  const reason = String(req.body.reason || 'Cancelled by administrator').slice(0, 300);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'Booking not found');
  if (booking.status === 'cancelled') throw new AppError(409, 'Booking is already cancelled.');
  const released = await releaseBooking(booking._id, 'cancelled', { cancelledAt: new Date(), cancelReason: reason }, ['pending', 'confirmed', 'failed', 'expired']);
  if (!released) {
    // seats were already released (failed/expired). Just mark cancelled.
    await Booking.updateOne({ _id: booking._id }, { $set: { status: 'cancelled', cancelledAt: new Date(), cancelReason: reason } });
  }
  const paid = await Payment.findOne({ booking: booking._id, status: 'successful' });
  if (paid) {
    await Payment.updateOne({ _id: paid._id }, { $set: { requiresRefund: true } });
    await logEvent(paid._id, 'admin', `Booking cancelled by ${req.admin.email}. Refund must be issued through the provider.`);
  }
  res.json({ booking: await Booking.findById(booking._id), refundRequired: !!paid });
});

exports.getPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).populate('booking', 'reference fullName phone status');
  if (!payment) throw new AppError(404, 'Payment not found');
  res.json({ payment });
});

// Manual re-check against the provider (e.g. callback never arrived)
exports.reverifyPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new AppError(404, 'Payment not found');
  try {
    const updated = await verifyPayment(payment, 'admin-verify');
    res.json({ payment: updated });
  } catch (e) {
    throw new AppError(502, `Provider check failed: ${e.message}`);
  }
});

// ---- Manual receipt approval ----
exports.confirmReceipt = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('journey');
  if (!booking) throw new AppError(404, 'Booking not found');
  if (booking.paymentMethod !== 'manual') throw new AppError(400, 'Not a manual payment booking');
  if (booking.status === 'confirmed') throw new AppError(409, 'Already confirmed');

  // Apply confirmed result via applyVerifiedResult
  const { applyVerifiedResult } = require('../services/paymentService');
  const payment = booking.latestPayment ? await Payment.findById(booking.latestPayment) : null;
  if (!payment) throw new AppError(400, 'No payment record found');

  await applyVerifiedResult(payment._id, { status: 'successful', amount: payment.amount }, 'admin-manual-confirm');
  await logEvent(payment._id, 'admin', `Receipt manually confirmed by ${req.admin.email}. Receipt ref: ${booking.receiptRef}`);
  res.json({ booking: await Booking.findById(booking._id) });
});

exports.rejectReceipt = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError(404, 'Booking not found');
  if (booking.paymentMethod !== 'manual') throw new AppError(400, 'Not a manual payment booking');

  const reason = String(req.body.reason || 'Receipt not verified').slice(0, 300);
  await Booking.updateOne({ _id: booking._id }, { $set: { paymentStatus: 'manual_rejected' } });
  const payment = booking.latestPayment ? await Payment.findById(booking.latestPayment) : null;
  if (payment) {
    await Payment.updateOne({ _id: payment._id }, { $set: { status: 'failed', failureReason: reason } });
    await logEvent(payment._id, 'admin', `Receipt rejected by ${req.admin.email}: ${reason}`);
  }
  res.json({ booking: await Booking.findById(booking._id) });
});

// ---- Excel manifest export ----
exports.exportExcel = asyncHandler(async (req, res) => {
  let ExcelJS;
  try { ExcelJS = require('exceljs'); } catch {
    throw new AppError(503, 'ExcelJS not installed. Run: npm install exceljs in backend/');
  }
  const bookings = await Booking.find({ status: 'confirmed' })
    .populate('journey', 'title')
    .sort({ confirmedAt: 1 })
    .lean();

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ቅድስተ ማርያም ግቢ ጉባኤ Booking System';
  const sheet = workbook.addWorksheet('Passengers');
  sheet.columns = [
    { header: '#', key: 'seq', width: 5 },
    { header: 'Reference', key: 'reference', width: 14 },
    { header: 'Full Name', key: 'fullName', width: 24 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Department', key: 'department', width: 20 },
    { header: 'Batch', key: 'batch', width: 10 },
    { header: 'Passengers', key: 'passengers', width: 11 },
    { header: 'Ticket Numbers', key: 'tickets', width: 18 },
    { header: 'Amount (ETB)', key: 'amount', width: 13 },
    { header: 'Payment Method', key: 'paymentMethod', width: 15 },
    { header: 'Confirmed At', key: 'confirmedAt', width: 20 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } };
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

  bookings.forEach((b, i) => {
    sheet.addRow({
      seq: i + 1,
      reference: b.reference,
      fullName: b.fullName,
      phone: b.phone,
      department: b.department || '',
      batch: b.batch || '',
      passengers: b.passengers,
      tickets: (b.ticketNumbers || []).join(', '),
      amount: b.totalAmount,
      paymentMethod: b.paymentMethod,
      confirmedAt: b.confirmedAt ? new Date(b.confirmedAt).toLocaleString('en-ET') : '',
    });
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="passenger-manifest.xlsx"');
  await workbook.xlsx.write(res);
  res.end();
});

// ---- Journey management ----
exports.getAdminJourney = asyncHandler(async (req, res) => {
  const journey = await Journey.findOne({ slug: 'main' });
  if (!journey) throw new AppError(404, 'No journey configured');
  res.json({ journey });
});

exports.createJourney = asyncHandler(async (req, res) => {
  const existing = await Journey.findOne({ slug: 'main' });
  if (existing) throw new AppError(409, 'A journey already exists. Use PATCH to update it.');
  const allowed = ['title', 'subtitle', 'description', 'departureDate', 'returnDate',
    'meetingLocation', 'meetingTime', 'destination', 'pricePerSeat', 'totalSeats',
    'bookingOpen', 'contactPhone', 'itinerary', 'ticket', 'currency'];
  const payload = { slug: 'main', seatsBooked: 0 };
  for (const key of allowed) {
    if (req.body[key] !== undefined && req.body[key] !== '') payload[key] = req.body[key];
  }
  const journey = await Journey.create(payload);
  res.status(201).json({ journey });
});

exports.updateJourney = asyncHandler(async (req, res) => {
  const journey = await Journey.findById(req.params.id);
  if (!journey) throw new AppError(404, 'Journey not found');

  const allowed = ['title', 'subtitle', 'description', 'departureDate', 'returnDate',
    'meetingLocation', 'meetingTime', 'destination', 'pricePerSeat', 'totalSeats',
    'bookingOpen', 'contactPhone', 'itinerary', 'ticket', 'currency'];

  if (req.body.totalSeats !== undefined) {
    const seats = Number(req.body.totalSeats);
    if (!Number.isInteger(seats) || seats < journey.seatsBooked) {
      throw new AppError(400, `Total seats cannot be less than currently booked seats (${journey.seatsBooked}).`);
    }
  }

  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      journey[key] = (key === 'returnDate' && req.body[key] === '') ? undefined : req.body[key];
    }
  }
  await journey.save();
  res.json({ journey });
});
