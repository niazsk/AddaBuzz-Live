const fs = require('fs');
const path = require('path');
const { Firestore } = require('@google-cloud/firestore');

const envRaw = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
const match = envRaw.match(/FIREBASE_SERVICE_ACCOUNT_KEY=(.*)/);
const serviceAccount = JSON.parse(match[1].trim().replace(/^"|"$/g, ''));

const DB = 'ai-studio-addabuzzlive-ecc1d7d4-659c-4060-9ada-c9001252a23f';
const db = new Firestore({
  projectId: 'addabuzz-live-usa',
  databaseId: DB,
  credentials: serviceAccount,
});

(async () => {
  const snap = await db.doc('fruitManor/board').get();
  if (!snap.exists) {
    console.log('BOARD DOC NOT FOUND');
    return;
  }
  const d = snap.data();
  const now = Date.now();
  console.log('seq             :', d.seq);
  console.log('phase           :', d.phase);
  console.log('roundId         :', d.roundId);
  console.log('phaseEndsAt     :', d.phaseEndsAt, '→', new Date(Number(d.phaseEndsAt)).toISOString());
  console.log('now             :', now, '→', new Date(now).toISOString());
  console.log('expires in (ms) :', Number(d.phaseEndsAt) - now);
  console.log('leaderUid       :', d.leaderUid);
  console.log('leaderLeaseUntil:', d.leaderLeaseUntil, '→', new Date(Number(d.leaderLeaseUntil)).toISOString());
  console.log('winnerSeat      :', d.winnerSeat);
  console.log('recentResults   :', JSON.stringify(d.recentResults));
  process.exit(0);
})().catch((e) => {
  console.error('ERR:', e.message);
  process.exit(1);
});
