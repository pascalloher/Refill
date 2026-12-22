import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ClubProvider, useSession } from './lib/session';
import Login from './pages/Login';
import VerifyEmail from './pages/VerifyEmail';
import ClubSelect from './pages/ClubSelect';
import Capture from './pages/Capture';
import Account from './pages/Account';
import Operator from './pages/Operator';

const Privacy = lazy(() => import('./pages/Privacy'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));

function Loading() { return <div className="empty" style={{ paddingTop: 80 }}>Laden …</div>; }

function NoAccess() {
  return (
    <div className="app"><div className="app-content centered">
      <div className="notice">Du hast keinen Zugang zu diesem Verein, oder es besteht gerade keine Verbindung. Bitte melde dich beim Kassier, damit er dich erfasst.</div>
      <Link className="btn full" to="/">Zur Übersicht</Link>
    </div></div>
  );
}

function ClubRoutes() {
  const { clubId } = useParams();
  return (
    <ClubProvider clubId={clubId!} fallback={<Loading />} noAccess={<NoAccess />}>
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
  const { pathname } = useLocation();
  if (pathname === '/privacy') return <Suspense fallback={<Loading />}><Privacy /></Suspense>;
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
