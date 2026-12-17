// Runs "npm install" in every project (or only some: npm run install:all -- --only=cart,notification,gateway,auth).
import { spawnSync } from 'node:child_process';
import { selected } from './projects.mjs';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
let failed = [];
for (const p of selected()) {
  console.log(`\n▶ npm install in ${p.dir}`);
  const r = spawnSync(npm, ['install'], { cwd: p.dir, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) failed.push(p.dir);
}
console.log(failed.length ? `\n✗ failed in: ${failed.join(', ')}` : '\n✓ all installs finished');
process.exit(failed.length ? 1 : 0);
