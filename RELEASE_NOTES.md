# AddaBuzz Live — Release Notes

## v1.2.18 · versionCode 39 (current baseline)

**Artifacts**
- APK: `public/addabuzz-live.apk` · versionName `1.2.18` · versionCode `39`
- APK SHA256: `E55A86D7F58C869E548D6207317ABC848D7C2D7E67EE9C3337CD68DE373B99E0` (21,691,341 B)
- Hosting: https://addabuzz-live-usa.web.app
- APK download: `https://raw.githubusercontent.com/niazsk/AddaBuzz-Live/main/public/addabuzz-live.apk?v=1.2.18-main`
- Version bumps (37 → 38 → 39) are required so MIUI's installer treats each in-app `Update` download as a real upgrade.

**Edge-to-edge shell / header & bottom-nav fix**
- Native: the Android 15+ (`targetSdk 35`) inset padding moved off the WebView
  and onto a `FrameLayout` container around it (`MainActivity.applySafePadding`).
  WebView padding shifted Chromium paint but not layout/hit-testing and could
  be ignored for painting, leaving the header under the status bar and the
  bottom nav under the system bar.
- Geometric shortfall padding on **all** APIs (26+): the target clearance uses
  the framework's physical `status_bar_height` / `navigation_bar_height`
  resources (+ display cutout; 24dp cap for gesture-only devices) minus any
  clearance the DecorView already gave the root. This ignores MIUI's inflated
  dispatched `WindowInsets` (which caused a ~78dp dark gap above the 3-button
  nav bar) while still clearing Android 15+ edge-to-edge and translucent bars
  exactly once — never double padding.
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
