import React, { useState, useEffect, lazy, Suspense } from 'react';
import { HashRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ReservationModal from './components/ReservationModal';
import ScrollToTop from './components/ScrollToTop';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import { TripsProvider } from './context/TripsContext';
import { trackPageView } from './utils/analytics';

// Eager home page for fast first paint
import Home from './pages/Home';

// Lazy-loaded pages (code splitting for secondary routes, PDF renderer & Admin)
const Nosotros = lazy(() => import('./pages/Nosotros'));
const DestinosPage = lazy(() => import('./pages/DestinosPage'));
const PackageDetails = lazy(() => import('./pages/PackageDetails'));
const FAQ = lazy(() => import('./pages/FAQ'));
const Terms = lazy(() => import('./pages/Terms'));
const Privacy = lazy(() => import('./pages/Privacy'));
const NotFound = lazy(() => import('./pages/NotFound'));

const AdminLogin = lazy(() => import('./admin/AdminLogin'));
const AdminDashboard = lazy(() => import('./admin/AdminDashboard'));
const AdminTripForm = lazy(() => import('./admin/AdminTripForm'));

const RouteLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center bg-gray-50">
    <div className="animate-spin rounded-full h-12 w-12 border-4 border-secondary border-t-transparent"></div>
  </div>
);

function AppLayout() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  return (
    <div className={`min-h-screen flex flex-col overflow-x-clip ${isAdminRoute ? '' : 'pt-20'}`}>
      {!isAdminRoute && <Navbar onOpenModal={() => setIsModalOpen(true)} />}
      <main className="flex-grow">
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/nosotros" element={<Nosotros />} />
            <Route path="/destinos" element={<DestinosPage />} />
            <Route path="/paquete/:id" element={<PackageDetails />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/terminos" element={<Terms />} />
            <Route path="/privacidad" element={<Privacy />} />

            {/* Admin Routes */}
            <Route path="/admin" element={<AdminLogin />} />
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/nuevo-viaje"
              element={
                <ProtectedRoute>
                  <AdminTripForm />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/editar-viaje/:id"
              element={
                <ProtectedRoute>
                  <AdminTripForm />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <ScrollToTop />}
      {!isAdminRoute && (
        <ReservationModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      )}
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <TripsProvider>
        <Router>
          <AppLayout />
        </Router>
      </TripsProvider>
    </ErrorBoundary>
  );
}

export default App;
