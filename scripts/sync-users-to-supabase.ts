/**
 * One-way sync: Firestore `users/*` → Supabase `public.users`.
 *
 * Usage:
 *   npm run sync:users
 *   npm run sync:users -- --limit=500
 *
 * Safe to re-run: rows are upserted and stale writes are skipped using the
 * Firestore document updateTime. Stops cleanly when the 3,000-user cap in
 * Supabase is reached.
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import {
  getFirestoreUserPrivateEmail,
  listFirestoreUsers,
  mapFirestoreUserToRow,
  isSyncableUserDoc,
} from '../src/lib/firestoreUsers';

const args = process.argv.slice(2);
const limitArg = args.find((a) => a.startsWith('--limit='));
const maxUsers = limitArg ? Math.max(0, Number(limitArg.split('=')[1]) || 0) : 0;

const url = process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const sb = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const USER_LIMIT_REACHED = /USER_LIMIT_REACHED/i;

async function main() {
  let token: string | undefined;
  let scanned = 0;
  let synced = 0;
  let skipped = 0;
  let failed = 0;
  let stoppedForLimit = false;

  do {
    const page = await listFirestoreUsers(token, 300);
    token = page.nextPageToken;

    for (const doc of page.users) {
      if (maxUsers && scanned >= maxUsers) break;
      scanned += 1;
      if (!isSyncableUserDoc(doc)) {
        skipped += 1;
        continue;
      }

      const row = mapFirestoreUserToRow(doc);
      let email: string | null = null;
      try {
        email = await getFirestoreUserPrivateEmail(doc.uid);
      } catch {
        /* optional */
      }

      const { data: existing } = await sb
        .from('users')
        .select('firestore_updated_at')
        .eq('uid', doc.uid)
        .maybeSingle();

      const existingMs = Date.parse(String(existing?.firestore_updated_at ?? ''));
      const nextMs = Date.parse(String(doc.updateTime ?? ''));
      if (
        Number.isFinite(existingMs) &&
        Number.isFinite(nextMs) &&
        existingMs >= nextMs
      ) {
        skipped += 1;
        continue;
      }

      const { error } = await sb.from('users').upsert(row, { onConflict: 'uid' });
      if (error) {
        if (USER_LIMIT_REACHED.test(error.message ?? '') || error.code === 'P0001') {
          stoppedForLimit = true;
          console.warn(
            `\nUser limit reached at ${synced} synced rows — stopping. ` +
              'Raise app_limits.user_limit or remove users, then re-run.'
          );
          break;
        }
        failed += 1;
        console.error(`  ! ${doc.data.username ?? doc.uid}: ${error.message}`);
        continue;
      }

      if (email) {
        const { error: privateError } = await sb.from('user_private').upsert(
          { uid: doc.uid, email, updated_at: new Date().toISOString() },
          { onConflict: 'uid' }
        );
        if (privateError) {
          console.warn(`  ! user_private ${doc.uid}: ${privateError.message}`);
        }
      }

      synced += 1;
      if (synced % 100 === 0) {
        console.log(`  synced ${synced}...`);
      }
    }

    if (stoppedForLimit) break;
    if (maxUsers && scanned >= maxUsers) break;
  } while (token);

  const { count } = await sb.from('users').select('uid', { count: 'exact', head: true });

  console.log('\n──────── user directory sync ────────');
  console.log(`scanned : ${scanned}`);
  console.log(`synced  : ${synced}`);
  console.log(`skipped : ${skipped}`);
  console.log(`failed  : ${failed}`);
  console.log(`total in Supabase: ${count ?? '?'}`);

  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
