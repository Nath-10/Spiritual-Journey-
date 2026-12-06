import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="nav">
      <div className="container nav-inner">
        <Link to="/" className="brand" onClick={close}>
          <span className="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
              <line x1="12" y1="2.5" x2="12" y2="21.5" />
              <line x1="9" y1="5.5" x2="15" y2="5.5" />
              <line x1="5.5" y1="10" x2="18.5" y2="10" />
              <line x1="8.5" y1="15.5" x2="15.5" y2="18" />
            </svg>
          </span>
          <span>Spiritual Journey</span>
        </Link>
        <button className="nav-toggle" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
          <span /><span /><span />
        </button>
        <nav className={`nav-links ${open ? 'open' : ''}`}>
          <NavLink to="/" end onClick={close}>Journey</NavLink>
          <a href="/#details" onClick={close}>Travel details</a>
          <NavLink to="/booking-lookup" onClick={close}>Find my booking</NavLink>
          <Link to="/book" className="btn btn-gold btn-sm" onClick={close}>Book a seat</Link>
        </nav>
      </div>
    </header>
  );
}
