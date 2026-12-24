# AddaBuzz Live — Release Notes

## v1.2.17 · versionCode 38 (current baseline)

**Artifacts**
- APK: `public/addabuzz-live.apk` · versionName `1.2.17` · versionCode `38`
- APK SHA256: `C7E95C8667B9F5AB38DE26E50142C6E0E9E337B59A6B0FDF8067AE9AE1280B8D` (21,691,323 B)
- Hosting: https://addabuzz-live-usa.web.app
- APK download: `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk?v=1.2.17-main`
- Version bump required so MIUI's installer treats the in-app `Update` download as an upgrade (same versionCode 37 was refused).

**Edge-to-edge shell / header & bottom-nav fix**
- Native: the Android 15+ (`targetSdk 35`) inset padding moved off the WebView
  and onto a `FrameLayout` container around it (`MainActivity.applySafePadding`).
  WebView padding shifted Chromium paint but not layout/hit-testing and could
  be ignored for painting, leaving the header under the status bar and the
  bottom nav under the system bar.
- Adaptive on **all** APIs (26+): the container's `OnApplyWindowInsetsListener`
  pads by the SHORTFALL between the window's bar insets and the root's actual
  on-screen bounds (`applySafePadding`), so a DecorView-inset window adds 0
  (fixes the ~94dp double bottom padding seen on MIUI) while Android 15+
  edge-to-edge and OEM translucent status bars get exactly one bar's clearance.
- Device fallbacks: if an OEM reports zero insets while the root sits at
  `y=0` / touching the physical bottom, `status_bar_height` +
  `navigation_bar_height` are used as a last resort; on API 35+ an all-zero
  inset set uses the same framework dims; `OnGlobalLayout` + `root.post` cover
  OEMs that skip the first dispatch on attach.
- CSS: `html.in-webview` (`--safe-* = 0px`) is now the single owner contract;
  all `env(safe-area-inset-bottom)` usages moved to `var(--safe-bottom)`
  (MobileNav, main, LiveRoom, Friends, Messages, GoLive, FoodFeast, PWA sheet).
- Header: `MobileTopBar` clamped to `52px + --safe-top` (`flex-nowrap`,
  `min-w-0` + truncation, compact 32px actions, `Update` label hidden below
  380px, icon-only keeps `aria-label`); `DiscoverView` header uses the same
  `flex-nowrap` / `min-w-0` / truncate rules.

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
