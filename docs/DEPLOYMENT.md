# Deployment — AddaBuzz Live

## Current topology

| Piece | Where | Notes |
|---|---|---|
| SPA (React/Vite) | Firebase Hosting — `https://addabuzz-live-usa.web.app` | `firebase.json` rewrites every path to `/index.html` |
| Express API (`server.ts`) | Render — `https://addabuzz-live.onrender.com` | serves `/api/dm/*`, `/api/health`, media tokens, … |
| DM store (conversations/messages) | Supabase (Postgres) | reached only through `/api/dm/*`; the browser never talks to Supabase directly |
| Money (wallets, ledger, gift receipts) | Firestore | `giftEvents` is the rules-validated security anchor |

The browser calls the API **cross-origin**, so `VITE_API_BASE_URL` must point at
the Render origin on every production build. CORS for the Hosting origin is
already allowed in `server.ts` (`addabuzz-live-usa.web.app`,
`addabuzz-live-usa.firebaseapp.com`, `APP_URL`).

## Production build + hosting deploy

```powershell
cd "D:\AddaBuzz Project"
$env:VITE_API_BASE_URL="https://addabuzz-live.onrender.com"
npm run build
npx firebase deploy --only hosting --project addabuzz-live-usa
```

> ⚠️ **`.env.production` is git-ignored** (`.gitignore` → `.env*`). It exists on
> the build machine only, so every production build must either recreate it or
> set the variable in the build command (as above). A build without
> `VITE_API_BASE_URL` produces a SPA that calls the Hosting origin, where
> `/api/**` is rewritten to `index.html` → the Messages screen silently breaks.
>
> Never commit `.env*` or any secret. The repository's `.env.example` only
> contains placeholders.

## API deploy (Render)

`Dockerfile` + `.dockerignore` are committed for container hosts. The image
installs dependencies, builds the SPA and serves **both** `dist/` and `/api/*`
from one process on `$PORT` (Cloud Run injects 8080). `.dockerignore` keeps
`.env`, `functions/` and `supabase/` out of the image.

Required API environment variables (set on the service, never baked in):

| Variable | Used for | Required |
|---|---|---|
| `NODE_ENV` | `production` → serves `dist/` instead of Vite middleware | yes |
| `PORT` | listen port | yes (host-injected) |
| `APP_URL` | CORS allowlist + self links | yes |
| `SUPABASE_URL` (or `VITE_SUPABASE_URL`) | Supabase project URL for the DM API | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | DM read/write (service role, bypasses RLS) | yes |
| `SUPABASE_JWT_SECRET` | mints the Supabase session JWT | yes |
| `FIREBASE_PROJECT_ID` | Firebase Admin calls (defaults to the bundled config) | recommended |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | FCM push notifications | optional |
| `LIVEKIT_URL` / `OPENVIDU_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | SFU media token endpoint | optional |
| `TURNIX_API_TOKEN` or `TURN_URL` + `TURN_USERNAME` + `TURN_CREDENTIAL` | TURN credentials for P2P fallback | optional |

## DM gift rollout checklist

1. Apply `supabase/migrations/20261206000000_dm_gift_messages.sql` in the
   Supabase SQL editor (adds the optional gift columns; the API falls back to a
   plain gift-type message when they are missing).
2. Deploy the API with the variables above → confirm
   `curl https://addabuzz-live.onrender.com/api/health` returns 200.
3. Build with `VITE_API_BASE_URL` and deploy hosting.
4. Smoke test with two signed-in accounts: send a gift from **Messages** →
   sender coins decrease, recipient diamonds increase by 70%, a `giftEvents`
   receipt exists with `contextType: 'CONVERSATION'`, and the gift card shows
   in both threads.

## Game boards rollout checklist (Fruit Manor / Golden Flower)

The Fruit Manor and Golden Flower boards live in Supabase Postgres with
strict RLS — no permissive policy anywhere, browser roles denied, every
mutation behind a `SECURITY DEFINER` RPC callable by `service_role` only.

1. Open **Supabase Dashboard → Project → SQL Editor** → **New query**.
2. Paste & run **`supabase/migrations/20261206000000_fruit_manor.sql`**
   (creates `fruit_manor_boards` / `fruit_manor_bets`, strict RLS, `fm_*` RPCs,
   realtime).
3. Paste & run **`supabase/migrations/20261207000000_golden_flower.sql`**
   (creates `golden_flower_boards` / `golden_flower_bets` / `golden_flower_config`,
   strict RLS, `gf_*` RPCs, realtime).
4. Both files are idempotent (`IF NOT EXISTS` / `CREATE OR REPLACE` /
   `DROP POLICY IF EXISTS`), so re-running is safe.
5. Sanity check in SQL editor afterwards:
   - `SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename LIKE '%manor%' OR tablename LIKE '%flower%';`
   - there must be **no** policy with `USING (true)` / `WITH CHECK (true)`.
   - `SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('fruit_manor_boards','fruit_manor_bets','golden_flower_boards','golden_flower_bets','golden_flower_config');` → all should show `relrowsecurity = t` and only `service_role` holds grants.
6. Redeploy the Render API (the service must hold the Supabase `service_role` key —
   see the DM troubleshooting note above).

## Messages troubleshooting

Messages shows nothing / sends fail while the rest of the app works:

1. `curl https://addabuzz-live.onrender.com/api/health` → must be 200 JSON.
2. `curl -i https://addabuzz-live.onrender.com/api/dm/conversations` → without a
   token it must answer `401 {"error":"Missing Firebase Authorization Bearer
   token."}`. A `404` means the deployed API predates the DM proxy; redeploy
   this branch.
3. With a signed-in user, an API answer of
   `500 {"error":"permission denied for table conversations"}` means the
   Render service's `SUPABASE_SERVICE_ROLE_KEY` is not the **service_role**
   key (the DM tables grant nothing to anon/authenticated by design). Set it
   from Supabase → Project Settings → API keys → `service_role` and redeploy.
4. `503 {"error":"DM backend is not configured ..."}` means the key (or URL)
   is missing on the service.

## Notes

- `firestore.rules`, `storage.rules` and `functions/` are not part of the
  hosting deploy path; publish them explicitly when a rule change lands.
- The Firebase CLI warns about the local Node version but deploys fine.
