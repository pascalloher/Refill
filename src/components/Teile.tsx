import { useEffect, useState, type ReactNode } from 'react';
import { getDownloadURL, ref } from 'firebase/storage';
import { storage } from '../lib/firebase';
import type { Verein } from '../lib/types';

export function Logo({ verein, gross }: { verein: Verein; gross?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!verein.logoPfad) { setUrl(null); return; }
    getDownloadURL(ref(storage, verein.logoPfad)).then(setUrl).catch(() => setUrl(null));
  }, [verein.logoPfad]);
  const s = gross ? { width: 72, height: 72 } : undefined;
  return <div className="logo" style={s} role="img" aria-label={verein.name}>{url ? <img src={url} alt="" /> : verein.kurz}</div>;
}

export function Flasche({ farbe }: { farbe: string }) {
  return (
    <svg width="44" height="98" viewBox="0 0 46 104" aria-hidden="true">
      <path d="M17 2h12v14c0 5 11 10 11 22v58a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V38c0-12 11-17 11-22z" fill={farbe} />
      <rect x="6" y="52" width="34" height="26" fill="#fff" opacity=".85" />
      <rect x="16" y="0" width="14" height="6" rx="2" fill="#141414" opacity=".7" />
    </svg>
  );
}

/** helle Hintergrundfarbe zur Produktfarbe */
export function hell(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (c: number) => Math.round(c + (255 - c) * 0.72);
  return `rgb(${m(r)}, ${m(g)}, ${m(b)})`;
}

export function Dialog({ titel, children, schliessen }: { titel: string; children: ReactNode; schliessen: () => void }) {
  return (
    <div className="dialog-hg" onClick={schliessen}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={titel} onClick={(e) => e.stopPropagation()}>
        <div className="reihe" style={{ justifyContent: 'space-between' }}>
          <h2>{titel}</h2>
          <button className="knopf klein" onClick={schliessen} aria-label="Schliessen">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabelle({ kopf, children, rechts = [] as number[], opt = [] as number[] }:
  { kopf: string[]; children: ReactNode; rechts?: number[]; opt?: number[] }) {
  return (
    <div className="tabelle-box">
      <table className="tabelle">
        <thead><tr>{kopf.map((k, i) => (
          <th key={i} className={[rechts.includes(i) ? 'rechts' : '', opt.includes(i) ? 'opt' : ''].join(' ')}>{k}</th>
        ))}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Kpi({ titel, wert, text, dunkel }: { titel: string; wert: string; text?: string; dunkel?: boolean }) {
  return (
    <div className={`karte kpi${dunkel ? ' dunkel' : ''}`}>
      <div className="grau klein">{titel}</div>
      <div className="wert">{wert}</div>
      {text && <div className="grau klein">{text}</div>}
    </div>
  );
}

/** Kontrastverhältnis Weiss auf Farbe (WCAG) */
export function kontrastZuWeiss(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const kanal = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * kanal((n >> 16) & 255) + 0.7152 * kanal((n >> 8) & 255) + 0.0722 * kanal(n & 255);
  return 1.05 / (L + 0.05);
}
