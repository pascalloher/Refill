import { useEffect, useState, type ReactNode } from 'react';
import { getDownloadURL, ref } from 'firebase/storage';
import { storage } from '../lib/firebase';
import type { Club } from '../lib/types';

export function Logo({ club, large }: { club: Club; large?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!club.logoPath) { setUrl(null); return; }
    getDownloadURL(ref(storage, club.logoPath)).then(setUrl).catch(() => setUrl(null));
  }, [club.logoPath]);
  return (
    <div className={`logo${large ? ' large' : ''}`} role="img" aria-label={club.name}>
      {url ? <img src={url} alt="" /> : club.shortName}
    </div>
  );
}

export function Bottle({ color }: { color: string }) {
  return (
    <svg width="44" height="98" viewBox="0 0 46 104" aria-hidden="true">
      <path d="M17 2h12v14c0 5 11 10 11 22v58a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V38c0-12 11-17 11-22z" fill={color} />
      <rect x="6" y="52" width="34" height="26" fill="#fff" opacity=".85" />
      <rect x="16" y="0" width="14" height="6" rx="2" fill="#141414" opacity=".7" />
    </svg>
  );
}

export function tint(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.72);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function contrastOnWhite(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const lum = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  return 1.05 / (lum + 0.05);
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2>{title}</h2>
          <button className="btn small" onClick={onClose} aria-label="Schliessen">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Table({ head, children, right = [], optional = [] }:
  { head: string[]; children: ReactNode; right?: number[]; optional?: number[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr>{head.map((h, i) => (
          <th key={i} className={[right.includes(i) ? 'right' : '', optional.includes(i) ? 'optional' : ''].join(' ')}>{h}</th>
        ))}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Kpi({ title, value, text, dark }: { title: string; value: string; text?: string; dark?: boolean }) {
  return (
    <div className={`card kpi${dark ? ' dark' : ''}`}>
      <div className="muted text-small">{title}</div>
      <div className="value">{value}</div>
      {text && <div className="muted text-small">{text}</div>}
    </div>
  );
}
