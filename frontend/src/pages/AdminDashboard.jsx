import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { dateTime, methodLabel, money } from '../utils.js';

export default function AdminDashboard() {
  const { admin, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const [list, setList] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [q, setQ] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadStats = useCallback(() => api.get('/admin/stats').then((r) => setStats(r.data)).catch((e) => setError(errorMessage(e))), []);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/admin/bookings', { params: { q: q || undefined, paymentStatus: paymentStatus || undefined, page } });
      setList(r.data); setError('');
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [q, paymentStatus, page]);

  useEffect(() => { loadStats(); }, [loadStats]);
  useEffect(() => { const t = setTimeout(loadList, 250); return () => clearTimeout(t); }, [loadList]);

  const exportExcel = async () => {
    setExporting(true);
    try {
      const r = await api.get('/admin/bookings/export/excel', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([r.data]));
      const a = document.createElement('a');
      a.href = url; a.download = 'passenger-manifest.xlsx'; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(errorMessage(e)); } finally { setExporting(false); }
  };

  const cards = stats && [
    ['Total bookings', stats.totalBookings],
    ['Total passengers', stats.totalPassengers, 'confirmed'],
    ['Paid bookings', stats.paidBookings, 'ok'],
    ['Pending payments', stats.pendingPayments, 'warn'],
    ['Failed payments', stats.failedPayments, 'bad'],
    ['Revenue', money(stats.revenue, stats.currency), 'ok'],
  ];

  return (
    <div className="admin">
      <header className="admin-bar">
        <strong>Journey organiser</strong>
        <span className="grow" />
        <Link to="/admin/journey" className="btn btn-ghost btn-sm">Journey settings</Link>
        <span className="muted">{admin?.name}</span>
        <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
      </header>

      <div className="admin-body">
        {error && <div className="alert alert-error">{error}</div>}

        {stats && (
          <>
            <section className="stat-grid">
              {cards.map(([label, value, tone]) => (
                <div key={label} className={`stat ${tone || ''}`}><span>{label}</span><strong>{value}</strong></div>
              ))}
            </section>
            <p className="muted">
              Seats: {stats.seats?.booked}/{stats.seats?.total} taken, {stats.seats?.available} available.
              {stats.paymentsNeedingRefund > 0 && <strong className="warn-text"> {stats.paymentsNeedingRefund} payment(s) need a manual refund.</strong>}
            </p>
          </>
        )}

        <section className="card">
          <div className="toolbar">
            <input className="search" placeholder="Search by name, phone or reference" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            <select value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }} aria-label="Filter by payment status">
              <option value="">All payment statuses</option>
              <option value="successful">Paid</option>
              <option value="pending">Pending</option>
              <option value="manual_pending">Manual — awaiting verification</option>
              <option value="manual_rejected">Manual — rejected</option>
              <option value="initiated">Started</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button className="btn btn-gold btn-sm" onClick={exportExcel} disabled={exporting}>
              {exporting ? 'Exporting…' : '⬇ Export Excel'}
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead><tr><th>Reference</th><th>Passenger</th><th>Phone</th><th>Pax</th><th>Amount</th><th>Method</th><th>Payment</th><th>Booking</th><th>Created</th><th /></tr></thead>
              <tbody>
                {list.items.map((b) => (
                  <tr key={b._id} className={b.paymentStatus === 'manual_pending' ? 'row-warn' : ''}>
                    <td><code>{b.reference}</code></td>
                    <td>{b.fullName}</td>
                    <td>{b.phone}</td>
                    <td>{b.passengers}</td>
                    <td>{money(b.totalAmount, b.currency)}</td>
                    <td>{methodLabel(b.paymentMethod)}</td>
                    <td><StatusBadge status={b.paymentStatus} /></td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>{dateTime(b.createdAt)}</td>
                    <td><Link to={`/admin/bookings/${b._id}`} className="link">View</Link></td>
                  </tr>
                ))}
                {!loading && list.items.length === 0 && <tr><td colSpan="10" className="empty">No bookings match these filters.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {list.page} of {list.pages} ({list.total} bookings)</span>
            <button className="btn btn-ghost btn-sm" disabled={page >= list.pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </section>
      </div>
    </div>
  );
}
