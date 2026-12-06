import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errorMessage } from '../api/client.js';
import Ticket from '../components/Ticket.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { dateLong, dateTime, methodLabel, money } from '../utils.js';

const HEADLINES = {
  confirmed: ['Your seat is confirmed ✓', 'Payment was verified. Keep this reference for check-in.'],
  pending: ['Waiting for payment confirmation', 'This page updates automatically once your payment is verified. You do not need to pay again.'],
  failed: ['Payment did not go through', 'No seat was reserved. You can start a new booking.'],
  cancelled: ['Booking cancelled', 'This booking was cancelled and its seats were released.'],
  expired: ['Booking expired', 'The payment window closed. If money left your account, contact the organisers with your reference.'],
};

function ReceiptForm({ reference, onSubmitted }) {
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!receiptRef.trim()) { setErr('Please enter your bank transaction reference number.'); return; }
    setBusy(true); setErr('');
    try {
      await api.post(`/bookings/${encodeURIComponent(reference)}/receipt`, { receiptRef, receiptNote });
      setMsg('Receipt submitted! An admin will verify and confirm your booking shortly.');
      onSubmitted();
    } catch (ex) {
      setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ marginTop: '1.5rem' }}>
      <h2>Submit payment receipt</h2>
      <p className="muted">After completing your bank transfer, enter the transaction reference number here so an admin can verify your payment.</p>
      {msg && <div className="alert alert-ok" role="status">{msg}</div>}
      {err && <div className="alert alert-error" role="alert">{err}</div>}
      <form onSubmit={submit}>
        <label className="field">
          <span>Bank transaction reference number</span>
          <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} maxLength={100} placeholder="e.g. FT26330XXXXX" required />
        </label>
        <label className="field">
          <span>Note (optional)</span>
          <input value={receiptNote} onChange={(e) => setReceiptNote(e.target.value)} maxLength={300} placeholder="Any additional info for the admin" />
        </label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit receipt'}</button>
      </form>
    </div>
  );
}

export default function BookingStatus() {
  const { reference } = useParams();
  const [b, setB] = useState(null);
  const [error, setError] = useState('');
  const [receiptSubmitted, setReceiptSubmitted] = useState(false);
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/bookings/${encodeURIComponent(reference)}/status`);
      setB(r.data);
      setError('');
      return r.data;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    }
  }, [reference]);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      const data = await load();
      if (stopped) return;
      // Keep polling if pending AND not a manual payment waiting for admin
      const keepPolling = data && data.status === 'pending' && data.paymentMethod !== 'manual';
      if (keepPolling) timer.current = setTimeout(tick, 4000);
    };
    tick();
    return () => { stopped = true; clearTimeout(timer.current); };
  }, [load]);

  if (!b) return <div className="center-msg">{error || 'Loading your booking…'}</div>;

  const [title, text] = HEADLINES[b.status] || ['Booking', ''];
  const isManualPending = b.paymentMethod === 'manual' && b.status === 'pending';
  const showReceiptForm = isManualPending && !receiptSubmitted && !b.receiptRef;

  return (
    <div className="container section">
      {b.status === 'confirmed' && b.ticketNumbers?.length > 0 && (
        <section className="ticket-print-area" aria-label="Your tickets">
          <p className="muted no-print">Print this page. Each seat has its own numbered ticket.</p>
          {b.ticketNumbers.slice(0, b.passengers).map((n) => <Ticket key={n} booking={b} number={n} />)}
        </section>
      )}

      <div className={`card status status-${b.status} narrow-card`}>
        <StatusBadge status={b.status} />
        <h1>{title}</h1>
        <p>{text}</p>

        {/* Manual payment pending — show payment instructions */}
        {isManualPending && b.bankDetails && (
          <div className="alert alert-info">
            <strong>Transfer {money(b.bankDetails.amount, b.bankDetails.currency)} to:</strong>
            <dl className="details" style={{ marginTop: '0.5rem' }}>
              <div><dt>Bank</dt><dd>{b.bankDetails.bankName}</dd></div>
              <div><dt>Account</dt><dd><strong>{b.bankDetails.accountNumber}</strong></dd></div>
              <div><dt>Holder</dt><dd>{b.bankDetails.accountHolder}</dd></div>
              {b.bankDetails.telebirr && <div><dt>Telebirr</dt><dd><strong>{b.bankDetails.telebirr}</strong></dd></div>}
              <div><dt>Reference note</dt><dd>Include <strong>{b.reference}</strong> in the transfer remark</dd></div>
            </dl>
          </div>
        )}

        {/* Receipt already submitted */}
        {isManualPending && b.receiptRef && (
          <div className="alert alert-ok">
            Receipt submitted (ref: <strong>{b.receiptRef}</strong>). Waiting for admin approval.
          </div>
        )}

        <div className="ref-box">
          <span>Booking reference</span>
          <strong>{b.reference}</strong>
        </div>

        <dl className="details">
          <div><dt>Name</dt><dd>{b.fullName}</dd></div>
          <div><dt>Phone</dt><dd>{b.phone}</dd></div>
          <div><dt>Passengers</dt><dd>{b.passengers}</dd></div>
          <div><dt>Amount</dt><dd>{money(b.totalAmount, b.currency)}</dd></div>
          <div><dt>Paid with</dt><dd>{methodLabel(b.paymentMethod)}</dd></div>
          <div><dt>Payment</dt><dd><StatusBadge status={b.paymentStatus} /></dd></div>
          {b.journey && (
            <>
              <div><dt>Departure</dt><dd>{dateLong(b.journey.departureDate)}</dd></div>
              <div><dt>Meeting point</dt><dd>{b.journey.meetingLocation}{b.journey.meetingTime ? `, ${b.journey.meetingTime}` : ''}</dd></div>
            </>
          )}
        </dl>

        {/* QR code on confirmed ticket */}
        {b.status === 'confirmed' && b.qrCode && (
          <div style={{ textAlign: 'center', margin: '1rem 0' }}>
            <img src={b.qrCode} alt={`QR code for ${b.reference}`} style={{ width: 140, height: 140 }} />
            <p className="muted" style={{ fontSize: '0.8rem' }}>Scan for quick check-in</p>
          </div>
        )}

        {b.status === 'pending' && b.paymentMethod !== 'manual' && (
          <div className="alert alert-info">
            Seat held until {dateTime(b.holdExpiresAt)}.
            {b.paymentUrl && <> Not finished paying? <a href={b.paymentUrl}>Return to payment</a>.</>}
          </div>
        )}

        <div className="actions">
          {b.status === 'confirmed' && <button className="btn btn-gold" onClick={() => window.print()}>Print ticket{b.passengers > 1 ? 's' : ''}</button>}
          {['failed', 'cancelled', 'expired'].includes(b.status) && <Link to="/book" className="btn btn-primary">Make a new booking</Link>}
          <Link to="/" className="btn btn-ghost">Back to journey</Link>
        </div>
        {error && <p className="err">{error}</p>}
      </div>

      {/* Receipt submission form for manual payments */}
      {showReceiptForm && (
        <ReceiptForm reference={b.reference} onSubmitted={() => { setReceiptSubmitted(true); load(); }} />
      )}
    </div>
  );
}
