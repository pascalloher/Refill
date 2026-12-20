import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useSitzung, VereinProvider } from './lib/sitzung';
import Login from './pages/Login';
import EmailBestaetigen from './pages/EmailBestaetigen';
import VereinWahl from './pages/VereinWahl';
import Erfassen from './pages/Erfassen';
import Konto from './pages/Konto';
import Betreiber from './pages/Betreiber';
const Verwaltung = lazy(() => import('./pages/admin/Verwaltung'));

function Laden() { return <div className="leer" style={{ paddingTop: 80 }}>Laden …</div>; }

function VereinRouten() {
  const { vid } = useParams();
  return (
    <VereinProvider vid={vid!} fallback={<Laden />}>
      <Routes>
        <Route path="erfassen" element={<Erfassen />} />
        <Route path="konto" element={<Konto />} />
        <Route path="verwaltung/*" element={<Suspense fallback={<Laden />}><Verwaltung /></Suspense>} />
        <Route path="*" element={<Navigate to="erfassen" replace />} />
      </Routes>
    </VereinProvider>
  );
}

export default function App() {
  const { user, laedt } = useSitzung();
  if (laedt && !user) return <Laden />;
  if (!user) return <Login />;
  if (!user.emailVerified) return <EmailBestaetigen />;
  return (
    <Routes>
      <Route path="/" element={<VereinWahl />} />
      <Route path="/betreiber" element={<Betreiber />} />
      <Route path="/v/:vid/*" element={<VereinRouten />} />
      {/* QR-Code der Bezugsorte: /q/<verein>/<bezugsort> */}
      <Route path="/q/:vid/:ort" element={<QrWeiter />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function QrWeiter() {
  const { vid, ort } = useParams();
  try { localStorage.setItem(`refill.ort.${vid}`, ort!); } catch { /* egal */ }
  return <Navigate to={`/v/${vid}/erfassen`} replace />;
}
