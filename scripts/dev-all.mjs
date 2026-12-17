// Starts projects in watch mode with prefixed, coloured logs. Ctrl+C stops everything.
//   npm run dev:all                                  → everything
//   npm run dev:all -- --only=mocks,gateway,auth,cart,notification,frontend
import { spawn } from 'node:child_process';
import { selected } from './projects.mjs';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const colours = [31, 32, 33, 34, 35, 36, 91, 92, 93, 94, 95, 96, 37, 90];
const children = [];

selected().forEach((p, i) => {
  const tag = `\x1b[${colours[i % colours.length]}m[${p.name}]\x1b[0m`;
  const child = spawn(npm, p.dev, { cwd: p.dir, shell: process.platform === 'win32', env: { ...process.env, FORCE_COLOR: '1' } });
  const print = (chunk) =>
    String(chunk).split(/\r?\n/).filter(Boolean).forEach((line) => console.log(`${tag} ${line}`));
  child.stdout.on('data', print);
  child.stderr.on('data', print);
  child.on('exit', (code) => console.log(`${tag} exited with code ${code}`));
  children.push(child);
});

const stop = () => {
  children.forEach((c) => c.kill());
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
