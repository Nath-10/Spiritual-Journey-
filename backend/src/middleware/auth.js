const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const { env } = require('../config/env');
const { AppError, asyncHandler } = require('../utils/http');

const requireAdmin = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError(401, 'Authentication required');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new AppError(401, 'Session expired or invalid. Please sign in again.');
  }
  const admin = await Admin.findById(payload.sub);
  if (!admin || !admin.active) throw new AppError(401, 'Account not available');
  req.admin = admin;
  next();
});

const signToken = (admin) =>
  jwt.sign({ sub: String(admin._id) }, env.jwtSecret, { algorithm: 'HS256', expiresIn: env.jwtExpiresIn });

module.exports = { requireAdmin, signToken };
