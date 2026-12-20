import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);

if (!import.meta.env.VITE_FIREBASE_API_KEY) {
  root.render(
    <div className="app"><div className="app-inhalt" style={{ justifyContent: 'center' }}>
      <h1>Refill</h1>
      <div className="fehler">Die Firebase-Konfiguration fehlt. Bitte die Werte in <code>.env</code> eintragen (siehe <code>.env.example</code>) und neu bauen.</div>
    </div></div>
  );
} else {
  // erst laden, wenn die Konfiguration vorhanden ist
  Promise.all([import('./App'), import('./lib/sitzung')]).then(([{ default: App }, { SitzungProvider }]) => {
    root.render(
      <React.StrictMode>
        <SitzungProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </SitzungProvider>
      </React.StrictMode>
    );
  });
}
