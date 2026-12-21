import { useEffect, useState } from 'react';
import { getThemePreference, onThemeChange, setThemePreference, type ThemePreference } from '../lib/theme';

const OPTIONS: [ThemePreference, string][] = [['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'Automatisch']];

export function ThemeSwitch() {
  const [value, setValue] = useState<ThemePreference>(getThemePreference);
  useEffect(() => onThemeChange(setValue), []);
  return (
    <div className="theme-switch" role="radiogroup" aria-label="Darstellung">
      {OPTIONS.map(([key, label]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key}
          title={key === 'system' ? 'Folgt der Einstellung von Gerät und Browser' : undefined}
          onClick={() => setThemePreference(key)}>
          {label}
        </button>
      ))}
    </div>
  );
}
