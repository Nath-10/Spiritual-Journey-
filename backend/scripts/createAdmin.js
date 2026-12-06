// Secure admin creation. The password is prompted with hidden input and never stored in shell history or files.
// Usage: npm run create-admin
require('dotenv').config();
const readline = require('readline');
const mongoose = require('mongoose');
const { env } = require('../src/config/env');
const Admin = require('../src/models/Admin');

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); else rl.output.write('*'.repeat(Math.max(0, s.length))); };
    }
    rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer); });
  });
}

(async () => {
  const name = (await ask('Admin name: ')).trim();
  const email = (await ask('Admin email: ')).trim().toLowerCase();
  const password = await ask('Password (min 12 chars, mixed case, number, symbol): ', { hidden: true });
  const confirm = await ask('Confirm password: ', { hidden: true });

  if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('Name and a valid email are required.');
  if (password !== confirm) throw new Error('Passwords do not match.');
  if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    throw new Error('Password must be at least 12 characters with upper and lower case letters, a number and a symbol.');
  }
  await mongoose.connect(env.mongoUri);
  if (await Admin.findOne({ email })) throw new Error('An admin with that email already exists.');
  await Admin.create({ name, email, passwordHash: await Admin.hashPassword(password) });
  console.log(`Admin ${email} created.`);
  await mongoose.disconnect();
})().catch(async (e) => { console.error('Error:', e.message); await mongoose.disconnect().catch(() => {}); process.exit(1); });
