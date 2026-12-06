import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errorMessage } from '../api/client.js';
import Ticket from '../components/Ticket.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { dateTime, methodLabel, money } from '../utils.js';

export default function AdminBookingDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ fullName: '', phone: '', department: '', batch: '', passengers: 1, adminNotes: '' });
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/admin/bookings/${id}`);
      setData(r.data);
      const b = r.data.booking;
      setForm({ fullName: b.fullName, phone: b.phone, department: b.department || '', batch: b.batch || '', passengers: b.passengers, adminNotes: b.adminNotes || '' });
    } catch (e) { setMsg({ type: 'error', text: errorMessage(e) }); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className="center-msg">{msg.text || 'Loading…'}</div>;
  const { booking: b, payments } = data;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const run = async (fn, okText) => {
    setBusy(true); setMsg({ type: '', text: '' });
    try { const note = await fn(); await load(); setMsg({ type: 'ok', text: note || okText }); }
    catch (e) { setMsg({ type: 'error', text: errorMessage(e) }); }
    finally { setBusy(false); }
  };

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = { fullName: form.fullName, phone: form.phone, department: form.department, batch: form.batch, adminNotes: form.adminNotes };
      if (b.status === 'confirmed') body.passengers = Number(form.passengers);
      const r = await api.patch(`/admin/bookings/${id}`, body);
      return r.data.note;
    }, 'Booking updated.');
  };

  const cancel = () => {
    const reason = window.prompt('Reason for cancelling this booking? Seats will be released.');
    if (reason === null) return;
    run(async () => {
      const r = await api.post(`/admin/bookings/${id}/cancel`, { reason });
      return r.data.refundRequired ? 'Booking cancelled and seats released. This booking was paid: issue a refund through the payment provider.' : 'Booking cancelled and seats released.';
    });
  };

  const confirmReceipt = () => {
    if (!window.confirm(`Confirm manual receipt for ${b.reference}? This will mark the booking as confirmed and assign ticket numbers.`)) return;
    run(async () => { await api.post(`/admin/bookings/${id}/confirm-receipt`); return 'Receipt confirmed. Booking is now confirmed.'; });
  };

  const rejectReceipt = () => {
    const reason = window.prompt('Reason for rejecting this receipt?');
    if (reason === null) return;
    run(async () => { await api.post(`/admin/bookings/${id}/reject-receipt`, { reason }); return 'Receipt rejected.'; });
  };

  const reverify = (pid) => run(async () => { await api.post(`/admin/payments/${pid}/verify`); return 'Payment re-checked with the provider.'; });

  const isManualPending = b.paymentMethod === 'manual' && b.paymentStatus === 'manual_pending';

  return (
    <div className="admin">
      <header className="admin-bar">
        <Link to="/admin" className="link">← All bookings</Link>
        <span className="grow" />
        <code>{b.reference}</code>
      </header>
      <div className="admin-body">
        {msg.text && <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-ok'}`} role="status">{msg.text}</div>}

        {/* Manual receipt awaiting verification banner */}
        {isManualPending && (
          <div className="alert alert-warn" style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <span>
              <strong>Manual receipt pending verification.</strong>
              {b.receiptRef && <> Receipt ref: <code>{b.receiptRef}</code>.</>}
              {b.receiptNote && <> Note: {b.receiptNote}.</>}
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={confirmReceipt}>✓ Confirm</button>
              <button className="btn btn-danger btn-sm" disabled={busy} onClick={rejectReceipt}>✗ Reject</button>
            </div>
          </div>
        )}

        <div className="two-col">
          <form className="card form" onSubmit={save}>
            <h2>Booking details</h2>
            <p><StatusBadge status={b.status} /> <StatusBadge status={b.paymentStatus} /></p>
            <label className="field"><span>Full name</span><input value={form.fullName} onChange={set('fullName')} /></label>
            <label className="field"><span>Phone</span><input value={form.phone} onChange={set('phone')} /></label>
            <label className="field"><span>Department</span><input value={form.department} onChange={set('department')} maxLength={80} /></label>
            <label className="field"><span>Batch</span><input value={form.batch} onChange={set('batch')} maxLength={40} /></label>
            <label className="field"><span>Passengers {b.status !== 'confirmed' && '(editable once confirmed)'}</span>
              <input type="number" min="1" value={form.passengers} onChange={set('passengers')} disabled={b.status !== 'confirmed'} />
            </label>
            <label className="field"><span>Admin notes</span><textarea rows="3" value={form.adminNotes} onChange={set('adminNotes')} maxLength={1000} /></label>
            <div className="actions">
              <button className="btn btn-primary" disabled={busy}>Save changes</button>
              {b.status !== 'cancelled' && <button type="button" className="btn btn-danger" disabled={busy} onClick={cancel}>Cancel booking</button>}
            </div>
            <dl className="details">
              <div><dt>Method</dt><dd>{methodLabel(b.paymentMethod)}</dd></div>
              <div><dt>Amount</dt><dd>{money(b.totalAmount, b.currency)}</dd></div>
              <div><dt>Created</dt><dd>{dateTime(b.createdAt)}</dd></div>
              {b.confirmedAt && <div><dt>Confirmed</dt><dd>{dateTime(b.confirmedAt)}</dd></div>}
              {b.cancelledAt && <div><dt>Cancelled</dt><dd>{dateTime(b.cancelledAt)}{b.cancelReason ? `: ${b.cancelReason}` : ''}</dd></div>}
              <div><dt>Seats held</dt><dd>{b.seatsHeld ? 'Yes' : 'No'}</dd></div>
              {b.receiptRef && <div><dt>Receipt ref</dt><dd><code>{b.receiptRef}</code></dd></div>}
              {b.receiptNote && <div><dt>Receipt note</dt><dd>{b.receiptNote}</dd></div>}
            </dl>
          </form>

          <div>
            <h2>Payment transactions</h2>
            {payments.length === 0 && <p className="muted">No payment records.</p>}
            {payments.map((p) => (
              <div className="card pay" key={p._id}>
                <div className="pay-head"><strong>{methodLabel(p.method)}</strong><StatusBadge status={p.status} /></div>
                {p.requiresRefund && <div className="alert alert-error">Refund required: money was received but the seats are not confirmed.</div>}
                <dl className="details">
                  <div><dt>Transaction ref</dt><dd><code>{p.transactionRef}</code></dd></div>
                  <div><dt>Provider ref</dt><dd><code>{p.providerRef || 'n/a'}</code></dd></div>
                  <div><dt>Provider</dt><dd>{p.provider}</dd></div>
                  <div><dt>Amount</dt><dd>{money(p.amount, p.currency)}</dd></div>
                  {p.paidAt && <div><dt>Paid at</dt><dd>{dateTime(p.paidAt)}</dd></div>}
                  {p.failureReason && <div><dt>Note</dt><dd>{p.failureReason}</dd></div>}
                  <div><dt>Callbacks</dt><dd>{p.callbackCount}</dd></div>
                </dl>
                {p.status !== 'successful' && p.provider !== 'manual' && (
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => reverify(p._id)}>Re-check with provider</button>
                )}
                <details>
                  <summary>Event log ({p.events?.length || 0})</summary>
                  <ul className="events">
                    {(p.events || []).map((ev, i) => <li key={i}><time>{dateTime(ev.at)}</time> <b>{ev.type}</b> {ev.note}</li>)}
                  </ul>
                </details>
              </div>
            ))}
          </div>
        </div>

        {b.status === 'confirmed' && b.ticketNumbers?.length > 0 && (
          <section className="ticket-print-area">
            <div className="actions no-print"><button className="btn btn-gold" onClick={() => window.print()}>Print ticket{b.passengers > 1 ? 's' : ''}</button></div>
            {b.ticketNumbers.slice(0, b.passengers).map((n) => <Ticket key={n} booking={{ ...b, journey: b.journey }} number={n} />)}
          </section>
        )}
      </div>
    </div>
  );
}
