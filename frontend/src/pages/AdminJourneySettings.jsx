import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function AdminJourneySettings() {
  const { admin, logout } = useAuth();
  const [journey, setJourney] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get('/admin/journey');
      setJourney(r.data.journey);
      setForm(r.data.journey);
      setCreating(false);
    } catch (e) {
      if (e?.response?.status === 404) setCreating(true);
      else setMsg({ type: 'error', text: errorMessage(e) });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toLocalInput = (d) => {
    if (!d) return '';
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return '';
    const offset = dt.getTimezoneOffset() * 60000;
    return new Date(dt.getTime() - offset).toISOString().slice(0, 16);
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setTicket = (k) => (e) => setForm((f) => ({ ...f, ticket: { ...(f.ticket || {}), [k]: e.target.value } }));
  const setCheck = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }));

  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true); setMsg({ type: '', text: '' });
    try {
      if (creating) {
        await api.post('/admin/journey', form);
        setMsg({ type: 'ok', text: 'Journey created successfully.' });
      } else {
        await api.patch(`/admin/journey/${journey._id}`, form);
        setMsg({ type: 'ok', text: 'Journey updated.' });
      }
      await load();
    } catch (e) { setMsg({ type: 'error', text: errorMessage(e) }); }
    finally { setBusy(false); }
  };

  const toggleBooking = async () => {
    setBusy(true); setMsg({ type: '', text: '' });
    try {
      await api.patch(`/admin/journey/${journey._id}`, { bookingOpen: !journey.bookingOpen });
      await load();
      setMsg({ type: 'ok', text: `Booking ${journey.bookingOpen ? 'closed' : 'opened'}.` });
    } catch (e) { setMsg({ type: 'error', text: errorMessage(e) }); }
    finally { setBusy(false); }
  };

  return (
    <div className="admin">
      <header className="admin-bar">
        <Link to="/admin" className="link">← Dashboard</Link>
        <span className="grow" />
        <span className="muted">{admin?.name}</span>
        <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
      </header>

      <div className="admin-body">
        <h1 style={{ marginBottom: '1rem' }}>Journey settings</h1>
        {msg.text && <div className={`alert ${msg.type === 'error' ? 'alert-error' : 'alert-ok'}`} role="status">{msg.text}</div>}

        {journey && (
          <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <span>Booking is currently: <strong>{journey.bookingOpen ? '🟢 Open' : '🔴 Closed'}</strong></span>
            <button className={`btn btn-sm ${journey.bookingOpen ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={toggleBooking}>
              {journey.bookingOpen ? 'Close booking' : 'Open booking'}
            </button>
          </div>
        )}

        <form className="card form" onSubmit={save} style={{ maxWidth: 640 }}>
          <h2>{creating ? 'Create journey' : 'Edit journey'}</h2>

          <label className="field"><span>Title</span>
            <input value={form.title || ''} onChange={set('title')} required maxLength={120} placeholder="e.g. ቅድስተ ማርያም ምኵራብ — ጋራ ምናጌሻ" />
          </label>
          <label className="field"><span>Subtitle (optional)</span>
            <input value={form.subtitle || ''} onChange={set('subtitle')} maxLength={200} />
          </label>
          <label className="field"><span>Destination</span>
            <input value={form.destination || ''} onChange={set('destination')} maxLength={120} placeholder="e.g. ጋራ ምናጌሻ ሜድሃኔዓለም ቤ/ክርስቲያን" />
          </label>
          <div className="field-row">
            <label className="field"><span>Departure date</span>
              <input type="datetime-local" value={toLocalInput(form.departureDate)} onChange={set('departureDate')} required />
            </label>
            <label className="field"><span>Return date (optional)</span>
              <input type="datetime-local" value={toLocalInput(form.returnDate)} onChange={set('returnDate')} />
            </label>
          </div>
          <label className="field"><span>Meeting location</span>
            <input value={form.meetingLocation || ''} onChange={set('meetingLocation')} maxLength={200} placeholder="e.g. ቀቤ ቅዱስ ሚካኤል ደጃፍ" />
          </label>
          <label className="field"><span>Meeting time (optional)</span>
            <input value={form.meetingTime || ''} onChange={set('meetingTime')} maxLength={30} placeholder="e.g. 5:00 AM" />
          </label>
          <div className="field-row">
            <label className="field"><span>Price per seat (ETB)</span>
              <input type="number" min="0" value={form.pricePerSeat || ''} onChange={set('pricePerSeat')} required />
            </label>
            <label className="field"><span>Total seats</span>
              <input type="number" min="1" value={form.totalSeats || ''} onChange={set('totalSeats')} required />
            </label>
          </div>
          <label className="field"><span>Contact phone (optional)</span>
            <input value={form.contactPhone || ''} onChange={set('contactPhone')} maxLength={30} />
          </label>
          <label className="field"><span>Description (shown on home page)</span>
            <textarea rows="3" value={form.description || ''} onChange={set('description')} maxLength={2000} />
          </label>

          <details style={{ marginBottom: '1rem' }}>
            <summary>Printable ticket text (Amharic)</summary>
            <div style={{ marginTop: '0.8rem' }}>
              <div className="field-row">
                <label className="field"><span>Org line 1</span><input value={form.ticket?.orgLine1 || ''} onChange={setTicket('orgLine1')} /></label>
                <label className="field"><span>Org line 2</span><input value={form.ticket?.orgLine2 || ''} onChange={setTicket('orgLine2')} /></label>
              </div>
              <label className="field"><span>Ticket title (first line, yellow)</span><input value={form.ticket?.title || ''} onChange={setTicket('title')} /></label>
              <label className="field"><span>Ticket subtitle (second line, white - optional)</span><input value={form.ticket?.subtitle || ''} onChange={setTicket('subtitle')} /></label>
              <label className="field"><span>Departure place</span><input value={form.ticket?.departurePlace || ''} onChange={setTicket('departurePlace')} /></label>
              <div className="field-row">
                <label className="field"><span>Departure time</span><input value={form.ticket?.departureTime || ''} onChange={setTicket('departureTime')} /></label>
                <label className="field"><span>Return time</span><input value={form.ticket?.returnTime || ''} onChange={setTicket('returnTime')} /></label>
              </div>
              <div className="field-row">
                <label className="field"><span>Travel date</span><input value={form.ticket?.travelDate || ''} onChange={setTicket('travelDate')} /></label>
                <label className="field"><span>Price text</span><input value={form.ticket?.priceText || ''} onChange={setTicket('priceText')} /></label>
              </div>
              <label className="field"><span>Contact phones on ticket (one per line, max 3)</span>
                <textarea rows="3" value={form.ticket?.contactPhones || ''} onChange={setTicket('contactPhones')} maxLength={80} />
              </label>
            </div>
          </details>

          {!creating && (
            <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
              <input type="checkbox" checked={!!form.bookingOpen} onChange={setCheck('bookingOpen')} />
              <span>Booking open</span>
            </label>
          )}

          <div className="actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : (creating ? 'Create journey' : 'Save changes')}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
