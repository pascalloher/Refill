// «npm sbom --omit dev» lässt Pakete weg, die auch ein Entwicklungspaket braucht (z. B. firebase, react).
// Deshalb aus einer Kopie ohne Entwicklungspakete erzeugen.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const target = process.argv[2];
if (!target) throw new Error('Aufruf: node scripts/create-sbom.mjs <datei>');

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
delete manifest.devDependencies;
delete lock.packages[''].devDependencies;
for (const [path, entry] of Object.entries(lock.packages)) if (entry.dev) delete lock.packages[path];

const dir = mkdtempSync(join(tmpdir(), 'sbom-'));
try {
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify(lock));
  const output = execFileSync('npm', ['sbom', '--sbom-format', 'cyclonedx', '--package-lock-only'], { cwd: dir, maxBuffer: 64 * 1024 * 1024 }).toString();
  const refs = JSON.parse(output).components.map((c) => c['bom-ref']);
  const missing = Object.keys(manifest.dependencies).filter((name) => !refs.some((r) => r.startsWith(`${name}@`)));
  if (missing.length) throw new Error(`In der SBOM fehlen: ${missing.join(', ')}`);
  writeFileSync(target, output);
  console.log(`${refs.length} Komponenten in ${target}`);
} finally { rmSync(dir, { recursive: true, force: true }); }
