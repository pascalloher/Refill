import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ClubProvider, useSession } from './lib/session';
import Login from './pages/Login';
import VerifyEmail from './pages/VerifyEmail';
import ClubSelect from './pages/ClubSelect';
import Capture from './pages/Capture';
import Account from './pages/Account';
import Operator from './pages/Operator';

const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));

function Loading() { return <div className="empty" style={{ paddingTop: 80 }}>Laden …</div>; }

function ClubRoutes() {
  const { clubId } = useParams();
  return (
    <ClubProvider clubId={clubId!} fallback={<Loading />}>
      <Routes>
        <Route path="capture" element={<Capture />} />
        <Route path="account" element={<Account />} />
        <Route path="admin/*" element={<Suspense fallback={<Loading />}><AdminLayout /></Suspense>} />
        <Route path="*" element={<Navigate to="capture" replace />} />
      </Routes>
    </ClubProvider>
  );
}

function QrRedirect() {
  const { clubId, locationId } = useParams();
  try { localStorage.setItem(`refill.location.${clubId}`, locationId!); } catch { }
  return <Navigate to={`/c/${clubId}/capture`} replace />;
}

export default function App() {
  const { user, loading } = useSession();
  if (loading && !user) return <Loading />;
  if (!user) return <Login />;
  if (!user.emailVerified) return <VerifyEmail />;
  return (
    <Routes>
      <Route path="/" element={<ClubSelect />} />
      <Route path="/operator" element={<Operator />} />
      <Route path="/c/:clubId/*" element={<ClubRoutes />} />
      <Route path="/q/:clubId/:locationId" element={<QrRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
