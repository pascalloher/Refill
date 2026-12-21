import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles.css';
import { build, startUpdateChecks } from './lib/version';
import { initTheme } from './lib/theme';

initTheme();
startUpdateChecks();

const root = ReactDOM.createRoot(document.getElementById('root')!);

if (!import.meta.env.VITE_FIREBASE_API_KEY) {
  root.render(
    <div className="app"><div className="app-content centered">
      <h1>Refill</h1>
      <div className="error">Die Firebase-Konfiguration fehlt. Bitte die Werte in <code>.env</code> eintragen (siehe <code>.env.example</code>) und neu bauen.</div>
    </div></div>
  );
} else {
  Promise.all([import('./App'), import('./lib/session')]).then(([{ default: App }, { SessionProvider }]) => {
    root.render(
      <React.StrictMode>
        {build.channel === 'preview' && (
          <div role="status" style={{ background: '#FFE9A8', color: '#5A3608', padding: '6px 12px', fontSize: 13, textAlign: 'center' }}>
            Vorschau {build.version} – nur mit einem Testkonto und im Testverein verwenden
          </div>
        )}
        <SessionProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </SessionProvider>
      </React.StrictMode>
    );
  });
}
