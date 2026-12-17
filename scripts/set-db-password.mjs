// Puts YOUR Atlas password into the .env files of YOUR services (never into Git: .env is ignored).
//
//   npm run db:password -- zain          (or: abdelrahman, reham, retaj, ziad)
//   → asks for the password (hidden while you type/paste), then updates MONGODB_URI in each .env
//
// Get the password from Abdelrahman (privately). Creates .env from .env.example if it does not exist yet.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import readline from 'node:readline';

const SERVICES = {
  abdelrahman: ['auth-service', 'catalog-service', 'inventory-service'],
  reham: ['order-service', 'payment-service'],
  retaj: ['shipping-service', 'chat-service'],
  ziad: ['review-service', 'wishlist-service'],
  zain: ['cart-service', 'notification-service'],
};

const login = (process.argv[2] ?? '').toLowerCase();
if (!SERVICES[login]) {
  console.error(`Usage: npm run db:password -- <${Object.keys(SERVICES).join('|')}>`);
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer.trim()); });
  });
}

const password = await askHidden(`Atlas password for login "${login}" (hidden): `);
if (!password) {
  console.error('No password entered — nothing changed.');
  process.exit(1);
}
const encoded = encodeURIComponent(password);

for (const service of SERVICES[login]) {
  const dir = join('services', service);
  const env = join(dir, '.env');
  if (!existsSync(env)) {
    copyFileSync(join(dir, '.env.example'), env);
    console.log(`+ created ${env} from .env.example`);
  }
  const before = readFileSync(env, 'utf8');
  const pattern = new RegExp(`^(MONGODB_URI=mongodb\\+srv://${login}:)[^@\\n]*(@)`, 'm');
  if (!pattern.test(before)) {
    console.warn(`! ${env}: no Atlas MONGODB_URI for "${login}" found — left unchanged`);
    continue;
  }
  writeFileSync(env, before.replace(pattern, `$1${encoded}$2`));
  console.log(`✓ ${env}: MONGODB_URI updated`);
}
console.log('\nDone. Start a service (npm run start:dev) and check GET /health → "database": "up".');
