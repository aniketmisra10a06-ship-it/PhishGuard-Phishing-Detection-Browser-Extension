// Builds browser-specific packages from src/ into dist/.
//
//   dist/chrome/   – Manifest V3, background.service_worker (Chrome, Edge, Brave, Opera…)
//   dist/firefox/  – Manifest V3, background.scripts + gecko settings (Firefox 115+)
//
// Usage:  node scripts/build.js [--zip]

import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const dist = join(root, 'dist');
const wantZip = process.argv.includes('--zip');

const base = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));

const manifests = {
  chrome: structuredClone(base),
  firefox: (() => {
    const m = structuredClone(base);
    delete m.minimum_chrome_version;
    m.background = { scripts: [base.background.service_worker], type: 'module' };
    m.browser_specific_settings = {
      gecko: {
        id: 'phishguard@example.com', // change to your own id before publishing on AMO
        strict_min_version: '115.0',
        data_collection_permissions: { required: ['none'] },
      },
    };
    return m;
  })(),
};

rmSync(dist, { recursive: true, force: true });

for (const [target, manifest] of Object.entries(manifests)) {
  const out = join(dist, target);
  mkdirSync(out, { recursive: true });
  // copy everything except the source manifest, which is rewritten per browser below
  cpSync(src, out, { recursive: true, filter: (p) => p !== join(src, 'manifest.json') });
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`built dist/${target}`);

  if (wantZip) {
    const zipPath = join(dist, `phishguard-${target}-v${base.version}.zip`);
    try {
      execFileSync('zip', ['-r', '-q', '-X', zipPath, '.'], { cwd: out });
      console.log(`zipped ${zipPath}`);
    } catch {
      console.error('`zip` command not found – install it or zip dist/' + target + ' manually.');
      process.exitCode = 1;
    }
  }
}
