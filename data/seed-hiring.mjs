// Seeds the live hiring-rate docs into Firestore from data/hiring-<year>.json.
// Idempotent: one setDoc per file (doc id = year), safe to re-run.
//
// Auth: anonymous credentials can READ this project's Firestore but not write,
// so a service account is required. Export the downloaded service-account JSON
// as FIREBASE_SERVICE_ACCOUNT_JSON (in GitHub Actions, a repo secret of the
// same name — see .github/workflows/update-hiring.yml).
//
// Usage (from the repo root):
//   npm install firebase-admin
//   FIREBASE_SERVICE_ACCOUNT_JSON=@sa.json node data/seed-hiring.mjs
//   (on Windows PowerShell: $env:FIREBASE_SERVICE_ACCOUNT_JSON=(Get-Content sa.json -Raw); node data/seed-hiring.mjs)

import admin from 'firebase-admin';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const sa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (!sa) {
  console.error('FIREBASE_SERVICE_ACCOUNT_JSON is not set. Download the service-account');
  console.error('key (Firebase Console → Project settings → Service accounts → Generate new');
  console.error('private key) and export its JSON as FIREBASE_SERVICE_ACCOUNT_JSON.');
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(sa)) });
const db = admin.firestore();
console.log('Authed with service account.');

const COLLECTION = 'artifacts/default-app-id/public/data/hiring';
const DIR = dirname(fileURLToPath(import.meta.url));

// Collect data/hiring-<year>.json files, newest year first
const files = readdirSync(DIR)
  .map((f) => {
    const m = f.match(/^hiring-(\d{4})\.json$/);
    return m ? { file: f, year: parseInt(m[1], 10) } : null;
  })
  .filter(Boolean)
  .sort((a, b) => b.year - a.year);

if (!files.length) {
  console.error('No data/hiring-<year>.json files found — nothing to do.');
  process.exit(1);
}

let wrote = 0;
for (const { file, year } of files) {
  let data;
  try {
    data = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
  } catch (err) {
    console.error(`Skipped ${file}: ${err.message}`);
    continue;
  }
  data.year = year; // keep the doc consistent with its file name
  if (typeof data.hires !== 'number' || typeof data.departures !== 'number') {
    console.error(`Skipped ${file}: "hires" and "departures" must be numbers.`);
    continue;
  }
  await db.collection(COLLECTION).doc(String(year)).set(data);
  console.log(`Wrote ${COLLECTION}/${year} from ${file}`);
  wrote++;
}

if (!wrote) {
  console.error('No docs written.');
  process.exit(1);
}
console.log(`Done — ${wrote} hiring doc(s) in ${COLLECTION}. utilization.html will pick up the newest year.`);
process.exit(0);
