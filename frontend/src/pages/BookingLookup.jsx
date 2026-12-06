import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function BookingLookup() {
  const [ref, setRef] = useState('');
  const navigate = useNavigate();
  const go = (e) => {
    e.preventDefault();
    const clean = ref.trim().toUpperCase();
    if (clean) navigate(`/booking/${encodeURIComponent(clean)}`);
  };
  return (
    <div className="container narrow section">
      <form className="card form" onSubmit={go}>
        <h1>Find my booking</h1>
        <p className="muted">Enter the reference you received after booking, for example SJ-AB12CD34.</p>
        <label className="field">
          <span>Booking reference</span>
          <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="SJ-XXXXXXXX" autoCapitalize="characters" />
        </label>
        <button className="btn btn-primary">Check status</button>
      </form>
    </div>
  );
}
