import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client.js';
import { dateLong, money } from '../utils.js';

export default function Home() {
  const [j, setJ] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/journey').then((r) => setJ(r.data)).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <div className="center-msg">{error}</div>;
  if (!j) return <div className="center-msg">Loading journey…</div>;

  const soldOut = j.seatsAvailable === 0;
  const pct = Math.round(((j.totalSeats - j.seatsAvailable) / j.totalSeats) * 100);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="hero-kicker">{j.destination}</p>
            <h1>{j.title}</h1>
            <p className="lead">{j.subtitle}</p>
            <div className="hero-actions">
              {j.bookingOpen && !soldOut ? (
                <Link to="/book" className="btn btn-gold btn-lg">Reserve your seat</Link>
              ) : (
                <span className="btn btn-disabled btn-lg">{soldOut ? 'All seats taken' : 'Booking closed'}</span>
              )}
              <a href="#details" className="btn btn-ghost btn-lg">See travel details</a>
            </div>
          </div>

          <aside className="pass" aria-label="Journey summary">
            <div className="pass-top">
              <span>Departure</span>
              <strong>{dateLong(j.departureDate)}</strong>
            </div>
            <dl className="pass-body">
              <div><dt>Meet at</dt><dd>{j.meetingLocation}</dd></div>
              <div><dt>Time</dt><dd>{j.meetingTime || 'To be announced'}</dd></div>
              <div><dt>Price per seat</dt><dd className="price">{money(j.pricePerSeat, j.currency)}</dd></div>
            </dl>
            <div className="pass-seats">
              <div className="meter" role="img" aria-label={`${pct}% of seats booked`}><span style={{ width: `${pct}%` }} /></div>
              <p><strong>{j.seatsAvailable}</strong> of {j.totalSeats} seats available</p>
            </div>
          </aside>
        </div>
      </section>

      <section className="section container narrow">
        <h2>About this journey</h2>
        <p>{j.description}</p>
      </section>

      <section className="section alt" id="details">
        <div className="container two-col">
          <div>
            <h2>Destination</h2>
            <p>{j.destinationDetails}</p>
            <h3>What is included</h3>
            <ul className="ticks">{j.includes?.map((i) => <li key={i}>{i}</li>)}</ul>
          </div>
          <div>
            <h2>Itinerary</h2>
            <ol className="timeline">
              {j.itinerary?.map((d) => (
                <li key={d.day}>
                  <span className="tl-day">{d.day}</span>
                  <div><strong>{d.title}</strong><p>{d.details}</p></div>
                </li>
              ))}
            </ol>
            {j.returnDate && <p className="muted">Return: {dateLong(j.returnDate)}</p>}
          </div>
        </div>
      </section>

      <section className="section container narrow">
        <h2>Before you travel</h2>
        <ul className="ticks">{j.notes?.map((n) => <li key={n}>{n}</li>)}</ul>
        {j.contactPhone && <p>Questions? Call the organisers on <a href={`tel:${j.contactPhone}`}>{j.contactPhone}</a>.</p>}
        {j.bookingOpen && !soldOut && <p><Link to="/book" className="btn btn-primary">Book now</Link></p>}
      </section>
    </>
  );
}
