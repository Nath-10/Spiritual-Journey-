import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../api/client.js';
import { dateLong, money } from '../utils.js';

const METHODS = [
  {
    id: 'chapa',
    name: 'Pay online',
    hint: 'Telebirr, CBE Birr, credit/debit card — choose on the next page (powered by Chapa)',
  },
  {
    id: 'manual',
    name: 'Bank transfer',
    hint: 'Transfer directly to our CBE or Telebirr account, then submit your receipt number',
  },
];

export default function Book() {
  const navigate = useNavigate();
  const [j, setJ] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({
    fullName: '', phone: '', email: '', department: '', batch: '', passengers: 1, paymentMethod: 'chapa',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);
  const [manualResult, setManualResult] = useState(null); // set after successful manual booking

  useEffect(() => {
    api.get('/journey').then((r) => {
      setJ(r.data);
      if (r.data.onlinePaymentEnabled === false) {
        setForm((f) => ({ ...f, paymentMethod: 'manual' }));
      }
    }).catch((e) => setLoadError(errorMessage(e)));
  }, []);

  const total = useMemo(() => (j ? j.pricePerSeat * Number(form.passengers || 0) : 0), [j, form.passengers]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (loadError) return <div className="center-msg">{loadError}</div>;
  if (!j) return <div className="center-msg">Loading…</div>;

  const maxPax = Math.min(j.maxPassengersPerBooking, j.seatsAvailable);
  if (!j.bookingOpen || maxPax < 1) {
    return (
      <div className="center-msg">
        <h2>{j.seatsAvailable === 0 ? 'All seats are taken' : 'Booking is closed'}</h2>
        <p>Please contact the organisers{j.contactPhone ? ` on ${j.contactPhone}` : ''}.</p>
        <Link to="/" className="btn btn-primary">Back to journey</Link>
      </div>
    );
  }

  const validate = () => {
    const e = {};
    if (form.fullName.trim().length < 2) e.fullName = 'Enter your full name.';
    if (!/^(?:\+?251|0)[79]\d{8}$/.test(form.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid mobile number, for example 0911234567.';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Enter a valid email address or leave it blank.';
    const n = Number(form.passengers);
    if (!Number.isInteger(n) || n < 1 || n > maxPax) e.passengers = `Choose between 1 and ${maxPax} passengers.`;
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setSubmitError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api.post('/bookings', { ...form, passengers: Number(form.passengers) });
      if (r.data.manual) {
        // Manual transfer — show bank details & stay on page
        setManualResult({ reference: r.data.reference, bankDetails: r.data.bankDetails });
      } else {
        // Redirect to Chapa hosted checkout
        window.location.assign(r.data.paymentUrl);
      }
    } catch (err) {
      setSubmitError(errorMessage(err));
      setBusy(false);
    }
  };

  // ── After manual booking: show bank details and reference ──────────────────
  if (manualResult) {
    const bd = manualResult.bankDetails;
    return (
      <div className="container section">
        <div className="card narrow-card">
          <h1>Transfer payment instructions</h1>
          <p>Your booking reference is <strong>{manualResult.reference}</strong>. Please transfer the amount below and then submit your bank transaction reference on this page.</p>

          <div className="ref-box">
            <span>Booking reference</span>
            <strong>{manualResult.reference}</strong>
          </div>

          <dl className="details">
            <div><dt>Amount to pay</dt><dd><strong>{money(bd.amount, bd.currency)}</strong></dd></div>
            <div><dt>Bank</dt><dd>{bd.bankName}</dd></div>
            <div><dt>Account number</dt><dd><strong>{bd.accountNumber}</strong></dd></div>
            <div><dt>Account holder</dt><dd>{bd.accountHolder}</dd></div>
            {bd.telebirr && <div><dt>Telebirr</dt><dd><strong>{bd.telebirr}</strong></dd></div>}
            <div><dt>Transfer note</dt><dd>Include your name and <strong>{manualResult.reference}</strong></dd></div>
          </dl>

          <p className="muted">After transferring, go to your booking status page and enter your bank transaction reference number so an admin can verify it.</p>

          <div className="actions">
            <button className="btn btn-primary" onClick={() => navigate(`/booking/${manualResult.reference}`)}>
              Go to my booking &amp; submit receipt
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Booking form ───────────────────────────────────────────────────────────
  return (
    <div className="container book-grid">
      <form className="card form" onSubmit={submit} noValidate>
        <h1>Book your seat</h1>
        <p className="muted">Your seat is held for {j.holdMinutes} minutes while you pay.</p>

        <label className="field">
          <span>Full name</span>
          <input value={form.fullName} onChange={set('fullName')} autoComplete="name" maxLength={120} aria-invalid={!!errors.fullName} />
          {errors.fullName && <em className="err">{errors.fullName}</em>}
        </label>

        <label className="field">
          <span>Phone number</span>
          <input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="09XXXXXXXX" aria-invalid={!!errors.phone} />
          {errors.phone && <em className="err">{errors.phone}</em>}
        </label>

        <label className="field">
          <span>Email (optional — for Chapa receipt)</span>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" aria-invalid={!!errors.email} />
          {errors.email && <em className="err">{errors.email}</em>}
        </label>

        <div className="field-row">
          <label className="field">
            <span>Department (optional)</span>
            <input value={form.department} onChange={set('department')} maxLength={80} />
          </label>
          <label className="field">
            <span>Batch (optional)</span>
            <input value={form.batch} onChange={set('batch')} maxLength={40} />
          </label>
        </div>

        <label className="field">
          <span>Number of passengers</span>
          <input type="number" min="1" max={maxPax} value={form.passengers} onChange={set('passengers')} aria-invalid={!!errors.passengers} />
          {errors.passengers && <em className="err">{errors.passengers}</em>}
        </label>

        <fieldset className="field">
          <legend>Payment method</legend>
          <div className="methods">
            {METHODS.filter((m) => j.onlinePaymentEnabled !== false || m.id === 'manual').map((m) => (
              <label key={m.id} className={`method ${form.paymentMethod === m.id ? 'selected' : ''}`}>
                <input type="radio" name="method" value={m.id} checked={form.paymentMethod === m.id} onChange={set('paymentMethod')} />
                <strong>{m.name}</strong>
                <small>{m.hint}</small>
              </label>
            ))}
          </div>
        </fieldset>

        {submitError && <div className="alert alert-error" role="alert">{submitError}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
          {busy
            ? (form.paymentMethod === 'manual' ? 'Creating booking…' : 'Starting payment…')
            : (form.paymentMethod === 'manual' ? `Book — ${money(total, j.currency)}` : `Pay online — ${money(total, j.currency)}`)}
        </button>
        {j.paymentMode === 'mock' && <p className="muted small">Test mode: payments are simulated and no money moves.</p>}
      </form>

      <aside className="card summary">
        <h2>{j.title}</h2>
        <dl>
          <div><dt>Destination</dt><dd>{j.destination}</dd></div>
          <div><dt>Departure</dt><dd>{dateLong(j.departureDate)}</dd></div>
          <div><dt>Meeting point</dt><dd>{j.meetingLocation}</dd></div>
          <div><dt>Seats left</dt><dd>{j.seatsAvailable}</dd></div>
          <div><dt>Price per seat</dt><dd>{money(j.pricePerSeat, j.currency)}</dd></div>
        </dl>
        <div className="total"><span>Total</span><strong>{money(total, j.currency)}</strong></div>
      </aside>
    </div>
  );
}
