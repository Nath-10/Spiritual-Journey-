import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Home from './pages/Home.jsx';
import Book from './pages/Book.jsx';
import BookingStatus from './pages/BookingStatus.jsx';
import BookingLookup from './pages/BookingLookup.jsx';
import NotFound from './pages/NotFound.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import AdminBookingDetail from './pages/AdminBookingDetail.jsx';
import AdminJourneySettings from './pages/AdminJourneySettings.jsx';

export default function App() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');
  return (
    <>
      {!isAdmin && <Navbar />}
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/book" element={<Book />} />
          <Route path="/booking-lookup" element={<BookingLookup />} />
          <Route path="/booking/:reference" element={<BookingStatus />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/journey" element={<ProtectedRoute><AdminJourneySettings /></ProtectedRoute>} />
          <Route path="/admin/bookings/:id" element={<ProtectedRoute><AdminBookingDetail /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!isAdmin && <Footer />}
    </>
  );
}
