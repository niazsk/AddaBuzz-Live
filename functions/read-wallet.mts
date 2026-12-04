import { createRequire } from 'module';
import * as fs from 'fs';

const require = createRequire(import.meta.url);
const admin = require('firebase-admin') as typeof import('firebase-admin');

const envRaw = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8');
const match = envRaw.match(/FIREBASE_SERVICE_ACCOUNT_KEY=(.*)\r?\n?/);
if (!match) {
  console.error('No service account key found');
  process.exit(1);
}
const serviceAccount = JSON.parse(match[1].trim().replace(/^"|"$/g, '')) as admin.ServiceAccount;

if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

const db = admin.firestore('ai-studio-addabuzzlive-ecc1d7d4-659c-4060-9ada-c9001252a23f');

async function main() {
  const uid = process.argv[2] ?? 'tG22GKrATiSw7hgOo4sZbEv72x23';
  const snap = await db.doc(`wallets/${uid}`).get();
  if (!snap.exists) {
    console.log('Wallet not found');
    return;
  }
  const d = snap.data() ?? {};
  console.log('coinBalance   :', d.coinBalance);
  console.log('diamondBalance:', d.diamondBalance);
  console.log('tradingCoins  :', d.tradingCoinBalance);
  console.log('updateTime    :', snap.updateTime?.toDate().toISOString());

  const tx = await db
    .collection(`wallets/${uid}/transactions`)
    .orderBy('createdAt', 'desc')
    .limit(5)
    .get();
  console.log('--- last 5 transactions ---');
  tx.forEach((t) => {
    const v = t.data();
    console.log(
      `${v.direction} ${v.amount} ${v.currency} · ${String(v.idempotencyKey).slice(0, 34)} · ${t.createTime?.toDate().toISOString()}`
    );
  });
}

main().catch((e) => {
  console.error('ERR:', e instanceof Error ? e.message : e);
  process.exit(1);
});
