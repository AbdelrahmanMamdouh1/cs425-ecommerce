// Checks GET /health on every local project.  npm run health
import { PROJECTS } from './projects.mjs';

const rows = await Promise.all(
  PROJECTS.filter((p) => p.name !== 'frontend').map(async (p) => {
    try {
      const res = await fetch(`http://localhost:${p.port}/health`, { signal: AbortSignal.timeout(3000) });
      const body = await res.json();
      return `${res.ok ? '✓' : '✗'} ${p.name.padEnd(13)} :${p.port}  ${body.database ? 'db ' + body.database : ''}`;
    } catch {
      return `· ${p.name.padEnd(13)} :${p.port}  not running`;
    }
  }),
);
console.log(rows.join('\n'));
