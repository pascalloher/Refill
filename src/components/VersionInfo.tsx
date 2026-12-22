import { useEffect, useState } from 'react';
import { build, fetchLiveBuild, formatBuildTime, loadNewVersion } from '../lib/version';

function useNewerBuild(): BuildInfo | null {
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
  return live && (live.commit !== build.commit || live.buildTime !== build.buildTime) ? live : null;
}

function UpdateButton({ newer }: { newer: BuildInfo }) {
  return (
    <div className="row" style={{ marginTop: 6, gap: 8 }}>
      <span className="badge yellow">Neuere Version {newer.commit.slice(0, 7)} vom {formatBuildTime(newer.buildTime)}</span>
      <button className="btn small" onClick={loadNewVersion}>Jetzt laden</button>
    </div>
  );
}

export function UpdateNotice() {
  const newer = useNewerBuild();
  return newer && <div className="notice">Eine neue Version ist bereit. Schliesse offene Eingaben zuerst ab.<UpdateButton newer={newer} /></div>;
}

export function VersionInfo({ dark }: { dark?: boolean }) {
  const newer = useNewerBuild();
  const color = dark ? 'var(--on-dark-muted)' : undefined;
  return (
    <div className="text-small muted" style={{ color, lineHeight: 1.5 }}>
      <div title={`Commit ${build.commit}${build.commitTime ? ` vom ${formatBuildTime(build.commitTime)}` : ''}`}>
        Version {build.version}{build.channel !== 'production' ? ` (${build.channel === 'preview' ? 'Vorschau' : 'lokal'})` : ''} · {build.commit.slice(0, 7)}{build.dirty ? ' (lokal geändert)' : ''}
      </div>
      <div>Gebaut {formatBuildTime(build.buildTime)}</div>
      {newer && <UpdateButton newer={newer} />}
    </div>
  );
}
