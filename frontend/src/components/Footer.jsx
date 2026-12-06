import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <p>Payments are secured by Chapa (Telebirr, CBE Birr, Cards) or direct bank transfer.</p>
        <p><Link to="/admin/login">Organiser sign in</Link></p>
      </div>
    </footer>
  );
}
