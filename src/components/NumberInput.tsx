import { useEffect, useState } from 'react';

// Lässt Zwischenstände wie «-» oder ein leeres Feld zu, meldet aber immer eine ganze Zahl
export function NumberInput({ value, onChange, disabled, label, min }: { value: number; onChange: (n: number) => void; disabled?: boolean; label?: string; min?: number }) {
  const parse = (t: string) => (/^[-−]?\d+$/.test(t.trim()) ? parseInt(t.trim().replace('−', '-'), 10) : 0);
  const [text, setText] = useState(String(value));
  useEffect(() => { setText((t) => (parse(t) === value ? t : String(value))); }, [value]);
  return (
    <input disabled={disabled} inputMode={min !== undefined && min >= 0 ? 'numeric' : 'text'} aria-label={label} value={text} onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const next = e.target.value;
        if (!/^\s*[-−]?\d*\s*$/.test(next) || (min !== undefined && min >= 0 && /[-−]/.test(next))) return;
        setText(next); onChange(parse(next));
      }} />
  );
}
