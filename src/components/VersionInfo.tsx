import { useEffect, useState } from 'react';
import { build, fetchLiveBuild, formatBuildTime, loadNewVersion } from '../lib/version';

export function VersionInfo({ dark }: { dark?: boolean }) {
  const [live, setLive] = useState<BuildInfo | null>(null);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    let active = true;
    const check = () => fetchLiveBuild().then((b) => active && setLive(b));
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  const outdated = live !== null && (live.commit !== build.commit || live.buildTime !== build.buildTime);
  const color = dark ? 'var(--on-dark-muted)' : undefined;
  return (
    <div className="text-small muted" style={{ color, lineHeight: 1.5 }}>
      <div title={`Commit ${build.commit}${build.commitTime ? ` vom ${formatBuildTime(build.commitTime)}` : ''}`}>
        Version {build.version}{build.channel !== 'production' ? ` (${build.channel === 'preview' ? 'Vorschau' : 'lokal'})` : ''} · {build.commit.slice(0, 7)}{build.dirty ? ' (lokal geändert)' : ''}
      </div>
      <div>Gebaut {formatBuildTime(build.buildTime)}</div>
      {outdated && (
        <div className="row" style={{ marginTop: 6, gap: 8 }}>
          <span className="badge yellow">Neuere Version {live!.commit.slice(0, 7)} vom {formatBuildTime(live!.buildTime)}</span>
          <button className="btn small" onClick={loadNewVersion}>Jetzt laden</button>
        </div>
      )}
    </div>
  );
}
