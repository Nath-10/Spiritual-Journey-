const mongoose = require('mongoose');

// Atomic sequence generator (used for ticket serial numbers)
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
module.exports = mongoose.model('Counter', counterSchema);
