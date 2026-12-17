// Copies every .env.example to .env (frontend: .env.local) if it does not exist yet. Never overwrites.
// Usage: npm run setup:env
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECTS } from './projects.mjs';

for (const p of PROJECTS) {
  const example = join(p.dir, '.env.example');
  const target = join(p.dir, p.name === 'frontend' ? '.env.local' : '.env');
  if (!existsSync(example)) continue;
  if (existsSync(target)) {
    console.log(`= ${target} already exists (kept)`);
  } else {
    copyFileSync(example, target);
    console.log(`+ created ${target}`);
  }
}
console.log('\nNow put the real JWT_SECRET / INTERNAL_API_KEY (same value everywhere) into the .env files you use.');
