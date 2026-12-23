# AddaBuzz Live — Release Notes

## v1.2.16 · versionCode 37 (current baseline)

**Artifacts**
- APK: `public/addabuzz-live.apk` · versionName `1.2.16` · versionCode `37`
- APK SHA256: `ECE99086431ACC8DBEE409C89EF4AF64A95766D404B83818344A7D8A9CC1A4E3` (21,690,250 B)
- Hosting: https://addabuzz-live-usa.web.app
- APK download: `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk?v=1.2.16-main`
- Baseline commits: `6e2ae41` (feature), `1dcf4ed` (APK refresh)

**Food Feast Arena**
- Multi-item betting: up to all 8 items per round; per-item idempotent wallet key
  `gameRound_{roundId}_{uid}_{foodId}`; one bet per food per user per round.
- Tap-to-Bet: tapping an unlocked food bets instantly with the selected chip;
  per-food optimistic lock and rollback. Duplicate 409 responses never roll back
  (a rollback on the same key would mint coins).
- Result Breakdown: winning item + round, odds % and server draw roll
  (`rollUnit`, `weight`), your bets / staked / matched, combined payout and
  `ff_pending_wins` reconciliation status.
- Drawing highlight cycle across the 8 items (result is revealed only in RESULT).

**Egress reductions**
- Presence heartbeat 120s with a 4-minute online window (was 60s / 2 min).
- Host room heartbeat 60s (was 30s); liveness window unchanged at 5 min.
- SSE bet broadcasts send only changed rows (Fruit Manor and Golden Flower);
  clients merge by `bet_id`.

**Pending items (not in this release)**
- Room-doc field split (viewerCount/updatedAt) to stop full-doc re-broadcasts.
- Client listener pagination/scope for `users` / `liveRooms` / `presence`.
- Wallet ledger screen-scoping (level no longer needs the ledger listener).
- Golden Flower refund ordering (server-confirm before wallet credit).
- Server-side CSPRNG for the Golden Flower / Fruit Manor draws.

## Invite links

- Convention: `{PUBLIC_WEB_URL}/?ref=<platformId>&download=apk`
  - `PUBLIC_WEB_URL` = `https://addabuzz-live-usa.web.app` (override: `VITE_PUBLIC_WEB_URL`)
  - Fallback without a referral code: the plain canonical URL.
- `?download=apk` renders the minimal APK download page (`DownloadApkView`),
  which works with or without `ref`.
- Surfaces: `InviteView` (share), `main.tsx` (routing), `DownloadApkView`
  (landing), `apkDownload.ts` (single source for URL/version/size).

## Earlier in the 1.2.x line

- v1.2.15: Food Feast multi-item betting (engine + UI).
- v1.2.14: egress reductions (presence, heartbeat, SSE bet deltas).
- v1.2.13: Food Feast shared-board lobby card, queued win reconciliation.
- v1.2.12: Food Feast candy-orchard UI.
- v1.2.11: agency Add Host fixes (Firestore-truth lookup, stale lock cleanup).
- v1.2.10: one-room-at-a-time guard.
- v1.2.9: safe-area/status-bar fixes (native insets on Android 15+, drawer headers).
- v1.2.8: keep-screen-on wake lock in live rooms.
- v1.2.7: APK download version label synced.
- v1.2.6: Golden Flower optimistic slips + coalesced wallet debits.
- v1.2.5: periodic reconcile for uncredited game wins.
- v1.2.4: Golden Flower server-truth wins, reconcile, leftover sweep.
- v1.2.3: coalesced wallet debits (one transaction per tap burst).
- v1.2.2: intents in parallel, only wallet commits serialized.
- v1.2.1: verify wallet debit before confirm; refund before crediting.
- v1.2.0: keep optimistic slips visible; never settle/cancel in-flight bets.
